package httpapi

import (
	"context"
	"errors"
	"net/http"
	"sync"
	"time"
)

var errAccountDeleted = errors.New("account is deleted")

type accountChange struct {
	at      int64 // Unix seconds, like a token's iat
	deleted bool
	email   string
}

// An access token stays valid after its account is deleted or gets a new email: used as is, it would create the
// account again or put the old address back. Tokens issued after the change are trusted as usual.
// shortcut: in memory, so a restart forgets it until the old tokens expire; store it in Postgres if that matters.
type accountChanges struct {
	mu   sync.Mutex
	byID map[string]accountChange
}

var changedAccounts = accountChanges{byID: map[string]accountChange{}}

func (c *accountChanges) record(userID string, change accountChange) {
	c.mu.Lock()
	defer c.mu.Unlock()
	change.at = time.Now().Unix()
	c.byID[userID] = change
}

func (c *accountChanges) forget(userID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.byID, userID)
}

// The email to use for a token issued at issuedAt.
func (c *accountChanges) emailFor(userID, tokenEmail string, issuedAt int64) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	change, ok := c.byID[userID]
	if !ok || issuedAt > change.at {
		return tokenEmail, nil
	}
	if change.deleted {
		return "", errAccountDeleted
	}
	return change.email, nil
}

// Under the Flutter app's 60s limit for these calls; a shutdown waits for them too.
const AccountChangeTimeout = 50 * time.Second

// Changing Auth0 and the database can outlast the server's 15s timeouts, and half a change is worse than a slow
// one: it finishes even when the client is gone, and the answer may take as long.
func accountChangeContext(w http.ResponseWriter, r *http.Request) (context.Context, context.CancelFunc) {
	// Not supported by test recorders; the server's own writer always has it.
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(AccountChangeTimeout + 5*time.Second))
	return context.WithTimeout(context.WithoutCancel(r.Context()), AccountChangeTimeout)
}
