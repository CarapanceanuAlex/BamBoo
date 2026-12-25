package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	creatorSharePercent = 80
	maxMoodPhotoBytes   = 5 << 20
	maxCaptionRunes     = 300
	maxCommentRunes     = 300
	moodFeedLimit       = 200
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// Stored in mood_posts.media. A user photo keeps only its object key; the URL is signed on every read.
type storedMedia struct {
	Kind  string          `json:"kind"`
	Photo *storedPhoto    `json:"photo,omitempty"`
	Video json.RawMessage `json:"video,omitempty"`
}

type storedPhoto struct {
	photo
	StorageKey string `json:"storageKey,omitempty"`
}

type mediaResult struct {
	Kind  string          `json:"kind"`
	Photo *photo          `json:"photo,omitempty"`
	Video json.RawMessage `json:"video,omitempty"`
}

type moodPostResult struct {
	ID           string       `json:"id"`
	PandaID      string       `json:"pandaId"`
	Caption      string       `json:"caption"`
	Media        mediaResult  `json:"media"`
	PostedAt     time.Time    `json:"postedAt"`
	LikeCount    int          `json:"likeCount"`
	LikedByMe    bool         `json:"likedByMe"`
	CommentCount int          `json:"commentCount"`
	RequiredTier *string      `json:"requiredTier,omitempty"`
	CoinPrice    *int         `json:"coinPrice,omitempty"`
	Locked       bool         `json:"locked"`
	Panda        *pandaResult `json:"panda,omitempty"`
}

type moodCommentResult struct {
	ID              string       `json:"id"`
	PostID          string       `json:"postId"`
	AuthorID        string       `json:"authorId"`
	Text            string       `json:"text"`
	GIF             *gifInput    `json:"gif,omitempty"`
	Gift            *giftInput   `json:"gift,omitempty"`
	ParentID        *string      `json:"parentId,omitempty"`
	ReplyToAuthorID *string      `json:"replyToAuthorId,omitempty"`
	CreatedAt       time.Time    `json:"createdAt"`
	LikeCount       int          `json:"likeCount"`
	LikedByMe       bool         `json:"likedByMe"`
	Author          *pandaResult `json:"author,omitempty"`
}

type moodCommentInput struct {
	Text     string     `json:"text"`
	GIF      *gifInput  `json:"gif"`
	Gift     *giftInput `json:"gift"`
	ReplyTo  *string    `json:"replyTo"`
	ClientID string     `json:"clientId"`
}

type likedInput struct {
	Liked *bool `json:"liked"`
}

type earningsPost struct {
	PostID    string  `json:"postId"`
	Caption   string  `json:"caption"`
	PhotoURL  *string `json:"photoUrl,omitempty"`
	CoinPrice int     `json:"coinPrice"`
	Unlocks   int     `json:"unlocks"`
	Coins     int     `json:"coins"`
}

type earningsResult struct {
	SharePercent int            `json:"sharePercent"`
	TotalCoins   int64          `json:"totalCoins"`
	Posts        []earningsPost `json:"posts"`
}

var tierRank = map[string]int{"free": 0, "plus": 1, "premium": 2}

// moodPosts.ts isPostLocked: a plan that meets requiredTier, or a coin purchase, opens a paywalled post; the creator always sees it.
func postLocked(own bool, requiredTier *string, coinPrice *int, tier string, bought bool) bool {
	if own || bought || (requiredTier == nil && coinPrice == nil) {
		return false
	}
	return requiredTier == nil || tierRank[tier] < tierRank[*requiredTier]
}

func creatorShare(coins int) int {
	return coins * creatorSharePercent / 100
}

// The caption, price and plan of a new post; "" when they are fine (moodPosts.ts newPostError).
func validateNewPost(caption, coinPrice, requiredTier string) (*int, *string, string) {
	if utf8RuneCount(caption) > maxCaptionRunes {
		return nil, nil, fmt.Sprintf("Captions can be up to %d characters.", maxCaptionRunes)
	}
	var price *int
	if coinPrice != "" {
		value, err := strconv.Atoi(coinPrice)
		if err != nil || value < 5 || value > 100 || value%5 != 0 {
			return nil, nil, "A price is 5 to 100 coins, in steps of 5."
		}
		price = &value
	}
	var tier *string
	if requiredTier != "" {
		if requiredTier != "plus" && requiredTier != "premium" {
			return nil, nil, "That plan cannot unlock a post."
		}
		tier = &requiredTier
	}
	return price, tier, ""
}

func validateComment(input moodCommentInput) string {
	if strings.TrimSpace(input.ClientID) == "" || len(input.ClientID) > 100 {
		return "A client id is required."
	}
	text := strings.TrimSpace(input.Text)
	if input.GIF != nil && (!staticKlipyURL.MatchString(input.GIF.URL) || input.GIF.Width <= 0 || input.GIF.Height <= 0) {
		return "That GIF cannot be used."
	}
	if text == "" && input.GIF == nil && input.Gift == nil {
		return "Write a comment first."
	}
	if utf8RuneCount(text) > maxCommentRunes {
		return fmt.Sprintf("Keep comments under %d characters.", maxCommentRunes)
	}
	if input.Gift != nil {
		if input.Gift.Kind != "bamboo" && input.Gift.Kind != "lantern" && input.Gift.Kind != "flute" {
			return "Choose a valid gift."
		}
		if input.Gift.Count < 1 || input.Gift.Count > 99 {
			return "Choose a gift count from 1 to 99."
		}
	}
	return ""
}

// Neither of the two has blocked the other; $1 is the viewer.
func notBlockedSQL(other string) string {
	return `NOT EXISTS (
		SELECT 1 FROM blocks b
		WHERE (b.blocker_user_id = $1 AND b.blocked_user_id = ` + other + `)
			OR (b.blocker_user_id = ` + other + ` AND b.blocked_user_id = $1)
	)`
}

// A comment the viewer may see: its author is not blocked, and a reply's parent is visible too.
var visibleCommentSQL = notBlockedSQL("c.author_user_id") + ` AND (
	c.parent_id IS NULL OR EXISTS (
		SELECT 1 FROM mood_comments par
		WHERE par.id = c.parent_id AND ` + notBlockedSQL("par.author_user_id") + `
	)
)`

const viewerTierSQL = `COALESCE((SELECT tier FROM subscriptions WHERE user_id = $1), 'free')`

// Posts as the viewer ($1) sees them; extra narrows them (e.g. "AND p.id = $2").
func (s *Server) loadMoodPosts(ctx context.Context, viewerID, extra string, args ...any) ([]moodPostResult, error) {
	rows, err := s.db.Query(ctx, `
		SELECT p.id, p.creator_user_id, p.caption, p.media, p.posted_at, p.required_tier, p.coin_price,
			(SELECT count(*) FROM mood_post_likes l WHERE l.post_id = p.id),
			EXISTS (SELECT 1 FROM mood_post_likes l WHERE l.post_id = p.id AND l.user_id = $1),
			(SELECT count(*) FROM mood_comments c WHERE c.post_id = p.id AND `+visibleCommentSQL+`),
			EXISTS (SELECT 1 FROM mood_post_unlocks un WHERE un.post_id = p.id AND un.viewer_user_id = $1),
			`+viewerTierSQL+`
		FROM mood_posts p
		WHERE `+notBlockedSQL("p.creator_user_id")+` `+extra+`
		ORDER BY p.posted_at DESC
		LIMIT `+strconv.Itoa(moodFeedLimit),
		append([]any{viewerID}, args...)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	posts := make([]moodPostResult, 0)
	var media [][]byte
	for rows.Next() {
		var post moodPostResult
		var raw []byte
		var bought bool
		var tier string
		if err := rows.Scan(&post.ID, &post.PandaID, &post.Caption, &raw, &post.PostedAt,
			&post.RequiredTier, &post.CoinPrice, &post.LikeCount, &post.LikedByMe,
			&post.CommentCount, &bought, &tier); err != nil {
			return nil, err
		}
		own := post.PandaID == viewerID
		post.Locked = postLocked(own, post.RequiredTier, post.CoinPrice, tier, bought)
		if own {
			post.PandaID = "me"
		}
		posts = append(posts, post)
		media = append(media, raw)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	creators := make([]string, 0, len(posts))
	for i := range posts {
		if posts[i].Media, err = s.mediaFor(ctx, media[i], posts[i].Locked); err != nil {
			return nil, err
		}
		if posts[i].PandaID != "me" {
			creators = append(creators, posts[i].PandaID)
		}
	}
	pandas, err := s.loadPandasByID(ctx, viewerID, creators)
	if err != nil {
		return nil, err
	}
	for i := range posts {
		if panda, ok := pandas[posts[i].PandaID]; ok {
			posts[i].Panda = &panda
		}
	}
	return posts, nil
}

// A locked photo goes out without its URLs: clients that cannot see it never get it.
func (s *Server) mediaFor(ctx context.Context, raw []byte, locked bool) (mediaResult, error) {
	var stored storedMedia
	if err := json.Unmarshal(raw, &stored); err != nil {
		return mediaResult{}, err
	}
	result := mediaResult{Kind: stored.Kind, Video: stored.Video}
	if stored.Photo == nil {
		return result, nil
	}
	p := stored.Photo.photo
	// The seeded bot posts store Unsplash photos without a source; the app accepts only "unsplash" or "user".
	if p.Source == "" {
		p.Source = "unsplash"
	}
	switch {
	case locked:
		p.URL, p.ThumbURL = "", ""
	case stored.Photo.StorageKey != "":
		if s.storage == nil {
			return mediaResult{}, errors.New("photo storage is not configured")
		}
		signed, err := s.storage.PresignGet(ctx, stored.Photo.StorageKey)
		if err != nil {
			return mediaResult{}, err
		}
		p.URL, p.ThumbURL = signed, signed
	}
	result.Photo = &p
	return result, nil
}

func (s *Server) loadMoodPost(ctx context.Context, viewerID, postID string) (*moodPostResult, error) {
	if !uuidPattern.MatchString(postID) {
		return nil, nil
	}
	posts, err := s.loadMoodPosts(ctx, viewerID, "AND p.id = $2", postID)
	if err != nil || len(posts) == 0 {
		return nil, err
	}
	return &posts[0], nil
}

// The viewer's user id and the post, or a written error (false).
func (s *Server) moodRequest(w http.ResponseWriter, r *http.Request, action string) (string, *moodPostResult, bool) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return "", nil, false
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before "+action+" failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not "+action+".")
		return "", nil, false
	}
	post, err := s.loadMoodPost(ctx, userID, r.PathValue("postID"))
	if err != nil {
		slog.Error("load post before "+action+" failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not "+action+".")
		return "", nil, false
	}
	if post == nil {
		writeError(w, http.StatusNotFound, "Post not found.")
		return "", nil, false
	}
	return userID, post, true
}

func (s *Server) listMoodPosts(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before feed failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load the feed.")
		return
	}
	posts, err := s.loadMoodPosts(ctx, userID, "")
	if err != nil {
		slog.Error("load feed failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load the feed.")
		return
	}
	writeJSON(w, http.StatusOK, posts)
}

// Multipart: photo (file), caption, coinPrice and requiredTier (optional fields).
func (s *Server) createMoodPost(w http.ResponseWriter, r *http.Request) {
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable, "Photo storage is not configured.")
		return
	}
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMoodPhotoBytes+(1<<20))
	if err := r.ParseMultipartForm(maxMoodPhotoBytes); err != nil {
		writeError(w, http.StatusBadRequest, "Add a photo.")
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	caption := strings.TrimSpace(r.FormValue("caption"))
	price, tier, problem := validateNewPost(caption, r.FormValue("coinPrice"), r.FormValue("requiredTier"))
	if problem != "" {
		writeError(w, http.StatusBadRequest, problem)
		return
	}
	file, _, err := r.FormFile("photo")
	if err != nil {
		writeError(w, http.StatusBadRequest, "Add a photo.")
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxMoodPhotoBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Could not read the photo.")
		return
	}
	if len(data) > maxMoodPhotoBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "Photos must be 5 MB or smaller.")
		return
	}
	contentType := profileImageType(data)
	if contentType == "" {
		writeError(w, http.StatusUnsupportedMediaType, "Use a JPEG, PNG or WebP photo.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before post failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not publish your post.")
		return
	}
	photoID, err := newPhotoID()
	if err != nil {
		slog.Error("generate post photo id failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not publish your post.")
		return
	}
	key := fmt.Sprintf("mood/%x/%s", sha256Sum(userID), photoID)
	if err := s.storage.Put(ctx, key, contentType, data); err != nil {
		slog.Error("store post photo failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not store your photo.")
		return
	}
	alt := caption
	if alt == "" {
		alt = "Your BamBOOning post"
	}
	media, err := json.Marshal(storedMedia{Kind: "photo", Photo: &storedPhoto{
		photo:      photo{ID: photoID, Alt: alt, Source: "user"},
		StorageKey: key,
	}})
	if err == nil {
		var postID string
		err = s.db.QueryRow(ctx, `
			INSERT INTO mood_posts (creator_user_id, caption, media, required_tier, coin_price)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id
		`, userID, caption, media, tier, price).Scan(&postID)
		if err == nil {
			var post *moodPostResult
			if post, err = s.loadMoodPost(ctx, userID, postID); err == nil && post != nil {
				writeJSON(w, http.StatusCreated, post)
				return
			}
		}
	}
	if cleanupErr := s.storage.Delete(ctx, key); cleanupErr != nil {
		slog.Error("clean up post photo failed", "error", cleanupErr)
	}
	slog.Error("save post failed", "error", err)
	writeError(w, http.StatusInternalServerError, "Could not publish your post.")
}

func (s *Server) deleteMoodPost(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	postID := r.PathValue("postID")
	if !uuidPattern.MatchString(postID) {
		writeError(w, http.StatusNotFound, "Post not found.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before post delete failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete your post.")
		return
	}
	var creatorID string
	var key *string
	err = s.db.QueryRow(ctx, `
		SELECT creator_user_id, media->'photo'->>'storageKey' FROM mood_posts WHERE id = $1
	`, postID).Scan(&creatorID, &key)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Post not found.")
		return
	}
	if err != nil {
		slog.Error("load post before delete failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete your post.")
		return
	}
	if creatorID != userID {
		writeError(w, http.StatusForbidden, "You can only delete your own posts.")
		return
	}
	// Comments, likes and unlocks go with it (ON DELETE CASCADE); creator_earnings keeps the lifetime total.
	if _, err := s.db.Exec(ctx, "DELETE FROM mood_posts WHERE id = $1", postID); err != nil {
		slog.Error("delete post failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not delete your post.")
		return
	}
	if key != nil && s.storage != nil {
		if err := s.storage.Delete(ctx, *key); err != nil {
			slog.Error("delete post photo failed", "error", err)
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) likeMoodPost(w http.ResponseWriter, r *http.Request) {
	var input likedInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if input.Liked == nil {
		writeError(w, http.StatusBadRequest, "Send liked.")
		return
	}
	userID, post, ok := s.moodRequest(w, r, "like this post")
	if !ok {
		return
	}
	ctx := r.Context()
	query := "DELETE FROM mood_post_likes WHERE post_id = $1 AND user_id = $2"
	if *input.Liked {
		query = "INSERT INTO mood_post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING"
	}
	if _, err := s.db.Exec(ctx, query, post.ID, userID); err != nil {
		slog.Error("save post like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not like this post.")
		return
	}
	updated, err := s.loadMoodPost(ctx, userID, post.ID)
	if err != nil || updated == nil {
		slog.Error("reload liked post failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not like this post.")
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

// Pays the coin price once: the creator gets their share and an earnings event. Paying twice, or for an open post, is free.
func (s *Server) unlockMoodPost(w http.ResponseWriter, r *http.Request) {
	userID, post, ok := s.moodRequest(w, r, "unlock this post")
	if !ok {
		return
	}
	ctx := r.Context()
	if !post.Locked {
		s.writeWallet(w, ctx, userID, r)
		return
	}
	if post.CoinPrice == nil {
		writeError(w, http.StatusBadRequest, "This post cannot be unlocked with coins.")
		return
	}
	price := *post.CoinPrice
	share := creatorShare(price)
	creatorID := post.PandaID
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin unlock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
		return
	}
	defer tx.Rollback(ctx)
	// Both wallets change: lock them in id order, so two people unlocking each other's posts never deadlock.
	if _, err := tx.Exec(ctx, `
		SELECT id FROM users WHERE id IN ($1, $2) ORDER BY id FOR UPDATE
	`, userID, creatorID); err != nil {
		slog.Error("lock wallets before unlock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
		return
	}
	var coins int
	if err := tx.QueryRow(ctx, "SELECT coins FROM users WHERE id = $1", userID).Scan(&coins); err != nil {
		slog.Error("load coins before unlock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
		return
	}
	tag, err := tx.Exec(ctx, `
		INSERT INTO mood_post_unlocks (post_id, viewer_user_id, coins_spent, creator_coins)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT DO NOTHING
	`, post.ID, userID, price, share)
	if err != nil {
		slog.Error("save unlock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
		return
	}
	if tag.RowsAffected() == 0 {
		tx.Rollback(ctx)
		s.writeWallet(w, ctx, userID, r)
		return
	}
	if coins < price {
		writeError(w, http.StatusBadRequest, "Not enough coins.")
		return
	}
	for _, step := range []struct {
		query string
		args  []any
	}{
		{"UPDATE users SET coins = coins - $2, updated_at = now() WHERE id = $1", []any{userID, price}},
		{"UPDATE users SET coins = coins + $2, updated_at = now() WHERE id = $1", []any{creatorID, share}},
		{`INSERT INTO creator_earnings (user_id, total_coins) VALUES ($1, $2)
			ON CONFLICT (user_id) DO UPDATE
				SET total_coins = creator_earnings.total_coins + EXCLUDED.total_coins, updated_at = now()`,
			[]any{creatorID, share}},
		{`INSERT INTO app_notifications (user_id, kind, panda_user_id, post_id, coins, event_count)
			SELECT id, 'earnings', $2, $3, $4, 1 FROM users WHERE id = $1 AND NOT is_bot`,
			[]any{creatorID, userID, post.ID, share}},
	} {
		if _, err := tx.Exec(ctx, step.query, step.args...); err != nil {
			slog.Error("apply unlock failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		slog.Error("commit unlock failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not unlock this post.")
		return
	}
	go s.pushNotification(pushEvent{Recipient: creatorID, Kind: "earnings", PandaID: userID, Coins: share})
	s.writeWallet(w, ctx, userID, r)
}

// Visible comments of a post, newest first, as the viewer sees them; extra narrows them ("AND c.id = $3").
func (s *Server) loadMoodComments(ctx context.Context, viewerID, postID, extra string, args ...any) ([]moodCommentResult, error) {
	rows, err := s.db.Query(ctx, `
		SELECT c.id, c.author_user_id, c.text, c.gif, c.gift_kind, c.gift_count, c.parent_id::text,
			c.reply_to_author_user_id, c.created_at,
			(SELECT count(*) FROM mood_comment_likes l WHERE l.comment_id = c.id),
			EXISTS (SELECT 1 FROM mood_comment_likes l WHERE l.comment_id = c.id AND l.user_id = $1)
		FROM mood_comments c
		WHERE c.post_id = $2 AND `+visibleCommentSQL+` `+extra+`
		ORDER BY c.created_at DESC
	`, append([]any{viewerID, postID}, args...)...)
	if err != nil {
		return nil, err
	}
	comments, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (moodCommentResult, error) {
		var c moodCommentResult
		var gif []byte
		var giftKind *string
		var giftCount *int
		err := row.Scan(&c.ID, &c.AuthorID, &c.Text, &gif, &giftKind, &giftCount, &c.ParentID,
			&c.ReplyToAuthorID, &c.CreatedAt, &c.LikeCount, &c.LikedByMe)
		if err != nil {
			return c, err
		}
		c.PostID = postID
		if len(gif) > 0 {
			c.GIF = &gifInput{}
			if err := json.Unmarshal(gif, c.GIF); err != nil {
				return c, err
			}
		}
		if giftKind != nil && giftCount != nil {
			c.Gift = &giftInput{Kind: *giftKind, Count: *giftCount}
		}
		return c, nil
	})
	if err != nil {
		return nil, err
	}
	authors := make([]string, 0, len(comments))
	for i := range comments {
		if comments[i].AuthorID == viewerID {
			comments[i].AuthorID = "me"
		} else {
			authors = append(authors, comments[i].AuthorID)
		}
		if comments[i].ReplyToAuthorID != nil && *comments[i].ReplyToAuthorID == viewerID {
			me := "me"
			comments[i].ReplyToAuthorID = &me
		}
	}
	pandas, err := s.loadPandasByID(ctx, viewerID, authors)
	if err != nil {
		return nil, err
	}
	for i := range comments {
		if panda, ok := pandas[comments[i].AuthorID]; ok {
			comments[i].Author = &panda
		}
	}
	return comments, nil
}

func (s *Server) listMoodComments(w http.ResponseWriter, r *http.Request) {
	userID, post, ok := s.moodRequest(w, r, "load the comments")
	if !ok {
		return
	}
	if post.Locked {
		writeError(w, http.StatusForbidden, "Unlock this post to see its comments.")
		return
	}
	comments, err := s.loadMoodComments(r.Context(), userID, post.ID, "")
	if err != nil {
		slog.Error("load comments failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load the comments.")
		return
	}
	writeJSON(w, http.StatusOK, comments)
}

// The same clientId returns the stored comment before anything else is checked, so a lost response never pays twice.
func (s *Server) addMoodComment(w http.ResponseWriter, r *http.Request) {
	var input moodCommentInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	userID, post, ok := s.moodRequest(w, r, "post your comment")
	if !ok {
		return
	}
	ctx := r.Context()
	if existing, err := s.loadMoodComments(ctx, userID, post.ID,
		"AND c.author_user_id = $1 AND c.client_id = $3", input.ClientID); err != nil {
		slog.Error("load comment by client id failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not post your comment.")
		return
	} else if len(existing) > 0 {
		writeJSON(w, http.StatusOK, existing[0])
		return
	}
	if post.Locked {
		writeError(w, http.StatusForbidden, "Unlock this post to comment.")
		return
	}
	if problem := validateComment(input); problem != "" {
		writeError(w, http.StatusBadRequest, problem)
		return
	}
	var parentID, replyToAuthor *string
	if input.ReplyTo != nil {
		var target []moodCommentResult
		var err error
		if uuidPattern.MatchString(*input.ReplyTo) {
			target, err = s.loadMoodComments(ctx, userID, post.ID, "AND c.id = $3", *input.ReplyTo)
		}
		if err != nil {
			slog.Error("load reply target failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not post your comment.")
			return
		}
		if len(target) == 0 {
			writeError(w, http.StatusNotFound, "That comment is gone.")
			return
		}
		// One level deep: a reply to a reply sits under the same top-level comment.
		parentID = target[0].ParentID
		if parentID == nil {
			parentID = &target[0].ID
		}
		if err := s.db.QueryRow(ctx, "SELECT author_user_id FROM mood_comments WHERE id = $1",
			target[0].ID).Scan(&replyToAuthor); err != nil {
			slog.Error("load reply author failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not post your comment.")
			return
		}
	}
	var gif []byte
	if input.GIF != nil {
		gif, _ = json.Marshal(input.GIF)
	}
	var giftKind, giftCount any
	if input.Gift != nil {
		giftKind, giftCount = input.Gift.Kind, input.Gift.Count
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		slog.Error("begin comment failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not post your comment.")
		return
	}
	defer tx.Rollback(ctx)
	if input.Gift != nil {
		// A tip goes to the creator ("me" is my own post: it stays with me).
		creatorID := post.PandaID
		if creatorID == "me" {
			creatorID = userID
		}
		if err := spendGift(ctx, tx, userID, creatorID, input.Gift); err != nil {
			var walletErr *walletError
			if errors.As(err, &walletErr) {
				writeError(w, http.StatusBadRequest, walletErr.message)
			} else {
				slog.Error("spend comment gift failed", "error", err)
				writeError(w, http.StatusInternalServerError, "Could not post your comment.")
			}
			return
		}
	}
	var commentID string
	err = tx.QueryRow(ctx, `
		INSERT INTO mood_comments (post_id, author_user_id, client_id, text, gif, gift_kind, gift_count,
			parent_id, reply_to_author_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (post_id, author_user_id, client_id) DO NOTHING
		RETURNING id
	`, post.ID, userID, input.ClientID, strings.TrimSpace(input.Text), gif, giftKind, giftCount,
		parentID, replyToAuthor).Scan(&commentID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("save comment failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not post your comment.")
		return
	}
	// ErrNoRows: the same clientId was stored meanwhile; rolling back refunds the gift, and the stored one is returned.
	if err == nil {
		if err := tx.Commit(ctx); err != nil {
			slog.Error("commit comment failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not post your comment.")
			return
		}
	} else {
		tx.Rollback(ctx)
	}
	saved, err := s.loadMoodComments(ctx, userID, post.ID,
		"AND c.author_user_id = $1 AND c.client_id = $3", input.ClientID)
	if err != nil || len(saved) == 0 {
		slog.Error("reload comment failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Your comment was posted, but could not be reloaded.")
		return
	}
	writeJSON(w, http.StatusCreated, saved[0])
}

func (s *Server) likeMoodComment(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	var input likedInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if input.Liked == nil {
		writeError(w, http.StatusBadRequest, "Send liked.")
		return
	}
	commentID := r.PathValue("commentID")
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before comment like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not like this comment.")
		return
	}
	var postID string
	if uuidPattern.MatchString(commentID) {
		err = s.db.QueryRow(ctx, `
			SELECT c.post_id FROM mood_comments c
			JOIN mood_posts p ON p.id = c.post_id
			WHERE c.id = $2 AND `+visibleCommentSQL+` AND `+notBlockedSQL("p.creator_user_id"),
			userID, commentID).Scan(&postID)
	} else {
		err = pgx.ErrNoRows
	}
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Comment not found.")
		return
	}
	if err != nil {
		slog.Error("load comment before like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not like this comment.")
		return
	}
	query := "DELETE FROM mood_comment_likes WHERE comment_id = $1 AND user_id = $2"
	if *input.Liked {
		query = "INSERT INTO mood_comment_likes (comment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING"
	}
	if _, err := s.db.Exec(ctx, query, commentID, userID); err != nil {
		slog.Error("save comment like failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not like this comment.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) getMyEarnings(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before earnings failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
		return
	}
	result := earningsResult{SharePercent: creatorSharePercent, Posts: []earningsPost{}}
	if err := s.db.QueryRow(ctx, `
		SELECT COALESCE((SELECT total_coins FROM creator_earnings WHERE user_id = $1), 0)
	`, userID).Scan(&result.TotalCoins); err != nil {
		slog.Error("load earnings total failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
		return
	}
	rows, err := s.db.Query(ctx, `
		SELECT p.id, p.caption, p.media, p.coin_price,
			count(un.viewer_user_id), COALESCE(sum(un.creator_coins), 0)
		FROM mood_posts p
		LEFT JOIN mood_post_unlocks un ON un.post_id = p.id
		WHERE p.creator_user_id = $1 AND p.coin_price IS NOT NULL
		GROUP BY p.id
		ORDER BY p.posted_at DESC
	`, userID)
	if err != nil {
		slog.Error("load earnings posts failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
		return
	}
	var media [][]byte
	for rows.Next() {
		var post earningsPost
		var raw []byte
		if err := rows.Scan(&post.PostID, &post.Caption, &raw, &post.CoinPrice, &post.Unlocks, &post.Coins); err != nil {
			rows.Close()
			slog.Error("scan earnings post failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
			return
		}
		result.Posts = append(result.Posts, post)
		media = append(media, raw)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		slog.Error("read earnings posts failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
		return
	}
	for i := range result.Posts {
		m, err := s.mediaFor(ctx, media[i], false)
		if err != nil {
			slog.Error("sign earnings photo failed", "error", err)
			writeError(w, http.StatusInternalServerError, "Could not load your earnings.")
			return
		}
		if m.Photo != nil {
			result.Posts[i].PhotoURL = &m.Photo.URL
		}
	}
	writeJSON(w, http.StatusOK, result)
}
