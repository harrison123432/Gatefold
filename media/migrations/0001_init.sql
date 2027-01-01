CREATE TABLE profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
-- Recent wrong guesses, for slowing down password and invite guessing.
CREATE TABLE failures (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX failures_key ON failures(key, at);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('movie', 'episode')),
  title TEXT NOT NULL,
  season INTEGER,
  episode INTEGER,
  filename TEXT NOT NULL,
  size INTEGER NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  has_picture INTEGER NOT NULL DEFAULT 0,
  upload_id TEXT,
  uploaded_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE parts (
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  etag TEXT NOT NULL,
  PRIMARY KEY (item_id, number)
);
CREATE TABLE progress (
  profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  position REAL NOT NULL,
  duration REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile_id, item_id)
);
