import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { db } from "./client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function migrate() {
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
  ] as const) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE items ADD COLUMN ${name} ${type}`);
    }
  }
}
