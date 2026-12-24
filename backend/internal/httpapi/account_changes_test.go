package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestAccountChangesOnlyAffectOlderTokens(t *testing.T) {
	changes := accountChanges{byID: map[string]accountChange{}}
	now := time.Now().Unix()
	old, renewed := now-60, now+60

	if email, err := changes.emailFor("a", "old@x.nl", old); err != nil || email != "old@x.nl" {
		t.Fatalf("unchanged account = %q, %v", email, err)
	}
	changes.record("a", accountChange{email: "new@x.nl"})
	if email, _ := changes.emailFor("a", "old@x.nl", old); email != "new@x.nl" {
		t.Fatalf("old token after an email change = %q", email)
	}
	if email, _ := changes.emailFor("a", "newer@x.nl", renewed); email != "newer@x.nl" {
		t.Fatalf("renewed token after an email change = %q", email)
	}
	changes.record("a", accountChange{deleted: true})
	if _, err := changes.emailFor("a", "old@x.nl", old); !errors.Is(err, errAccountDeleted) {
		t.Fatalf("old token after deletion = %v", err)
	}
	// A social login keeps its id when the person signs up again.
	if _, err := changes.emailFor("a", "old@x.nl", renewed); err != nil {
		t.Fatalf("new sign-up after deletion = %v", err)
	}
	if _, err := changes.emailFor("b", "b@x.nl", old); err != nil {
		t.Fatalf("other account = %v", err)
	}
}

func TestAccountChangeOutlastsTheServerTimeouts(t *testing.T) {
	const slow = 300 * time.Millisecond
	finished := make(chan error, 1)
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := accountChangeContext(w, r)
		defer cancel()
		time.Sleep(slow)
		finished <- ctx.Err()
		w.WriteHeader(http.StatusNoContent)
	}))
	server.Config.ReadTimeout = slow / 3
	server.Config.WriteTimeout = slow / 3
	server.Start()
	defer server.Close()

	response, err := http.Get(server.URL)
	if err != nil {
		t.Fatalf("slow change got no answer: %v", err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusNoContent {
		t.Fatalf("status = %d", response.StatusCode)
	}
	if err := <-finished; err != nil {
		t.Fatalf("change was cut off: %v", err)
	}

	// The client gives up: the change still runs to the end.
	ctx, cancel := context.WithTimeout(context.Background(), slow/3)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, server.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	if response, err := http.DefaultClient.Do(request); err == nil {
		response.Body.Close()
		t.Fatal("client should have given up")
	}
	if err := <-finished; err != nil {
		t.Fatalf("change was cut off with the client: %v", err)
	}
}
