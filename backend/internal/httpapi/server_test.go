package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"bamboo/backend/internal/auth"
	jwtmiddleware "github.com/auth0/go-jwt-middleware/v3"
	"github.com/auth0/go-jwt-middleware/v3/validator"
)

func testMiddleware(t *testing.T) *jwtmiddleware.JWTMiddleware {
	t.Helper()
	jwtValidator, err := validator.New(
		validator.WithKeyFunc(func(context.Context) (any, error) {
			return nil, errors.New("no test key")
		}),
		validator.WithAlgorithm(validator.RS256),
		validator.WithIssuer("https://tenant.example.com/"),
		validator.WithAudience("https://api.example.com"),
	)
	if err != nil {
		t.Fatal(err)
	}
	middleware, err := auth.NewMiddleware(jwtValidator)
	if err != nil {
		t.Fatal(err)
	}
	return middleware
}

func TestProtectedAccountRoutesRejectMissingToken(t *testing.T) {
	handler := New(nil, testMiddleware(t), nil)
	routes := []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/v1/me"},
		{http.MethodPut, "/api/v1/me/email"},
		{http.MethodGet, "/api/v1/me/preferences"},
		{http.MethodPut, "/api/v1/me/preferences"},
		{http.MethodGet, "/api/v1/me/privacy"},
		{http.MethodPut, "/api/v1/me/privacy"},
		{http.MethodGet, "/api/v1/me/notification-settings"},
		{http.MethodPut, "/api/v1/me/notification-settings"},
		{http.MethodDelete, "/api/v1/me"},
		{http.MethodGet, "/api/v1/discover"},
		{http.MethodPost, "/api/v1/discover/panda/like"},
		{http.MethodPost, "/api/v1/discover/panda/pass"},
		{http.MethodPost, "/api/v1/discover/panda/undo"},
		{http.MethodGet, "/api/v1/blocks"},
		{http.MethodPost, "/api/v1/blocks"},
		{http.MethodDelete, "/api/v1/blocks/panda"},
		{http.MethodPost, "/api/v1/reports"},
		{http.MethodGet, "/api/v1/matches"},
		{http.MethodDelete, "/api/v1/matches/match"},
		{http.MethodGet, "/api/v1/matches/match/messages"},
		{http.MethodPost, "/api/v1/matches/match/messages"},
		{http.MethodPost, "/api/v1/matches/match/messages/photos"},
		{http.MethodPost, "/api/v1/matches/match/read"},
		{http.MethodPost, "/api/v1/matches/match/reply"},
		{http.MethodGet, "/api/v1/me/status"},
		{http.MethodPut, "/api/v1/me/status"},
		{http.MethodGet, "/api/v1/me/subscription"},
		{http.MethodDelete, "/api/v1/me/subscription"},
		{http.MethodPost, "/api/v1/me/boost"},
		{http.MethodPost, "/api/v1/payments"},
		{http.MethodGet, "/api/v1/payments/tr_test"},
		{http.MethodGet, "/api/v1/me/wallet"},
		{http.MethodPost, "/api/v1/me/wallet/daily"},
		{http.MethodPost, "/api/v1/me/wallet/purchases"},
		{http.MethodPost, "/api/v1/me/wallet/exchange"},
		{http.MethodPost, "/api/v1/me/wallet/lantern"},
		{http.MethodPost, "/api/v1/me/wallet/flute"},
	}
	for _, route := range routes {
		request := httptest.NewRequest(route.method, route.path, nil)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s status = %d, want %d",
				route.method, route.path, response.Code, http.StatusUnauthorized)
		}
	}
}

func TestHealthDoesNotRequireDatabaseOrAuth(t *testing.T) {
	handler := New(nil, testMiddleware(t), nil)
	request := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
}

func TestCORSAllowsLocalWebPreflight(t *testing.T) {
	handler := New(nil, testMiddleware(t), []string{"http://localhost:8081"})
	request := httptest.NewRequest(http.MethodOptions, "/api/v1/me", nil)
	request.Header.Set("Origin", "http://localhost:8081")
	request.Header.Set("Access-Control-Request-Method", http.MethodGet)
	request.Header.Set("Access-Control-Request-Headers", "authorization")
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusNoContent)
	}
	if got := response.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:8081" {
		t.Fatalf("allow-origin = %q", got)
	}
}

func TestCORSRejectsUnlistedWebOrigin(t *testing.T) {
	handler := New(nil, testMiddleware(t), []string{"http://localhost:8081"})
	request := httptest.NewRequest(http.MethodOptions, "/api/v1/me", nil)
	request.Header.Set("Origin", "https://untrusted.example")
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusForbidden)
	}
}
