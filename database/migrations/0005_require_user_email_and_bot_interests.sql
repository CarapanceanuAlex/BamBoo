ALTER TABLE users
  DROP CONSTRAINT users_complete_bot_profile_check,
  ADD CONSTRAINT users_human_email_check CHECK (is_bot OR email IS NOT NULL),
  ADD CONSTRAINT users_complete_bot_profile_check CHECK (
    NOT is_bot
    OR (
      email IS NULL
      AND name IS NOT NULL
      AND species IS NOT NULL
      AND age IS NOT NULL
      AND bio IS NOT NULL
      AND interests IS NOT NULL
      AND cardinality(interests) BETWEEN 3 AND 5
      AND location IS NOT NULL
    )
  );

INSERT INTO schema_migrations (version) VALUES ('0005_require_user_email_and_bot_interests');
