import { Hono } from "hono";
import { db } from "../db/client.js";

export const settings = new Hono();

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

settings.get("/:key", (c) => {
  const key = c.req.param("key");
  const value = readSetting(key);
  if (value === undefined && key === "auto_mode") {
    return c.json({ value: false });
  }
  return c.json({ value: value ?? null });
});

settings.patch("/:key", async (c) => {
  const key = c.req.param("key");
  const body = await c.req.json<{ value: unknown }>();
  writeSetting(key, body.value);
  return c.json({ value: body.value });
});
