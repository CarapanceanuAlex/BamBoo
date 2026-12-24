package config

import (
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Auth0Domain                 string
	Auth0Audience               string
	DatabaseURL                 string
	CORSAllowedOrigins          []string
	Port                        string
	StorageAccessKeyID          string
	StorageSecretKey            string
	StorageEndpoint             string
	StorageRegion               string
	PhotoBucket                 string
	Auth0ManagementClientID     string
	Auth0ManagementClientSecret string
	MollieAPIKey                string
	MollieProfileID             string
	PaymentReturnOrigins        []string
	ParalonAPIKey               string
	ParalonAPIURL               string
	ParalonModel                string
	KlipyAPIKey                 string
}

func LoadDotEnv() error {
	if err := godotenv.Load(".env.local"); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("load .env.local: %w", err)
	}
	return nil
}

func Load() (Config, error) {
	cfg := Config{
		Auth0Domain:   strings.TrimSpace(os.Getenv("AUTH0_DOMAIN")),
		Auth0Audience: strings.TrimSpace(os.Getenv("AUTH0_AUDIENCE")),
		DatabaseURL:   strings.TrimSpace(os.Getenv("DATABASE_URL")),
		CORSAllowedOrigins: func() []string {
			raw := strings.TrimSpace(os.Getenv("CORS_ALLOWED_ORIGINS"))
			if raw == "" {
				return []string{"http://localhost:8081"}
			}
			var origins []string
			for _, origin := range strings.Split(raw, ",") {
				if origin = strings.TrimSpace(origin); origin != "" {
					origins = append(origins, origin)
				}
			}
			return origins
		}(),
		Port:               strings.TrimSpace(os.Getenv("PORT")),
		StorageAccessKeyID: strings.TrimSpace(os.Getenv("AWS_ACCESS_KEY_ID")),
		StorageSecretKey:   strings.TrimSpace(os.Getenv("AWS_SECRET_ACCESS_KEY")),
		StorageEndpoint:    strings.TrimSpace(os.Getenv("AWS_ENDPOINT_URL_S3")),
		StorageRegion:      strings.TrimSpace(os.Getenv("AWS_REGION")),
		PhotoBucket:        strings.TrimSpace(os.Getenv("PROFILE_PHOTO_BUCKET")),
		Auth0ManagementClientID: strings.TrimSpace(
			os.Getenv("AUTH0_MANAGEMENT_CLIENT_ID"),
		),
		Auth0ManagementClientSecret: strings.TrimSpace(
			os.Getenv("AUTH0_MANAGEMENT_CLIENT_SECRET"),
		),
		MollieAPIKey:    strings.TrimSpace(os.Getenv("MOLLIE_API_KEY")),
		MollieProfileID: strings.TrimSpace(os.Getenv("MOLLIE_PROFILE_ID")),
		ParalonAPIKey:   strings.TrimSpace(os.Getenv("PARALON_API_KEY")),
		ParalonAPIURL:   strings.TrimSpace(os.Getenv("PARALON_API_URL")),
		ParalonModel:    strings.TrimSpace(os.Getenv("PARALON_MODEL")),
		KlipyAPIKey:     strings.TrimSpace(os.Getenv("KLIPY_API_KEY")),
		PaymentReturnOrigins: func() []string {
			raw := strings.TrimSpace(os.Getenv("PAYMENT_RETURN_ORIGINS"))
			var origins []string
			for _, origin := range strings.Split(raw, ",") {
				if origin = strings.TrimRight(strings.TrimSpace(origin), "/"); origin != "" {
					origins = append(origins, origin)
				}
			}
			return origins
		}(),
	}
	if cfg.Port == "" {
		cfg.Port = "8080"
	}
	if cfg.PhotoBucket == "" {
		cfg.PhotoBucket = "profile-photos"
	}
	for name, value := range map[string]string{
		"AUTH0_DOMAIN":   cfg.Auth0Domain,
		"AUTH0_AUDIENCE": cfg.Auth0Audience,
		"DATABASE_URL":   cfg.DatabaseURL,
	} {
		if value == "" {
			return Config{}, fmt.Errorf("%s is required", name)
		}
	}
	if strings.Contains(cfg.Auth0Domain, "://") || strings.Contains(cfg.Auth0Domain, "/") {
		return Config{}, fmt.Errorf("AUTH0_DOMAIN must be a hostname without a scheme or path")
	}
	return cfg, nil
}
