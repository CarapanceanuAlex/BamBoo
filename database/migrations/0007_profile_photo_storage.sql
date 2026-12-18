ALTER TABLE photos
  ALTER COLUMN url DROP NOT NULL,
  ALTER COLUMN thumb_url DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS storage_key text;

CREATE UNIQUE INDEX IF NOT EXISTS photos_storage_key_key
  ON photos(storage_key)
  WHERE storage_key IS NOT NULL;
