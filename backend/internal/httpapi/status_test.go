package httpapi

import (
	"strings"
	"testing"
)

func TestCleanStatus(t *testing.T) {
	cases := []struct {
		in, want string
		ok       bool
	}{
		{"  bamboo time  ", "bamboo time", true},
		{"   ", "", true},
		{strings.Repeat("🐼", 60), strings.Repeat("🐼", 60), true},
		{strings.Repeat("a", 61), "", false},
		{"two\nlines", "", false},
	}
	for _, c := range cases {
		got, problem := cleanStatus(c.in)
		if (problem == "") != c.ok || got != c.want {
			t.Errorf("cleanStatus(%q) = %q, %q", c.in, got, problem)
		}
	}
}
