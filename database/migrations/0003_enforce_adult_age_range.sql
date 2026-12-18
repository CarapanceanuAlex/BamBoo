ALTER TABLE profiles
  ADD CONSTRAINT profiles_age_range_check CHECK (age BETWEEN 18 AND 99);

ALTER TABLE user_preferences
  ADD CONSTRAINT user_preferences_max_age_check CHECK (max_age <= 99);

INSERT INTO schema_migrations (version) VALUES ('0003_enforce_adult_age_range');
