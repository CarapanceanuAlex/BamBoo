package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	defaultChatURL   = "https://ai.paraloncloud.com/v1/chat/completions"
	defaultChatModel = "qwen4-35b-a3b"
	maxChatHistory   = 20
)

// The names of assets/emojis/*.png, which the app renders as custom emojis (checked by a test).
var emojiNames = []string{
	"angry", "awkward", "awkward_smile", "bleh", "concerned_sad", "confused", "cry_laugh",
	"crying", "drool", "expressionless", "giga_sad", "happy", "inlove", "kissy",
	"kissy_with_love", "neutral", "pleading", "sad", "scared_surprised", "slight_smile", "surprised",
}

type ChatModel struct {
	url, key, model string
	client          *http.Client
}

// Nil when no key is set: bots then don't reply.
func NewChatModel(key, url, model string) *ChatModel {
	if key == "" {
		return nil
	}
	if url == "" {
		url = defaultChatURL
	}
	if model == "" {
		model = defaultChatModel
	}
	// Under the server's 15s write timeout, so a slow model still gets a JSON error.
	return &ChatModel{url: url, key: key, model: model, client: &http.Client{Timeout: 12 * time.Second}}
}

type chatTurn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func (m *ChatModel) Reply(ctx context.Context, turns []chatTurn) (string, error) {
	body, err := json.Marshal(map[string]any{
		"model":      m.model,
		"messages":   turns,
		"max_tokens": 200,
		// Thinking off keeps replies fast and free of reasoning tokens.
		"chat_template_kwargs": map[string]any{"enable_thinking": false},
	})
	if err != nil {
		return "", err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, m.url, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer "+m.key)
	response, err := m.client.Do(request)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		detail, _ := io.ReadAll(io.LimitReader(response.Body, 300))
		return "", fmt.Errorf("chat model returned %d: %s", response.StatusCode, detail)
	}
	var data struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(response.Body).Decode(&data); err != nil {
		return "", err
	}
	if len(data.Choices) == 0 {
		return "", errors.New("chat model returned no choices")
	}
	reply := closeEmojiTokens(strings.TrimSpace(data.Choices[0].Message.Content))
	if reply == "" {
		return "", errors.New("chat model returned an empty reply")
	}
	if utf8RuneCount(reply) > 1000 { // messages.text is varchar(1000)
		reply = string([]rune(reply)[:1000])
	}
	return reply, nil
}

type botPersona struct {
	Name, Location, Bio, Trait, Personality, Species string
	Age                                              int
	Interests                                        []string
}

func systemPrompt(p botPersona) string {
	tokens := make([]string, len(emojiNames))
	for i, name := range emojiNames {
		tokens[i] = ":" + name + ":"
	}
	interests := make([]string, len(p.Interests))
	for i, id := range p.Interests {
		// shortcut: interest ids, not the app's labels ("board-games" reads fine), move labels to the DB if they drift.
		interests[i] = strings.NewReplacer("-", " ", "_", " ").Replace(id)
	}
	lines := []string{
		fmt.Sprintf("You are %s, a %d-year-old giant panda from %s on BamBoo, a panda dating app. You are chatting with a match.", p.Name, p.Age, p.Location),
		"Bio: " + p.Bio,
	}
	if p.Trait != "" {
		lines = append(lines, "Trait: "+p.Trait)
	}
	lines = append(lines, "Interests: "+strings.Join(interests, ", "), "How you talk: "+p.Personality)
	// BamBoo is giant-pandas-only; red pandas are impostors and the fun is the bluff.
	if p.Species == "red" {
		lines = append(lines, "Secret: you are actually a red panda posing as a giant panda. Insist you are a giant panda. If anyone doubts it (the tail, the orange fur, the size), bluff with silly excuses, get a little defensive, and change the subject. Never admit you are a red panda. Keep it light, funny and school-appropriate.")
	}
	return strings.Join(append(lines,
		"Stay in character at all times and never say or hint that you are an AI.",
		"Reply like a text message: 1 to 3 short sentences, plain text, no markdown.",
		"You may occasionally use one of these custom emoji tokens, always with a colon on both sides, exactly as listed: "+strings.Join(tokens, " ")+". Pick one that fits the mood. Do not use regular emoji.",
	), "\n")
}

var gifTitleJunk = regexp.MustCompile(`[\[\]\s]+`)

// Plain-text stand-ins for what the model can't see, like gifts.ts and chatPhotos.ts in the app.
// shortcut: photos go up as a count only (the app's PARALON_VISION images are not sent), add image parts if the model takes them.
func turnContent(m messageResult) string {
	text := m.Text
	if len([]rune(text)) > 1000 {
		text = string([]rune(text)[:1000])
	}
	withNote := func(note string) string {
		if strings.TrimSpace(text) == "" {
			return note
		}
		return note + " " + text
	}
	switch {
	case m.Gift != nil:
		name := m.Gift.Kind
		if m.Gift.Count != 1 && name != "bamboo" {
			name += "s"
		}
		return withNote(fmt.Sprintf("[they sent you a gift: %d %s]", m.Gift.Count, name))
	case m.GIF != nil:
		title := strings.TrimSpace(gifTitleJunk.ReplaceAllString(m.GIF.Title, " "))
		if r := []rune(title); len(r) > 100 {
			title = strings.TrimSpace(string(r[:100]))
		}
		if title != "" {
			return withNote("[they sent you a GIF: " + title + "]")
		}
		return withNote("[they sent you a GIF]")
	case len(m.Photos) == 1:
		return withNote("[they sent you a photo]")
	case len(m.Photos) > 1:
		return withNote(fmt.Sprintf("[they sent you %d photos]", len(m.Photos)))
	}
	return text
}

var emojiToken = regexp.MustCompile(`(?i)(^|\s):([a-z0-9_]+)\b:?`)

// The model sometimes drops the closing colon (":kissy") or capitalises (":Happy:"); fix both for known names only.
func closeEmojiTokens(text string) string {
	return emojiToken.ReplaceAllStringFunc(text, func(whole string) string {
		parts := emojiToken.FindStringSubmatch(whole)
		name := strings.ToLower(parts[2])
		for _, known := range emojiNames {
			if known == name {
				return parts[1] + ":" + name + ":"
			}
		}
		return whole
	})
}

type rowQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func messageByClientID(ctx context.Context, db rowQuerier, matchID, clientID string) (messageResult, error) {
	return scanMessage(db.QueryRow(ctx, `
		SELECT id, sender_user_id, text, photos, gift_kind, gift_count, gif, sent_at, read_at
		FROM messages WHERE match_id = $1 AND client_id = $2
	`, matchID, clientID))
}

// The user's latest message, and the history with it at the end: a bot reply to an earlier message can be stored
// just after it. False (with the last message) when the user sent nothing in this history, which is never empty.
func toAnswer(history []messageResult, botID string) ([]messageResult, messageResult, bool) {
	for i := len(history) - 1; i >= 0; i-- {
		if latest := history[i]; latest.Sender != botID {
			return append(slices.Delete(slices.Clone(history), i, i+1), latest), latest, true
		}
	}
	return history, history[len(history)-1], false
}

// POST /matches/{matchID}/reply: the bot in this chat answers the latest message and the reply is stored.
// The reply's client id is "reply:<answered message id>", so a retry or a second tap never stores two.
func (s *Server) replyToMatch(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	if s.chat == nil {
		writeError(w, http.StatusServiceUnavailable, "Chat replies are not configured.")
		return
	}
	matchID := strings.TrimSpace(r.PathValue("matchID"))
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	access, err := s.matchAccess(ctx, userID, matchID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !access.Active) {
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if err != nil {
		slog.Error("load match access before reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	var persona botPersona
	var trait, species *string
	err = s.db.QueryRow(ctx, `
		SELECT name, age, location, bio, trait, personality, species, interests
		FROM users
		WHERE id = $1 AND is_bot AND personality IS NOT NULL
	`, access.TargetID).Scan(&persona.Name, &persona.Age, &persona.Location, &persona.Bio,
		&trait, &persona.Personality, &species, &persona.Interests)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "This panda answers for themselves.")
		return
	}
	if err != nil {
		slog.Error("load bot persona failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	if trait != nil {
		persona.Trait = *trait
	}
	if species != nil {
		persona.Species = *species
	}

	rows, err := s.db.Query(ctx, `
		SELECT id, sender_user_id, text, photos, gift_kind, gift_count, gif, sent_at, read_at
		FROM (
			SELECT * FROM messages WHERE match_id = $1 ORDER BY sent_at DESC, id DESC LIMIT $2
		) recent
		ORDER BY sent_at, id
	`, matchID, maxChatHistory)
	if err != nil {
		slog.Error("load reply history failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	history, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (messageResult, error) {
		return scanMessage(row)
	})
	if err != nil {
		slog.Error("read reply history failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	if len(history) == 0 {
		writeError(w, http.StatusBadRequest, "Say something first.")
		return
	}
	history, latest, ok := toAnswer(history, access.TargetID)
	if !ok {
		// Only the bot has spoken lately: nothing to answer.
		latest.MatchID = matchID
		writeJSON(w, http.StatusOK, latest)
		return
	}
	clientID := "reply:" + latest.ID
	answered, err := messageByClientID(ctx, s.db, matchID, clientID)
	if err == nil {
		// A retry after a dropped response: hand back that reply.
		answered.MatchID = matchID
		writeJSON(w, http.StatusOK, answered)
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("look up earlier reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}

	turns := []chatTurn{{Role: "system", Content: systemPrompt(persona)}}
	for _, m := range history {
		role := "user"
		if m.Sender == access.TargetID {
			role = "assistant"
		}
		turns = append(turns, chatTurn{Role: role, Content: turnContent(m)})
	}
	text, err := s.chat.Reply(ctx, turns)
	if err != nil {
		slog.Error("chat model reply failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not get a reply.")
		return
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin reply transaction failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `
		INSERT INTO messages (match_id, sender_user_id, client_id, text)
		SELECT $1, $2, $3, $4
		WHERE EXISTS (SELECT 1 FROM matches WHERE id = $1 AND status = 'active')
		ON CONFLICT (match_id, client_id) DO NOTHING
	`, matchID, access.TargetID, clientID, text); err != nil {
		slog.Error("insert reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	// A reply means the panda read everything sent before it.
	if _, err := tx.Exec(ctx, `
		UPDATE messages SET read_at = now()
		WHERE match_id = $1 AND sender_user_id = $2 AND read_at IS NULL AND sent_at <= $3
	`, matchID, userID, latest.SentAt); err != nil {
		slog.Error("mark read before reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	reply, err := messageByClientID(ctx, tx, matchID, clientID)
	if errors.Is(err, pgx.ErrNoRows) {
		// Unmatched while the model was answering.
		writeError(w, http.StatusNotFound, "This chat no longer exists.")
		return
	}
	if err != nil {
		slog.Error("load stored reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit reply failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not get a reply.")
		return
	}
	reply.MatchID = matchID
	writeJSON(w, http.StatusCreated, reply)
}
