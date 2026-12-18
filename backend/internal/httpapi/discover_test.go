package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMatchPair(t *testing.T) {
	low, high := matchPair("auth0|z", "auth0|a")
	if low != "auth0|a" || high != "auth0|z" {
		t.Fatalf("matchPair() = %q, %q", low, high)
	}
}

func TestLocalUsageDate(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/api/v1/discover/panda/like", nil)
	request.Header.Set("X-Timezone", "Europe/Paris")
	date, timezone := localUsageDate(request)
	if date == "" {
		t.Fatal("localUsageDate() returned an empty date")
	}
	if timezone != "Europe/Paris" {
		t.Fatalf("timezone = %q, want Europe/Paris", timezone)
	}

	request.Header.Set("X-Timezone", "not/a_timezone")
	_, timezone = localUsageDate(request)
	if timezone != "UTC" {
		t.Fatalf("invalid timezone fell back to %q, want UTC", timezone)
	}
}
