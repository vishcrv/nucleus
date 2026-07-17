// DB persistence audit: proves that repeated migrate() runs (i.e. server
// restarts) no longer mutate anything — schema, indexes, or row data.
// Runs against DATABASE_URL (use a WAL-consistent copy of the real DB).
import { createHash } from "node:crypto";
import { db } from "../src/db/client.js";
import { migrate } from "../src/db/migrate.js";

let pass = 0;
let fail = 0;
function check(label: string, cond: boolean, detail?: string) {
  if (cond) {
    pass++;
    console.log(`PASS  ${label}`);
  } else {
    fail++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

interface Snapshot {
  tables: string[];
  columns: Record<string, string[]>;
  indexes: Record<string, string[]>;
  rowCounts: Record<string, number>;
  dataHash: Record<string, string>;
}

function snapshot(): Snapshot {
  const tables = (
    db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as {
      name: string;
    }[]
  ).map((t) => t.name);

  const columns: Record<string, string[]> = {};
  const indexes: Record<string, string[]> = {};
  const rowCounts: Record<string, number> = {};
  const dataHash: Record<string, string> = {};

  for (const t of tables) {
    columns[t] = (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
    indexes[t] = (
      db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name=? ORDER BY name").all(t) as {
        name: string;
      }[]
    ).map((i) => i.name);
    rowCounts[t] = (db.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n;
    // Hash every row's full JSON, ordered by rowid — catches any silent value change.
    const rows = db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all();
    dataHash[t] = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  }
  return { tables, columns, indexes, rowCounts, dataHash };
}

function diffSnapshots(label: string, a: Snapshot, b: Snapshot) {
  check(`${label}: table list unchanged`, JSON.stringify(a.tables) === JSON.stringify(b.tables));
  for (const t of a.tables) {
    check(
      `${label}: ${t} columns unchanged`,
      JSON.stringify(a.columns[t]) === JSON.stringify(b.columns[t]),
      `before=${a.columns[t]} after=${b.columns[t]}`,
    );
    check(
      `${label}: ${t} indexes unchanged`,
      JSON.stringify(a.indexes[t]) === JSON.stringify(b.indexes[t]),
      `before=${a.indexes[t]} after=${b.indexes[t]}`,
    );
    check(`${label}: ${t} row count unchanged (${a.rowCounts[t]})`, a.rowCounts[t] === b.rowCounts[t]);
    check(`${label}: ${t} row data byte-identical`, a.dataHash[t] === b.dataHash[t]);
  }
}

// --- 1. First boot on this copy (may legitimately apply pending migrations once) ---
migrate();

// --- 2. Plant canary data exercising the previously-corrupted fields ---
const now = new Date().toISOString();
db.prepare(
  `INSERT INTO spaces (id, name, emoji, description, parent_space_id, color, created_at, updated_at)
   VALUES ('audit-parent', 'AuditParent', NULL, 'audit canary', NULL, NULL, ?, ?)`,
).run(now, now);
db.prepare(
  `INSERT INTO spaces (id, name, emoji, description, parent_space_id, color, created_at, updated_at)
   VALUES ('audit-sub', 'AuditSub', NULL, 'nested canary', 'audit-parent', '210', ?, ?)`,
).run(now, now);
db.prepare(
  `INSERT INTO folders (id, space_id, name, description, created_at, updated_at)
   VALUES ('audit-folder', 'audit-sub', 'AuditFolder', NULL, ?, ?)`,
).run(now, now);
db.prepare(
  `INSERT INTO items (id, url, platform, media_type, caption, space_id, folder_id, status, saved_at)
   VALUES ('audit-item', 'https://audit.example/x', 'Web', 'Link', 'audit item', 'audit-sub', 'audit-folder', 'saved', ?)`,
).run(now);

const before = snapshot();

// --- 3. Simulate 5 server restarts ---
for (let i = 0; i < 5; i++) migrate();

const after = snapshot();
diffSnapshots("after 5 restarts", before, after);

// --- 4. Explicitly re-verify the canaries (the fields the old bug wiped) ---
const sub = db.prepare("SELECT parent_space_id, color FROM spaces WHERE id='audit-sub'").get() as {
  parent_space_id: string | null;
  color: string | null;
};
check("canary sub-space kept parent_space_id", sub.parent_space_id === "audit-parent");
check("canary sub-space kept color", sub.color === "210");
const item = db.prepare("SELECT space_id, folder_id, status FROM items WHERE id='audit-item'").get() as {
  space_id: string | null;
  folder_id: string | null;
  status: string;
};
check("canary item kept space_id", item.space_id === "audit-sub");
check("canary item kept folder_id", item.folder_id === "audit-folder");
check("canary item kept status", item.status === "saved");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
