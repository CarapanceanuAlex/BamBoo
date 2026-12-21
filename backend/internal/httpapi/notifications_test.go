package httpapi

import (
	"encoding/json"
	"testing"
)

func TestValidPushToken(t *testing.T) {
	for token, want := range map[string]bool{
		"ExponentPushToken[abc123]": true,
		"ExpoPushToken[abc123]":     true,
		"ExponentPushToken[abc123":  false,
		"abc123":                    false,
		"":                          false,
	} {
		if got := validPushToken(token); got != want {
			t.Errorf("validPushToken(%q) = %v, want %v", token, got, want)
		}
	}
}

func TestPushTextHidesSuperLikerWithoutPerk(t *testing.T) {
	name, match := "Mei", "m1"
	if title, _, url := pushText(pushEvent{Kind: "superLike"}, &name, false); title != "Someone super-liked you ⭐" || url != "/paywall?perk=whoLikedYou" {
		t.Fatalf("hidden super-like = %q %q", title, url)
	}
	if title, _, url := pushText(pushEvent{Kind: "superLike"}, &name, true); title != "Mei super-liked you ⭐" || url != "/likes" {
		t.Fatalf("visible super-like = %q %q", title, url)
	}
	if _, body, url := pushText(pushEvent{Kind: "message", MatchID: &match, Preview: "📷 Photo"}, &name, false); body != "📷 Photo" || url != "/chat/m1" {
		t.Fatalf("message = %q %q", body, url)
	}
	if title, _, url := pushText(pushEvent{Kind: "match", MatchID: &match}, nil, false); title != "It's a match! 🐼" || url != "/chat/m1" {
		t.Fatalf("match = %q %q", title, url)
	}
}

func TestDeadTokens(t *testing.T) {
	var result expoPushResponse
	if err := json.Unmarshal([]byte(`{"data":[
		{"status":"ok","id":"1"},
		{"status":"error","details":{"error":"DeviceNotRegistered"}},
		{"status":"error","details":{"error":"MessageRateExceeded"}}
	]}`), &result); err != nil {
		t.Fatal(err)
	}
	dead := deadTokens([]string{"a", "b", "c"}, result)
	if len(dead) != 1 || dead[0] != "b" {
		t.Fatalf("dead = %v, want [b]", dead)
	}
}

func TestPushTextEarnings(t *testing.T) {
	name := "Mei"
	title, body, url := pushText(pushEvent{Kind: "earnings", Coins: 12}, &name, false)
	if title != "+12 coins! 🪙" || body != "Mei unlocked your post." || url != "/earnings" {
		t.Fatalf("earnings = %q %q %q", title, body, url)
	}
}
