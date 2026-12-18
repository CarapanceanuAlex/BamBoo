package auth

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func managementTestServer(t *testing.T, check func(*http.Request)) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		check(r)
		switch r.URL.Path {
		case "/oauth/token":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"access_token":"test-token"}`))
		case "/api/v2/users/auth0|test":
			w.WriteHeader(http.StatusOK)
		default:
			http.NotFound(w, r)
		}
	}))
}

func TestManagementClientUpdateEmail(t *testing.T) {
	var sawEmail bool
	server := managementTestServer(t, func(r *http.Request) {
		switch r.URL.Path {
		case "/oauth/token":
			if err := r.ParseForm(); err != nil {
				t.Fatal(err)
			}
			if r.Form.Get("client_id") != "client-id" ||
				r.Form.Get("client_secret") != "client-secret" ||
				r.Form.Get("audience") != serverURL(r)+"/api/v2/" {
				t.Fatalf("unexpected token form: %v", r.Form)
			}
		case "/api/v2/users/auth0|test":
			if r.Method != http.MethodPatch {
				t.Fatalf("method = %q, want PATCH", r.Method)
			}
			if r.Header.Get("Authorization") != "Bearer test-token" {
				t.Fatalf("authorization = %q", r.Header.Get("Authorization"))
			}
			var body map[string]any
			if err := jsonDecode(r, &body); err != nil {
				t.Fatal(err)
			}
			sawEmail = body["email"] == "new@example.com" &&
				body["verify_email"] == true
		}
	})
	defer server.Close()

	client := newManagementClient(server.URL, "client-id", "client-secret", server.Client())
	if err := client.UpdateEmail(context.Background(), "auth0|test", "new@example.com"); err != nil {
		t.Fatal(err)
	}
	if !sawEmail {
		t.Fatal("email update was not sent")
	}
}

func TestManagementClientDeleteUser(t *testing.T) {
	server := managementTestServer(t, func(r *http.Request) {
		if r.URL.Path == "/api/v2/users/auth0|test" &&
			r.Method != http.MethodDelete {
			t.Fatalf("method = %q, want DELETE", r.Method)
		}
	})
	defer server.Close()

	client := newManagementClient(server.URL, "client-id", "client-secret", server.Client())
	if err := client.DeleteUser(context.Background(), "auth0|test"); err != nil {
		t.Fatal(err)
	}
}

func serverURL(r *http.Request) string {
	return "http://" + r.Host
}

func jsonDecode(r *http.Request, target any) error {
	return json.NewDecoder(r.Body).Decode(target)
}
