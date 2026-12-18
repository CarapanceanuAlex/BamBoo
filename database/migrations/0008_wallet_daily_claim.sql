ALTER TABLE users
  ADD COLUMN IF NOT EXISTS daily_claim_at timestamptz;
