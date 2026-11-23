CREATE TABLE IF NOT EXISTS spaces (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  emoji            TEXT,
  description      TEXT,
  parent_space_id  TEXT REFERENCES spaces(id) ON DELETE CASCADE,
  color            TEXT,
  pattern          TEXT,
  sort_order       INTEGER,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

-- Unique per parent (NULL parent, i.e. top-level, is its own bucket via COALESCE).
CREATE UNIQUE INDEX IF NOT EXISTS idx_spaces_parent_name ON spaces(COALESCE(parent_space_id, ''), name);
CREATE INDEX IF NOT EXISTS idx_spaces_parent_id ON spaces(parent_space_id);

CREATE TABLE IF NOT EXISTS folders (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_space_name ON folders(space_id, name);
CREATE INDEX IF NOT EXISTS idx_folders_space_id ON folders(space_id);

CREATE TABLE IF NOT EXISTS items (
  id              TEXT PRIMARY KEY,
  url             TEXT UNIQUE,
  type            TEXT NOT NULL DEFAULT 'url',
  platform        TEXT NOT NULL,
  media_type      TEXT NOT NULL,
  caption         TEXT,
  author          TEXT,
  description     TEXT,
  notes           TEXT,
  space_id        TEXT REFERENCES spaces(id) ON DELETE SET NULL,
  folder_id       TEXT REFERENCES folders(id) ON DELETE SET NULL,
  thumbnail       TEXT,
  suggested_space TEXT,
  status          TEXT NOT NULL DEFAULT 'saved',
  sort_order      INTEGER,
  saved_at        TEXT NOT NULL,
  updated_at      TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_url ON items(url);
CREATE INDEX IF NOT EXISTS idx_items_space_id ON items(space_id);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);

CREATE TABLE IF NOT EXISTS item_images (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  path        TEXT NOT NULL,
  sort_order  INTEGER NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_item_images_item_id ON item_images(item_id);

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
  author      TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skills_created_at ON skills(created_at);
