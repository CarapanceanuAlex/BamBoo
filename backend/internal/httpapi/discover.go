package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type pandaResult struct {
	ID          string       `json:"id"`
	Kind        string       `json:"kind"`
	Name        string       `json:"name"`
	Species     string       `json:"species"`
	Age         int16        `json:"age"`
	Bio         string       `json:"bio"`
	Photos      []photo      `json:"photos"`
	Interests   []string     `json:"interests"`
	Location    string       `json:"location"`
	Coords      *coordinates `json:"coords,omitempty"`
	DistanceKm  float64      `json:"distanceKm"`
	Trait       *string      `json:"trait,omitempty"`
	Status      *pandaStatus `json:"status,omitempty"`
	Personality *string      `json:"personality,omitempty"`
	Tier        *string      `json:"tier,omitempty"`
	Boosted     bool         `json:"boosted,omitempty"`
}

type pandaStatus struct {
	Text      string    `json:"text"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type likeInput struct {
	SuperLike bool `json:"superLike"`
}

type matchResult struct {
	ID            string     `json:"id"`
	PandaID       string     `json:"pandaId"`
	MatchedAt     time.Time  `json:"matchedAt"`
	UnreadCount   int        `json:"unreadCount"`
	SuperLike     bool       `json:"superLike,omitempty"`
	LastMessage   *string    `json:"lastMessage,omitempty"`
	LastMessageAt *time.Time `json:"lastMessageAt,omitempty"`
}

type limitError struct {
	message string
	perk    string
}

func (e *limitError) Error() string {
	return e.message
}

func matchPair(first, second string) (string, string) {
	if first < second {
		return first, second
	}
	return second, first
}

func localUsageDate(r *http.Request) (string, string) {
	timezone := strings.TrimSpace(r.Header.Get("X-Timezone"))
	location, err := time.LoadLocation(timezone)
	if timezone == "" || err != nil {
		location = time.UTC
		timezone = "UTC"
	}
	return time.Now().In(location).Format("2006-01-02"), timezone
}

func writeLimitError(w http.ResponseWriter, message, perk string) {
	writeJSON(w, http.StatusTooManyRequests, map[string]string{
		"error": message,
		"code":  "limit_reached",
		"perk":  perk,
	})
}

func (s *Server) getDiscover(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before discover failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load profiles.")
		return
	}

	rows, err := s.db.Query(ctx, `
		SELECT u.id, u.is_bot, u.name, u.species, u.age, u.bio, u.interests,
			u.location, u.trait, u.status_text, u.status_updated_at, u.personality,
			ST_Y(u.coordinates::geometry), ST_X(u.coordinates::geometry),
			CASE
				WHEN mine.coordinates IS NULL OR u.coordinates IS NULL THEN 0
				ELSE ST_Distance(mine.coordinates, u.coordinates) / 1000
			END,
			COALESCE(s.tier, 'free'),
			COALESCE(s.boost_active_until > now(), false)
		FROM users u
		CROSS JOIN users mine
		LEFT JOIN subscriptions s ON s.user_id = u.id
		WHERE mine.id = $1
			AND u.id <> $1
			AND (
				u.is_bot
				OR (
					u.name IS NOT NULL
					AND u.species IS NOT NULL
					AND u.age IS NOT NULL
					AND u.bio IS NOT NULL
					AND cardinality(u.interests) BETWEEN 3 AND 5
					AND u.location IS NOT NULL
				)
			)
			AND NOT EXISTS (
				SELECT 1 FROM swipes
				WHERE from_user_id = $1 AND to_user_id = u.id AND undone_at IS NULL
			)
			AND NOT EXISTS (
				SELECT 1 FROM blocks
				WHERE (blocker_user_id = $1 AND blocked_user_id = u.id)
					OR (blocker_user_id = u.id AND blocked_user_id = $1)
			)
			AND NOT EXISTS (
				SELECT 1 FROM matches
				WHERE status IN ('active', 'unmatched')
					AND user_low_id = LEAST($1, u.id)
					AND user_high_id = GREATEST($1, u.id)
			)
		ORDER BY COALESCE(s.boost_active_until > now(), false) DESC, u.id
	`, userID)
	if err != nil {
		slog.Error("load discover profiles failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load profiles.")
		return
	}
	defer rows.Close()

	profiles := make([]pandaResult, 0)
	for rows.Next() {
		var result pandaResult
		var isBot bool
		var name, species, bio, location, tier string
		var age int16
		var lat, lng *float64
		var trait, personality, statusText *string
		var statusUpdatedAt *time.Time
		var boosted bool
		if err := rows.Scan(
			&result.ID,
			&isBot,
			&name,
			&species,
			&age,
			&bio,
			&result.Interests,
			&location,
			&trait,
			&statusText,
			&statusUpdatedAt,
			&personality,
			&lat,
			&lng,
			&result.DistanceKm,
			&tier,
			&boosted,
		); err != nil {
			slog.Error("scan discover profile failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load profiles.")
			return
		}
		result.Kind = "user"
		if isBot {
			result.Kind = "ai"
		}
		result.Name = name
		result.Species = species
		result.Age = age
		result.Bio = bio
		result.Location = location
		result.Trait = trait
		result.Personality = personality
		result.Boosted = boosted
		if tier != "free" {
			result.Tier = &tier
		}
		if lat != nil && lng != nil {
			result.Coords = &coordinates{Lat: *lat, Lng: *lng}
		}
		if statusText != nil && statusUpdatedAt != nil {
			result.Status = &pandaStatus{
				Text:      *statusText,
				UpdatedAt: *statusUpdatedAt,
			}
		}
		result.Photos = []photo{}
		if err := s.loadPandaPhotos(ctx, result.ID, &result.Photos); err != nil {
			slog.Error("load discover photos failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load profiles.")
			return
		}
		profiles = append(profiles, result)
	}
	if err := rows.Err(); err != nil {
		slog.Error("read discover profiles failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load profiles.")
		return
	}
	writeJSON(w, http.StatusOK, profiles)
}

func (s *Server) loadPandaPhotos(ctx context.Context, userID string, result *[]photo) error {
	rows, err := s.db.Query(ctx, `
		SELECT id, url, thumb_url, alt, source, author, author_url, unsplash_url, storage_key
		FROM photos
		WHERE user_id = $1
		ORDER BY position
	`, userID)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p photo
		var url, thumbURL, storageKey *string
		if err := rows.Scan(
			&p.ID,
			&url,
			&thumbURL,
			&p.Alt,
			&p.Source,
			&p.Author,
			&p.AuthorURL,
			&p.UnsplashURL,
			&storageKey,
		); err != nil {
			return err
		}
		if storageKey != nil {
			if s.storage == nil {
				return errors.New("profile photo storage is not configured")
			}
			signedURL, err := s.storage.PresignGet(ctx, *storageKey)
			if err != nil {
				return fmt.Errorf("sign profile photo URL: %w", err)
			}
			p.URL, p.ThumbURL = signedURL, signedURL
		} else if url != nil && thumbURL != nil {
			p.URL, p.ThumbURL = *url, *thumbURL
		} else {
			return errors.New("profile photo has no URL or storage key")
		}
		*result = append(*result, p)
	}
	return rows.Err()
}

func (s *Server) likePanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	targetID := strings.TrimSpace(r.PathValue("pandaID"))
	if targetID == "" {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	var input likeInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin like transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	defer tx.Rollback(ctx)
	var lockedID string
	if err := tx.QueryRow(ctx,
		"SELECT id FROM users WHERE id = $1 FOR UPDATE",
		userID,
	).Scan(&lockedID); err != nil {
		slog.Error("lock user before like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	var targetIsBot bool
	err = tx.QueryRow(ctx, `
		SELECT is_bot
		FROM users
		WHERE id = $1
			AND (
				is_bot
				OR (
					name IS NOT NULL
					AND species IS NOT NULL
					AND age IS NOT NULL
					AND bio IS NOT NULL
					AND cardinality(interests) BETWEEN 3 AND 5
					AND location IS NOT NULL
				)
			)
	`, targetID).Scan(&targetIsBot)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	if err != nil {
		slog.Error("load like target failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}

	low, high := matchPair(userID, targetID)
	var existingMatch matchResult
	var superLikeBy *string
	err = tx.QueryRow(ctx, `
		SELECT id, matched_at, super_like_by_user_id
		FROM matches
		WHERE user_low_id = $1 AND user_high_id = $2 AND status = 'active'
	`, low, high).Scan(&existingMatch.ID, &existingMatch.MatchedAt, &superLikeBy)
	if err == nil {
		existingMatch.PandaID = targetID
		existingMatch.SuperLike = superLikeBy != nil
		existingMatch.UnreadCount = 0
		if err := tx.Commit(ctx); err != nil {
			slog.Error("commit existing match read failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
			return
		}
		writeJSON(w, http.StatusOK, map[string]*matchResult{"match": &existingMatch})
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("load existing match failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}

	var existingType string
	err = tx.QueryRow(ctx, `
		SELECT type FROM swipes
		WHERE from_user_id = $1 AND to_user_id = $2 AND undone_at IS NULL
	`, userID, targetID).Scan(&existingType)
	if err == nil {
		if err := tx.Commit(ctx); err != nil {
			slog.Error("commit existing swipe read failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
			return
		}
		writeJSON(w, http.StatusOK, map[string]*matchResult{"match": nil})
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("load existing swipe failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}

	usageDate, timezone := localUsageDate(r)
	consumedFrom, err, limitErr := s.chargeLike(
		ctx,
		tx,
		userID,
		input.SuperLike,
		usageDate,
		timezone,
	)
	if err != nil {
		slog.Error("charge like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	if limitErr != nil {
		writeLimitError(w, limitErr.message, limitErr.perk)
		return
	}
	swipeType := "like"
	if input.SuperLike {
		swipeType = "superlike"
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO swipes (
			from_user_id, to_user_id, type, consumed_from, usage_date
		)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (from_user_id, to_user_id)
			WHERE undone_at IS NULL DO NOTHING
	`, userID, targetID, swipeType, consumedFrom, usageDate); err != nil {
		slog.Error("save like swipe failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}

	var match *matchResult
	if targetIsBot {
		match, err = s.createMatch(ctx, tx, userID, targetID, input.SuperLike)
	} else {
		var reciprocalType string
		err = tx.QueryRow(ctx, `
			SELECT type FROM swipes
			WHERE from_user_id = $1 AND to_user_id = $2
				AND type IN ('like', 'superlike')
				AND undone_at IS NULL
		`, targetID, userID).Scan(&reciprocalType)
		if err == nil {
			superLikeByCurrent := input.SuperLike
			match, err = s.createMatch(
				ctx,
				tx,
				userID,
				targetID,
				superLikeByCurrent || reciprocalType == "superlike",
			)
		} else if !errors.Is(err, pgx.ErrNoRows) {
			slog.Error("load reciprocal like failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
			return
		}
	}
	if err != nil {
		slog.Error("create match failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]*matchResult{"match": match})
}

func (s *Server) chargeLike(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	superLike bool,
	usageDate string,
	timezone string,
) (string, error, *limitError) {
	if _, err := tx.Exec(ctx, `
		INSERT INTO subscriptions (user_id)
		VALUES ($1)
		ON CONFLICT (user_id) DO NOTHING
	`, userID); err != nil {
		return "", err, nil
	}
	var tier string
	if err := tx.QueryRow(ctx, `
		SELECT tier FROM subscriptions WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&tier); err != nil {
		return "", err, nil
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO daily_usage (user_id, local_date, timezone)
		VALUES ($1, $2, $3)
		ON CONFLICT (user_id, local_date)
			DO UPDATE SET timezone = EXCLUDED.timezone
	`, userID, usageDate, timezone); err != nil {
		return "", err, nil
	}
	var likes, superLikes int
	if err := tx.QueryRow(ctx, `
		SELECT likes, super_likes FROM daily_usage
		WHERE user_id = $1 AND local_date = $2
		FOR UPDATE
	`, userID, usageDate).Scan(&likes, &superLikes); err != nil {
		return "", err, nil
	}
	kind := "likes"
	count := likes
	limit := 50
	if superLike {
		kind = "super_likes"
		count = superLikes
		limit = 1
	}
	if tier == "plus" && superLike {
		limit = 5
	}
	if tier == "premium" {
		limit = 1 << 30
	}
	if tier == "plus" && !superLike {
		limit = 1 << 30
	}
	if count >= limit {
		if superLike {
			var extra int
			if err := tx.QueryRow(ctx, `
				SELECT extra_super_likes FROM users
				WHERE id = $1 FOR UPDATE
			`, userID).Scan(&extra); err != nil {
				return "", err, nil
			}
			if extra > 0 {
				if _, err := tx.Exec(ctx, `
					UPDATE users SET extra_super_likes = extra_super_likes - 1
					WHERE id = $1
				`, userID); err != nil {
					return "", err, nil
				}
				return "extra", nil, nil
			}
		}
		message := "You have used all your likes for today."
		perk := "likes"
		if superLike {
			message = "You have used all your super-likes for today."
			perk = "superLikes"
		}
		return "", nil, &limitError{message: message, perk: perk}
	}
	if _, err := tx.Exec(ctx, `
		UPDATE daily_usage
		SET `+kind+` = `+kind+` + 1
		WHERE user_id = $1 AND local_date = $2
	`, userID, usageDate); err != nil {
		return "", err, nil
	}
	return "daily", nil, nil
}

func (s *Server) createMatch(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	targetID string,
	superLike bool,
) (*matchResult, error) {
	low, high := matchPair(userID, targetID)
	var match matchResult
	var superLikeBy *string
	err := tx.QueryRow(ctx, `
		INSERT INTO matches (
			user_low_id, user_high_id, super_like_by_user_id, status
		)
		VALUES ($1, $2, CASE WHEN $3 THEN $4 ELSE NULL END, 'active')
		ON CONFLICT (user_low_id, user_high_id)
			WHERE status IN ('active', 'unmatched') DO NOTHING
		RETURNING id, matched_at, super_like_by_user_id
	`, low, high, superLike, userID).Scan(
		&match.ID,
		&match.MatchedAt,
		&superLikeBy,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	match.PandaID = targetID
	match.UnreadCount = 0
	match.SuperLike = superLikeBy != nil
	return &match, nil
}

func (s *Server) passPanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	targetID := strings.TrimSpace(r.PathValue("pandaID"))
	if targetID == "" {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before pass failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	var exists bool
	if err := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)", targetID).Scan(&exists); err != nil {
		slog.Error("check pass target failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	if !exists {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO swipes (from_user_id, to_user_id, type)
		VALUES ($1, $2, 'pass')
		ON CONFLICT (from_user_id, to_user_id)
			WHERE undone_at IS NULL DO NOTHING
	`, userID, targetID); err != nil {
		slog.Error("save pass failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your swipe.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) undoPanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	targetID := strings.TrimSpace(r.PathValue("pandaID"))
	if targetID == "" {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin undo transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	defer tx.Rollback(ctx)
	var lockedID string
	if err := tx.QueryRow(ctx,
		"SELECT id FROM users WHERE id = $1 FOR UPDATE",
		userID,
	).Scan(&lockedID); err != nil {
		slog.Error("lock user before undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	var swipeID string
	var swipeType string
	var consumedFrom *string
	var usageDate *time.Time
	err = tx.QueryRow(ctx, `
		SELECT id, type, consumed_from, usage_date
		FROM swipes
		WHERE from_user_id = $1 AND to_user_id = $2 AND undone_at IS NULL
		FOR UPDATE
	`, userID, targetID).Scan(&swipeID, &swipeType, &consumedFrom, &usageDate)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "That swipe is no longer available.")
		return
	}
	if err != nil {
		slog.Error("load swipe for undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}

	low, high := matchPair(userID, targetID)
	var matchID string
	err = tx.QueryRow(ctx, `
		SELECT id FROM matches
		WHERE user_low_id = $1 AND user_high_id = $2 AND status = 'active'
		FOR UPDATE
	`, low, high).Scan(&matchID)
	if err == nil {
		var messageCount int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM messages WHERE match_id = $1", matchID).Scan(&messageCount); err != nil {
			slog.Error("count match messages before undo failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
			return
		}
		if messageCount > 0 {
			writeError(w, http.StatusConflict, "A match cannot be undone after messages are sent.")
			return
		}
		if _, err := tx.Exec(ctx, `
			UPDATE matches
			SET status = 'undone', closed_at = now()
			WHERE id = $1
		`, matchID); err != nil {
			slog.Error("undo match failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
			return
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("load match for undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}

	usageDateString, timezone := localUsageDate(r)
	err, limitErr := s.chargeUndo(
		ctx,
		tx,
		userID,
		swipeType,
		consumedFrom,
		usageDate,
		usageDateString,
		timezone,
	)
	if err != nil {
		slog.Error("charge undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	if limitErr != nil {
		writeLimitError(w, limitErr.message, limitErr.perk)
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE swipes SET undone_at = now() WHERE id = $1
	`, swipeID); err != nil {
		slog.Error("undo swipe failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit undo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not undo your swipe.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) chargeUndo(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	swipeType string,
	consumedFrom *string,
	originalUsageDate *time.Time,
	usageDate string,
	timezone string,
) (error, *limitError) {
	if _, err := tx.Exec(ctx, `
		INSERT INTO subscriptions (user_id)
		VALUES ($1)
		ON CONFLICT (user_id) DO NOTHING
	`, userID); err != nil {
		return err, nil
	}
	var tier string
	if err := tx.QueryRow(ctx, `
		SELECT tier FROM subscriptions WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&tier); err != nil {
		return err, nil
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO daily_usage (user_id, local_date, timezone)
		VALUES ($1, $2, $3)
		ON CONFLICT (user_id, local_date)
			DO UPDATE SET timezone = EXCLUDED.timezone
	`, userID, usageDate, timezone); err != nil {
		return err, nil
	}
	var undos int
	if err := tx.QueryRow(ctx, `
		SELECT undos FROM daily_usage
		WHERE user_id = $1 AND local_date = $2
		FOR UPDATE
	`, userID, usageDate).Scan(&undos); err != nil {
		return err, nil
	}
	limit := 1
	if tier == "plus" || tier == "premium" {
		limit = 1 << 30
	}
	if undos >= limit {
		var extra int
		if err := tx.QueryRow(ctx, `
			SELECT extra_undos FROM users WHERE id = $1 FOR UPDATE
		`, userID).Scan(&extra); err != nil {
			return err, nil
		}
		if extra > 0 {
			if _, err := tx.Exec(ctx, `
				UPDATE users SET extra_undos = extra_undos - 1 WHERE id = $1
			`, userID); err != nil {
				return err, nil
			}
		} else {
			return nil, &limitError{
				message: "You have used your undo for today.",
				perk:    "undos",
			}
		}
	} else if _, err := tx.Exec(ctx, `
		UPDATE daily_usage SET undos = undos + 1
		WHERE user_id = $1 AND local_date = $2
	`, userID, usageDate); err != nil {
		return err, nil
	}

	if swipeType == "pass" || originalUsageDate == nil {
		return nil, nil
	}
	originalDate := originalUsageDate.Format("2006-01-02")
	if originalDate != usageDate {
		return nil, nil
	}
	if consumedFrom != nil && *consumedFrom == "extra" {
		if _, err := tx.Exec(ctx, `
			UPDATE users
			SET extra_super_likes = extra_super_likes + 1
			WHERE id = $1
		`, userID); err != nil {
			return err, nil
		}
		return nil, nil
	}
	column := "likes"
	if swipeType == "superlike" {
		column = "super_likes"
	}
	if _, err := tx.Exec(ctx, `
		UPDATE daily_usage
		SET `+column+` = GREATEST(`+column+` - 1, 0)
		WHERE user_id = $1 AND local_date = $2
	`, userID, originalDate); err != nil {
		return err, nil
	}
	return nil, nil
}
