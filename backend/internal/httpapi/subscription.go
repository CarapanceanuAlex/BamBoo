package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	boostDurationMS = 30 * 60 * 1000
	boostCooldownMS = 7 * 24 * 60 * 60 * 1000
)

type usageResult struct {
	Likes      int       `json:"likes"`
	SuperLikes int       `json:"superLikes"`
	Undos      int       `json:"undos"`
	ResetsAt   time.Time `json:"resetsAt"`
}

type boostResult struct {
	AvailableAt time.Time  `json:"availableAt"`
	ActiveUntil *time.Time `json:"activeUntil"`
}

type subscriptionResult struct {
	Tier     string      `json:"tier"`
	RenewsAt *time.Time  `json:"renewsAt"`
	Usage    usageResult `json:"usage"`
	Boost    boostResult `json:"boost"`
}

func nextLocalMidnight(timezone string) time.Time {
	location, err := time.LoadLocation(timezone)
	if err != nil {
		location = time.UTC
	}
	now := time.Now().In(location)
	return time.Date(
		now.Year(),
		now.Month(),
		now.Day()+1,
		0,
		0,
		0,
		0,
		location,
	)
}

func (s *Server) loadSubscription(
	ctx context.Context,
	userID string,
	timezone string,
) (subscriptionResult, error) {
	usageDate, timezone := localUsageDateFor(timezone)
	if _, err := s.db.Exec(ctx, `
		INSERT INTO subscriptions (user_id)
		VALUES ($1)
		ON CONFLICT (user_id) DO NOTHING
	`, userID); err != nil {
		return subscriptionResult{}, err
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO daily_usage (user_id, local_date, timezone)
		VALUES ($1, $2, $3)
		ON CONFLICT (user_id, local_date)
			DO UPDATE SET timezone = EXCLUDED.timezone
	`, userID, usageDate, timezone); err != nil {
		return subscriptionResult{}, err
	}
	var result subscriptionResult
	var renewsAt *time.Time
	var availableAt time.Time
	var activeUntil *time.Time
	if err := s.db.QueryRow(ctx, `
		SELECT tier, renews_at, boost_available_at, boost_active_until
		FROM subscriptions
		WHERE user_id = $1
	`, userID).Scan(
		&result.Tier,
		&renewsAt,
		&availableAt,
		&activeUntil,
	); err != nil {
		return subscriptionResult{}, err
	}
	result.RenewsAt = renewsAt
	result.Boost = boostResult{
		AvailableAt: availableAt,
		ActiveUntil: activeUntil,
	}
	if err := s.db.QueryRow(ctx, `
		SELECT likes, super_likes, undos
		FROM daily_usage
		WHERE user_id = $1 AND local_date = $2
	`, userID, usageDate).Scan(
		&result.Usage.Likes,
		&result.Usage.SuperLikes,
		&result.Usage.Undos,
	); err != nil {
		return subscriptionResult{}, err
	}
	result.Usage.ResetsAt = nextLocalMidnight(timezone)
	return result, nil
}

func localUsageDateFor(timezone string) (string, string) {
	location, err := time.LoadLocation(timezone)
	if timezone == "" || err != nil {
		location = time.UTC
		timezone = "UTC"
	}
	return time.Now().In(location).Format("2006-01-02"), timezone
}

func (s *Server) getSubscription(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before subscription load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your subscription.")
		return
	}
	_, timezone := localUsageDate(r)
	subscription, err := s.loadSubscription(ctx, userID, timezone)
	if err != nil {
		slog.Error("load subscription failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your subscription.")
		return
	}
	writeJSON(w, http.StatusOK, subscription)
}

// DELETE /me/subscription: back to Free at once (test payments only, so no refund).
func (s *Server) cancelSubscription(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before cancel failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not cancel your plan.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE subscriptions SET tier = 'free', renews_at = NULL, updated_at = now()
		WHERE user_id = $1
	`, userID); err != nil {
		slog.Error("cancel subscription failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not cancel your plan.")
		return
	}
	_, timezone := localUsageDate(r)
	subscription, err := s.loadSubscription(ctx, userID, timezone)
	if err != nil {
		slog.Error("load subscription after cancel failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your plan was cancelled, but could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, subscription)
}

func (s *Server) startBoost(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before boost failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start your boost.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin boost transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start your boost.")
		return
	}
	defer tx.Rollback(ctx)
	var tier string
	var availableAt time.Time
	var activeUntil *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT tier, boost_available_at, boost_active_until
		FROM subscriptions
		WHERE user_id = $1
		FOR UPDATE
	`, userID).Scan(&tier, &availableAt, &activeUntil); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			if _, err := tx.Exec(ctx, `
				INSERT INTO subscriptions (user_id)
				VALUES ($1)
			`, userID); err != nil {
				slog.Error("create subscription before boost failed", "error", err)
				writeError(w, http.StatusInternalServerError, "Could not start your boost.")
				return
			}
			tier = "free"
			availableAt = time.Now()
		} else {
			slog.Error("load subscription before boost failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not start your boost.")
			return
		}
	}
	if tier != "premium" {
		writeJSON(w, http.StatusForbidden, map[string]string{
			"error": "Boost is a Bamboo Premium perk.",
			"code":  "upgrade_required",
			"perk":  "boost",
		})
		return
	}
	now := time.Now()
	if activeUntil != nil && activeUntil.After(now) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{
			"error": "Your boost is already running.",
			"code":  "limit_reached",
			"perk":  "boost",
		})
		return
	}
	if availableAt.After(now) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{
			"error": "Your next boost is not ready yet.",
			"code":  "limit_reached",
			"perk":  "boost",
		})
		return
	}
	newActiveUntil := now.Add(boostDurationMS * time.Millisecond)
	newAvailableAt := now.Add(boostCooldownMS * time.Millisecond)
	if _, err := tx.Exec(ctx, `
		UPDATE subscriptions
		SET boost_active_until = $2, boost_available_at = $3, updated_at = now()
		WHERE user_id = $1
	`, userID, newActiveUntil, newAvailableAt); err != nil {
		slog.Error("start boost failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start your boost.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit boost failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start your boost.")
		return
	}
	_, timezone := localUsageDate(r)
	subscription, err := s.loadSubscription(ctx, userID, timezone)
	if err != nil {
		slog.Error("reload subscription after boost failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your boost started, but could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, subscription)
}
