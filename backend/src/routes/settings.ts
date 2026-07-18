import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { MEDIA_DIR, assertValidImage, unlinkMedia } from "../core/cacheImage.js";

export const settings = new Hono();

function imageExt(file: File) {
  return file.type.includes("png") ? "png" : file.type.includes("webp") ? "webp" : "jpg";
}

function readSetting(key: string): unknown {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row ? JSON.parse(row.value) : undefined;
}

function writeSetting(key: string, value: unknown) {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, JSON.stringify(value));
}

export function getAutoMode(): boolean {
  const value = readSetting("auto_mode");
  return typeof value === "boolean" ? value : false;
}

// Registered ahead of the generic "/:key" route below so it isn't swallowed
// by it (Hono matches param routes for any single-segment path).
settings.get("/stats", (c) => {
  const row = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM items WHERE type = 'url') AS urls,
         (SELECT COUNT(*) FROM items WHERE type = 'note') AS notes,
         (SELECT COUNT(*) FROM spaces WHERE parent_space_id IS NULL) AS spaces,
         (SELECT COUNT(*) FROM spaces WHERE parent_space_id IS NOT NULL) AS sub_spaces,
         (SELECT COUNT(*) FROM folders) AS folders,
         (SELECT COUNT(*) FROM items WHERE status = 'archived') AS archived`,
    )
    .get();
  return c.json(row);
});

// Same upload recipe as items.ts's thumbnail endpoint: write the file into
// MEDIA_DIR and store the resulting /media path in the settings table.
settings.post("/wallpaper", async (c) => {
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    throw new ApiError(400, "invalid_file", "file is required");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  assertValidImage(buf);
  const filename = `wallpaper-${randomUUID()}.${imageExt(file)}`;
  writeFileSync(join(MEDIA_DIR, filename), buf);

  const value = `/media/${filename}`;
  unlinkMedia(readSetting("wallpaper") as string | null);
  writeSetting("wallpaper", value);
  return c.json({ value });
});

settings.delete("/wallpaper", (c) => {
  unlinkMedia(readSetting("wallpaper") as string | null);
  writeSetting("wallpaper", null);
  return c.json({ value: null });
});

settings.get("/:key", (c) => {
  const key = c.req.param("key");
  const value = readSetting(key);
  if (value === undefined && key === "auto_mode") {
    return c.json({ value: false });
  }
  return c.json({ value: value ?? null });
});

const ALLOWED_SETTING_KEYS = new Set(["auto_mode", "wallpaper"]);

settings.patch("/:key", async (c) => {
  const key = c.req.param("key");
  if (!ALLOWED_SETTING_KEYS.has(key)) {
    throw new ApiError(400, "invalid_key", `unknown setting key "${key}"`);
  }
  const body = await c.req.json<{ value: unknown }>();
  writeSetting(key, body.value);
  return c.json({ value: body.value });
});
