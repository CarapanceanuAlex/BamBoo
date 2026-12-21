

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE users (
  id text PRIMARY KEY,
  email text UNIQUE,
  is_bot boolean NOT NULL DEFAULT false,
  name text,
  species text CHECK (species IN ('giant', 'red')),
  age smallint CHECK (age IS NULL OR age BETWEEN 18 AND 99),
  bio text,
  interests text[] NOT NULL DEFAULT '{}',
  location text,
  coordinates geography(Point, 4326),
  trait text,
  status_text varchar(60),
  status_updated_at timestamptz,
  personality text,
  min_age smallint NOT NULL DEFAULT 18 CHECK (min_age BETWEEN 18 AND 99),
  max_age smallint NOT NULL DEFAULT 99 CHECK (max_age BETWEEN 18 AND 99),
  max_distance_km integer CHECK (max_distance_km IS NULL OR max_distance_km >= 0),
  preferred_interests text[] NOT NULL DEFAULT '{}',
  show_distance boolean NOT NULL DEFAULT true,
  show_status boolean NOT NULL DEFAULT true,
  paused boolean NOT NULL DEFAULT false,
  new_matches boolean NOT NULL DEFAULT true,
  messages boolean NOT NULL DEFAULT true,
  super_likes boolean NOT NULL DEFAULT true,
  earnings boolean NOT NULL DEFAULT true,
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  bamboo integer NOT NULL DEFAULT 0 CHECK (bamboo >= 0),
  lanterns integer NOT NULL DEFAULT 0 CHECK (lanterns >= 0),
  flutes integer NOT NULL DEFAULT 0 CHECK (flutes >= 0),
  likes_unlocked_until timestamptz,
  daily_claim_at timestamptz,
  extra_super_likes integer NOT NULL DEFAULT 0 CHECK (extra_super_likes >= 0),
  extra_undos integer NOT NULL DEFAULT 0 CHECK (extra_undos >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_age >= min_age),
  CHECK (is_bot OR email IS NOT NULL),
  CHECK (is_bot OR species IS NULL OR species = 'giant'),
  CHECK (
    NOT is_bot
    OR (
      email IS NULL
      AND name IS NOT NULL
      AND species IS NOT NULL
      AND age IS NOT NULL
      AND bio IS NOT NULL
      AND cardinality(interests) BETWEEN 3 AND 5
      AND location IS NOT NULL
    )
  )
);

CREATE INDEX users_is_bot_age_idx ON users(is_bot, age);
CREATE INDEX users_coordinates_gix ON users USING GIST(coordinates) WHERE coordinates IS NOT NULL;

CREATE TABLE photos (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url text,
  thumb_url text,
  storage_key text,
  alt text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'unsplash' CHECK (source IN ('unsplash', 'user')),
  author text,
  author_url text,
  unsplash_url text,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, position),
  CHECK (
    (source = 'unsplash' AND author IS NOT NULL AND author_url IS NOT NULL AND unsplash_url IS NOT NULL)
    OR (source = 'user' AND author IS NULL AND author_url IS NULL AND unsplash_url IS NULL)
  )
);

CREATE UNIQUE INDEX photos_storage_key_key
 ON photos(storage_key)
 WHERE storage_key IS NOT NULL;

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
  from_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('like', 'superlike', 'pass')),
  consumed_from text CHECK (consumed_from IN ('daily', 'extra')),
  usage_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  undone_at timestamptz,
  CHECK (from_user_id <> to_user_id),
  CHECK (
    (type = 'pass' AND consumed_from IS NULL AND usage_date IS NULL)
    OR (type IN ('like', 'superlike') AND consumed_from IS NOT NULL AND usage_date IS NOT NULL)
  )
);

CREATE UNIQUE INDEX swipes_active_pair_idx
  ON swipes(from_user_id, to_user_id)
  WHERE undone_at IS NULL;
CREATE INDEX swipes_target_type_idx ON swipes(to_user_id, type);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  super_like_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unmatched', 'undone')),
  matched_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CHECK (user_low_id < user_high_id),
  CHECK (super_like_by_user_id IS NULL OR super_like_by_user_id IN (user_low_id, user_high_id))
);

CREATE UNIQUE INDEX matches_pair_not_undone_idx
  ON matches(user_low_id, user_high_id)
  WHERE status IN ('active', 'unmatched');
CREATE INDEX matches_low_status_time_idx ON matches(user_low_id, status, matched_at DESC);
CREATE INDEX matches_high_status_time_idx ON matches(user_high_id, status, matched_at DESC);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
  blocker_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CHECK (blocker_user_id <> blocked_user_id)
);

CREATE INDEX blocks_blocked_user_idx ON blocks(blocked_user_id);

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
  CHECK (reporter_user_id <> reported_user_id)
);

CREATE INDEX reports_reported_created_idx ON reports(reported_user_id, created_at DESC);

CREATE TABLE subscriptions (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier text NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'plus', 'premium')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled')),
  renews_at timestamptz,
  boost_available_at timestamptz NOT NULL DEFAULT now(),
  boost_active_until timestamptz,
  mollie_customer_id text,
  mollie_subscription_id text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wallet_operations (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL CHECK (char_length(client_id) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_id)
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
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  total_coins bigint NOT NULL DEFAULT 0 CHECK (total_coins >= 0),
  share_percent smallint NOT NULL DEFAULT 80 CHECK (share_percent BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mood_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
CREATE INDEX mood_posts_creator_idx ON mood_posts(creator_user_id, posted_at DESC);

CREATE TABLE mood_post_likes (
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE mood_post_unlocks (
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  viewer_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  coins_spent integer NOT NULL CHECK (coins_spent > 0),
  creator_coins integer NOT NULL CHECK (creator_coins >= 0),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, viewer_user_id)
);

CREATE INDEX mood_post_unlocks_viewer_idx ON mood_post_unlocks(viewer_user_id, unlocked_at DESC);

CREATE TABLE mood_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES mood_posts(id) ON DELETE CASCADE,
  author_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  text varchar(300) NOT NULL DEFAULT '',
  gif jsonb,
  gift_kind text CHECK (gift_kind IN ('bamboo', 'lantern', 'flute')),
  gift_count smallint,
  parent_id uuid REFERENCES mood_comments(id) ON DELETE CASCADE,
  reply_to_author_user_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, author_user_id, client_id),
  CHECK ((gift_kind IS NULL) = (gift_count IS NULL)),
  CHECK (gift_count IS NULL OR gift_count BETWEEN 1 AND 99),
  CHECK (length(text) > 0 OR gif IS NOT NULL OR gift_kind IS NOT NULL),
  CHECK (gift_kind IS NULL OR (text = '' AND gif IS NULL))
);

CREATE INDEX mood_comments_post_created_idx ON mood_comments(post_id, created_at DESC);
CREATE INDEX mood_comments_parent_idx ON mood_comments(parent_id);

CREATE TABLE mood_comment_likes (
  comment_id uuid NOT NULL REFERENCES mood_comments(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE app_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('match', 'message', 'earnings', 'superLike')),
  panda_user_id text REFERENCES users(id) ON DELETE SET NULL,
  match_id uuid REFERENCES matches(id) ON DELETE SET NULL,
  post_id uuid REFERENCES mood_posts(id) ON DELETE SET NULL,
  coins integer CHECK (coins IS NULL OR coins >= 0),
  event_count integer CHECK (event_count IS NULL OR event_count > 0),
  preview text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX app_notifications_user_id_idx ON app_notifications(user_id, id);
