import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { detectPlatform } from "../core/detectPlatform.js";
import { fetchCaption } from "../core/fetchCaption.js";
import { normalizeUrl } from "../core/urlUtils.js";
import { splitFirstSentence } from "../core/splitCaption.js";
import { cacheImage } from "../core/cacheImage.js";
import { getSpacePath } from "./spaces.js";
import type { Item } from "../types.js";

export const save = new Hono();

save.post("/", async (c) => {
  const body = await c.req.json<{ url?: string; space_id?: string }>();
  const rawUrl = body.url?.trim();
  const targetSpaceId = body.space_id?.trim();

  if (!rawUrl) {
    throw new ApiError(400, "invalid_url", "url is required");
  }
  // Canonical form for dedup + storage — tracking params and Instagram's
  // plural/singular reel forms shouldn't create duplicate items.
  const url = normalizeUrl(rawUrl);

  if (targetSpaceId) {
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(targetSpaceId);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
    }
  }

  const existing = db.prepare("SELECT * FROM items WHERE url = ?").get(url) as Item | undefined;
  if (existing) {
    return c.json({ ...existing, duplicate: true, space_path: getSpacePath(existing.space_id) });
  }

  const detected = detectPlatform(url);
  let platform = detected.platform;
  const mediaType = detected.mediaType;

  const id = randomUUID();
  let caption: string | null = null;
  let thumbnail: string | null = null;
  let author: string | null = null;
  let description: string | null = null;
  try {
    const result = await fetchCaption(url, platform);
    caption = result.caption;
    thumbnail = result.thumbnail;
    author = result.author;
    description = result.description;
    // Refine a generic "Web" link to its real site name (e.g. "GitHub").
    if (platform === "Web" && result.siteName) {
      platform = result.siteName;
    }
  } catch (err) {
    console.error("fetchCaption failed:", err);
  }

  // Instagram thumbnails are signed URLs that expire — cache them locally so
  // they don't break over time. Other platforms use stable CDN URLs.
  if (platform === "Instagram") {
    thumbnail = await cacheImage(id, thumbnail);
  }

  const now = new Date().toISOString();
  const item: Item = {
    id,
    url,
    type: "url",
    platform,
    media_type: mediaType,
    caption,
    author,
    description,
    notes: null,
    space_id: null,
    folder_id: null,
    thumbnail,
    suggested_space: null,
    status: "pending_space",
    sort_order: null,
    saved_at: now,
    updated_at: now,
  };

  // Added directly from inside a space; everything else stays pending_space
  // for the external sort pass.
  if (targetSpaceId) {
    item.space_id = targetSpaceId;
    item.status = "saved";
  }

  // Long captions (e.g. Instagram) often pack a whole post into the "title".
  // Keep the first sentence as the caption and move the rest into description.
  if (item.caption) {
    const { title, rest } = splitFirstSentence(item.caption);
    if (rest) {
      item.caption = title;
      if (!item.description) item.description = rest;
    }
  }

  db.prepare(
    `INSERT INTO items (id, url, type, platform, media_type, caption, author, description, notes, space_id, folder_id, thumbnail, suggested_space, status, sort_order, saved_at, updated_at)
     VALUES (@id, @url, @type, @platform, @media_type, @caption, @author, @description, @notes, @space_id, @folder_id, @thumbnail, @suggested_space, @status, @sort_order, @saved_at, @updated_at)`,
  ).run(item);

  // Bump the space's activity timestamp so it sorts/reads as recently
  // updated — otherwise a space's "last updated" only ever reflects renames.
  if (item.space_id) {
    db.prepare("UPDATE spaces SET updated_at = ? WHERE id = ?").run(item.saved_at, item.space_id);
  }

  return c.json({ ...item, space_path: getSpacePath(item.space_id) }, 201);
});
