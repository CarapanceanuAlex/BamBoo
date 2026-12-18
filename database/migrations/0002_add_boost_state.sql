ALTER TABLE subscriptions
  ADD COLUMN boost_available_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN boost_active_until timestamptz;

INSERT INTO schema_migrations (version) VALUES ('0002_add_boost_state');
