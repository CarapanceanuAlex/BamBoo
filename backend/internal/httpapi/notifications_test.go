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
	if title, _, url := pushText("superLike", &name, nil, "", false); title != "Someone super-liked you ⭐" || url != "/paywall?perk=whoLikedYou" {
		t.Fatalf("hidden super-like = %q %q", title, url)
	}
	if title, _, url := pushText("superLike", &name, nil, "", true); title != "Mei super-liked you ⭐" || url != "/likes" {
		t.Fatalf("visible super-like = %q %q", title, url)
	}
	if _, body, url := pushText("message", &name, &match, "📷 Photo", false); body != "📷 Photo" || url != "/chat/m1" {
		t.Fatalf("message = %q %q", body, url)
	}
	if title, _, url := pushText("match", nil, &match, "", false); title != "It's a match! 🐼" || url != "/chat/m1" {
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
