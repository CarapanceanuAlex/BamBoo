package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	dailyBamboo = 5
)

type walletResult struct {
	Coins              int        `json:"coins"`
	Bamboo             int        `json:"bamboo"`
	Lanterns           int        `json:"lanterns"`
	Flutes             int        `json:"flutes"`
	LikesUnlockedUntil *time.Time `json:"likesUnlockedUntil"`
	ExtraSuperLikes    int        `json:"extraSuperLikes"`
	ExtraUndos         int        `json:"extraUndos"`
	NextDailyClaimAt   *time.Time `json:"nextDailyClaimAt"`
}

type walletItemInput struct {
	ItemID   string `json:"itemId"`
	ClientID string `json:"clientId"`
}

type walletOperationInput struct {
	ClientID string `json:"clientId"`
}

func validClientID(id string) bool {
	return len(id) >= 1 && len(id) <= 100
}

// Records the spend's clientId in tx (after the user row is locked). False: this spend already ran and the
// request is a retry, so the caller charges nothing and returns the current state.
func claimWalletOperation(ctx context.Context, tx pgx.Tx, userID, clientID string) (bool, error) {
	tag, err := tx.Exec(ctx, `
		INSERT INTO wallet_operations (user_id, client_id)
		VALUES ($1, $2)
		ON CONFLICT DO NOTHING
	`, userID, clientID)
	return tag.RowsAffected() == 1, err
}

type shopPurchase struct {
	Cost       int
	Kind       string
	Quantity   int
	ColumnName string
}

var shopPurchases = map[string]shopPurchase{
	"superLike1": {Cost: 15, Kind: "superLikes", Quantity: 1, ColumnName: "extra_super_likes"},
	"superLike3": {Cost: 40, Kind: "superLikes", Quantity: 3, ColumnName: "extra_super_likes"},
	"undo1":      {Cost: 5, Kind: "undos", Quantity: 1, ColumnName: "extra_undos"},
	"undo5":      {Cost: 20, Kind: "undos", Quantity: 5, ColumnName: "extra_undos"},
}

var exchangePurchases = map[string]shopPurchase{
	"bamboo50":  {Cost: 10, Kind: "bamboo", Quantity: 50, ColumnName: "bamboo"},
	"bamboo220": {Cost: 40, Kind: "bamboo", Quantity: 220, ColumnName: "bamboo"},
	"lantern":   {Cost: 30, Kind: "lantern", Quantity: 1, ColumnName: "lanterns"},
	"flute":     {Cost: 60, Kind: "flute", Quantity: 1, ColumnName: "flutes"},
}

func (s *Server) loadWallet(
	ctx context.Context,
	userID string,
	timezone string,
) (walletResult, error) {
	var wallet walletResult
	var dailyClaimAt *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT coins, bamboo, lanterns, flutes, likes_unlocked_until,
			extra_super_likes, extra_undos, daily_claim_at
		FROM users
		WHERE id = $1
	`, userID).Scan(
		&wallet.Coins,
		&wallet.Bamboo,
		&wallet.Lanterns,
		&wallet.Flutes,
		&wallet.LikesUnlockedUntil,
		&wallet.ExtraSuperLikes,
		&wallet.ExtraUndos,
		&dailyClaimAt,
	)
	if err != nil {
		return walletResult{}, err
	}
	location, err := time.LoadLocation(timezone)
	if err != nil {
		location = time.UTC
	}
	now := time.Now().In(location)
	if wallet.LikesUnlockedUntil != nil &&
		!wallet.LikesUnlockedUntil.After(time.Now()) {
		wallet.LikesUnlockedUntil = nil
	}
	if dailyClaimAt != nil &&
		dailyClaimAt.In(location).Format("2006-01-02") ==
			now.Format("2006-01-02") {
		next := time.Date(
			now.Year(),
			now.Month(),
			now.Day()+1,
			0,
			0,
			0,
			0,
			location,
		)
		wallet.NextDailyClaimAt = &next
	}
	return wallet, nil
}

func (s *Server) getWallet(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before wallet load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your wallet.")
		return
	}
	_, timezone := localUsageDate(r)
	wallet, err := s.loadWallet(ctx, userID, timezone)
	if err != nil {
		slog.Error("load wallet failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your wallet.")
		return
	}
	writeJSON(w, http.StatusOK, wallet)
}

func (s *Server) claimDaily(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before daily claim failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not claim your bamboo.")
		return
	}
	_, timezone := localUsageDate(r)
	location, err := time.LoadLocation(timezone)
	if err != nil {
		location = time.UTC
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin daily claim failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not claim your bamboo.")
		return
	}
	defer tx.Rollback(ctx)
	var dailyClaimAt *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT daily_claim_at FROM users WHERE id = $1 FOR UPDATE
	`, userID).Scan(&dailyClaimAt); err != nil {
		slog.Error("load daily claim failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not claim your bamboo.")
		return
	}
	today := time.Now().In(location).Format("2006-01-02")
	if dailyClaimAt != nil &&
		dailyClaimAt.In(location).Format("2006-01-02") == today {
		writeError(w, http.StatusConflict, "You already claimed today. Come back tomorrow.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users
		SET bamboo = bamboo + $2, daily_claim_at = now(), updated_at = now()
		WHERE id = $1
	`, userID, dailyBamboo); err != nil {
		slog.Error("claim daily bamboo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not claim your bamboo.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit daily claim failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not claim your bamboo.")
		return
	}
	wallet, err := s.loadWallet(ctx, userID, timezone)
	if err != nil {
		slog.Error("reload wallet after daily claim failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your bamboo was claimed, but the wallet could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, wallet)
}

func (s *Server) buyShopItem(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input walletItemInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if !validClientID(input.ClientID) {
		writeError(w, http.StatusBadRequest, "Invalid request data.")
		return
	}
	item, ok := shopPurchases[input.ItemID]
	if !ok {
		writeError(w, http.StatusBadRequest, "Unknown item.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before shop purchase failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin shop purchase failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	defer tx.Rollback(ctx)
	var bamboo int
	if err := tx.QueryRow(ctx, `
		SELECT bamboo FROM users WHERE id = $1 FOR UPDATE
	`, userID).Scan(&bamboo); err != nil {
		slog.Error("load bamboo before purchase failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	fresh, err := claimWalletOperation(ctx, tx, userID, input.ClientID)
	if err != nil {
		slog.Error("record wallet purchase failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	if !fresh {
		tx.Rollback(ctx)
		s.writeWallet(w, ctx, userID, r)
		return
	}
	if bamboo < item.Cost {
		writeError(w, http.StatusBadRequest, "Not enough bamboo.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users
		SET bamboo = bamboo - $2, `+item.ColumnName+` = `+item.ColumnName+` + $3,
			updated_at = now()
		WHERE id = $1
	`, userID, item.Cost, item.Quantity); err != nil {
		slog.Error("buy shop item failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit shop purchase failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your purchase.")
		return
	}
	s.writeWallet(w, ctx, userID, r)
}

func (s *Server) exchangeCoins(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input walletItemInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if !validClientID(input.ClientID) {
		writeError(w, http.StatusBadRequest, "Invalid request data.")
		return
	}
	item, ok := exchangePurchases[input.ItemID]
	if !ok {
		writeError(w, http.StatusBadRequest, "Unknown item.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before exchange failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin exchange failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	defer tx.Rollback(ctx)
	var coins int
	if err := tx.QueryRow(ctx, `
		SELECT coins FROM users WHERE id = $1 FOR UPDATE
	`, userID).Scan(&coins); err != nil {
		slog.Error("load coins before exchange failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	fresh, err := claimWalletOperation(ctx, tx, userID, input.ClientID)
	if err != nil {
		slog.Error("record wallet exchange failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	if !fresh {
		tx.Rollback(ctx)
		s.writeWallet(w, ctx, userID, r)
		return
	}
	if coins < item.Cost {
		writeError(w, http.StatusBadRequest, "Not enough coins.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users
		SET coins = coins - $2, `+item.ColumnName+` = `+item.ColumnName+` + $3,
			updated_at = now()
		WHERE id = $1
	`, userID, item.Cost, item.Quantity); err != nil {
		slog.Error("exchange coins failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit exchange failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not complete your exchange.")
		return
	}
	s.writeWallet(w, ctx, userID, r)
}

func (s *Server) lightLantern(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input walletOperationInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if !validClientID(input.ClientID) {
		writeError(w, http.StatusBadRequest, "Invalid request data.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin lantern transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	defer tx.Rollback(ctx)
	var lanterns int
	if err := tx.QueryRow(ctx, `
		SELECT lanterns FROM users WHERE id = $1 FOR UPDATE
	`, userID).Scan(&lanterns); err != nil {
		slog.Error("load lantern count failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	fresh, err := claimWalletOperation(ctx, tx, userID, input.ClientID)
	if err != nil {
		slog.Error("record lantern use failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	if !fresh {
		tx.Rollback(ctx)
		s.writeSubscription(w, ctx, userID, r)
		return
	}
	if lanterns < 1 {
		writeError(w, http.StatusBadRequest, "You have no lanterns.")
		return
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO subscriptions (user_id)
		VALUES ($1)
		ON CONFLICT (user_id) DO NOTHING
	`, userID); err != nil {
		slog.Error("ensure subscription before lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	var activeUntil *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT boost_active_until FROM subscriptions
		WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&activeUntil); err != nil {
		slog.Error("load boost before lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	now := time.Now()
	start := now
	if activeUntil != nil && activeUntil.After(start) {
		start = *activeUntil
	}
	next := start.Add(boostDurationMS * time.Millisecond)
	if _, err := tx.Exec(ctx, `
		UPDATE users SET lanterns = lanterns - 1, updated_at = now()
		WHERE id = $1
	`, userID); err != nil {
		slog.Error("spend lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE subscriptions
		SET boost_active_until = $2, updated_at = now()
		WHERE user_id = $1
	`, userID, next); err != nil {
		slog.Error("extend boost with lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your lantern.")
		return
	}
	s.writeSubscription(w, ctx, userID, r)
}

func (s *Server) writeSubscription(w http.ResponseWriter, ctx context.Context, userID string, r *http.Request) {
	_, timezone := localUsageDate(r)
	subscription, err := s.loadSubscription(ctx, userID, timezone)
	if err != nil {
		slog.Error("reload subscription after lantern failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your lantern was used, but the subscription could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, subscription)
}

func (s *Server) playFlute(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before flute failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your flute.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin flute transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your flute.")
		return
	}
	defer tx.Rollback(ctx)
	var flutes int
	var unlockedUntil *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT flutes, likes_unlocked_until
		FROM users
		WHERE id = $1
		FOR UPDATE
	`, userID).Scan(&flutes, &unlockedUntil); err != nil {
		slog.Error("load flute state failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your flute.")
		return
	}
	if flutes < 1 {
		writeError(w, http.StatusBadRequest, "You have no flutes.")
		return
	}
	if unlockedUntil != nil && unlockedUntil.After(time.Now()) {
		writeError(w, http.StatusConflict, "Your flute is already playing.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users
		SET flutes = flutes - 1,
			likes_unlocked_until = now() + interval '24 hours',
			updated_at = now()
		WHERE id = $1
	`, userID); err != nil {
		slog.Error("use flute failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your flute.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit flute failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not use your flute.")
		return
	}
	s.writeWallet(w, ctx, userID, r)
}

func (s *Server) writeWallet(
	w http.ResponseWriter,
	ctx context.Context,
	userID string,
	r *http.Request,
) {
	_, timezone := localUsageDate(r)
	wallet, err := s.loadWallet(ctx, userID, timezone)
	if err != nil {
		slog.Error("reload wallet failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your wallet changed, but could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusOK, wallet)
}
