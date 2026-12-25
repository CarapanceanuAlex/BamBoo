package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	notificationPageSize = 100
	expoPushURL          = "https://exp.host/--/api/v2/push/send"
)

type notificationResult struct {
	ID        string    `json:"id"`
	Kind      string    `json:"kind"`
	CreatedAt time.Time `json:"createdAt"`
	PandaID   *string   `json:"pandaId,omitempty"`
	MatchID   *string   `json:"matchId,omitempty"`
	PostID    *string   `json:"postId,omitempty"`
	Coins     *int      `json:"coins,omitempty"`
	Count     *int      `json:"count,omitempty"`
	Preview   *string   `json:"preview,omitempty"`
}

type pushTokenInput struct {
	Token    string `json:"token"`
	Platform string `json:"platform"`
}

type pushMessage struct {
	To        []string          `json:"to"`
	Title     string            `json:"title"`
	Body      string            `json:"body"`
	Data      map[string]string `json:"data"`
	Sound     string            `json:"sound"`
	ChannelID string            `json:"channelId"`
}

// Whether the user's plan or a playing flute shows who liked them (tiers.ts: whoLikedYou).
const canSeeWhoLikedSQL = `(
	COALESCE((SELECT tier FROM subscriptions WHERE user_id = u.id), 'free') IN ('plus', 'premium')
	OR COALESCE(u.likes_unlocked_until > now(), false)
)`

func validPushToken(token string) bool {
	return len(token) <= 200 &&
		(strings.HasPrefix(token, "ExponentPushToken[") || strings.HasPrefix(token, "ExpoPushToken[")) &&
		strings.HasSuffix(token, "]")
}

func (s *Server) listNotifications(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var after int64
	if raw := r.URL.Query().Get("after"); raw != "" {
		after, err = strconv.ParseInt(raw, 10, 64)
		if err != nil || after < 0 {
			writeError(w, http.StatusBadRequest, "Invalid notification cursor.")
			return
		}
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before notifications failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your notifications.")
		return
	}
	// Without a cursor the app only sets one, so it gets the newest page; with one, the oldest events after it.
	order := "ASC"
	if after == 0 {
		order = "DESC"
	}
	rows, err := s.db.Query(ctx, `
		SELECT n.id, n.kind, n.created_at,
			CASE WHEN n.kind = 'superLike' AND NOT `+canSeeWhoLikedSQL+`
				THEN NULL ELSE n.panda_user_id END,
			n.match_id::text, n.post_id::text, n.coins, n.event_count, n.preview
		FROM app_notifications n
		JOIN users u ON u.id = n.user_id
		WHERE n.user_id = $1 AND n.id > $2
			AND NOT EXISTS (
				SELECT 1 FROM blocks b
				WHERE (b.blocker_user_id = n.user_id AND b.blocked_user_id = n.panda_user_id)
					OR (b.blocker_user_id = n.panda_user_id AND b.blocked_user_id = n.user_id)
			)
		ORDER BY n.id `+order+`
		LIMIT $3
	`, userID, after, notificationPageSize)
	if err != nil {
		slog.Error("load notifications failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your notifications.")
		return
	}
	events, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (notificationResult, error) {
		var n notificationResult
		var id int64
		err := row.Scan(&id, &n.Kind, &n.CreatedAt, &n.PandaID, &n.MatchID, &n.PostID, &n.Coins, &n.Count, &n.Preview)
		n.ID = strconv.FormatInt(id, 10)
		return n, err
	})
	if err != nil {
		slog.Error("read notifications failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your notifications.")
		return
	}
	if order == "DESC" {
		for i, j := 0, len(events)-1; i < j; i, j = i+1, j-1 {
			events[i], events[j] = events[j], events[i]
		}
	}
	writeJSON(w, http.StatusOK, events)
}

func (s *Server) registerPushToken(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input pushTokenInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	input.Token = strings.TrimSpace(input.Token)
	if !validPushToken(input.Token) {
		writeError(w, http.StatusBadRequest, "Invalid push token.")
		return
	}
	if input.Platform != "ios" && input.Platform != "android" {
		writeError(w, http.StatusBadRequest, "Push is only for ios and android.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before push token failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not turn on push notifications.")
		return
	}
	// A device belongs to whoever signed in on it last.
	if _, err := s.db.Exec(ctx, `
		INSERT INTO push_tokens (user_id, token, platform)
		VALUES ($1, $2, $3)
		ON CONFLICT (token) DO UPDATE
			SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, updated_at = now()
	`, userID, input.Token, input.Platform); err != nil {
		slog.Error("save push token failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not turn on push notifications.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Records an event for recipientID inside the caller's transaction. Bots never read their feed.
func addNotification(
	ctx context.Context,
	tx pgx.Tx,
	recipientID, kind, pandaID string,
	matchID *string,
) (bool, error) {
	tag, err := tx.Exec(ctx, `
		INSERT INTO app_notifications (user_id, kind, panda_user_id, match_id)
		SELECT id, $2, $3, $4::uuid FROM users WHERE id = $1 AND NOT is_bot
	`, recipientID, kind, pandaID, matchID)
	return tag.RowsAffected() > 0, err
}

// One event for one person's phones: who it is about, and what the text needs.
type pushEvent struct {
	Recipient string
	Kind      string
	PandaID   string
	MatchID   *string
	Preview   string
	Coins     int
}

// Sends the event to the recipient's phones after the transaction committed. Failures only log: the feed still has it.
func (s *Server) pushNotification(event pushEvent) {
	if s.push == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var enabled, canSeeWho bool
	var name *string
	var tokens []string
	err := s.db.QueryRow(ctx, `
		SELECT
			CASE $2::text WHEN 'match' THEN u.new_matches WHEN 'superLike' THEN u.super_likes
				WHEN 'message' THEN u.messages ELSE u.earnings END,
			`+canSeeWhoLikedSQL+`,
			(SELECT name FROM users WHERE id = $3),
			ARRAY(SELECT token FROM push_tokens WHERE user_id = u.id)
		FROM users u WHERE u.id = $1
	`, event.Recipient, event.Kind, event.PandaID).Scan(&enabled, &canSeeWho, &name, &tokens)
	if err != nil {
		slog.Error("load push recipient failed", "error", err)
		return
	}
	if !enabled || len(tokens) == 0 {
		return
	}
	title, body, url := pushText(event, name, canSeeWho)
	message := pushMessage{
		To: tokens, Title: title, Body: body,
		Data: map[string]string{"url": url}, Sound: "default", ChannelID: "default",
	}
	dead, err := s.push(ctx, message)
	if err != nil {
		slog.Error("send push failed", "error", err)
	}
	if len(dead) > 0 {
		if _, err := s.db.Exec(ctx, "DELETE FROM push_tokens WHERE token = ANY($1)", dead); err != nil {
			slog.Error("delete unregistered push tokens failed", "error", err)
		}
	}
}

// Same texts and urls as expo/src/notifications.ts.
func pushText(event pushEvent, name *string, canSeeWho bool) (string, string, string) {
	panda := "A panda"
	if name != nil && *name != "" {
		panda = *name
	}
	chat := "/chat/"
	if event.MatchID != nil {
		chat += *event.MatchID
	}
	preview := event.Preview
	switch event.Kind {
	case "earnings":
		return fmt.Sprintf("+%d coins! 🪙", event.Coins), panda + " unlocked your post.", "/earnings"
	case "match":
		return "It's a match! 🐼", panda + " likes you too. Say hi before the bamboo runs out!", chat
	case "superLike":
		if canSeeWho {
			return panda + " super-liked you ⭐", "Swipe now, they're waiting!", "/likes"
		}
		return "Someone super-liked you ⭐", "Swipe now, they're waiting!", "/paywall?perk=whoLikedYou"
	}
	if preview == "" {
		preview = "Sent you a message."
	}
	return panda, preview, chat
}

type expoPushResponse struct {
	Data []struct {
		Status  string `json:"status"`
		Details struct {
			Error string `json:"error"`
		} `json:"details"`
	} `json:"data"`
}

// Sends one message to its tokens and returns the tokens Expo says are gone (app uninstalled, push turned off).
func expoPush(client *http.Client) func(context.Context, pushMessage) ([]string, error) {
	return func(ctx context.Context, message pushMessage) ([]string, error) {
		payload, err := json.Marshal(message)
		if err != nil {
			return nil, err
		}
		request, err := http.NewRequestWithContext(ctx, http.MethodPost, expoPushURL, bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		request.Header.Set("Content-Type", "application/json")
		response, err := client.Do(request)
		if err != nil {
			return nil, err
		}
		defer response.Body.Close()
		if response.StatusCode >= 300 {
			return nil, fmt.Errorf("expo push returned %d", response.StatusCode)
		}
		var result expoPushResponse
		if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&result); err != nil {
			return nil, fmt.Errorf("read expo push tickets: %w", err)
		}
		return deadTokens(message.To, result), nil
	}
}

// Tickets come back in the order of the tokens.
func deadTokens(tokens []string, result expoPushResponse) []string {
	var dead []string
	for i, ticket := range result.Data {
		if i < len(tokens) && ticket.Status == "error" && ticket.Details.Error == "DeviceNotRegistered" {
			dead = append(dead, tokens[i])
		}
	}
	return dead
}
