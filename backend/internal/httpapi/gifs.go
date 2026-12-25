package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Klipy GIF API: https://docs.klipy.com/gifs-api/gifs-search-api and .../gifs-trending-api.
const (
	klipyURL     = "https://api.klipy.com/api/v1"
	gifsPerPage  = 24
	maxGifSearch = 100
)

type GifSearch struct {
	url, key string
	client   *http.Client
}

// Nil when no key is set: the app then hides its GIF button.
func NewGifSearch(key string) *GifSearch {
	if key == "" {
		return nil
	}
	// Under the server's 15s write timeout, so a slow search still gets a JSON error.
	return &GifSearch{url: klipyURL, key: key, client: &http.Client{Timeout: 12 * time.Second}}
}

type gifResult struct {
	ID         string  `json:"id"`
	PreviewURL string  `json:"previewUrl"`
	URL        string  `json:"url"`
	Width      float64 `json:"width"`
	Height     float64 `json:"height"`
	Title      string  `json:"title,omitempty"`
}

type klipyVariant struct {
	URL    string  `json:"url"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

func (v klipyVariant) usable() bool {
	return staticKlipyURL.MatchString(v.URL) && v.Width > 0 && v.Height > 0
}

// One Klipy item (`file.<size>.gif`), or false when it has no usable GIF (an ad, for example).
func normalizeGif(raw json.RawMessage) (gifResult, bool) {
	var item struct {
		ID    any    `json:"id"`
		Title string `json:"title"`
		File  map[string]struct {
			Gif klipyVariant `json:"gif"`
		} `json:"file"`
	}
	if json.Unmarshal(raw, &item) != nil {
		return gifResult{}, false
	}
	var id string
	switch value := item.ID.(type) {
	case string:
		id = value
	case float64:
		id = strconv.FormatFloat(value, 'f', -1, 64)
	}
	if id == "" {
		return gifResult{}, false
	}
	first := func(sizes ...string) (klipyVariant, bool) {
		for _, size := range sizes {
			if gif := item.File[size].Gif; gif.usable() {
				return gif, true
			}
		}
		return klipyVariant{}, false
	}
	full, ok := first("sm", "md", "hd", "xs")
	if !ok {
		return gifResult{}, false
	}
	// The picker's grid uses the smallest one.
	preview, ok := first("xs", "sm")
	if !ok {
		preview = full
	}
	return gifResult{
		ID: id, PreviewURL: preview.URL, URL: full.URL,
		Width: full.Width, Height: full.Height, Title: strings.TrimSpace(item.Title),
	}, true
}

// An empty query lists the trending GIFs.
func (g *GifSearch) Search(ctx context.Context, query, userID string) ([]gifResult, error) {
	// Klipy wants a stable id per customer; hashed, so no account id leaves the server.
	customer := sha256.Sum256([]byte(userID))
	params := url.Values{
		"page":           {"1"},
		"per_page":       {strconv.Itoa(gifsPerPage)},
		"content_filter": {"high"},
		"format_filter":  {"gif"},
		"customer_id":    {hex.EncodeToString(customer[:])[:32]},
	}
	list := "trending"
	if query != "" {
		list = "search"
		params.Set("q", query)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet,
		g.url+"/"+url.PathEscape(g.key)+"/gifs/"+list+"?"+params.Encode(), nil)
	if err != nil {
		return nil, errors.New("build Klipy request")
	}
	response, err := g.client.Do(request)
	if err != nil {
		// The error text holds the request URL, and the key is part of it: keep only the cause.
		var urlErr *url.Error
		if errors.As(err, &urlErr) {
			err = urlErr.Err
		}
		return nil, fmt.Errorf("reach Klipy: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Klipy returned %d", response.StatusCode)
	}
	var body struct {
		Data struct {
			Data []json.RawMessage `json:"data"`
		} `json:"data"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("read Klipy response: %w", err)
	}
	gifs := make([]gifResult, 0, len(body.Data.Data))
	for _, raw := range body.Data.Data {
		if gif, ok := normalizeGif(raw); ok {
			gifs = append(gifs, gif)
		}
	}
	return gifs, nil
}

// Without q it only tells whether GIFs are available.
func (s *Server) searchGifs(w http.ResponseWriter, r *http.Request) {
	userID, _, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	params := r.URL.Query()
	if !params.Has("q") {
		writeJSON(w, http.StatusOK, map[string]bool{"enabled": s.gifs != nil})
		return
	}
	if s.gifs == nil {
		writeError(w, http.StatusServiceUnavailable, "GIFs are not configured.")
		return
	}
	query := []rune(strings.TrimSpace(params.Get("q")))
	if len(query) > maxGifSearch {
		query = query[:maxGifSearch]
	}
	gifs, err := s.gifs.Search(r.Context(), string(query), userID)
	if err != nil {
		slog.Error("search GIFs failed", "error", err)
		writeError(w, http.StatusBadGateway, "GIFs failed to load.")
		return
	}
	writeJSON(w, http.StatusOK, map[string][]gifResult{"gifs": gifs})
}
