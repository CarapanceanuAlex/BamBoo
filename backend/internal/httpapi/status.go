package httpapi

import (
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const maxStatusLength = 60 // users.status_text is varchar(60)

type statusResult struct {
	Status *pandaStatus `json:"status"`
}

type statusInput struct {
	Text *string `json:"text"`
}

// Trims the text; empty means clear. Returns an error message for text that can't be saved.
func cleanStatus(text string) (string, string) {
	clean := strings.TrimSpace(text)
	if utf8.RuneCountInString(clean) > maxStatusLength {
		return "", "Keep your note to 60 characters."
	}
	if strings.ContainsFunc(clean, unicode.IsControl) {
		return "", "Keep your note on one line."
	}
	return clean, ""
}

func (s *Server) getMyStatus(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before status load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your note.")
		return
	}
	var text *string
	var updatedAt *time.Time
	if err := s.db.QueryRow(ctx, `
		SELECT status_text, status_updated_at FROM users WHERE id = $1
	`, userID).Scan(&text, &updatedAt); err != nil {
		slog.Error("load status failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your note.")
		return
	}
	writeJSON(w, http.StatusOK, statusOf(text, updatedAt))
}

func (s *Server) updateMyStatus(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input statusInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if input.Text == nil {
		writeError(w, http.StatusBadRequest, "Send the note text.")
		return
	}
	text, problem := cleanStatus(*input.Text)
	if problem != "" {
		writeError(w, http.StatusBadRequest, problem)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before status save failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your note.")
		return
	}
	var saved *string
	var updatedAt *time.Time
	if err := s.db.QueryRow(ctx, `
		UPDATE users
		SET status_text = NULLIF($2::text, ''),
			status_updated_at = CASE WHEN $2 = '' THEN NULL ELSE now() END,
			updated_at = now()
		WHERE id = $1
		RETURNING status_text, status_updated_at
	`, userID, text).Scan(&saved, &updatedAt); err != nil {
		slog.Error("save status failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save your note.")
		return
	}
	writeJSON(w, http.StatusOK, statusOf(saved, updatedAt))
}

func statusOf(text *string, updatedAt *time.Time) statusResult {
	if text == nil || updatedAt == nil {
		return statusResult{}
	}
	return statusResult{Status: &pandaStatus{Text: *text, UpdatedAt: *updatedAt}}
}
