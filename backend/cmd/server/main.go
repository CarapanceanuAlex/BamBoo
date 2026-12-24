package main

import (
	"context"
	"errors"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"bamboo/backend/internal/auth"
	"bamboo/backend/internal/config"
	"bamboo/backend/internal/httpapi"
	"bamboo/backend/internal/objectstore"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	if err := config.LoadDotEnv(); err != nil {
		log.Fatal(err)
	}

	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	cancel()
	if err != nil {
		log.Fatal("connect to database: ", err)
	}
	defer pool.Close()

	jwtValidator, err := auth.NewValidator(cfg.Auth0Domain, cfg.Auth0Audience)
	if err != nil {
		log.Fatal("configure Auth0 token validation: ", err)
	}
	jwtMiddleware, err := auth.NewMiddleware(jwtValidator)
	if err != nil {
		log.Fatal("configure Auth0 middleware: ", err)
	}
	managementClient, err := auth.NewManagementClient(
		cfg.Auth0Domain,
		cfg.Auth0ManagementClientID,
		cfg.Auth0ManagementClientSecret,
	)
	if err != nil {
		log.Fatal("configure Auth0 Management API: ", err)
	}
	if managementClient == nil {
		slog.Warn("Auth0 Management API is not configured; email and account deletion are unavailable")
	}
	paymentProvider, err := httpapi.NewMollieClient(
		cfg.MollieAPIKey,
		cfg.MollieProfileID,
	)
	if err != nil {
		log.Fatal("configure Mollie: ", err)
	}
	if paymentProvider == nil {
		slog.Warn("Mollie is not configured; payment endpoints are unavailable")
	}

	chatModel := httpapi.NewChatModel(cfg.ParalonAPIKey, cfg.ParalonAPIURL, cfg.ParalonModel)
	if chatModel == nil {
		slog.Warn("Paralon is not configured; bots don't reply in chat")
	}

	gifSearch := httpapi.NewGifSearch(cfg.KlipyAPIKey)
	if gifSearch == nil {
		slog.Warn("Klipy is not configured; GIFs are unavailable")
	}

	photoStorage, err := objectstore.New(context.Background(), objectstore.Config{
		AccessKeyID:     cfg.StorageAccessKeyID,
		SecretAccessKey: cfg.StorageSecretKey,
		Endpoint:        cfg.StorageEndpoint,
		Region:          cfg.StorageRegion,
		Bucket:          cfg.PhotoBucket,
	})
	if err != nil {
		log.Fatal("configure photo storage: ", err)
	}
	if photoStorage == nil {
		slog.Warn("photo storage is not configured; photo endpoints are unavailable")
	}

	server := &http.Server{
		Addr: ":" + cfg.Port,
		Handler: httpapi.NewWithServices(
			pool,
			jwtMiddleware,
			cfg.CORSAllowedOrigins,
			photoStorage,
			managementClient,
			paymentProvider,
			cfg.PaymentReturnOrigins,
			chatModel,
			gifSearch,
		),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		slog.Info("BamBoo API listening", "address", server.Addr)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("API server stopped", "error", err)
			os.Exit(1)
		}
	}()

	stop, stopSignal := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stopSignal()
	<-stop.Done()

	shutdown, cancelShutdown := context.WithTimeout(context.Background(), httpapi.AccountChangeTimeout+5*time.Second)
	defer cancelShutdown()
	if err := server.Shutdown(shutdown); err != nil {
		log.Fatal("shut down API server: ", err)
	}
}
