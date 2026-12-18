package objectstore

import (
	"context"
	"testing"
)

func TestNewWithoutStorageCredentialsDisablesStorage(t *testing.T) {
	store, err := New(context.Background(), Config{})
	if err != nil {
		t.Fatalf("New() error = %v", err)
	}
	if store != nil {
		t.Fatal("New() should return a nil store when storage is unconfigured")
	}
}

func TestNewRejectsPartialStorageCredentials(t *testing.T) {
	_, err := New(context.Background(), Config{AccessKeyID: "access-key"})
	if err == nil {
		t.Fatal("New() should reject partial storage configuration")
	}
}

func TestNewRejectsInvalidEndpoint(t *testing.T) {
	_, err := New(context.Background(), Config{
		AccessKeyID:     "access-key",
		SecretAccessKey: "secret-key",
		Endpoint:        "not-a-url",
		Region:          "eu-central-1",
	})
	if err == nil {
		t.Fatal("New() should reject a non-URL endpoint")
	}
}
