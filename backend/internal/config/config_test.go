package config

import "testing"

func TestLoadRequiresBackendConfig(t *testing.T) {
	t.Setenv("AUTH0_DOMAIN", "")
	t.Setenv("AUTH0_AUDIENCE", "")
	t.Setenv("DATABASE_URL", "")

	if _, err := Load(); err == nil {
		t.Fatal("Load() accepted missing required configuration")
	}
}

func TestLoadRejectsAuthDomainWithScheme(t *testing.T) {
	t.Setenv("AUTH0_DOMAIN", "https://tenant.example.com")
	t.Setenv("AUTH0_AUDIENCE", "https://api.example.com")
	t.Setenv("DATABASE_URL", "postgres://user:password@localhost/db")
	t.Setenv("PORT", "")

	if _, err := Load(); err == nil {
		t.Fatal("Load() accepted an Auth0 domain with a scheme")
	}
}
