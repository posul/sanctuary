-- A photo for each person, set by an admin (Paul, 13 Dec 2026). Kept in R2 under avatars/; avatar_at
-- changes with each new photo so the app's URL changes too.
ALTER TABLE people ADD COLUMN avatar_key TEXT;
ALTER TABLE people ADD COLUMN avatar_at TEXT;
