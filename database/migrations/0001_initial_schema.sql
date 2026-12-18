CREATE TABLE schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id text PRIMARY KEY,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  id text PRIMARY KEY,
  user_id text UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('user', 'ai')),
  name text NOT NULL,
  species text NOT NULL CHECK (species IN ('giant', 'red')),
  age smallint NOT NULL CHECK (age > 0),
  bio text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT '{}',
  location text NOT NULL,
  latitude double precision,
  longitude double precision,
  trait text,
  status_text varchar(60),
  status_updated_at timestamptz,
  personality text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (kind = 'user' AND user_id = id AND species = 'giant' AND personality IS NULL)
    OR (kind = 'ai' AND user_id IS NULL)
  ),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CHECK (cardinality(interests) BETWEEN 3 AND 5)
);

CREATE INDEX profiles_kind_age_idx ON profiles(kind, age);

CREATE TABLE photos (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  url text NOT NULL,
  thumb_url text NOT NULL,
  alt text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'unsplash' CHECK (source IN ('unsplash', 'user')),
  author text,
  author_url text,
  unsplash_url text,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, position),
  CHECK (
    (source = 'unsplash' AND author IS NOT NULL AND author_url IS NOT NULL AND unsplash_url IS NOT NULL)
    OR (source = 'user' AND author IS NULL AND author_url IS NULL AND unsplash_url IS NULL)
  )
);

CREATE TABLE user_preferences (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  min_age smallint NOT NULL DEFAULT 18 CHECK (min_age >= 18),
  max_age smallint NOT NULL DEFAULT 99,
  max_distance_km integer CHECK (max_distance_km IS NULL OR max_distance_km >= 0),
  interests text[] NOT NULL DEFAULT '{}',
  CHECK (max_age >= min_age)
);

CREATE TABLE privacy_settings (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  show_distance boolean NOT NULL DEFAULT true,
  show_status boolean NOT NULL DEFAULT true,
  paused boolean NOT NULL DEFAULT false
);

CREATE TABLE notification_settings (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_matches boolean NOT NULL DEFAULT true,
  messages boolean NOT NULL DEFAULT true,
  super_likes boolean NOT NULL DEFAULT true,
  earnings boolean NOT NULL DEFAULT true
);

CREATE TABLE push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE swipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('like', 'superlike', 'pass')),
  consumed_from text CHECK (consumed_from IN ('daily', 'extra')),
  usage_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  undone_at timestamptz,
  CHECK (from_profile_id <> to_profile_id),
  CHECK (
    (kind = 'pass' AND consumed_from IS NULL AND usage_date IS NULL)
    OR (kind IN ('like', 'superlike') AND consumed_from IS NOT NULL AND usage_date IS NOT NULL)
  )
);

CREATE UNIQUE INDEX swipes_active_pair_idx
  ON swipes(from_profile_id, to_profile_id)
  WHERE undone_at IS NULL;
CREATE INDEX swipes_target_kind_idx ON swipes(to_profile_id, kind);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_low_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  profile_high_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  super_like_by_profile_id text REFERENCES profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unmatched', 'undone')),
  matched_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CHECK (profile_low_id < profile_high_id),
  CHECK (super_like_by_profile_id IS NULL OR super_like_by_profile_id IN (profile_low_id, profile_high_id))
);

CREATE UNIQUE INDEX matches_pair_not_undone_idx
  ON matches(profile_low_id, profile_high_id)
  WHERE status IN ('active', 'unmatched');
CREATE INDEX matches_low_status_time_idx ON matches(profile_low_id, status, matched_at DESC);
CREATE INDEX matches_high_status_time_idx ON matches(profile_high_id, status, matched_at DESC);

CREATE TABLE match_read_states (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, profile_id)
);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  text varchar(1000) NOT NULL DEFAULT '',
  photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  gift_kind text CHECK (gift_kind IN ('bamboo', 'lantern', 'flute')),
  gift_count smallint,
  gif jsonb,
  sent_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE (match_id, client_id),
  CHECK (jsonb_typeof(photos) = 'array' AND jsonb_array_length(photos) <= 4),
  CHECK ((gift_kind IS NULL) = (gift_count IS NULL)),
  CHECK (gift_count IS NULL OR gift_count BETWEEN 1 AND 99),
  CHECK (length(text) > 0 OR jsonb_array_length(photos) > 0 OR gift_kind IS NOT NULL OR gif IS NOT NULL),
  CHECK (
    gift_kind IS NULL
    OR (text = '' AND jsonb_array_length(photos) = 0 AND gif IS NULL)
  ),
  CHECK (gif IS NULL OR jsonb_array_length(photos) = 0)
);

CREATE INDEX messages_match_sent_idx ON messages(match_id, sent_at);

CREATE TABLE blocks (
  blocker_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_profile_id, blocked_profile_id),
  CHECK (blocker_profile_id <> blocked_profile_id)
);

CREATE INDEX blocks_blocked_profile_idx ON blocks(blocked_profile_id);

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reported_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (
    reason IN (
      'Impostor (not a giant panda)',
      'Fake profile',
      'Inappropriate photos',
      'Harassment',
      'Spam or scams',
      'Inappropriate messages',
      'Safety concern',
      'Other'
    )
  ),
  details varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reporter_profile_id <> reported_profile_id)
);

CREATE INDEX reports_reported_created_idx ON reports(reported_profile_id, created_at DESC);

CREATE TABLE subscriptions (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier text NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'plus', 'premium')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled')),
  renews_at timestamptz,
  mollie_customer_id text,
  mollie_subscription_id text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE daily_usage (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  timezone text NOT NULL,
  likes integer NOT NULL DEFAULT 0 CHECK (likes >= 0),
  super_likes integer NOT NULL DEFAULT 0 CHECK (super_likes >= 0),
  undos integer NOT NULL DEFAULT 0 CHECK (undos >= 0),
  PRIMARY KEY (user_id, local_date)
);

CREATE TABLE wallets (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  bamboo integer NOT NULL DEFAULT 0 CHECK (bamboo >= 0),
  lanterns integer NOT NULL DEFAULT 0 CHECK (lanterns >= 0),
  flutes integer NOT NULL DEFAULT 0 CHECK (flutes >= 0),
  likes_unlocked_until timestamptz,
  extra_super_likes integer NOT NULL DEFAULT 0 CHECK (extra_super_likes >= 0),
  extra_undos integer NOT NULL DEFAULT 0 CHECK (extra_undos >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  reason text NOT NULL CHECK (
    reason IN (
      'daily_claim',
      'purchase',
      'exchange',
      'payment',
      'post_unlock',
      'creator_earning',
      'chat_gift',
      'comment_gift',
      'subscription_bonus',
      'swipe_refund'
    )
  ),
  coins_delta integer NOT NULL DEFAULT 0,
  bamboo_delta integer NOT NULL DEFAULT 0,
  lanterns_delta integer NOT NULL DEFAULT 0,
  flutes_delta integer NOT NULL DEFAULT 0,
  extra_super_likes_delta integer NOT NULL DEFAULT 0,
  extra_undos_delta integer NOT NULL DEFAULT 0,
  reference_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX wallet_transactions_user_created_idx ON wallet_transactions(user_id, created_at DESC);

CREATE TABLE payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'mollie' CHECK (provider = 'mollie'),
  provider_payment_id text NOT NULL UNIQUE,
  provider_subscription_id text,
  product_type text NOT NULL CHECK (product_type IN ('subscription', 'coin_pack')),
  product_id text NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'EUR',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'failed', 'canceled', 'expired')),
  checkout_url text,
  provider_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX payment_records_user_created_idx ON payment_records(user_id, created_at DESC);

CREATE TABLE creator_earnings (
  profile_id text PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  total_coins bigint NOT NULL DEFAULT 0 CHECK (total_coins >= 0),
  share_percent smallint NOT NULL DEFAULT 80 CHECK (share_percent BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mood_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  caption varchar(300) NOT NULL DEFAULT '',
  media jsonb NOT NULL,
  required_tier text CHECK (required_tier IN ('plus', 'premium')),
  coin_price integer CHECK (
    coin_price IS NULL OR (coin_price BETWEEN 5 AND 100 AND coin_price % 5 = 0)
  ),
  posted_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(media) = 'object')
);

CREATE INDEX mood_posts_feed_idx ON mood_posts(posted_at DESC);
CREATE INDEX mood_posts_creator_idx ON mood_posts(creator_profile_id, posted_at DESC);

CREATE TABLE mood_post_likes (
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, profile_id)
);

CREATE TABLE mood_post_unlocks (
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  viewer_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  coins_spent integer NOT NULL CHECK (coins_spent > 0),
  creator_coins integer NOT NULL CHECK (creator_coins >= 0),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, viewer_profile_id)
);

CREATE INDEX mood_post_unlocks_viewer_idx ON mood_post_unlocks(viewer_profile_id, unlocked_at DESC);

CREATE TABLE mood_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  author_profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  text varchar(300) NOT NULL DEFAULT '',
  gif jsonb,
  gift_kind text CHECK (gift_kind IN ('bamboo', 'lantern', 'flute')),
  gift_count smallint,
  parent_id uuid REFERENCES mood_comments(id) ON DELETE CASCADE,
  reply_to_author_profile_id text REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, author_profile_id, client_id),
  CHECK ((gift_kind IS NULL) = (gift_count IS NULL)),
  CHECK (gift_count IS NULL OR gift_count BETWEEN 1 AND 99),
  CHECK (length(text) > 0 OR gif IS NOT NULL OR gift_kind IS NOT NULL),
  CHECK (
    gift_kind IS NULL
    OR (text = '' AND gif IS NULL)
  )
);

CREATE INDEX mood_comments_post_created_idx ON mood_comments(post_id, created_at DESC);
CREATE INDEX mood_comments_parent_idx ON mood_comments(parent_id);

CREATE TABLE mood_comment_likes (
  comment_id uuid NOT NULL REFERENCES mood_comments(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, profile_id)
);

CREATE TABLE app_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('match', 'message', 'earnings', 'superLike')),
  panda_id text REFERENCES profiles(id) ON DELETE SET NULL,
  match_id uuid REFERENCES matches(id) ON DELETE SET NULL,
  post_id uuid REFERENCES mood_posts(id) ON DELETE SET NULL,
  coins integer CHECK (coins IS NULL OR coins >= 0),
  event_count integer CHECK (event_count IS NULL OR event_count > 0),
  preview text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX app_notifications_user_id_idx ON app_notifications(user_id, id);

INSERT INTO schema_migrations (version) VALUES ('0001_initial_schema');
