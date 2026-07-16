import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { db } from "./client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function migrate() {
  // Must run before db.exec(schema): schema.sql's spaces indexes reference
  // parent_space_id, so an existing pre-sub-spaces `spaces` table needs that
  // column added (and its old inline UNIQUE(name) shed) before schema.sql's
  // CREATE INDEX statements can succeed against it.
  const spacesTableExists =
    (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='spaces'")
        .all() as { name: string }[]
    ).length > 0;

  if (spacesTableExists) {
    // Older DBs have `name` as an inline UNIQUE column (sub-spaces need it
    // scoped per-parent instead) — SQLite can't drop that via ALTER TABLE, so
    // rebuild the table once to shed it before adding parent_space_id.
    const hasAutoUnique =
      (
        db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='spaces' AND name LIKE 'sqlite_autoindex_spaces_%'",
          )
          .all() as { name: string }[]
      ).length > 0;

    if (hasAutoUnique) {
      db.transaction(() => {
        db.exec(`
          CREATE TABLE spaces_new (
            id               TEXT PRIMARY KEY,
            name             TEXT NOT NULL,
            emoji            TEXT,
            description      TEXT,
            parent_space_id  TEXT REFERENCES spaces(id) ON DELETE CASCADE,
            created_at       TEXT NOT NULL,
            updated_at       TEXT NOT NULL
          );
          INSERT INTO spaces_new (id, name, emoji, description, created_at, updated_at)
            SELECT id, name, emoji, description, created_at, updated_at FROM spaces;
          DROP TABLE spaces;
          ALTER TABLE spaces_new RENAME TO spaces;
        `);
      })();
    }

    const spaceCols = new Set(
      (db.prepare("PRAGMA table_info(spaces)").all() as { name: string }[]).map((c) => c.name),
    );
    if (!spaceCols.has("parent_space_id")) {
      db.exec("ALTER TABLE spaces ADD COLUMN parent_space_id TEXT REFERENCES spaces(id) ON DELETE CASCADE");
    }

    db.exec("DROP INDEX IF EXISTS idx_spaces_name");
  }

  const schema = readFileSync(join(__dirname, "schema.sql"), "utf-8");
  db.exec(schema);

  // CREATE TABLE IF NOT EXISTS won't add columns to a pre-existing items
  // table, so add the newer preview columns idempotently for older DBs.
  const cols = new Set(
    (db.prepare("PRAGMA table_info(items)").all() as { name: string }[]).map((c) => c.name),
  );
  for (const [name, type] of [
    ["author", "TEXT"],
    ["description", "TEXT"],
    ["notes", "TEXT"],
    ["folder_id", "TEXT REFERENCES folders(id) ON DELETE SET NULL"],
  ] as const) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE items ADD COLUMN ${name} ${type}`);
    }
  }

  db.exec("CREATE INDEX IF NOT EXISTS idx_items_folder_id ON items(folder_id)");
}
