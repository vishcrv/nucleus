import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { detectPlatform } from "../core/detectPlatform.js";
import { fetchCaption } from "../core/fetchCaption.js";
import { splitFirstSentence } from "../core/splitCaption.js";
import { cacheImage } from "../core/cacheImage.js";
import { classifySpace } from "../core/classifySpace.js";
import { findOrCreateSpaceByName } from "./spaces.js";
import { getAutoMode } from "./settings.js";
import type { Folder, Item, Space } from "../types.js";

export const save = new Hono();

save.post("/", async (c) => {
  const body = await c.req.json<{ url?: string; space_id?: string }>();
  const url = body.url?.trim();
  const targetSpaceId = body.space_id?.trim();

  if (!url) {
    throw new ApiError(400, "invalid_url", "url is required");
  }

  if (targetSpaceId) {
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(targetSpaceId);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
    }
  }

  const existing = db.prepare("SELECT * FROM items WHERE url = ?").get(url) as Item | undefined;
  if (existing) {
    return c.json({ ...existing, duplicate: true });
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

  const item: Item = {
    id,
    url,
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
    saved_at: new Date().toISOString(),
  };

  if (targetSpaceId) {
    // Added directly from inside a space — bypass classification.
    item.space_id = targetSpaceId;
    item.status = "saved";
  } else if (caption) {
    const spaces = db.prepare("SELECT * FROM spaces ORDER BY created_at ASC").all() as Space[];
    const allFolders = db.prepare("SELECT * FROM folders ORDER BY created_at ASC").all() as Folder[];
    const foldersBySpaceId = new Map<string, Folder[]>();
    for (const folder of allFolders) {
      const list = foldersBySpaceId.get(folder.space_id) ?? [];
      list.push(folder);
      foldersBySpaceId.set(folder.space_id, list);
    }
    try {
      const { matched, matchedFolder, suggested } = await classifySpace(
        caption,
        platform,
        mediaType,
        spaces,
        foldersBySpaceId,
      );
      if (matched) {
        item.space_id = matched.id;
        item.status = "saved";
        if (matchedFolder) {
          item.folder_id = matchedFolder.id;
        }
      } else if (getAutoMode() && suggested) {
        item.space_id = findOrCreateSpaceByName(suggested).id;
        item.status = "saved";
      } else {
        item.suggested_space = suggested;
      }
    } catch (err) {
      console.error("classifySpace failed:", err);
    }
  }

  // Long captions (e.g. Instagram) often pack a whole post into the "title".
  // Keep the first sentence as the caption and move the rest into description.
  // Done after classification so the LLM still sees the full caption above.
  if (item.caption) {
    const { title, rest } = splitFirstSentence(item.caption);
    if (rest) {
      item.caption = title;
      if (!item.description) item.description = rest;
    }
  }

  db.prepare(
    `INSERT INTO items (id, url, platform, media_type, caption, author, description, notes, space_id, folder_id, thumbnail, suggested_space, status, saved_at)
     VALUES (@id, @url, @platform, @media_type, @caption, @author, @description, @notes, @space_id, @folder_id, @thumbnail, @suggested_space, @status, @saved_at)`,
  ).run(item);

  return c.json(item, 201);
});
