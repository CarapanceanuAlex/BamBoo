package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type ManagementAPI interface {
	UpdateEmail(context.Context, string, string) error
	DeleteUser(context.Context, string) error
}

type ManagementClient struct {
	baseURL    string
	clientID   string
	secret     string
	httpClient *http.Client
}

func NewManagementClient(domain, clientID, secret string) (*ManagementClient, error) {
	domain = strings.TrimSpace(domain)
	clientID = strings.TrimSpace(clientID)
	secret = strings.TrimSpace(secret)
	if clientID == "" && secret == "" {
		return nil, nil
	}
	if clientID == "" || secret == "" {
		return nil, errors.New("AUTH0_MANAGEMENT_CLIENT_ID and AUTH0_MANAGEMENT_CLIENT_SECRET must both be set")
	}
	if domain == "" {
		return nil, errors.New("AUTH0_DOMAIN is required for Auth0 Management API")
	}
	return newManagementClient(
		"https://"+domain,
		clientID,
		secret,
		&http.Client{Timeout: 10 * time.Second},
	), nil
}

func newManagementClient(
	baseURL string,
	clientID string,
	secret string,
	httpClient *http.Client,
) *ManagementClient {
	return &ManagementClient{
		baseURL:    strings.TrimRight(baseURL, "/"),
		clientID:   clientID,
		secret:     secret,
		httpClient: httpClient,
	}
}

type managementToken struct {
	AccessToken string `json:"access_token"`
}

func (c *ManagementClient) token(ctx context.Context) (string, error) {
	form := url.Values{
		"grant_type":    {"client_credentials"},
		"client_id":     {c.clientID},
		"client_secret": {c.secret},
		"audience":      {c.baseURL + "/api/v2/"},
	}
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.baseURL+"/oauth/token",
		strings.NewReader(form.Encode()),
	)
	if err != nil {
		return "", fmt.Errorf("create Auth0 token request: %w", err)
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	response, err := c.httpClient.Do(request)
	if err != nil {
		return "", fmt.Errorf("request Auth0 management token: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return "", fmt.Errorf("Auth0 management token request returned %d", response.StatusCode)
	}
	var token managementToken
	if err := json.NewDecoder(response.Body).Decode(&token); err != nil {
		return "", fmt.Errorf("decode Auth0 management token: %w", err)
	}
	if token.AccessToken == "" {
		return "", errors.New("Auth0 management token response had no access token")
	}
	return token.AccessToken, nil
}

func (c *ManagementClient) request(
	ctx context.Context,
	method string,
	path string,
	body any,
) error {
	token, err := c.token(ctx)
	if err != nil {
		return err
	}
	var requestBody bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&requestBody).Encode(body); err != nil {
			return fmt.Errorf("encode Auth0 management request: %w", err)
		}
	}
	request, err := http.NewRequestWithContext(
		ctx,
		method,
		c.baseURL+path,
		&requestBody,
	)
	if err != nil {
		return fmt.Errorf("create Auth0 management request: %w", err)
	}
	request.Header.Set("Authorization", "Bearer "+token)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := c.httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("call Auth0 management API: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("Auth0 management API returned %d", response.StatusCode)
	}
	return nil
}

func (c *ManagementClient) UpdateEmail(
	ctx context.Context,
	userID string,
	email string,
) error {
	return c.request(
		ctx,
		http.MethodPatch,
		"/api/v2/users/"+url.PathEscape(userID),
		map[string]any{"email": email, "verify_email": true},
	)
}

func (c *ManagementClient) DeleteUser(ctx context.Context, userID string) error {
	return c.request(
		ctx,
		http.MethodDelete,
		"/api/v2/users/"+url.PathEscape(userID),
		nil,
	)
}
