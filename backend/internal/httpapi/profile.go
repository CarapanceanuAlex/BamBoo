package httpapi

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"bamboo/backend/internal/auth"
	jwtmiddleware "github.com/auth0/go-jwt-middleware/v3"
	"github.com/auth0/go-jwt-middleware/v3/validator"
	"github.com/jackc/pgx/v5"
)

const (
	maxPhotoBytes       = 10 << 20
	maxProfileBodyBytes = 1 << 20
)

var (
	errEmailUnavailable = errors.New("account email is unavailable")
	photoIDPattern      = regexp.MustCompile(`^[a-f0-9]{32}$`)
	validInterests      = map[string]struct{}{
		"tea": {}, "cooking": {}, "baking": {}, "snacks": {}, "fruit": {},
		"coffee": {}, "dumplings": {}, "hiking": {}, "climbing": {}, "gardening": {},
		"stargazing": {}, "travel": {}, "camping": {}, "photography": {}, "naps": {},
		"books": {}, "yoga": {}, "cats": {}, "puzzles": {}, "board-games": {},
		"knitting": {}, "gossip": {}, "dancing": {}, "karaoke": {}, "pranks": {},
		"festivals": {}, "volunteering": {}, "languages": {}, "calligraphy": {},
		"sumi-e": {}, "poetry": {}, "music": {}, "drums": {}, "pottery": {},
		"theatre": {}, "running": {}, "swimming": {}, "cycling": {}, "tai-chi": {},
		"badminton": {}, "gym": {},
	}
)

type profileInput struct {
	Name      string         `json:"name"`
	Age       int16          `json:"age"`
	Bio       string         `json:"bio"`
	Photos    []profilePhoto `json:"photos"`
	Interests []string       `json:"interests"`
	Location  string         `json:"location"`
	Coords    *coordinates   `json:"coords"`
}

type profilePhoto struct {
	ID       string `json:"id"`
	URL      string `json:"url"`
	ThumbURL string `json:"thumbUrl"`
	Alt      string `json:"alt"`
	Source   string `json:"source"`
}

func identity(r *http.Request) (string, string, error) {
	claims, err := jwtmiddleware.GetClaims[*validator.ValidatedClaims](r.Context())
	if err != nil || claims == nil || strings.TrimSpace(claims.RegisteredClaims.Subject) == "" {
		return "", "", errors.New("invalid identity")
	}
	custom, ok := claims.CustomClaims.(*auth.CustomClaims)
	if !ok || custom == nil || strings.TrimSpace(custom.Email) == "" {
		return "", "", errEmailUnavailable
	}
	userID := claims.RegisteredClaims.Subject
	email, err := changedAccounts.emailFor(userID, strings.TrimSpace(custom.Email), claims.RegisteredClaims.IssuedAt)
	return userID, email, err
}

func writeIdentityError(w http.ResponseWriter, err error) {
	if errors.Is(err, errEmailUnavailable) {
		writeError(w, http.StatusServiceUnavailable, "The account email is not available from Auth0.")
		return
	}
	writeError(w, http.StatusUnauthorized, "You are not logged in.")
}

func validateProfile(input profileInput) string {
	if name := strings.TrimSpace(input.Name); name == "" || utf8.RuneCountInString(name) > 30 {
		return "Enter a name of 1 to 30 characters."
	}

	if input.Age < 18 || input.Age > 99 {
		return "Enter an age from 18 to 99."
	}
	bio := strings.TrimSpace(input.Bio)
	if bio == "" || utf8.RuneCountInString(bio) > 200 {
		return "Write a bio of 1 to 200 characters."
	}
	if location := strings.TrimSpace(input.Location); location == "" || utf8.RuneCountInString(location) > 120 {
		return "Enter a location of 1 to 120 characters."
	}
	if len(input.Interests) < 3 || len(input.Interests) > 5 {
		return "Pick 3 to 5 interests."
	}
	seenInterests := make(map[string]struct{}, len(input.Interests))
	for _, interest := range input.Interests {
		if _, ok := validInterests[interest]; !ok {
			return "Choose interests from the available list."
		}
		if _, exists := seenInterests[interest]; exists {
			return "Choose each interest only once."
		}
		seenInterests[interest] = struct{}{}
	}
	if input.Coords != nil &&
		(input.Coords.Lat < -90 || input.Coords.Lat > 90 || input.Coords.Lng < -180 || input.Coords.Lng > 180) {
		return "Enter valid coordinates."
	}
	if len(input.Photos) < 1 || len(input.Photos) > 6 {
		return "Add 1 to 6 photos."
	}
	seenPhotos := make(map[string]struct{}, len(input.Photos))
	for _, photo := range input.Photos {
		if photo.ID == "" || photo.Source != "user" {
			return "Upload each profile photo before saving."
		}
		if utf8.RuneCountInString(photo.Alt) > 200 {
			return "Photo descriptions must be 200 characters or fewer."
		}
		if _, exists := seenPhotos[photo.ID]; exists {
			return "Choose each photo only once."
		}
		seenPhotos[photo.ID] = struct{}{}
	}
	return ""
}

func photoStorageKey(userID, photoID string) string {
	userHash := sha256.Sum256([]byte(userID))
	return fmt.Sprintf("users/%x/photos/%s", userHash[:], photoID)
}

func newPhotoID() (string, error) {
	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(id[:]), nil
}

func (s *Server) uploadPhoto(w http.ResponseWriter, r *http.Request) {
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}
	userID, _, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxPhotoBytes+(1<<20))
	if err := r.ParseMultipartForm(maxPhotoBytes); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "Photos must be 10 MB or smaller.")
			return
		}
		writeError(w, http.StatusBadRequest, "Upload one photo using the photo field.")
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	file, _, err := r.FormFile("photo")
	if err != nil {
		writeError(w, http.StatusBadRequest, "Upload one photo using the photo field.")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxPhotoBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Could not read the photo.")
		return
	}
	if len(data) == 0 {
		writeError(w, http.StatusBadRequest, "The photo is empty.")
		return
	}
	if len(data) > maxPhotoBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "Photos must be 10 MB or smaller.")
		return
	}
	contentType := profileImageType(data)
	if contentType == "" {
		writeError(w, http.StatusUnsupportedMediaType, "Use a JPEG, PNG or WebP photo.")
		return
	}
	photoID, err := newPhotoID()
	if err != nil {
		slog.Error("generate profile photo id failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not upload your photo.")
		return
	}
	key := photoStorageKey(userID, photoID)
	if err := s.storage.Put(r.Context(), key, contentType, data); err != nil {
		slog.Error("store profile photo failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not store your photo.")
		return
	}
	photoURL, err := s.storage.PresignGet(r.Context(), key)
	if err != nil {
		if cleanupErr := s.storage.Delete(r.Context(), key); cleanupErr != nil {
			slog.Error("clean up profile photo after signing failure", "error", cleanupErr)
		}
		slog.Error("sign uploaded profile photo failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not prepare your photo.")
		return
	}
	writeJSON(w, http.StatusCreated, photo{
		ID: photoID, URL: photoURL, ThumbURL: photoURL, Alt: "Your photo", Source: "user",
	})
}

func profileImageType(data []byte) string {
	switch {
	case bytes.HasPrefix(data, []byte{0xff, 0xd8, 0xff}):
		return "image/jpeg"
	case bytes.HasPrefix(data, []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}):
		return "image/png"
	case len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return "image/webp"
	default:
		return ""
	}
}

func decodeProfile(w http.ResponseWriter, r *http.Request) (profileInput, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxProfileBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var input profileInput
	if err := decoder.Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid profile data.")
		return profileInput{}, false
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "Invalid profile data.")
		return profileInput{}, false
	}
	if message := validateProfile(input); message != "" {
		writeError(w, http.StatusBadRequest, message)
		return profileInput{}, false
	}
	return input, true
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	input, ok := decodeProfile(w, r)
	if !ok {
		return
	}
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}

	ctx := r.Context()
	if _, err := s.loadOrCreateUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before profile save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin profile save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	defer tx.Rollback(ctx)

	existingKeys := make(map[string]string)
	oldKeys := make(map[string]struct{})
	rows, err := tx.Query(ctx, `
		SELECT id, storage_key
		FROM photos
		WHERE user_id = $1 AND source = 'user' AND storage_key IS NOT NULL
	`, userID)
	if err != nil {
		slog.Error("read profile photo keys failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	for rows.Next() {
		var id, key string
		if err := rows.Scan(&id, &key); err != nil {
			rows.Close()
			slog.Error("read profile photo key failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not save your profile.")
			return
		}
		existingKeys[id] = key
		oldKeys[key] = struct{}{}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		slog.Error("read profile photo keys failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	rows.Close()

	photoKeys := make([]string, len(input.Photos))
	signedPhotos := make([]photo, len(input.Photos))
	usedKeys := make(map[string]struct{}, len(input.Photos))
	for i, item := range input.Photos {
		key, exists := existingKeys[item.ID]
		if !exists {
			if !photoIDPattern.MatchString(item.ID) {
				writeError(w, http.StatusBadRequest, "Upload each profile photo before saving.")
				return
			}
			key = photoStorageKey(userID, item.ID)
			found, err := s.storage.Exists(ctx, key)
			if err != nil {
				slog.Error("check uploaded profile photo failed", "error", err)
				writeError(w, http.StatusBadGateway, "Could not verify an uploaded photo.")
				return
			}
			if !found {
				writeError(w, http.StatusBadRequest, "Upload each profile photo before saving.")
				return
			}
		}
		signedURL, err := s.storage.PresignGet(ctx, key)
		if err != nil {
			slog.Error("sign saved profile photo failed", "error", err)
			writeError(w, http.StatusBadGateway, "Could not prepare your photos.")
			return
		}
		photoKeys[i] = key
		usedKeys[key] = struct{}{}
		signedPhotos[i] = photo{
			ID: item.ID, URL: signedURL, ThumbURL: signedURL,
			Alt: strings.TrimSpace(item.Alt), Source: "user",
		}
	}

	var lat, lng any
	if input.Coords != nil {
		lat, lng = input.Coords.Lat, input.Coords.Lng
	}
	_, err = tx.Exec(ctx, `
		UPDATE users
		SET name = $2, species = 'giant', age = $3, bio = $4, interests = $5,
			location = $6,
			coordinates = CASE WHEN $7::double precision IS NULL THEN NULL
				ELSE ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326)::geography
			END,
			updated_at = now()
		WHERE id = $1
	`, userID, strings.TrimSpace(input.Name), input.Age, strings.TrimSpace(input.Bio),
		input.Interests, strings.TrimSpace(input.Location), lat, lng)
	if err != nil {
		slog.Error("update profile fields failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	if _, err := tx.Exec(ctx, "DELETE FROM photos WHERE user_id = $1", userID); err != nil {
		slog.Error("replace profile photos failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}
	for i, photo := range input.Photos {
		if _, err := tx.Exec(ctx, `
			INSERT INTO photos (id, user_id, url, thumb_url, alt, source, position, storage_key)
			VALUES ($1, $2, NULL, NULL, $3, 'user', $4, $5)
		`, photo.ID, userID, strings.TrimSpace(photo.Alt), i, photoKeys[i]); err != nil {
			slog.Error("save profile photo metadata failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not save your profile.")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit profile save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your profile.")
		return
	}

	for key := range oldKeys {
		if _, keep := usedKeys[key]; keep {
			continue
		}
		if err := s.storage.Delete(ctx, key); err != nil {
			slog.Error("delete removed profile photo failed", "error", err)
		}
	}
	var savedCoords *coordinates
	if input.Coords != nil {
		savedCoords = &coordinates{Lat: input.Coords.Lat, Lng: input.Coords.Lng}
	}
	writeJSON(w, http.StatusOK, userResponse{
		ID: userID, Email: email,
		Profile: &profileResult{
			Name: strings.TrimSpace(input.Name), Age: input.Age, Bio: strings.TrimSpace(input.Bio),
			Photos: signedPhotos, Interests: input.Interests, Location: strings.TrimSpace(input.Location),
			Coords: savedCoords, Species: "giant",
		},
	})
}

func (s *Server) deletePhoto(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}
	photoID := r.PathValue("photoID")
	if !photoIDPattern.MatchString(photoID) {
		writeError(w, http.StatusBadRequest, "Invalid photo id.")
		return
	}

	ctx := r.Context()
	if _, err := s.loadOrCreateUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before photo deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin photo deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
		return
	}
	defer tx.Rollback(ctx)
	var lockedUser string
	if err := tx.QueryRow(ctx, "SELECT id FROM users WHERE id = $1 FOR UPDATE", userID).Scan(&lockedUser); err != nil {
		slog.Error("lock user before photo deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
		return
	}
	var storageKey *string
	err = tx.QueryRow(ctx, `
		SELECT storage_key FROM photos WHERE id = $1 AND user_id = $2
	`, photoID, userID).Scan(&storageKey)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("read profile photo before delete failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
		return
	}
	if err == nil {
		var count int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM photos WHERE user_id = $1", userID).Scan(&count); err != nil {
			slog.Error("count profile photos before delete failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
			return
		}
		if count <= 1 {
			writeError(w, http.StatusBadRequest, "Keep at least one photo.")
			return
		}
		if _, err := tx.Exec(ctx, "DELETE FROM photos WHERE id = $1 AND user_id = $2", photoID, userID); err != nil {
			slog.Error("delete profile photo metadata failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit photo deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete the photo.")
		return
	}
	key := photoStorageKey(userID, photoID)
	if storageKey != nil {
		key = *storageKey
	}
	if err := s.storage.Delete(ctx, key); err != nil {
		slog.Error("delete profile photo object failed", "error", err)
	}

	user, err := s.loadOrCreateUser(ctx, userID, email)
	if err != nil {
		slog.Error("reload account after photo deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "The photo was deleted, but your profile could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, user)
}
