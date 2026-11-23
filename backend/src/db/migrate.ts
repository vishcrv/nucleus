import { existsSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { db } from "./client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function migrate() {
  // Safety net: keep a one-generation backup before any migration logic
  // touches the DB. VACUUM INTO produces a consistent copy even under WAL.
  // (Policy adopted after the migrate-guard bug silently wiped columns on
  // every boot — see docs/audit/saving-architecture-audit.md.)
  const dbPath = process.env.DATABASE_URL ?? "./nucleus.db";
  try {
    if (existsSync(dbPath)) {
      const bakPath = `${dbPath}.bak`;
      rmSync(bakPath, { force: true });
      db.exec(`VACUUM INTO '${bakPath.replace(/'/g, "''")}'`);
    }
  } catch (err) {
    console.error("db backup failed (continuing with migration):", err);
  }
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
    //
    // A TEXT PRIMARY KEY always gets its own permanent autoindex
    // (sqlite_autoindex_spaces_1), on every version of this table — old and
    // new alike. The old pre-sub-spaces schema additionally had an inline
    // UNIQUE(name), which creates a SECOND autoindex. So the real "still on
    // the old schema" signal is 2+ autoindexes, not merely "any exist" — the
    // latter is always true and would fire this destructive rebuild (which
    // only copies a fixed column list) on every single boot, silently
    // dropping parent_space_id/color back to null each time.
    const hasAutoUnique =
      (
        db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='spaces' AND name LIKE 'sqlite_autoindex_spaces_%'",
          )
          .all() as { name: string }[]
      ).length >= 2;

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
    if (!spaceCols.has("color")) {
      db.exec("ALTER TABLE spaces ADD COLUMN color TEXT");
    }
    if (!spaceCols.has("pattern")) {
      db.exec("ALTER TABLE spaces ADD COLUMN pattern TEXT");
    }
    if (!spaceCols.has("sort_order")) {
      db.exec("ALTER TABLE spaces ADD COLUMN sort_order INTEGER");
    }

    db.exec("DROP INDEX IF EXISTS idx_spaces_name");
  }

  // Same reasoning as the spaces rebuild above: SQLite can't ALTER a column
  // to drop NOT NULL, so a pre-note-cards `items` table (url still NOT NULL)
  // needs a one-time rebuild before schema.sql's CREATE TABLE IF NOT EXISTS
  // (which already reflects the new nullable-url shape) becomes a no-op.
  const itemsTableExists =
    (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='items'")
        .all() as { name: string }[]
    ).length > 0;

  if (itemsTableExists) {
    const urlColInfo = (
      db.prepare("PRAGMA table_info(items)").all() as { name: string; notnull: number }[]
    ).find((c) => c.name === "url");

    if (urlColInfo?.notnull === 1) {
      const existingItemCols = new Set(
        (db.prepare("PRAGMA table_info(items)").all() as { name: string }[]).map((c) => c.name),
      );
      const optionalCols = ["author", "description", "notes", "folder_id", "updated_at", "sort_order"].filter(
        (c) => existingItemCols.has(c),
      );
      const copyCols = ["id", "url", "platform", "media_type", "caption", "space_id", "thumbnail", "suggested_space", "status", "saved_at", ...optionalCols];

      db.transaction(() => {
        db.exec(`
          CREATE TABLE items_new (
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
          INSERT INTO items_new (${copyCols.join(", ")})
            SELECT ${copyCols.join(", ")} FROM items;
          DROP TABLE items;
          ALTER TABLE items_new RENAME TO items;
        `);
      })();
    }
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
    ["updated_at", "TEXT"],
    ["sort_order", "INTEGER"],
  ] as const) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE items ADD COLUMN ${name} ${type}`);
    }
  }

  db.exec("CREATE INDEX IF NOT EXISTS idx_items_folder_id ON items(folder_id)");

  const skillCols = new Set(
    (db.prepare("PRAGMA table_info(skills)").all() as { name: string }[]).map((c) => c.name),
  );
  for (const name of ["author", "notes"] as const) {
    if (!skillCols.has(name)) {
      db.exec(`ALTER TABLE skills ADD COLUMN ${name} TEXT`);
    }
  }

  // Backfill updated_at (defaults to saved_at) and sort_order (append order,
  // grouped per space, matching the existing saved_at DESC listing) for rows
  // that predate these columns.
  db.exec("UPDATE items SET updated_at = saved_at WHERE updated_at IS NULL");

  const itemsNeedingOrder = db
    .prepare("SELECT id, space_id, saved_at FROM items WHERE sort_order IS NULL ORDER BY space_id, saved_at ASC")
    .all() as { id: string; space_id: string | null; saved_at: string }[];
  if (itemsNeedingOrder.length) {
    const setOrder = db.prepare("UPDATE items SET sort_order = ? WHERE id = ?");
    const counters = new Map<string, number>();
    db.transaction(() => {
      for (const item of itemsNeedingOrder) {
        const key = item.space_id ?? "";
        const next = counters.get(key) ?? 0;
        setOrder.run(next, item.id);
        counters.set(key, next + 1);
      }
    })();
  }

  const spacesNeedingOrder = db
    .prepare(
      "SELECT id, parent_space_id, created_at FROM spaces WHERE sort_order IS NULL ORDER BY parent_space_id, created_at ASC",
    )
    .all() as { id: string; parent_space_id: string | null; created_at: string }[];
  if (spacesNeedingOrder.length) {
    const setSpaceOrder = db.prepare("UPDATE spaces SET sort_order = ? WHERE id = ?");
    const counters = new Map<string, number>();
    db.transaction(() => {
      for (const space of spacesNeedingOrder) {
        const key = space.parent_space_id ?? "";
        const next = counters.get(key) ?? 0;
        setSpaceOrder.run(next, space.id);
        counters.set(key, next + 1);
      }
    })();
  }
}
