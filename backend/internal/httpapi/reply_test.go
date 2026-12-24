package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"
)

func TestEmojiNamesMatchAssets(t *testing.T) {
	entries, err := os.ReadDir("../../../assets/emojis")
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, entry := range entries {
		if name, ok := strings.CutSuffix(entry.Name(), ".png"); ok {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	if !slices.Equal(names, emojiNames) {
		t.Fatalf("emojiNames = %v, assets have %v", emojiNames, names)
	}
}

func TestCloseEmojiTokens(t *testing.T) {
	cases := map[string]string{
		"hi :Happy":        "hi :happy:",
		":kissy: and :sad": ":kissy: and :sad:",
		"plan:happy hour":  "plan:happy hour",
		"a :nope thing":    "a :nope thing",
	}
	for in, want := range cases {
		if got := closeEmojiTokens(in); got != want {
			t.Errorf("closeEmojiTokens(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestTurnContent(t *testing.T) {
	cases := []struct {
		m    messageResult
		want string
	}{
		{messageResult{Text: "hey"}, "hey"},
		{messageResult{Gift: &giftInput{Kind: "lantern", Count: 2}}, "[they sent you a gift: 2 lanterns]"},
		{messageResult{Gift: &giftInput{Kind: "bamboo", Count: 3}}, "[they sent you a gift: 3 bamboo]"},
		{messageResult{Text: "lol", GIF: &gifInput{Title: "  [dancing]  panda "}}, "[they sent you a GIF: dancing panda] lol"},
		{messageResult{Photos: []chatPhoto{{}, {}}}, "[they sent you 2 photos]"},
	}
	for _, c := range cases {
		if got := turnContent(c.m); got != c.want {
			t.Errorf("turnContent = %q, want %q", got, c.want)
		}
	}
}

func TestToAnswerFindsTheUsersLatestMessage(t *testing.T) {
	message := func(id, sender string) messageResult { return messageResult{ID: id, Sender: sender} }
	ids := func(messages []messageResult) (out string) {
		for _, m := range messages {
			out += m.ID
		}
		return out
	}
	cases := []struct {
		name, order, latest string
		history             []messageResult
		ok                  bool
	}{
		{"plain", "ab", "b", []messageResult{message("a", "bot"), message("b", "me")}, true},
		{"reply to the one before stored after it", "arb", "b",
			[]messageResult{message("a", "me"), message("b", "me"), message("r", "bot")}, true},
		{"only the bot", "ab", "b", []messageResult{message("a", "bot"), message("b", "bot")}, false},
	}
	for _, c := range cases {
		before := ids(c.history)
		history, latest, ok := toAnswer(c.history, "bot")
		if ids(history) != c.order || latest.ID != c.latest || ok != c.ok {
			t.Errorf("%s: %q, %q, %v", c.name, ids(history), latest.ID, ok)
		}
		if ids(c.history) != before {
			t.Errorf("%s: changed its input", c.name)
		}
	}
}

func TestSystemPromptKeepsTheImpostorSecret(t *testing.T) {
	giant := systemPrompt(botPersona{Name: "Mei", Species: "giant", Interests: []string{"board-games"}})
	red := systemPrompt(botPersona{Name: "Momo", Species: "red"})
	if strings.Contains(giant, "red panda") || !strings.Contains(red, "Never admit you are a red panda") {
		t.Fatal("only the red panda gets the impostor secret")
	}
	if !strings.Contains(giant, "Interests: board games") || !strings.Contains(giant, ":happy:") {
		t.Fatalf("prompt misses interests or emoji tokens: %s", giant)
	}
}

func TestChatModelReply(t *testing.T) {
	var got map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer key" {
			t.Errorf("Authorization = %q", r.Header.Get("Authorization"))
		}
		_ = json.NewDecoder(r.Body).Decode(&got)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"  tea time :Happy "}}]}`))
	}))
	defer server.Close()
	reply, err := NewChatModel("key", server.URL, "").Reply(context.Background(), []chatTurn{{Role: "user", Content: "hi"}})
	if err != nil || reply != "tea time :happy:" {
		t.Fatalf("Reply = %q, %v", reply, err)
	}
	if got["model"] != defaultChatModel {
		t.Fatalf("model = %v", got["model"])
	}
	if NewChatModel("", "", "") != nil {
		t.Fatal("no key must mean no chat model")
	}
}
