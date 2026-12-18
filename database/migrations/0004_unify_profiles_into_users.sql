CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL,
  ADD COLUMN is_bot boolean NOT NULL DEFAULT false,
  ADD COLUMN name text,
  ADD COLUMN species text CHECK (species IN ('giant', 'red')),
  ADD COLUMN age smallint CHECK (age IS NULL OR age BETWEEN 18 AND 99),
  ADD COLUMN bio text,
  ADD COLUMN interests text[],
  ADD COLUMN location text,
  ADD COLUMN coordinates geography(Point, 4326),
  ADD COLUMN trait text,
  ADD COLUMN status_text varchar(60),
  ADD COLUMN status_updated_at timestamptz,
  ADD COLUMN personality text;

UPDATE users AS u
SET name = p.name,
    species = p.species,
    age = p.age,
    bio = p.bio,
    interests = p.interests,
    location = p.location,
    coordinates = CASE
      WHEN p.latitude IS NULL THEN NULL
      ELSE ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography
    END,
    trait = p.trait,
    status_text = p.status_text,
    status_updated_at = p.status_updated_at,
    personality = p.personality
FROM profiles AS p
WHERE p.kind = 'user' AND p.user_id = u.id;

INSERT INTO users (
  id, email, is_bot, name, species, age, bio, interests, location,
  coordinates, trait, status_text, status_updated_at, personality,
  created_at, updated_at
)
SELECT
  id, NULL, true, name, species, age, bio, interests, location,
  CASE
    WHEN latitude IS NULL THEN NULL
    ELSE ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  END,
  trait, status_text, status_updated_at, personality, created_at, updated_at
FROM profiles
WHERE kind = 'ai';

ALTER TABLE photos DROP CONSTRAINT photos_profile_id_fkey;
ALTER TABLE swipes DROP CONSTRAINT swipes_from_profile_id_fkey;
ALTER TABLE swipes DROP CONSTRAINT swipes_to_profile_id_fkey;
ALTER TABLE matches DROP CONSTRAINT matches_profile_low_id_fkey;
ALTER TABLE matches DROP CONSTRAINT matches_profile_high_id_fkey;
ALTER TABLE matches DROP CONSTRAINT matches_super_like_by_profile_id_fkey;
ALTER TABLE match_read_states DROP CONSTRAINT match_read_states_profile_id_fkey;
ALTER TABLE messages DROP CONSTRAINT messages_sender_profile_id_fkey;
ALTER TABLE blocks DROP CONSTRAINT blocks_blocker_profile_id_fkey;
ALTER TABLE blocks DROP CONSTRAINT blocks_blocked_profile_id_fkey;
ALTER TABLE reports DROP CONSTRAINT reports_reporter_profile_id_fkey;
ALTER TABLE reports DROP CONSTRAINT reports_reported_profile_id_fkey;
ALTER TABLE creator_earnings DROP CONSTRAINT creator_earnings_profile_id_fkey;
ALTER TABLE mood_posts DROP CONSTRAINT mood_posts_creator_profile_id_fkey;
ALTER TABLE mood_post_likes DROP CONSTRAINT mood_post_likes_profile_id_fkey;
ALTER TABLE mood_post_unlocks DROP CONSTRAINT mood_post_unlocks_viewer_profile_id_fkey;
ALTER TABLE mood_comments DROP CONSTRAINT mood_comments_author_profile_id_fkey;
ALTER TABLE mood_comments DROP CONSTRAINT mood_comments_reply_to_author_profile_id_fkey;
ALTER TABLE mood_comment_likes DROP CONSTRAINT mood_comment_likes_profile_id_fkey;
ALTER TABLE app_notifications DROP CONSTRAINT app_notifications_panda_id_fkey;

ALTER TABLE photos RENAME COLUMN profile_id TO user_id;
ALTER TABLE swipes RENAME COLUMN from_profile_id TO from_user_id;
ALTER TABLE swipes RENAME COLUMN to_profile_id TO to_user_id;
ALTER TABLE matches RENAME COLUMN profile_low_id TO user_low_id;
ALTER TABLE matches RENAME COLUMN profile_high_id TO user_high_id;
ALTER TABLE matches RENAME COLUMN super_like_by_profile_id TO super_like_by_user_id;
ALTER TABLE match_read_states RENAME COLUMN profile_id TO user_id;
ALTER TABLE messages RENAME COLUMN sender_profile_id TO sender_user_id;
ALTER TABLE blocks RENAME COLUMN blocker_profile_id TO blocker_user_id;
ALTER TABLE blocks RENAME COLUMN blocked_profile_id TO blocked_user_id;
ALTER TABLE reports RENAME COLUMN reporter_profile_id TO reporter_user_id;
ALTER TABLE reports RENAME COLUMN reported_profile_id TO reported_user_id;
ALTER TABLE creator_earnings RENAME COLUMN profile_id TO user_id;
ALTER TABLE mood_posts RENAME COLUMN creator_profile_id TO creator_user_id;
ALTER TABLE mood_post_likes RENAME COLUMN profile_id TO user_id;
ALTER TABLE mood_post_unlocks RENAME COLUMN viewer_profile_id TO viewer_user_id;
ALTER TABLE mood_comments RENAME COLUMN author_profile_id TO author_user_id;
ALTER TABLE mood_comments RENAME COLUMN reply_to_author_profile_id TO reply_to_author_user_id;
ALTER TABLE mood_comment_likes RENAME COLUMN profile_id TO user_id;
ALTER TABLE app_notifications RENAME COLUMN panda_id TO panda_user_id;

ALTER TABLE photos ADD CONSTRAINT photos_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE swipes
  ADD CONSTRAINT swipes_from_user_id_fkey FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT swipes_to_user_id_fkey FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE matches
  ADD CONSTRAINT matches_user_low_id_fkey FOREIGN KEY (user_low_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT matches_user_high_id_fkey FOREIGN KEY (user_high_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT matches_super_like_by_user_id_fkey FOREIGN KEY (super_like_by_user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE match_read_states ADD CONSTRAINT match_read_states_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE messages ADD CONSTRAINT messages_sender_user_id_fkey
  FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE blocks
  ADD CONSTRAINT blocks_blocker_user_id_fkey FOREIGN KEY (blocker_user_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT blocks_blocked_user_id_fkey FOREIGN KEY (blocked_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE reports
  ADD CONSTRAINT reports_reporter_user_id_fkey FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT reports_reported_user_id_fkey FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE creator_earnings ADD CONSTRAINT creator_earnings_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE mood_posts ADD CONSTRAINT mood_posts_creator_user_id_fkey
  FOREIGN KEY (creator_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE mood_post_likes ADD CONSTRAINT mood_post_likes_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE mood_post_unlocks ADD CONSTRAINT mood_post_unlocks_viewer_user_id_fkey
  FOREIGN KEY (viewer_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE mood_comments
  ADD CONSTRAINT mood_comments_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT mood_comments_reply_to_author_user_id_fkey FOREIGN KEY (reply_to_author_user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE mood_comment_likes ADD CONSTRAINT mood_comment_likes_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE app_notifications ADD CONSTRAINT app_notifications_panda_user_id_fkey
  FOREIGN KEY (panda_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE users
  ADD CONSTRAINT users_species_for_humans_check CHECK (is_bot OR species IS NULL OR species = 'giant'),
  ADD CONSTRAINT users_complete_bot_profile_check CHECK (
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
  );

CREATE INDEX users_is_bot_age_idx ON users(is_bot, age);
CREATE INDEX users_coordinates_gix ON users USING GIST(coordinates) WHERE coordinates IS NOT NULL;

DROP TABLE profiles;

INSERT INTO schema_migrations (version) VALUES ('0004_unify_profiles_into_users');
