package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type PaymentProvider interface {
	Create(context.Context, PaymentCreate) (string, string, error)
	Status(context.Context, string) (PaymentProviderStatus, error)
}

type PaymentCreate struct {
	Amount      string
	Description string
	Metadata    map[string]string
	ReturnURL   string
}

type PaymentProviderStatus struct {
	Status   string
	Metadata map[string]any
}

type MollieClient struct {
	apiKey     string
	profileID  string
	httpClient *http.Client
	baseURL    string
}

func NewMollieClient(apiKey, profileID string) (*MollieClient, error) {
	apiKey = strings.TrimSpace(apiKey)
	profileID = strings.TrimSpace(profileID)
	if apiKey == "" {
		return nil, nil
	}
	if strings.HasPrefix(apiKey, "access_") && !strings.HasPrefix(profileID, "pfl_") {
		return nil, errors.New("MOLLIE_PROFILE_ID must be set for an organization access token")
	}
	return &MollieClient{
		apiKey:     apiKey,
		profileID:  profileID,
		httpClient: &http.Client{Timeout: 10 * time.Second},
		baseURL:    "https://api.mollie.com/v2",
	}, nil
}

func (c *MollieClient) Create(
	ctx context.Context,
	input PaymentCreate,
) (string, string, error) {
	body := map[string]any{
		"amount": map[string]string{
			"currency": "EUR",
			"value":    input.Amount,
		},
		"description": input.Description,
		"metadata":    input.Metadata,
		"redirectUrl": input.ReturnURL,
	}
	if strings.HasPrefix(c.apiKey, "access_") {
		body["profileId"] = c.profileID
		body["testmode"] = true
	}
	var encoded bytes.Buffer
	if err := json.NewEncoder(&encoded).Encode(body); err != nil {
		return "", "", err
	}
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.baseURL+"/payments",
		&encoded,
	)
	if err != nil {
		return "", "", err
	}
	request.Header.Set("Authorization", "Bearer "+c.apiKey)
	request.Header.Set("Content-Type", "application/json")
	response, err := c.httpClient.Do(request)
	if err != nil {
		return "", "", err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return "", "", fmt.Errorf("Mollie create returned %d", response.StatusCode)
	}
	var payment struct {
		ID    string `json:"id"`
		Links struct {
			Checkout struct {
				Href string `json:"href"`
			} `json:"checkout"`
		} `json:"_links"`
	}
	if err := json.NewDecoder(response.Body).Decode(&payment); err != nil {
		return "", "", err
	}
	if payment.ID == "" || payment.Links.Checkout.Href == "" {
		return "", "", errors.New("Mollie create response was incomplete")
	}
	return payment.ID, payment.Links.Checkout.Href, nil
}

func (c *MollieClient) Status(
	ctx context.Context,
	paymentID string,
) (PaymentProviderStatus, error) {
	endpoint := c.baseURL + "/payments/" + url.PathEscape(paymentID)
	if strings.HasPrefix(c.apiKey, "access_") {
		endpoint += "?testmode=true"
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return PaymentProviderStatus{}, err
	}
	request.Header.Set("Authorization", "Bearer "+c.apiKey)
	response, err := c.httpClient.Do(request)
	if err != nil {
		return PaymentProviderStatus{}, err
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusNotFound {
		return PaymentProviderStatus{}, errPaymentNotFound
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return PaymentProviderStatus{}, fmt.Errorf(
			"Mollie status returned %d",
			response.StatusCode,
		)
	}
	var payment struct {
		Status   string         `json:"status"`
		Metadata map[string]any `json:"metadata"`
	}
	if err := json.NewDecoder(response.Body).Decode(&payment); err != nil {
		return PaymentProviderStatus{}, err
	}
	return PaymentProviderStatus{
		Status:   payment.Status,
		Metadata: payment.Metadata,
	}, nil
}

var errPaymentNotFound = errors.New("payment not found")

type paymentInput struct {
	Tier        string `json:"tier"`
	Pack        string `json:"pack"`
	RedirectURL string `json:"redirectUrl"`
}

type paymentStatusResult struct {
	Status string `json:"status"`
	Tier   string `json:"tier,omitempty"`
	Pack   string `json:"pack,omitempty"`
}

var (
	tierAmounts = map[string]string{
		"plus":    "4.99",
		"premium": "14.99",
	}
	packAmounts = map[string]string{
		"small":  "1.99",
		"medium": "4.99",
		"large":  "9.99",
	}
	packCoins = map[string]int{
		"small":  60,
		"medium": 200,
		"large":  500,
	}
)

var molliePaymentID = regexp.MustCompile(`^tr_[A-Za-z0-9]+$`)

func (s *Server) createPayment(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	if s.payments == nil {
		writeError(w, http.StatusServiceUnavailable, "Payments are not configured.")
		return
	}
	var input paymentInput
	if !decodeSettingsJSON(w, r, &input) {
		return
	}
	if (input.Tier == "" && input.Pack == "") ||
		(input.Tier != "" && input.Pack != "") {
		writeError(w, http.StatusBadRequest, "Choose a plan or a pack.")
		return
	}
	var productType, productID, amount, description string
	var ok bool
	if input.Tier != "" {
		amount, ok = tierAmounts[input.Tier]
		if !ok {
			writeError(w, http.StatusBadRequest, "Unknown plan.")
			return
		}
		productType = "subscription"
		productID = input.Tier
		description = "BamBoo " + input.Tier + " — first month (test)"
	} else {
		amount, ok = packAmounts[input.Pack]
		if !ok {
			writeError(w, http.StatusBadRequest, "Unknown pack.")
			return
		}
		productType = "coin_pack"
		productID = input.Pack
		description = fmt.Sprintf("BamBoo %d coins (test)", packCoins[input.Pack])
	}
	if !allowedPaymentReturnURL(input.RedirectURL, s.paymentOrigins) {
		writeError(w, http.StatusBadRequest, "Invalid redirect URL.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before payment failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start the payment.")
		return
	}
	metadata := map[string]string{}
	if productType == "subscription" {
		metadata["tier"] = productID
	} else {
		metadata["pack"] = productID
	}
	paymentID, checkoutURL, err := s.payments.Create(ctx, PaymentCreate{
		Amount:      amount,
		Description: description,
		Metadata:    metadata,
		ReturnURL:   input.RedirectURL,
	})
	if err != nil {
		slog.Error("create Mollie payment failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not start the payment.")
		return
	}
	amountMinor, _ := amountMinor(amount)
	if _, err := s.db.Exec(ctx, `
		INSERT INTO payment_records (
			user_id, provider_payment_id, product_type, product_id,
			amount_minor, currency, status, checkout_url, provider_payload
		)
		VALUES ($1, $2, $3, $4, $5, 'EUR', 'open', $6, '{}'::jsonb)
	`, userID, paymentID, productType, productID, amountMinor, checkoutURL); err != nil {
		slog.Error("save payment record failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not start the payment.")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{
		"paymentId":   paymentID,
		"checkoutUrl": checkoutURL,
	})
}

func amountMinor(value string) (int, error) {
	var whole, fraction int
	if _, err := fmt.Sscanf(value, "%d.%d", &whole, &fraction); err != nil {
		return 0, err
	}
	return whole*100 + fraction, nil
}

func allowedPaymentReturnURL(value string, origins []string) bool {
	parsed, err := url.Parse(value)
	if err != nil {
		return false
	}
	if parsed.Scheme == "bamboo" {
		return true
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return false
	}
	allowed := map[string]struct{}{"http://localhost:8081": {}}
	for _, origin := range origins {
		allowed[strings.TrimRight(origin, "/")] = struct{}{}
	}
	_, ok := allowed[parsed.Scheme+"://"+parsed.Host]
	return ok
}

func (s *Server) getPayment(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	paymentID := strings.TrimSpace(r.PathValue("paymentID"))
	if !molliePaymentID.MatchString(paymentID) {
		writeError(w, http.StatusNotFound, "Unknown payment.")
		return
	}
	if s.payments == nil {
		writeError(w, http.StatusServiceUnavailable, "Payments are not configured.")
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before payment status failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not check the payment.")
		return
	}
	var productType, productID, status string
	err = s.db.QueryRow(ctx, `
		SELECT product_type, product_id, status
		FROM payment_records
		WHERE provider_payment_id = $1 AND user_id = $2
	`, paymentID, userID).Scan(&productType, &productID, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Unknown payment.")
		return
	}
	if err != nil {
		slog.Error("load payment record failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not check the payment.")
		return
	}
	providerStatus, err := s.payments.Status(ctx, paymentID)
	if errors.Is(err, errPaymentNotFound) {
		writeError(w, http.StatusNotFound, "Unknown payment.")
		return
	}
	if err != nil {
		slog.Error("check Mollie payment failed", "error", err)
		writeError(w, http.StatusBadGateway, "Could not check the payment.")
		return
	}
	mapped := mapMollieStatus(providerStatus.Status)
	if err := s.applyPaymentStatus(
		ctx,
		userID,
		paymentID,
		productType,
		productID,
		mapped,
	); err != nil {
		slog.Error("apply payment status failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not check the payment.")
		return
	}
	result := paymentStatusResult{Status: mapped}
	if productType == "subscription" {
		result.Tier = productID
	} else {
		result.Pack = productID
	}
	writeJSON(w, http.StatusOK, result)
}

func mapMollieStatus(status string) string {
	switch status {
	case "paid", "failed", "canceled", "expired":
		return status
	default:
		return "open"
	}
}

// The plan after paying for one, and whether the month is added to the running period. The plan chosen last wins:
// an older checkout paid late never replaces it, but its month still counts.
func planAfterPayment(current, paid string, boughtNewer bool) (tier string, adds bool) {
	if current == paid || (current != "free" && boughtNewer) {
		return current, true
	}
	return paid, false
}

func (s *Server) applyPaymentStatus(
	ctx context.Context,
	userID string,
	paymentID string,
	productType string,
	productID string,
	status string,
) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var currentStatus string
	if err := tx.QueryRow(ctx, `
		SELECT status FROM payment_records
		WHERE provider_payment_id = $1 AND user_id = $2
		FOR UPDATE
	`, paymentID, userID).Scan(&currentStatus); err != nil {
		return err
	}
	if currentStatus == "paid" {
		return tx.Commit(ctx)
	}
	if status != "paid" {
		if _, err := tx.Exec(ctx, `
			UPDATE payment_records
			SET status = $3
			WHERE provider_payment_id = $1 AND user_id = $2
		`, paymentID, userID, status); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE payment_records
		SET status = 'paid', paid_at = now()
		WHERE provider_payment_id = $1 AND user_id = $2
	`, paymentID, userID); err != nil {
		return err
	}
	if productType == "subscription" {
		if _, err := tx.Exec(ctx, `
			INSERT INTO subscriptions (user_id)
			VALUES ($1)
			ON CONFLICT (user_id) DO NOTHING
		`, userID); err != nil {
			return err
		}
		bonus := 50
		if productID == "premium" {
			bonus = 150
		}
		// Locked before the next read, so two plan payments settling at once see each other.
		var currentTier string
		if err := tx.QueryRow(ctx, `
			SELECT tier FROM subscriptions WHERE user_id = $1 FOR UPDATE
		`, userID).Scan(&currentTier); err != nil {
			return err
		}
		var boughtNewer bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1
				FROM payment_records newer
				JOIN payment_records this ON this.user_id = newer.user_id
				WHERE this.provider_payment_id = $2 AND newer.user_id = $1
					AND newer.product_type = 'subscription' AND newer.status = 'paid'
					AND newer.created_at > this.created_at
			)
		`, userID, paymentID).Scan(&boughtNewer); err != nil {
			return err
		}
		tier, adds := planAfterPayment(currentTier, productID, boughtNewer)
		if _, err := tx.Exec(ctx, `
			UPDATE subscriptions
			SET tier = $2, status = 'active', updated_at = now(),
				renews_at = CASE WHEN $3::boolean THEN GREATEST(renews_at, now()) ELSE now() END
					+ interval '1 month'
			WHERE user_id = $1
		`, userID, tier, adds); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE users SET bamboo = bamboo + $2 WHERE id = $1
		`, userID, bonus); err != nil {
			return err
		}
	} else if productType == "coin_pack" {
		coins, ok := packCoins[productID]
		if !ok {
			return errors.New("unknown coin pack")
		}
		if _, err := tx.Exec(ctx, `
			UPDATE users SET coins = coins + $2 WHERE id = $1
		`, userID, coins); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
