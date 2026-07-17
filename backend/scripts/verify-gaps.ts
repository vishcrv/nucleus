// Verifies the gap fixes from docs/audit/saving-architecture-audit.md:
// URL normalization + dedup, no-caption fallback, resolve folder-sort,
// updated_at bumps, re-classify endpoint, boot backup. Run against a
// scratch DATABASE_URL — makes a handful of real LLM calls.
import { existsSync } from "node:fs";
import { Hono } from "hono";
import { migrate } from "../src/db/migrate.js";
import { normalizeUrl, urlFallbackText } from "../src/core/urlUtils.js";
migrate();

const { spaces: spacesRouter } = await import("../src/routes/spaces.js");
const { items: itemsRouter } = await import("../src/routes/items.js");
const { save: saveRouter } = await import("../src/routes/save.js");
const { folders: foldersRouter } = await import("../src/routes/folders.js");
const { errorResponse } = await import("../src/lib/errors.js");
const { db } = await import("../src/db/client.js");

const app = new Hono();
app.onError((err, c) => errorResponse(c, err));
app.route("/spaces", spacesRouter);
app.route("/items", itemsRouter);
app.route("/save", saveRouter);
app.route("/folders", foldersRouter);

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
async function post(path: string, body?: unknown) {
  const res = await app.request(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
}

// --- 1. normalizeUrl unit checks ---
check(
  "normalizeUrl strips tracking params",
  normalizeUrl("https://example.com/a?utm_source=x&keep=1&fbclid=y") === "https://example.com/a?keep=1",
  normalizeUrl("https://example.com/a?utm_source=x&keep=1&fbclid=y"),
);
check(
  "normalizeUrl canonicalizes instagram /reels/",
  normalizeUrl("https://www.instagram.com/reels/ABC/?igsh=z") === "https://www.instagram.com/reel/ABC/",
  normalizeUrl("https://www.instagram.com/reels/ABC/?igsh=z"),
);
check("normalizeUrl passes through unparseable input", normalizeUrl("not a url") === "not a url");
check("urlFallbackText: hostname+path words", urlFallbackText("https://www.aura.build/ai-pages") === "aura build ai pages");

// --- 2. dedup across tracking-param variants ---
const { json: space } = await post("/spaces", { name: "GapTest" });
const first = await post("/save", { url: "http://localhost:1/x?utm_source=t", space_id: space.id });
check("first save -> 201", first.status === 201);
const second = await post("/save", { url: "http://localhost:1/x", space_id: space.id });
check("tracking-param variant dedupes", second.json?.duplicate === true);

// --- 3. no-caption fallback classification (scrape fails on localhost:1) ---
const { json: bakingSpace } = await post("/spaces", { name: "Sourdough", description: "bread baking" });
const fb = await post("/save", { url: "http://localhost:1/sourdough-bread-recipe" });
check("no-caption save -> 201 (fallback text used, no crash)", fb.status === 201);
console.log(`      (fallback classify outcome: space_id=${fb.json?.space_id} suggested=${fb.json?.suggested_space})`);

// --- 4. resolve folder-sort + updated_at bump ---
const { json: cook } = await post("/spaces", { name: "Cooking", description: "recipes" });
await post("/folders", { space_id: cook.id, name: "Baking" });
db.prepare(
  `INSERT INTO items (id, url, platform, media_type, caption, status, saved_at)
   VALUES ('gap-resolve', 'http://localhost:1/r', 'Web', 'Link', 'A guide to baking sourdough bread with perfect crust', 'pending_space', ?)`,
).run(new Date().toISOString());
const cookBefore = (db.prepare("SELECT updated_at FROM spaces WHERE id=?").get(cook.id) as { updated_at: string }).updated_at;
await new Promise((r) => setTimeout(r, 20));
const resolved = await post("/items/gap-resolve/resolve", { action: "existing", spaceId: cook.id });
check("resolve -> saved into space", resolved.json?.status === "saved" && resolved.json?.space_id === cook.id);
console.log(`      (resolve folder-sort outcome: folder_id=${resolved.json?.folder_id})`);
const cookAfter = (db.prepare("SELECT updated_at FROM spaces WHERE id=?").get(cook.id) as { updated_at: string }).updated_at;
check("resolve bumps space updated_at", cookAfter !== cookBefore);

// --- 5. PATCH move bumps target space updated_at ---
const { json: dest } = await post("/spaces", { name: "MoveDest" });
const destBefore = (db.prepare("SELECT updated_at FROM spaces WHERE id=?").get(dest.id) as { updated_at: string }).updated_at;
await new Promise((r) => setTimeout(r, 20));
const moveRes = await app.request("/items/gap-resolve", {
  method: "PATCH",
  body: JSON.stringify({ space_id: dest.id }),
});
check("PATCH move -> 200", moveRes.status === 200);
const destAfter = (db.prepare("SELECT updated_at FROM spaces WHERE id=?").get(dest.id) as { updated_at: string }).updated_at;
check("PATCH move bumps target space updated_at", destAfter !== destBefore);

// --- 6. re-classify endpoint ---
db.prepare(
  `INSERT INTO items (id, url, platform, media_type, caption, status, saved_at)
   VALUES ('gap-retry', 'http://localhost:1/q', 'Web', 'Link', 'Step by step sourdough bread baking for beginners', 'pending_space', ?)`,
).run(new Date().toISOString());
const reclass = await post("/items/gap-retry/classify");
check("re-classify -> 200", reclass.status === 200);
check(
  "re-classify sorted the item (or left a suggestion)",
  reclass.json?.space_id != null || reclass.json?.suggested_space != null,
  JSON.stringify({ space_id: reclass.json?.space_id, suggested: reclass.json?.suggested_space }),
);
console.log(`      (re-classify outcome: space_id=${reclass.json?.space_id} folder_id=${reclass.json?.folder_id})`);

// --- 7. boot backup file exists ---
const dbPath = process.env.DATABASE_URL ?? "./nucleus.db";
check("migrate() created a .bak backup", existsSync(`${dbPath}.bak`));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
