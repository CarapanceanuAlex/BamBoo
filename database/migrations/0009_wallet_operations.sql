-- Wallet spends a client already sent (purchases, exchanges, lanterns): a retry with the same client_id is not charged twice.
CREATE TABLE IF NOT EXISTS wallet_operations (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL CHECK (char_length(client_id) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_id)
);
