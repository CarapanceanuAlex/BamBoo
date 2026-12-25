package httpapi

import (
	"context"
	"strings"
	"testing"
)

func TestPostLocked(t *testing.T) {
	plus, premium := "plus", "premium"
	price := 15
	cases := []struct {
		name   string
		own    bool
		tier   *string
		price  *int
		viewer string
		bought bool
		want   bool
	}{
		{"free post", false, nil, nil, "free", false, false},
		{"own post", true, &premium, &price, "free", false, false},
		{"coin post, not bought", false, nil, &price, "premium", false, true},
		{"coin post, bought", false, nil, &price, "free", true, false},
		{"plan post, plan met", false, &plus, nil, "premium", false, false},
		{"plan post, plan short", false, &premium, nil, "plus", false, true},
		{"plan or coins, plan short", false, &premium, &price, "free", false, true},
	}
	for _, c := range cases {
		if got := postLocked(c.own, c.tier, c.price, c.viewer, c.bought); got != c.want {
			t.Errorf("%s: locked = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestCreatorShare(t *testing.T) {
	if creatorShare(15) != 12 || creatorShare(5) != 4 || creatorShare(100) != 80 {
		t.Fatal("creator share must be 80% rounded down")
	}
}

func TestValidateNewPost(t *testing.T) {
	if _, _, problem := validateNewPost(strings.Repeat("a", 301), "", ""); problem == "" {
		t.Error("long caption accepted")
	}
	for _, price := range []string{"7", "0", "105", "abc"} {
		if _, _, problem := validateNewPost("", price, ""); problem == "" {
			t.Errorf("price %q accepted", price)
		}
	}
	if _, _, problem := validateNewPost("", "", "gold"); problem == "" {
		t.Error("unknown plan accepted")
	}
	price, tier, problem := validateNewPost("hi", "15", "plus")
	if problem != "" || *price != 15 || *tier != "plus" {
		t.Fatalf("valid post refused: %q", problem)
	}
}

func TestValidateComment(t *testing.T) {
	ok := moodCommentInput{Text: "hi", Gift: &giftInput{Kind: "bamboo", Count: 3}, ClientID: "c1"}
	if validateComment(ok) != "" {
		t.Fatal("valid comment refused")
	}
	for name, input := range map[string]moodCommentInput{
		"no client id": {Text: "hi"},
		"empty":        {ClientID: "c1"},
		"too long":     {Text: strings.Repeat("a", 301), ClientID: "c1"},
		"bad gif":      {GIF: &gifInput{URL: "https://evil.example/x.gif", Width: 1, Height: 1}, ClientID: "c1"},
		"zero gift":    {Gift: &giftInput{Kind: "bamboo", Count: 0}, ClientID: "c1"},
		"coins gift":   {Gift: &giftInput{Kind: "coins", Count: 1}, ClientID: "c1"},
	} {
		if validateComment(input) == "" {
			t.Errorf("%s accepted", name)
		}
	}
}

func TestMediaForMarksSeededPhotosUnsplash(t *testing.T) {
	raw := []byte(`{"kind":"photo","photo":{"id":"x","url":"u","thumbUrl":"t","alt":"a","author":"A","authorUrl":"au","unsplashUrl":"uu"}}`)
	media, err := (&Server{}).mediaFor(context.Background(), raw, true)
	if err != nil || media.Photo == nil || media.Photo.Source != "unsplash" || media.Photo.URL != "" {
		t.Fatalf("mediaFor = %+v, %v", media.Photo, err)
	}
}
