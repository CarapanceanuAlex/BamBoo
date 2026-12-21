package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"bamboo/backend/internal/auth"
	"bamboo/backend/internal/objectstore"
	jwtmiddleware "github.com/auth0/go-jwt-middleware/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Server struct {
	db             *pgxpool.Pool
	jwt            *jwtmiddleware.JWTMiddleware
	storage        objectstore.Store
	management     auth.ManagementAPI
	payments       PaymentProvider
	paymentOrigins []string
	push           func(context.Context, pushMessage) ([]string, error)
	chat           *ChatModel
}

func New(
	db *pgxpool.Pool,
	jwt *jwtmiddleware.JWTMiddleware,
	allowedOrigins []string,
) http.Handler {
	return NewWithServices(db, jwt, allowedOrigins, nil, nil, nil, nil, nil)
}

func NewWithStorage(
	db *pgxpool.Pool,
	jwt *jwtmiddleware.JWTMiddleware,
	allowedOrigins []string,
	storage objectstore.Store,
) http.Handler {
	return NewWithServices(db, jwt, allowedOrigins, storage, nil, nil, nil, nil)
}

func NewWithAccount(
	db *pgxpool.Pool,
	jwt *jwtmiddleware.JWTMiddleware,
	allowedOrigins []string,
	storage objectstore.Store,
	management auth.ManagementAPI,
) http.Handler {
	return NewWithServices(
		db,
		jwt,
		allowedOrigins,
		storage,
		management,
		nil,
		nil,
		nil,
	)
}

func NewWithServices(
	db *pgxpool.Pool,
	jwt *jwtmiddleware.JWTMiddleware,
	allowedOrigins []string,
	storage objectstore.Store,
	management auth.ManagementAPI,
	payments PaymentProvider,
	paymentOrigins []string,
	chat *ChatModel,
) http.Handler {
	s := &Server{
		db:             db,
		jwt:            jwt,
		storage:        storage,
		management:     management,
		payments:       payments,
		paymentOrigins: paymentOrigins,
		push:           expoPush(&http.Client{Timeout: 10 * time.Second}),
		chat:           chat,
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.health)
	mux.HandleFunc("GET /readyz", s.ready)
	mux.Handle("GET /api/v1/me", jwt.CheckJWT(http.HandlerFunc(s.me)))
	mux.Handle("PUT /api/v1/me/profile", jwt.CheckJWT(http.HandlerFunc(s.updateProfile)))
	mux.Handle("POST /api/v1/me/photos", jwt.CheckJWT(http.HandlerFunc(s.uploadPhoto)))
	mux.Handle("DELETE /api/v1/me/photos/{photoID}", jwt.CheckJWT(http.HandlerFunc(s.deletePhoto)))
	mux.Handle("GET /api/v1/discover", jwt.CheckJWT(http.HandlerFunc(s.getDiscover)))
	mux.Handle("POST /api/v1/discover/{pandaID}/like", jwt.CheckJWT(http.HandlerFunc(s.likePanda)))
	mux.Handle("POST /api/v1/discover/{pandaID}/pass", jwt.CheckJWT(http.HandlerFunc(s.passPanda)))
	mux.Handle("POST /api/v1/discover/{pandaID}/undo", jwt.CheckJWT(http.HandlerFunc(s.undoPanda)))
	mux.Handle("GET /api/v1/blocks", jwt.CheckJWT(http.HandlerFunc(s.listBlocks)))
	mux.Handle("POST /api/v1/blocks", jwt.CheckJWT(http.HandlerFunc(s.blockPanda)))
	mux.Handle("DELETE /api/v1/blocks/{pandaID}", jwt.CheckJWT(http.HandlerFunc(s.unblockPanda)))
	mux.Handle("POST /api/v1/reports", jwt.CheckJWT(http.HandlerFunc(s.reportPanda)))
	mux.Handle("GET /api/v1/matches", jwt.CheckJWT(http.HandlerFunc(s.listMatches)))
	mux.Handle("DELETE /api/v1/matches/{matchID}", jwt.CheckJWT(http.HandlerFunc(s.deleteMatch)))
	mux.Handle("GET /api/v1/matches/{matchID}/messages", jwt.CheckJWT(http.HandlerFunc(s.listMessages)))
	mux.Handle("POST /api/v1/matches/{matchID}/messages", jwt.CheckJWT(http.HandlerFunc(s.sendMessage)))
	mux.Handle("POST /api/v1/matches/{matchID}/messages/photos", jwt.CheckJWT(http.HandlerFunc(s.uploadChatPhoto)))
	mux.Handle("POST /api/v1/matches/{matchID}/reply", jwt.CheckJWT(http.HandlerFunc(s.replyToMatch)))
	mux.Handle("POST /api/v1/matches/{matchID}/read", jwt.CheckJWT(http.HandlerFunc(s.markRead)))
	mux.Handle("GET /api/v1/me/subscription", jwt.CheckJWT(http.HandlerFunc(s.getSubscription)))
	mux.Handle("POST /api/v1/me/boost", jwt.CheckJWT(http.HandlerFunc(s.startBoost)))
	mux.Handle("POST /api/v1/payments", jwt.CheckJWT(http.HandlerFunc(s.createPayment)))
	mux.Handle("GET /api/v1/payments/{paymentID}", jwt.CheckJWT(http.HandlerFunc(s.getPayment)))
	mux.Handle("GET /api/v1/me/wallet", jwt.CheckJWT(http.HandlerFunc(s.getWallet)))
	mux.Handle("POST /api/v1/me/wallet/daily", jwt.CheckJWT(http.HandlerFunc(s.claimDaily)))
	mux.Handle("POST /api/v1/me/wallet/purchases", jwt.CheckJWT(http.HandlerFunc(s.buyShopItem)))
	mux.Handle("POST /api/v1/me/wallet/exchange", jwt.CheckJWT(http.HandlerFunc(s.exchangeCoins)))
	mux.Handle("POST /api/v1/me/wallet/lantern", jwt.CheckJWT(http.HandlerFunc(s.lightLantern)))
	mux.Handle("POST /api/v1/me/wallet/flute", jwt.CheckJWT(http.HandlerFunc(s.playFlute)))
	mux.Handle("GET /api/v1/me/likes-received", jwt.CheckJWT(http.HandlerFunc(s.getLikesReceived)))
	mux.Handle("GET /api/v1/mood/posts", jwt.CheckJWT(http.HandlerFunc(s.listMoodPosts)))
	mux.Handle("POST /api/v1/mood/posts", jwt.CheckJWT(http.HandlerFunc(s.createMoodPost)))
	mux.Handle("DELETE /api/v1/mood/posts/{postID}", jwt.CheckJWT(http.HandlerFunc(s.deleteMoodPost)))
	mux.Handle("PUT /api/v1/mood/posts/{postID}/like", jwt.CheckJWT(http.HandlerFunc(s.likeMoodPost)))
	mux.Handle("POST /api/v1/mood/posts/{postID}/unlock", jwt.CheckJWT(http.HandlerFunc(s.unlockMoodPost)))
	mux.Handle("GET /api/v1/mood/posts/{postID}/comments", jwt.CheckJWT(http.HandlerFunc(s.listMoodComments)))
	mux.Handle("POST /api/v1/mood/posts/{postID}/comments", jwt.CheckJWT(http.HandlerFunc(s.addMoodComment)))
	mux.Handle("PUT /api/v1/mood/comments/{commentID}/like", jwt.CheckJWT(http.HandlerFunc(s.likeMoodComment)))
	mux.Handle("GET /api/v1/me/earnings", jwt.CheckJWT(http.HandlerFunc(s.getMyEarnings)))
	mux.Handle("GET /api/v1/me/notifications", jwt.CheckJWT(http.HandlerFunc(s.listNotifications)))
	mux.Handle("POST /api/v1/me/push-tokens", jwt.CheckJWT(http.HandlerFunc(s.registerPushToken)))
	mux.Handle("GET /api/v1/me/status", jwt.CheckJWT(http.HandlerFunc(s.getMyStatus)))
	mux.Handle("PUT /api/v1/me/status", jwt.CheckJWT(http.HandlerFunc(s.updateMyStatus)))
	mux.Handle("PUT /api/v1/me/email", jwt.CheckJWT(http.HandlerFunc(s.updateEmail)))
	mux.Handle("GET /api/v1/me/preferences", jwt.CheckJWT(http.HandlerFunc(s.getPreferences)))
	mux.Handle("PUT /api/v1/me/preferences", jwt.CheckJWT(http.HandlerFunc(s.updatePreferences)))
	mux.Handle("GET /api/v1/me/privacy", jwt.CheckJWT(http.HandlerFunc(s.getPrivacy)))
	mux.Handle("PUT /api/v1/me/privacy", jwt.CheckJWT(http.HandlerFunc(s.updatePrivacy)))
	mux.Handle("GET /api/v1/me/notification-settings", jwt.CheckJWT(http.HandlerFunc(s.getNotificationSettings)))
	mux.Handle("PUT /api/v1/me/notification-settings", jwt.CheckJWT(http.HandlerFunc(s.updateNotificationSettings)))
	mux.Handle("DELETE /api/v1/me", jwt.CheckJWT(http.HandlerFunc(s.deleteAccount)))
	return withCORS(mux, allowedOrigins)
}

func withCORS(next http.Handler, origins []string) http.Handler {
	allowed := make(map[string]struct{}, len(origins))
	for _, origin := range origins {
		allowed[origin] = struct{}{}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		_, isAllowed := allowed[origin]
		if r.Method == http.MethodOptions && origin != "" {
			if !isAllowed {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Timezone")
			w.Header().Set("Vary", "Origin")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if isAllowed {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) ready(w http.ResponseWriter, r *http.Request) {
	if err := s.db.Ping(r.Context()); err != nil {
		slog.Error("database readiness check failed", "error", err)
		writeError(w, http.StatusServiceUnavailable, "The service is temporarily unavailable.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

type userResponse struct {
	ID      string         `json:"id"`
	Email   string         `json:"email"`
	Profile *profileResult `json:"profile"`
}

type profileResult struct {
	Name      string       `json:"name"`
	Age       int16        `json:"age"`
	Bio       string       `json:"bio"`
	Photos    []photo      `json:"photos"`
	Interests []string     `json:"interests"`
	Location  string       `json:"location"`
	Coords    *coordinates `json:"coords,omitempty"`
	Species   string       `json:"species"`
}

type coordinates struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

type photo struct {
	ID          string  `json:"id"`
	URL         string  `json:"url"`
	ThumbURL    string  `json:"thumbUrl"`
	Alt         string  `json:"alt"`
	Source      string  `json:"source"`
	Author      *string `json:"author,omitempty"`
	AuthorURL   *string `json:"authorUrl,omitempty"`
	UnsplashURL *string `json:"unsplashUrl,omitempty"`
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	id, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}

	user, err := s.loadOrCreateUser(r.Context(), id, email)
	if err != nil {
		slog.Error("load current user failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your account.")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) loadOrCreateUser(ctx context.Context, id, email string) (userResponse, error) {
	var user userResponse
	var name, species, bio, location *string
	var age *int16
	var interests []string
	var lat, lng *float64
	err := s.db.QueryRow(ctx, `
		INSERT INTO users (id, email)
		VALUES ($1, $2)
		ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, updated_at = now()
		RETURNING id, email, name, species, age, bio, interests, location,
			ST_Y(coordinates::geometry), ST_X(coordinates::geometry)
	`, id, email).Scan(&user.ID, &user.Email, &name, &species, &age, &bio, &interests, &location, &lat, &lng)
	if err != nil {
		return userResponse{}, err
	}
	if name == nil || species == nil || age == nil || bio == nil || location == nil {
		return user, nil
	}

	profile := &profileResult{
		Name:      *name,
		Age:       *age,
		Bio:       *bio,
		Interests: interests,
		Location:  *location,
		Species:   *species,
		Photos:    []photo{},
	}
	if lat != nil && lng != nil {
		profile.Coords = &coordinates{Lat: *lat, Lng: *lng}
	}
	rows, err := s.db.Query(ctx, `
		SELECT id, url, thumb_url, alt, source, author, author_url, unsplash_url, storage_key
		FROM photos
		WHERE user_id = $1
		ORDER BY position
	`, id)
	if err != nil {
		return userResponse{}, err
	}
	defer rows.Close()
	for rows.Next() {
		var p photo
		var url, thumbURL, storageKey *string
		if err := rows.Scan(&p.ID, &url, &thumbURL, &p.Alt, &p.Source, &p.Author, &p.AuthorURL, &p.UnsplashURL, &storageKey); err != nil {
			return userResponse{}, err
		}
		if storageKey != nil {
			if s.storage == nil {
				return userResponse{}, errors.New("profile photo storage is not configured")
			}
			signedURL, err := s.storage.PresignGet(ctx, *storageKey)
			if err != nil {
				return userResponse{}, fmt.Errorf("sign profile photo URL: %w", err)
			}
			p.URL, p.ThumbURL = signedURL, signedURL
		} else if url != nil && thumbURL != nil {
			p.URL, p.ThumbURL = *url, *thumbURL
		} else {
			return userResponse{}, errors.New("profile photo has no URL or storage key")
		}
		profile.Photos = append(profile.Photos, p)
	}
	if err := rows.Err(); err != nil {
		return userResponse{}, err
	}
	user.Profile = profile
	return user, nil
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
