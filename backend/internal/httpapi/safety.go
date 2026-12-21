package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

var reportReasons = map[string]struct{}{
	"Impostor (not a giant panda)": {},
	"Fake profile":                 {},
	"Inappropriate photos":         {},
	"Harassment":                   {},
	"Spam or scams":                {},
	"Inappropriate messages":       {},
	"Safety concern":               {},
	"Other":                        {},
}

type blockInput struct {
	PandaID string `json:"pandaId"`
}

type reportInput struct {
	PandaID string  `json:"pandaId"`
	Reason  string  `json:"reason"`
	Details *string `json:"details"`
}

type blockResult struct {
	PandaID   string    `json:"pandaId"`
	BlockedAt time.Time `json:"blockedAt"`
	// So the blocked list can show them (unblock needs a name and a face).
	Panda *pandaResult `json:"panda,omitempty"`
}

func (s *Server) listBlocks(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before block list failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load blocked profiles.")
		return
	}
	rows, err := s.db.Query(ctx, `
		SELECT blocked_user_id, created_at
		FROM blocks
		WHERE blocker_user_id = $1
		ORDER BY created_at DESC
	`, userID)
	if err != nil {
		slog.Error("load blocks failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load blocked profiles.")
		return
	}
	defer rows.Close()
	blocks := make([]blockResult, 0)
	for rows.Next() {
		var block blockResult
		if err := rows.Scan(&block.PandaID, &block.BlockedAt); err != nil {
			slog.Error("scan block failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load blocked profiles.")
			return
		}
		blocks = append(blocks, block)
	}
	if err := rows.Err(); err != nil {
		slog.Error("read blocks failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load blocked profiles.")
		return
	}
	ids := make([]string, len(blocks))
	for i, block := range blocks {
		ids[i] = block.PandaID
	}
	pandas, err := s.loadPandasByID(ctx, userID, ids)
	if err != nil {
		slog.Error("load blocked profiles failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load blocked profiles.")
		return
	}
	for i := range blocks {
		if panda, ok := pandas[blocks[i].PandaID]; ok {
			blocks[i].Panda = &panda
		}
	}
	writeJSON(w, http.StatusOK, blocks)
}

func (s *Server) blockPanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input blockInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	targetID := strings.TrimSpace(input.PandaID)
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "Choose a profile to block.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before block failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not block this profile.")
		return
	}
	if err := s.blockTarget(ctx, userID, targetID); err != nil {
		status := http.StatusInternalServerError
		message := "Could not block this profile."
		if errors.Is(err, errInvalidTarget) {
			status = http.StatusBadRequest
			message = "You cannot block your own profile."
		} else if errors.Is(err, errTargetNotFound) {
			status = http.StatusNotFound
			message = "Profile not found."
		}
		if status == http.StatusInternalServerError {
			slog.Error("block profile failed", "error", err)
		}
		writeError(w, status, message)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

var (
	errInvalidTarget  = errors.New("invalid block target")
	errTargetNotFound = errors.New("block target not found")
)

func (s *Server) blockTarget(ctx context.Context, userID, targetID string) error {
	if userID == targetID {
		return errInvalidTarget
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var lockedID string
	if err := tx.QueryRow(ctx,
		"SELECT id FROM users WHERE id = $1 FOR UPDATE",
		userID,
	).Scan(&lockedID); err != nil {
		return err
	}
	var targetExists bool
	if err := tx.QueryRow(ctx,
		"SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)",
		targetID,
	).Scan(&targetExists); err != nil {
		return err
	}
	if !targetExists {
		return errTargetNotFound
	}
	if err := insertBlock(ctx, tx, userID, targetID); err != nil {
		return err
	}
	if err := deletePairData(ctx, tx, userID, targetID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func insertBlock(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	targetID string,
) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO blocks (blocker_user_id, blocked_user_id)
		VALUES ($1, $2)
		ON CONFLICT (blocker_user_id, blocked_user_id) DO NOTHING
	`, userID, targetID)
	return err
}

func deletePairData(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	targetID string,
) error {
	low, high := matchPair(userID, targetID)
	if _, err := tx.Exec(ctx, `
		DELETE FROM matches
		WHERE user_low_id = $1 AND user_high_id = $2
	`, low, high); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		DELETE FROM swipes
		WHERE (from_user_id = $1 AND to_user_id = $2)
			OR (from_user_id = $2 AND to_user_id = $1)
	`, userID, targetID); err != nil {
		return err
	}
	return nil
}

func (s *Server) unblockPanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	targetID := strings.TrimSpace(r.PathValue("pandaID"))
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "Choose a profile to unblock.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before unblock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unblock this profile.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		DELETE FROM blocks
		WHERE blocker_user_id = $1 AND blocked_user_id = $2
	`, userID, targetID); err != nil {
		slog.Error("unblock profile failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unblock this profile.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) reportPanda(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input reportInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	targetID := strings.TrimSpace(input.PandaID)
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "Choose a profile to report.")
		return
	}
	if _, ok := reportReasons[input.Reason]; !ok {
		writeError(w, http.StatusBadRequest, "Choose a valid report reason.")
		return
	}
	if input.Details != nil && len([]rune(*input.Details)) > 500 {
		writeError(w, http.StatusBadRequest, "Keep report details under 500 characters.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin report transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	defer tx.Rollback(ctx)
	var lockedID string
	if err := tx.QueryRow(ctx,
		"SELECT id FROM users WHERE id = $1 FOR UPDATE",
		userID,
	).Scan(&lockedID); err != nil {
		slog.Error("lock user before report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	if targetID == userID {
		writeError(w, http.StatusBadRequest, "You cannot report your own profile.")
		return
	}
	var targetExists bool
	if err := tx.QueryRow(ctx,
		"SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)",
		targetID,
	).Scan(&targetExists); err != nil {
		slog.Error("check report target failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	if !targetExists {
		writeError(w, http.StatusNotFound, "Profile not found.")
		return
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO reports (reporter_user_id, reported_user_id, reason, details)
		VALUES ($1, $2, $3, $4)
	`, userID, targetID, input.Reason, input.Details); err != nil {
		slog.Error("save report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	if err := insertBlock(ctx, tx, userID, targetID); err != nil {
		slog.Error("block after report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	if err := deletePairData(ctx, tx, userID, targetID); err != nil {
		slog.Error("delete pair data after report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit report failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your report.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
