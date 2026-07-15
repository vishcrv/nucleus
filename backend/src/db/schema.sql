CREATE TABLE IF NOT EXISTS spaces (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  emoji       TEXT,
  description TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_spaces_name ON spaces(name);

CREATE TABLE IF NOT EXISTS items (
  id              TEXT PRIMARY KEY,
  url             TEXT NOT NULL UNIQUE,
  platform        TEXT NOT NULL,
  media_type      TEXT NOT NULL,
  caption         TEXT,
  author          TEXT,
  description     TEXT,
  notes           TEXT,
  space_id        TEXT REFERENCES spaces(id) ON DELETE SET NULL,
  thumbnail       TEXT,
  suggested_space TEXT,
  status          TEXT NOT NULL DEFAULT 'saved',
  saved_at        TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_url ON items(url);
CREATE INDEX IF NOT EXISTS idx_items_space_id ON items(space_id);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  content     TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skills_created_at ON skills(created_at);
