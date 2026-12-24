package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMollieClientCreate(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/payments" {
			t.Fatalf("request = %s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("Authorization") != "Bearer test-key" {
			t.Fatalf("authorization = %q", r.Header.Get("Authorization"))
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if body["redirectUrl"] != "http://localhost:8081/paywall" {
			t.Fatalf("redirectUrl = %v", body["redirectUrl"])
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"tr_test","_links":{"checkout":{"href":"https://checkout.example"}}}`))
	}))
	defer server.Close()

	client := &MollieClient{
		apiKey:     "test-key",
		httpClient: server.Client(),
		baseURL:    server.URL,
	}
	paymentID, checkoutURL, err := client.Create(context.Background(), PaymentCreate{
		Amount:      "4.99",
		Description: "Test",
		Metadata:    map[string]string{"tier": "plus"},
		ReturnURL:   "http://localhost:8081/paywall",
	})
	if err != nil {
		t.Fatal(err)
	}
	if paymentID != "tr_test" || checkoutURL != "https://checkout.example" {
		t.Fatalf("create = %q, %q", paymentID, checkoutURL)
	}
}

func TestMollieClientStatus(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/payments/tr_test" {
			t.Fatalf("request = %s %s", r.Method, r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"paid","metadata":{"tier":"plus"}}`))
	}))
	defer server.Close()

	client := &MollieClient{
		apiKey:     "test-key",
		httpClient: server.Client(),
		baseURL:    server.URL,
	}
	status, err := client.Status(context.Background(), "tr_test")
	if err != nil {
		t.Fatal(err)
	}
	if status.Status != "paid" || status.Metadata["tier"] != "plus" {
		t.Fatalf("status = %+v", status)
	}
}

func TestAllowedPaymentReturnURL(t *testing.T) {
	if !allowedPaymentReturnURL("bamboo://paywall", nil) {
		t.Fatal("allowedPaymentReturnURL rejected bamboo scheme")
	}
	if !allowedPaymentReturnURL(
		"http://localhost:8081/paywall",
		nil,
	) {
		t.Fatal("allowedPaymentReturnURL rejected localhost")
	}
	if allowedPaymentReturnURL("https://evil.example/paywall", nil) {
		t.Fatal("allowedPaymentReturnURL accepted an unlisted origin")
	}
	if !allowedPaymentReturnURL(
		"https://app.example/paywall",
		[]string{"https://app.example"},
	) {
		t.Fatal("allowedPaymentReturnURL rejected a configured origin")
	}
}

func TestMapMollieStatus(t *testing.T) {
	if got := mapMollieStatus("paid"); got != "paid" {
		t.Fatalf("mapMollieStatus(paid) = %q", got)
	}
	if got := mapMollieStatus("pending"); got != "open" {
		t.Fatalf("mapMollieStatus(pending) = %q", got)
	}
}

func TestPlanAfterPayment(t *testing.T) {
	cases := []struct {
		current, paid string
		boughtNewer   bool
		tier          string
		adds          bool
	}{
		{"free", "plus", false, "plus", false},
		{"plus", "premium", false, "premium", false},
		{"premium", "plus", false, "plus", false},
		{"plus", "plus", false, "plus", true},
		{"premium", "plus", true, "premium", true},
		{"free", "plus", true, "plus", false},
	}
	for _, c := range cases {
		tier, adds := planAfterPayment(c.current, c.paid, c.boughtNewer)
		if tier != c.tier || adds != c.adds {
			t.Errorf("planAfterPayment(%q, %q, %v) = %q, %v", c.current, c.paid, c.boughtNewer, tier, adds)
		}
	}
}
