package httpapi

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	_ "image/jpeg"
	_ "image/png"
)

const maxChatPhotoBytes = 5 << 20

var staticKlipyURL = regexp.MustCompile(`^https://static\.klipy\.com/[^\s]+$`)

type chatPhoto struct {
	URL    string `json:"url"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	// Stored only: the object key, signed into URL on every read. Older rows have just a URL.
	Key string `json:"key,omitempty"`
}

var chatPhotoKeyPattern = regexp.MustCompile(`chat/[0-9a-f]{64}/[0-9a-fA-F-]{36}/[a-f0-9]{32}`)

// The object key inside an uploaded photo's URL, if it is this user's upload to this chat.
func chatPhotoKey(url, userID, matchID string) (string, bool) {
	key := chatPhotoKeyPattern.FindString(url)
	if key == "" || key != chatPhotoStorageKey(userID, matchID, key[len(key)-32:]) {
		return "", false
	}
	return key, true
}

// Signs fresh URLs for a message's stored photos.
func (s *Server) signChatPhotos(ctx context.Context, message *messageResult) error {
	for i := range message.Photos {
		p := &message.Photos[i]
		if p.Key == "" {
			continue
		}
		if s.storage == nil {
			return errors.New("photo storage is not configured")
		}
		signed, err := s.storage.PresignGet(ctx, p.Key)
		if err != nil {
			return err
		}
		p.URL, p.Key = signed, ""
	}
	return nil
}

type giftInput struct {
	Kind  string `json:"kind"`
	Count int    `json:"count"`
}

type gifInput struct {
	URL    string `json:"url"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	Title  string `json:"title,omitempty"`
}

type messageInput struct {
	Text     string      `json:"text"`
	ClientID string      `json:"clientId"`
	Photos   []chatPhoto `json:"photos"`
	Gift     *giftInput  `json:"gift"`
	GIF      *gifInput   `json:"gif"`
}

type messageResult struct {
	ID      string      `json:"id"`
	MatchID string      `json:"matchId"`
	Sender  string      `json:"sender"`
	Text    string      `json:"text"`
	Photos  []chatPhoto `json:"photos,omitempty"`
	Gift    *giftInput  `json:"gift,omitempty"`
	GIF     *gifInput   `json:"gif,omitempty"`
	SentAt  time.Time   `json:"sentAt"`
	Read    bool        `json:"read"`
}

type matchAccess struct {
	ID       string
	LowID    string
	HighID   string
	TargetID string
	Active   bool
}

func (s *Server) listMatches(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before matches load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your matches.")
		return
	}
	rows, err := s.db.Query(ctx, `
		SELECT id, user_low_id, user_high_id, matched_at,
			super_like_by_user_id IS NOT NULL
		FROM matches
		WHERE status = 'active'
			AND (user_low_id = $1 OR user_high_id = $1)
		ORDER BY matched_at DESC
	`, userID)
	if err != nil {
		slog.Error("load matches failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your matches.")
		return
	}
	defer rows.Close()

	matches := make([]matchResult, 0)
	for rows.Next() {
		var match matchResult
		var lowID, highID string
		var superLike bool
		if err := rows.Scan(
			&match.ID,
			&lowID,
			&highID,
			&match.MatchedAt,
			&superLike,
		); err != nil {
			slog.Error("scan match failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load your matches.")
			return
		}
		match.PandaID = highID
		if highID == userID {
			match.PandaID = lowID
		}
		match.SuperLike = superLike
		if err := s.loadMatchPreview(ctx, match.ID, userID, &match); err != nil {
			slog.Error("load match preview failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load your matches.")
			return
		}
		matches = append(matches, match)
	}
	if err := rows.Err(); err != nil {
		slog.Error("read matches failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your matches.")
		return
	}
	ids := make([]string, len(matches))
	for i, match := range matches {
		ids[i] = match.PandaID
	}
	pandas, err := s.loadPandasByID(ctx, userID, ids)
	if err != nil {
		slog.Error("load matched profiles failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your matches.")
		return
	}
	for i := range matches {
		if panda, ok := pandas[matches[i].PandaID]; ok {
			matches[i].Panda = &panda
		}
	}
	writeJSON(w, http.StatusOK, matches)
}

func (s *Server) loadMatchPreview(
	ctx context.Context,
	matchID string,
	userID string,
	match *matchResult,
) error {
	var text string
	var photosJSON []byte
	var giftKind *string
	var giftCount *int
	var gifJSON []byte
	var sentAt time.Time
	err := s.db.QueryRow(ctx, `
		SELECT text, photos, gift_kind, gift_count, gif, sent_at
		FROM messages
		WHERE match_id = $1
		ORDER BY sent_at DESC
		LIMIT 1
	`, matchID).Scan(
		&text,
		&photosJSON,
		&giftKind,
		&giftCount,
		&gifJSON,
		&sentAt,
	)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if err == nil {
		var photos []chatPhoto
		if len(photosJSON) > 0 {
			if err := json.Unmarshal(photosJSON, &photos); err != nil {
				return err
			}
		}
		var gift *giftInput
		if giftKind != nil && giftCount != nil {
			gift = &giftInput{Kind: *giftKind, Count: *giftCount}
		}
		var gif *gifInput
		if len(gifJSON) > 0 {
			gif = &gifInput{}
			if err := json.Unmarshal(gifJSON, gif); err != nil {
				return err
			}
		}
		preview := messagePreview(text, photos, gift, gif)
		match.LastMessage = &preview
		match.LastMessageAt = &sentAt
	}
	if err := s.db.QueryRow(ctx, `
		SELECT count(*)
		FROM messages
		WHERE match_id = $1
			AND sender_user_id <> $2
			AND read_at IS NULL
	`, matchID, userID).Scan(&match.UnreadCount); err != nil {
		return err
	}
	return nil
}

func messagePreview(
	text string,
	photos []chatPhoto,
	gift *giftInput,
	gif *gifInput,
) string {
	if gift != nil {
		name := "Bamboo"
		switch gift.Kind {
		case "lantern":
			name = "Lantern"
		case "flute":
			name = "Flute"
		}
		return "🎁 " + name
	}
	if gif != nil {
		if text != "" {
			return "GIF: " + text
		}
		return "GIF"
	}
	if len(photos) > 0 {
		if text != "" {
			return "📷 " + text
		}
		if len(photos) == 1 {
			return "📷 Photo"
		}
		return fmt.Sprintf("📷 %d photos", len(photos))
	}
	return text
}

func (s *Server) deleteMatch(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	if !uuidPattern.MatchString(matchID) {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before match deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin match deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	defer tx.Rollback(ctx)
	var member bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM matches
			WHERE id = $1 AND status = 'active'
				AND (user_low_id = $2 OR user_high_id = $2)
		)
	`, matchID, userID).Scan(&member); err != nil {
		slog.Error("check match for deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	if !member {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if _, err := tx.Exec(ctx, "DELETE FROM messages WHERE match_id = $1", matchID); err != nil {
		slog.Error("delete match messages failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE matches
		SET status = 'unmatched', closed_at = now()
		WHERE id = $1
	`, matchID); err != nil {
		slog.Error("delete match failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit match deletion failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete this chat.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) matchAccess(ctx context.Context, userID, matchID string) (*matchAccess, error) {
	if !uuidPattern.MatchString(matchID) {
		return nil, pgx.ErrNoRows
	}
	var access matchAccess
	err := s.db.QueryRow(ctx, `
		SELECT id, user_low_id, user_high_id, status = 'active'
		FROM matches
		WHERE id = $1 AND (user_low_id = $2 OR user_high_id = $2)
	`, matchID, userID).Scan(
		&access.ID,
		&access.LowID,
		&access.HighID,
		&access.Active,
	)
	if err != nil {
		return nil, err
	}
	access.TargetID = access.HighID
	if access.HighID == userID {
		access.TargetID = access.LowID
	}
	var blocked bool
	if err := s.db.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM blocks
			WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
				OR (blocker_user_id = $2 AND blocked_user_id = $1)
		)
	`, userID, access.TargetID).Scan(&blocked); err != nil {
		return nil, err
	}
	if blocked {
		return nil, pgx.ErrNoRows
	}
	return &access, nil
}

func (s *Server) listMessages(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before messages load failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load this chat.")
		return
	}
	access, err := s.matchAccess(ctx, userID, matchID)
	if errors.Is(err, pgx.ErrNoRows) || err != nil {
		status := http.StatusInternalServerError
		message := "Could not load this chat."
		if errors.Is(err, pgx.ErrNoRows) {
			status = http.StatusNotFound
			message = "This chat no longer exists."
		}
		if status == http.StatusInternalServerError {
			slog.Error("load match access failed", "error", err)
		}
		writeError(w, status, message)
		return
	}
	if !access.Active {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	query := `
		SELECT id, sender_user_id, text, photos, gift_kind, gift_count, gif, sent_at, read_at
		FROM messages
		WHERE match_id = $1
	`
	args := []any{matchID}
	if since := strings.TrimSpace(r.URL.Query().Get("since")); since != "" {
		parsed, err := time.Parse(time.RFC3339Nano, since)
		if err != nil {
			writeError(w, http.StatusBadRequest, "Use a valid since timestamp.")
			return
		}
		query += " AND sent_at > $2"
		args = append(args, parsed)
	}
	query += " ORDER BY sent_at"
	rows, err := s.db.Query(ctx, query, args...)
	if err != nil {
		slog.Error("load messages failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load this chat.")
		return
	}
	defer rows.Close()
	messages := make([]messageResult, 0)
	for rows.Next() {
		message, err := scanMessage(rows)
		if err != nil {
			slog.Error("scan message failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load this chat.")
			return
		}
		message.MatchID = matchID
		messages = append(messages, message)
	}
	if err := rows.Err(); err != nil {
		slog.Error("read messages failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load this chat.")
		return
	}
	rows.Close()
	for i := range messages {
		if err := s.signChatPhotos(ctx, &messages[i]); err != nil {
			slog.Error("sign chat photos failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load this chat.")
			return
		}
	}
	writeJSON(w, http.StatusOK, messages)
}

func scanMessage(row pgx.Row) (messageResult, error) {
	var message messageResult
	var photosJSON []byte
	var giftKind *string
	var giftCount *int
	var gifJSON []byte
	var readAt *time.Time
	err := row.Scan(
		&message.ID,
		&message.Sender,
		&message.Text,
		&photosJSON,
		&giftKind,
		&giftCount,
		&gifJSON,
		&message.SentAt,
		&readAt,
	)
	if err != nil {
		return messageResult{}, err
	}
	if len(photosJSON) > 0 {
		if err := json.Unmarshal(photosJSON, &message.Photos); err != nil {
			return messageResult{}, err
		}
	}
	if giftKind != nil && giftCount != nil {
		message.Gift = &giftInput{Kind: *giftKind, Count: *giftCount}
	}
	if len(gifJSON) > 0 {
		message.GIF = &gifInput{}
		if err := json.Unmarshal(gifJSON, message.GIF); err != nil {
			return messageResult{}, err
		}
	}
	message.Read = readAt != nil
	return message, nil
}

func validateMessage(input messageInput) string {
	if strings.TrimSpace(input.ClientID) == "" {
		return "A client id is required."
	}
	text := strings.TrimSpace(input.Text)
	if utf8RuneCount(text) > 1000 {
		return "Keep messages under 1000 characters."
	}
	if len(input.Photos) > 4 {
		return "Send at most 4 photos."
	}
	for _, photo := range input.Photos {
		if photo.URL == "" || photo.Width <= 0 || photo.Height <= 0 {
			return "Use valid photo data."
		}
	}
	if input.Gift != nil && input.GIF != nil {
		return "A gift cannot go with a GIF."
	}
	if input.Gift != nil && (text != "" || len(input.Photos) > 0) {
		return "A gift cannot go with text or photos."
	}
	if input.GIF != nil && len(input.Photos) > 0 {
		return "A message cannot have photos and a GIF."
	}
	if input.GIF != nil {
		if !staticKlipyURL.MatchString(input.GIF.URL) ||
			input.GIF.Width <= 0 ||
			input.GIF.Height <= 0 {
			return "That GIF cannot be used."
		}
	}
	if input.Gift != nil {
		if input.Gift.Kind != "bamboo" &&
			input.Gift.Kind != "lantern" &&
			input.Gift.Kind != "flute" {
			return "Choose a valid gift."
		}
		if input.Gift.Count < 1 || input.Gift.Count > 99 {
			return "Choose a gift count from 1 to 99."
		}
	}
	if text == "" && len(input.Photos) == 0 && input.Gift == nil && input.GIF == nil {
		return "Write a message, add a photo, GIF or gift."
	}
	return ""
}

func utf8RuneCount(value string) int {
	count := 0
	for range value {
		count++
	}
	return count
}

func (s *Server) sendMessage(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	var input messageInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if message := validateMessage(input); message != "" {
		writeError(w, http.StatusBadRequest, message)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before message send failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin message transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	defer tx.Rollback(ctx)
	access, err := s.matchAccessTx(ctx, tx, userID, matchID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if err != nil {
		slog.Error("load match access before message failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	if !access.Active {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}

	existing, err := scanMessage(tx.QueryRow(ctx, `
		SELECT id, sender_user_id, text, photos, gift_kind, gift_count, gif, sent_at, read_at
		FROM messages
		WHERE match_id = $1 AND client_id = $2
	`, matchID, input.ClientID))
	if err == nil {
		existing.MatchID = matchID
		if err := tx.Commit(ctx); err != nil {
			slog.Error("commit existing message read failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not send your message.")
			return
		}
		if err := s.signChatPhotos(ctx, &existing); err != nil {
			slog.Error("sign chat photos failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not send your message.")
			return
		}
		writeJSON(w, http.StatusOK, existing)
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("load existing message failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}

	if input.Gift != nil {
		if err := spendGift(ctx, tx, userID, access.TargetID, input.Gift); err != nil {
			var walletErr *walletError
			if errors.As(err, &walletErr) {
				writeError(w, http.StatusBadRequest, walletErr.message)
			} else {
				slog.Error("spend gift failed", "error", err)
				writeError(w, http.StatusInternalServerError, "Could not send your message.")
			}
			return
		}
	}
	stored := make([]chatPhoto, len(input.Photos))
	for i, p := range input.Photos {
		key, ok := chatPhotoKey(p.URL, userID, matchID)
		if !ok {
			writeError(w, http.StatusBadRequest, "Upload photos to this chat first.")
			return
		}
		stored[i] = chatPhoto{Width: p.Width, Height: p.Height, Key: key}
	}
	photosJSON, err := json.Marshal(stored)
	if err != nil {
		slog.Error("encode message photos failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	var gifJSON []byte
	if input.GIF != nil {
		gifJSON, err = json.Marshal(input.GIF)
		if err != nil {
			slog.Error("encode message gif failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not send your message.")
			return
		}
	}
	var giftKind, giftCount any
	if input.Gift != nil {
		giftKind, giftCount = input.Gift.Kind, input.Gift.Count
	}
	var message messageResult
	var gifValue any
	if gifJSON != nil {
		gifValue = json.RawMessage(gifJSON)
	}
	err = tx.QueryRow(ctx, `
		INSERT INTO messages (
			match_id, sender_user_id, client_id, text, photos,
			gift_kind, gift_count, gif
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, sent_at
	`, matchID, userID, input.ClientID, strings.TrimSpace(input.Text),
		json.RawMessage(photosJSON), giftKind, giftCount, gifValue).Scan(
		&message.ID,
		&message.SentAt,
	)
	if err != nil {
		slog.Error("insert message failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit message failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not send your message.")
		return
	}
	message.MatchID = matchID
	message.Sender = userID
	message.Text = strings.TrimSpace(input.Text)
	message.Photos = stored
	message.Gift = input.Gift
	message.GIF = input.GIF
	if err := s.signChatPhotos(ctx, &message); err != nil {
		slog.Error("sign chat photos failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your message was sent, but could not be reloaded.")
		return
	}
	go s.pushNotification(pushEvent{
		Recipient: access.TargetID, Kind: "message", PandaID: userID, MatchID: &matchID,
		Preview: messagePreview(message.Text, message.Photos, message.Gift, message.GIF),
	})
	writeJSON(w, http.StatusCreated, message)
}

func (s *Server) matchAccessTx(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	matchID string,
) (*matchAccess, error) {
	if !uuidPattern.MatchString(matchID) {
		return nil, pgx.ErrNoRows
	}
	var access matchAccess
	err := tx.QueryRow(ctx, `
		SELECT id, user_low_id, user_high_id, status = 'active'
		FROM matches
		WHERE id = $1 AND (user_low_id = $2 OR user_high_id = $2)
		FOR UPDATE
	`, matchID, userID).Scan(
		&access.ID,
		&access.LowID,
		&access.HighID,
		&access.Active,
	)
	if err != nil {
		return nil, err
	}
	access.TargetID = access.HighID
	if access.HighID == userID {
		access.TargetID = access.LowID
	}
	var blocked bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM blocks
			WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
				OR (blocker_user_id = $2 AND blocked_user_id = $1)
		)
	`, userID, access.TargetID).Scan(&blocked); err != nil {
		return nil, err
	}
	if blocked {
		return nil, pgx.ErrNoRows
	}
	return &access, nil
}

type walletError struct {
	message string
}

func (e *walletError) Error() string {
	return e.message
}

// Moves a gift from the sender's wallet to the recipient's.
func spendGift(
	ctx context.Context,
	tx pgx.Tx,
	userID string,
	recipientID string,
	gift *giftInput,
) error {
	column := "bamboo"
	name := "bamboo"
	switch gift.Kind {
	case "lantern":
		column = "lanterns"
		name = "lanterns"
	case "flute":
		column = "flutes"
		name = "flutes"
	}
	// Both wallets change: lock them in id order, so two people gifting each other never deadlock.
	if _, err := tx.Exec(ctx, `
		SELECT id FROM users WHERE id IN ($1, $2) ORDER BY id FOR UPDATE
	`, userID, recipientID); err != nil {
		return err
	}
	var owned int
	if err := tx.QueryRow(ctx, `
		SELECT `+column+` FROM users WHERE id = $1
	`, userID).Scan(&owned); err != nil {
		return err
	}
	if owned < gift.Count {
		if owned == 0 {
			return &walletError{message: "You don't have any " + name + " left."}
		}
		return &walletError{
			message: fmt.Sprintf("You only have %d %s.", owned, name),
		}
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users SET `+column+` = `+column+` - $2 WHERE id = $1
	`, userID, gift.Count); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
		UPDATE users SET `+column+` = `+column+` + $2 WHERE id = $1
	`, recipientID, gift.Count)
	return err
}

func (s *Server) markRead(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before read failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not mark this chat read.")
		return
	}
	access, err := s.matchAccess(ctx, userID, matchID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if err != nil {
		slog.Error("load match access before read failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not mark this chat read.")
		return
	}
	if !access.Active {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE messages
		SET read_at = now()
		WHERE match_id = $1
			AND sender_user_id <> $2
			AND read_at IS NULL
	`, matchID, userID); err != nil {
		slog.Error("mark messages read failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not mark this chat read.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) uploadChatPhoto(w http.ResponseWriter, r *http.Request) {
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before chat photo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not upload your photo.")
		return
	}
	access, err := s.matchAccess(ctx, userID, matchID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if err != nil {
		slog.Error("load match access before chat photo failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not upload your photo.")
		return
	}
	if !access.Active {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxChatPhotoBytes+(1<<20))
	if err := r.ParseMultipartForm(maxChatPhotoBytes); err != nil {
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
	data, err := io.ReadAll(io.LimitReader(file, maxChatPhotoBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Could not read the photo.")
		return
	}
	if len(data) > maxChatPhotoBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "Photos must be 5 MB or smaller.")
		return
	}
	contentType := profileImageType(data)
	if contentType == "" {
		writeError(w, http.StatusUnsupportedMediaType, "Use a JPEG, PNG or WebP photo.")
		return
	}
	width, height, err := imageDimensions(data)
	if err != nil || width <= 0 || height <= 0 {
		writeError(w, http.StatusUnsupportedMediaType, "Could not read the photo dimensions.")
		return
	}
	photoID, err := newPhotoID()
	if err != nil {
		slog.Error("generate chat photo id failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not upload your photo.")
		return
	}
	key := chatPhotoStorageKey(userID, matchID, photoID)
	if err := s.storage.Put(ctx, key, contentType, data); err != nil {
		slog.Error("store chat photo failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not store your photo.")
		return
	}
	signedURL, err := s.storage.PresignGet(ctx, key)
	if err != nil {
		if cleanupErr := s.storage.Delete(ctx, key); cleanupErr != nil {
			slog.Error("clean up chat photo failed", "error", cleanupErr)
		}
		slog.Error("sign chat photo failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not prepare your photo.")
		return
	}
	writeJSON(w, http.StatusCreated, chatPhoto{
		URL: signedURL, Width: width, Height: height,
	})
}

func imageDimensions(data []byte) (int, int, error) {
	if len(data) >= 12 && string(data[:4]) == "RIFF" &&
		string(data[8:12]) == "WEBP" {
		return webpDimensions(data)
	}
	config, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return 0, 0, err
	}
	return config.Width, config.Height, nil
}

func webpDimensions(data []byte) (int, int, error) {
	if len(data) < 30 {
		return 0, 0, errors.New("invalid WebP")
	}
	for offset := 12; offset+8 <= len(data); {
		size := int(data[offset+4]) |
			int(data[offset+5])<<8 |
			int(data[offset+6])<<16 |
			int(data[offset+7])<<24
		chunkEnd := offset + 8 + size
		if chunkEnd > len(data) {
			return 0, 0, errors.New("invalid WebP chunk")
		}
		switch string(data[offset : offset+4]) {
		case "VP8X":
			if size >= 10 {
				width := int(data[offset+12]) |
					int(data[offset+13])<<8 |
					int(data[offset+14])<<16
				height := int(data[offset+15]) |
					int(data[offset+16])<<8 |
					int(data[offset+17])<<16
				return width + 1, height + 1, nil
			}
		case "VP8 ":
			if size >= 10 &&
				data[offset+11] == 0x9d &&
				data[offset+12] == 0x01 &&
				data[offset+13] == 0x2a {
				width := int(data[offset+14]) | int(data[offset+15]&0x3f)<<8
				height := int(data[offset+16]) | int(data[offset+17]&0x3f)<<8
				return width, height, nil
			}
		case "VP8L":
			if size >= 5 && data[offset+8] == 0x2f {
				width := int(data[offset+9]) |
					int(data[offset+10]&0x3f)<<8
				height := int(data[offset+10]>>6) |
					int(data[offset+11])<<2 |
					int(data[offset+12]&0xf)<<10
				return width + 1, height + 1, nil
			}
		}
		offset = chunkEnd + size%2
	}
	return 0, 0, errors.New("WebP dimensions not found")
}

func chatPhotoStorageKey(userID, matchID, photoID string) string {
	hash := sha256Sum(userID + "\x00" + matchID)
	return fmt.Sprintf("chat/%x/%s/%s", hash, matchID, photoID)
}

func sha256Sum(value string) []byte {
	sum := sha256.Sum256([]byte(value))
	return sum[:]
}
