package httpapi

import (
	"testing"
	"time"
)

func TestNextLocalMidnight(t *testing.T) {
	next := nextLocalMidnight("UTC")
	now := time.Now().UTC()
	if next.Location().String() != "UTC" {
		t.Fatalf("location = %q", next.Location())
	}
	if next.Before(now) || next.Hour() != 0 || next.Minute() != 0 {
		t.Fatalf("next midnight = %v", next)
	}
}

func TestLocalUsageDateFor(t *testing.T) {
	date, timezone := localUsageDateFor("Europe/Paris")
	if date == "" || timezone != "Europe/Paris" {
		t.Fatalf("date/timezone = %q/%q", date, timezone)
	}
	_, timezone = localUsageDateFor("invalid/timezone")
	if timezone != "UTC" {
		t.Fatalf("invalid timezone fallback = %q", timezone)
	}
}
