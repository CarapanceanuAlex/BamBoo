package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"

	"bamboo/backend/internal/auth"
)

const maxSettingsBodyBytes = 1 << 20

var emailPattern = regexp.MustCompile(`^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$`)

type discoveryPreferences struct {
	MinAge        int16    `json:"minAge"`
	MaxAge        int16    `json:"maxAge"`
	MaxDistanceKm *int     `json:"maxDistanceKm"`
	Interests     []string `json:"interests"`
}

type privacySettings struct {
	ShowDistance bool `json:"showDistance"`
	ShowStatus   bool `json:"showStatus"`
	Paused       bool `json:"paused"`
}

type privacyInput struct {
	ShowDistance *bool `json:"showDistance"`
	ShowStatus   *bool `json:"showStatus"`
	Paused       *bool `json:"paused"`
}

type notificationSettings struct {
	NewMatches bool `json:"newMatches"`
	Messages   bool `json:"messages"`
	SuperLikes bool `json:"superLikes"`
	Earnings   bool `json:"earnings"`
}

type notificationInput struct {
	NewMatches *bool `json:"newMatches"`
	Messages   *bool `json:"messages"`
	SuperLikes *bool `json:"superLikes"`
	Earnings   *bool `json:"earnings"`
}

type emailInput struct {
	Email string `json:"email"`
}

func decodeSettingsJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxSettingsBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request data.")
		return false
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "Invalid request data.")
		return false
	}
	return true
}

func validEmail(email string) bool {
	email = strings.TrimSpace(email)
	return len(email) <= 254 && emailPattern.MatchString(email)
}

func validatePreferences(input discoveryPreferences) string {
	if input.MinAge < 18 || input.MinAge > 99 ||
		input.MaxAge < 18 || input.MaxAge > 99 ||
		input.MaxAge < input.MinAge {
		return "Choose an age range from 18 to 99."
	}
	if input.MaxDistanceKm != nil && *input.MaxDistanceKm < 0 {
		return "Distance must be zero or more."
	}
	// A filter, not a profile: no interests means any.
	if len(input.Interests) > 5 {
		return "Pick at most 5 interests."
	}
	seen := make(map[string]struct{}, len(input.Interests))
	for _, interest := range input.Interests {
		if _, ok := validInterests[interest]; !ok {
			return "Choose interests from the available list."
		}
		if _, exists := seen[interest]; exists {
			return "Choose each interest only once."
		}
		seen[interest] = struct{}{}
	}
	return ""
}

func (s *Server) ensureUser(ctx context.Context, id, email string) error {
	_, err := s.db.Exec(ctx, `
		INSERT INTO users (id, email)
		VALUES ($1, $2)
		ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, updated_at = now()
	`, id, email)
	return err
}

func (s *Server) getPreferences(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before preferences load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your preferences.")
		return
	}
	var preferences discoveryPreferences
	err = s.db.QueryRow(ctx, `
		SELECT min_age, max_age, max_distance_km, preferred_interests
		FROM users
		WHERE id = $1
	`, userID).Scan(
		&preferences.MinAge,
		&preferences.MaxAge,
		&preferences.MaxDistanceKm,
		&preferences.Interests,
	)
	if err != nil {
		slog.Error("load preferences failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your preferences.")
		return
	}
	writeJSON(w, http.StatusOK, preferences)
}

func (s *Server) updatePreferences(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var preferences discoveryPreferences
	if !decodeSettingsJSON(w, r, &preferences) {
		return
	}
	if preferences.Interests == nil {
		// The column and the answer are lists, never null.
		preferences.Interests = []string{}
	}
	if message := validatePreferences(preferences); message != "" {
		writeError(w, http.StatusBadRequest, message)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before preferences save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your preferences.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE users
		SET min_age = $2, max_age = $3, max_distance_km = $4,
			preferred_interests = $5, updated_at = now()
		WHERE id = $1
	`, userID, preferences.MinAge, preferences.MaxAge,
		preferences.MaxDistanceKm, preferences.Interests); err != nil {
		slog.Error("save preferences failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your preferences.")
		return
	}
	writeJSON(w, http.StatusOK, preferences)
}

func (s *Server) getPrivacy(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before privacy load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your privacy settings.")
		return
	}
	var privacy privacySettings
	if err := s.db.QueryRow(ctx, `
		SELECT show_distance, show_status, paused
		FROM users
		WHERE id = $1
	`, userID).Scan(&privacy.ShowDistance, &privacy.ShowStatus, &privacy.Paused); err != nil {
		slog.Error("load privacy settings failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your privacy settings.")
		return
	}
	writeJSON(w, http.StatusOK, privacy)
}

func (s *Server) updatePrivacy(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input privacyInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if input.ShowDistance == nil || input.ShowStatus == nil || input.Paused == nil {
		writeError(w, http.StatusBadRequest, "Send all privacy settings.")
		return
	}
	privacy := privacySettings{
		ShowDistance: *input.ShowDistance,
		ShowStatus:   *input.ShowStatus,
		Paused:       *input.Paused,
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before privacy save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your privacy settings.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE users
		SET show_distance = $2, show_status = $3, paused = $4, updated_at = now()
		WHERE id = $1
	`, userID, privacy.ShowDistance, privacy.ShowStatus, privacy.Paused); err != nil {
		slog.Error("save privacy settings failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your privacy settings.")
		return
	}
	writeJSON(w, http.StatusOK, privacy)
}

func (s *Server) getNotificationSettings(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before notification settings load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your notification settings.")
		return
	}
	var settings notificationSettings
	if err := s.db.QueryRow(ctx, `
		SELECT new_matches, messages, super_likes, earnings
		FROM users
		WHERE id = $1
	`, userID).Scan(
		&settings.NewMatches,
		&settings.Messages,
		&settings.SuperLikes,
		&settings.Earnings,
	); err != nil {
		slog.Error("load notification settings failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your notification settings.")
		return
	}
	writeJSON(w, http.StatusOK, settings)
}

func (s *Server) updateNotificationSettings(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input notificationInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if input.NewMatches == nil || input.Messages == nil ||
		input.SuperLikes == nil || input.Earnings == nil {
		writeError(w, http.StatusBadRequest, "Send all notification settings.")
		return
	}
	settings := notificationSettings{
		NewMatches: *input.NewMatches,
		Messages:   *input.Messages,
		SuperLikes: *input.SuperLikes,
		Earnings:   *input.Earnings,
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before notification settings save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your notification settings.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE users
		SET new_matches = $2, messages = $3, super_likes = $4,
			earnings = $5, updated_at = now()
		WHERE id = $1
	`, userID, settings.NewMatches, settings.Messages,
		settings.SuperLikes, settings.Earnings); err != nil {
		slog.Error("save notification settings failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your notification settings.")
		return
	}
	writeJSON(w, http.StatusOK, settings)
}

func (s *Server) updateEmail(w http.ResponseWriter, r *http.Request) {
	userID, oldEmail, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	if s.management == nil {
		writeError(w, http.StatusServiceUnavailable, "Email changes are not configured.")
		return
	}
	var input emailInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	input.Email = strings.TrimSpace(input.Email)
	if !validEmail(input.Email) {
		writeError(w, http.StatusBadRequest, "Enter a valid email.")
		return
	}
	ctx, cancel := accountChangeContext(w, r)
	defer cancel()
	if err := s.ensureUser(ctx, userID, oldEmail); err != nil {
		slog.Error("ensure account before email change failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not change your email.")
		return
	}
	if err := s.management.UpdateEmail(ctx, userID, input.Email); err != nil {
		slog.Error("update Auth0 email failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not change your email.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE users SET email = $2, updated_at = now()
		WHERE id = $1
	`, userID, input.Email); err != nil {
		slog.Error("save changed email failed", "error", err)
		if rollbackErr := s.management.UpdateEmail(ctx, userID, oldEmail); rollbackErr != nil {
			slog.Error("rollback Auth0 email failed", "error", rollbackErr)
		}
		writeError(w, http.StatusInternalServerError, "Could not change your email.")
		return
	}
	changedAccounts.record(userID, accountChange{email: input.Email})
	user, err := s.loadOrCreateUser(ctx, userID, input.Email)
	if err != nil {
		slog.Error("reload account after email change failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your email changed, but your account could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) deleteAccount(w http.ResponseWriter, r *http.Request) {
	userID, _, err := identity(r)
	if errors.Is(err, errAccountDeleted) {
		// A retry after a lost answer. A new account with the same social login must stay.
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	if s.management == nil {
		writeError(w, http.StatusServiceUnavailable, "Account deletion is not configured.")
		return
	}
	ctx, cancel := accountChangeContext(w, r)
	defer cancel()
	rows, err := s.db.Query(ctx, `
		SELECT storage_key
		FROM photos
		WHERE user_id = $1 AND storage_key IS NOT NULL
		UNION ALL
		SELECT media->'photo'->>'storageKey'
		FROM mood_posts
		WHERE creator_user_id = $1 AND media->'photo'->>'storageKey' IS NOT NULL
	`, userID)
	if err != nil {
		slog.Error("read account photo keys failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete your account.")
		return
	}
	var keys []string
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			rows.Close()
			slog.Error("read account photo key failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not delete your account.")
			return
		}
		keys = append(keys, key)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		slog.Error("read account photo keys failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete your account.")
		return
	}
	rows.Close()
	if s.storage == nil && len(keys) > 0 {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}

	if err := s.management.DeleteUser(ctx, userID); err != nil {
		slog.Error("delete Auth0 account failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not delete your account.")
		return
	}
	changedAccounts.record(userID, accountChange{deleted: true})
	if _, err := s.db.Exec(ctx, "DELETE FROM users WHERE id = $1", userID); err != nil {
		slog.Error("delete Neon account failed", "error", err)
		// Lets the retry through.
		changedAccounts.forget(userID)
		writeError(w, http.StatusInternalServerError, "Could not delete your account.")
		return
	}
	if s.storage != nil {
		for _, key := range keys {
			if err := s.storage.Delete(ctx, key); err != nil {
				slog.Error("delete account photo object failed", "error", err)
			}
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

var _ auth.ManagementAPI = (*auth.ManagementClient)(nil)
