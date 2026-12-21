-- A comment's gift is a tip sent with it: the app lets one comment carry text, a GIF and a gift together.
ALTER TABLE mood_comments DROP CONSTRAINT IF EXISTS mood_comments_check2;
