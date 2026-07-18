import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { classifySpace } from "../core/classifySpace.js";
import { fetchCaption } from "../core/fetchCaption.js";
import { splitFirstSentence } from "../core/splitCaption.js";
import { urlFallbackText } from "../core/urlUtils.js";
import { MEDIA_DIR, assertValidImage, unlinkMedia } from "../core/cacheImage.js";
import { findOrCreateSpaceByName } from "./spaces.js";
import type { Folder, Item, ItemImage, Space } from "../types.js";

function imageExt(file: File) {
  return file.type.includes("png") ? "png" : file.type.includes("webp") ? "webp" : "jpg";
}

function touchSpace(spaceId: string) {
  db.prepare("UPDATE spaces SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), spaceId);
}

export const items = new Hono();

items.get("/", (c) => {
  const spaceId = c.req.query("space_id");
  const status = c.req.query("status");
  const q = c.req.query("q");

  const conditions: string[] = [];
  const params: Record<string, string> = {};

  if (spaceId) {
    conditions.push("space_id = @space_id");
    params.space_id = spaceId;
  }
  if (status) {
    conditions.push("status = @status");
    params.status = status;
  }
  if (q && q.trim()) {
    conditions.push(
      "(caption LIKE @q ESCAPE '\\' OR author LIKE @q ESCAPE '\\' OR url LIKE @q ESCAPE '\\' " +
        "OR notes LIKE @q ESCAPE '\\' OR description LIKE @q ESCAPE '\\')",
    );
    params.q = `%${q.trim().replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = q ? "LIMIT 50" : "";
  const rows = db
    .prepare(`SELECT * FROM items ${where} ORDER BY saved_at DESC ${limit}`)
    .all(params) as Item[];

  if (rows.length) {
    const placeholders = rows.map(() => "?").join(",");
    const images = db
      .prepare(`SELECT * FROM item_images WHERE item_id IN (${placeholders}) ORDER BY item_id, sort_order ASC`)
      .all(...rows.map((r) => r.id)) as ItemImage[];
    const byItem = new Map<string, ItemImage[]>();
    for (const img of images) {
      const list = byItem.get(img.item_id) ?? [];
      list.push(img);
      byItem.set(img.item_id, list);
    }
    for (const row of rows) {
      (row as Item & { images: ItemImage[] }).images = byItem.get(row.id) ?? [];
    }
  }

  return c.json(rows);
});

// Creates a text-only "note" item — no URL, bypasses the save/classify pipeline.
items.post("/note", async (c) => {
  const body = await c.req.json<{ space_id?: string; folder_id?: string | null }>();

  if (body.space_id) {
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(body.space_id);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
    }
  }

  const now = new Date().toISOString();
  const item: Item = {
    id: randomUUID(),
    url: null,
    type: "note",
    platform: "note",
    media_type: "note",
    caption: null,
    author: null,
    description: null,
    notes: null,
    space_id: body.space_id ?? null,
    folder_id: body.folder_id ?? null,
    thumbnail: null,
    suggested_space: null,
    status: "saved",
    sort_order: null,
    saved_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO items (id, url, type, platform, media_type, caption, author, description, notes, space_id, folder_id, thumbnail, suggested_space, status, sort_order, saved_at, updated_at)
     VALUES (@id, @url, @type, @platform, @media_type, @caption, @author, @description, @notes, @space_id, @folder_id, @thumbnail, @suggested_space, @status, @sort_order, @saved_at, @updated_at)`,
  ).run(item);

  if (item.space_id) touchSpace(item.space_id);

  return c.json({ ...item, images: [] }, 201);
});

// Custom drag-and-drop ordering: assigns sort_order = array index for each
// id, in whatever order the frontend hands over (a full reorder of the
// dragged container's contents, not a single-item move).
items.post("/reorder", async (c) => {
  const body = await c.req.json<{ ids: string[] }>();
  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    throw new ApiError(400, "invalid_ids", "ids must be a non-empty array");
  }
  const placeholders = body.ids.map(() => "?").join(",");
  const found = db.prepare(`SELECT id FROM items WHERE id IN (${placeholders})`).all(...body.ids) as {
    id: string;
  }[];
  if (found.length !== body.ids.length) {
    throw new ApiError(400, "invalid_ids", "one or more ids do not exist");
  }
  const setOrder = db.prepare("UPDATE items SET sort_order = ? WHERE id = ?");
  db.transaction(() => {
    body.ids.forEach((id, index) => setOrder.run(index, id));
  })();
  return c.json({ ok: true });
});

// Partial update: caption (edit), space_id (move), status (archive/unarchive).
items.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    caption?: string;
    description?: string;
    notes?: string;
    space_id?: string;
    folder_id?: string | null;
    status?: string;
  }>();

  const item = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as Item | undefined;
  if (!item) {
    throw new ApiError(404, "not_found", "Item not found");
  }

  const fields: string[] = [];
  const params: Record<string, unknown> = { id };

  if (body.space_id !== undefined) {
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(body.space_id);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
    }
    fields.push("space_id = @space_id");
    params.space_id = body.space_id;
  }

  if (body.folder_id !== undefined) {
    if (body.folder_id === null) {
      fields.push("folder_id = NULL");
    } else {
      const folder = db.prepare("SELECT id, space_id FROM folders WHERE id = ?").get(body.folder_id) as
        | { id: string; space_id: string }
        | undefined;
      if (!folder) {
        throw new ApiError(400, "invalid_folder_id", "folder_id does not reference an existing folder");
      }
      const effectiveSpaceId = body.space_id !== undefined ? body.space_id : item.space_id;
      if (folder.space_id !== effectiveSpaceId) {
        throw new ApiError(400, "folder_space_mismatch", "folder does not belong to the item's space");
      }
      fields.push("folder_id = @folder_id");
      params.folder_id = body.folder_id;
    }
  } else if (body.space_id !== undefined && body.space_id !== item.space_id) {
    // Moving to a different space invalidates any folder assignment from the old space.
    fields.push("folder_id = NULL");
  }

  if (body.caption !== undefined) {
    fields.push("caption = @caption");
    params.caption = body.caption.trim() || null;
  }

  if (body.description !== undefined) {
    fields.push("description = @description");
    params.description = body.description.trim() || null;
  }

  if (body.notes !== undefined) {
    fields.push("notes = @notes");
    params.notes = body.notes || null;
  }

  if (body.status !== undefined) {
    if (body.status !== "saved" && body.status !== "archived") {
      throw new ApiError(400, "invalid_status", "status must be 'saved' or 'archived'");
    }
    fields.push("status = @status");
    params.status = body.status;
  }

  if (fields.length === 0) {
    throw new ApiError(400, "no_fields", "no updatable fields provided");
  }

  fields.push("updated_at = @updated_at");
  params.updated_at = new Date().toISOString();

  db.prepare(`UPDATE items SET ${fields.join(", ")} WHERE id = @id`).run(params);

  // Moving an item into a space counts as activity on that space.
  if (body.space_id !== undefined && body.space_id !== item.space_id) {
    touchSpace(body.space_id);
  }

  const updated = db.prepare("SELECT * FROM items WHERE id = ?").get(id);
  return c.json(updated);
});

// Custom thumbnail upload. Filename carries a "-custom" marker so the
// frontend can tell a user-uploaded image apart from a scraped one and
// render it with object-fit: contain instead of cover.
items.post("/:id/thumbnail", async (c) => {
  const id = c.req.param("id");
  const item = db.prepare("SELECT id, thumbnail FROM items WHERE id = ?").get(id) as
    | { id: string; thumbnail: string | null }
    | undefined;
  if (!item) {
    throw new ApiError(404, "not_found", "Item not found");
  }

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    throw new ApiError(400, "invalid_file", "file is required");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  assertValidImage(buf);
  const filename = `${id}-custom.${imageExt(file)}`;
  unlinkMedia(item.thumbnail);
  writeFileSync(join(MEDIA_DIR, filename), buf);

  const thumbnail = `/media/${filename}`;
  db.prepare("UPDATE items SET thumbnail = ?, updated_at = ? WHERE id = ?").run(
    thumbnail,
    new Date().toISOString(),
    id,
  );
  return c.json(db.prepare("SELECT * FROM items WHERE id = ?").get(id));
});

// Multi-image gallery, primarily for note cards. Accepts one or more files
// under the "files" field and appends them after any existing images.
items.post("/:id/images", async (c) => {
  const id = c.req.param("id");
  const item = db.prepare("SELECT id FROM items WHERE id = ?").get(id);
  if (!item) {
    throw new ApiError(404, "not_found", "Item not found");
  }

  const body = await c.req.parseBody({ all: true });
  const raw = body.files ?? body.file;
  const files = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((f): f is File => f instanceof File);
  if (!files.length) {
    throw new ApiError(400, "invalid_file", "at least one file is required");
  }

  const { m: maxOrder } = db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM item_images WHERE item_id = ?")
    .get(id) as { m: number };
  if (maxOrder + 1 + files.length > 20) {
    throw new ApiError(400, "too_many_images", "an item can have at most 20 gallery images");
  }
  const insert = db.prepare(
    "INSERT INTO item_images (id, item_id, path, sort_order, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  const now = new Date().toISOString();

  let order = maxOrder;
  for (const file of files) {
    order += 1;
    const imageId = randomUUID();
    const buf = Buffer.from(await file.arrayBuffer());
    assertValidImage(buf);
    const filename = `${imageId}.${imageExt(file)}`;
    writeFileSync(join(MEDIA_DIR, filename), buf);
    insert.run(imageId, id, `/media/${filename}`, order, now);
  }

  db.prepare("UPDATE items SET updated_at = ? WHERE id = ?").run(now, id);

  const images = db.prepare("SELECT * FROM item_images WHERE item_id = ? ORDER BY sort_order ASC").all(id);
  return c.json(images, 201);
});

items.delete("/:id/images/:imageId", (c) => {
  const id = c.req.param("id");
  const imageId = c.req.param("imageId");

  const existing = db.prepare("SELECT id, path FROM item_images WHERE id = ? AND item_id = ?").get(imageId, id) as
    | { id: string; path: string }
    | undefined;
  if (!existing) {
    throw new ApiError(404, "not_found", "Image not found");
  }

  unlinkMedia(existing.path);
  db.prepare("DELETE FROM item_images WHERE id = ?").run(imageId);
  db.prepare("UPDATE items SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
  return c.body(null, 204);
});

items.post("/:id/resolve", async (c) => {
  const id = c.req.param("id");
  const item = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as Item | undefined;
  if (!item) {
    throw new ApiError(404, "not_found", "Item not found");
  }
  if (item.status !== "pending_space") {
    throw new ApiError(400, "not_pending", "Item is not pending");
  }

  const body = await c.req.json<{ action: string; spaceName?: string; spaceId?: string }>();

  if (body.action === "decline") {
    db.prepare("UPDATE items SET suggested_space = NULL WHERE id = ?").run(id);
    return c.json(db.prepare("SELECT * FROM items WHERE id = ?").get(id));
  }

  let spaceId: string;
  if (body.action === "existing") {
    if (!body.spaceId) {
      throw new ApiError(400, "invalid_space_id", "spaceId is required");
    }
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(body.spaceId);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "spaceId does not reference an existing space");
    }
    spaceId = body.spaceId;
  } else if (body.action === "accept" || body.action === "custom") {
    const name = (body.action === "accept" ? item.suggested_space : body.spaceName)?.trim();
    if (!name) {
      throw new ApiError(400, "invalid_name", "spaceName is required");
    }
    spaceId = findOrCreateSpaceByName(name).id;
  } else {
    throw new ApiError(400, "invalid_action", "action must be one of accept, custom, existing, decline");
  }

  // Auto-saves get folder-sorted by the classifier; give resolved items the
  // same treatment when the target space has folders and there's a caption
  // to match against. Non-fatal — the resolve still succeeds without it.
  let folderId: string | null = null;
  const targetFolders = db
    .prepare("SELECT * FROM folders WHERE space_id = ? ORDER BY created_at ASC")
    .all(spaceId) as Folder[];
  if (targetFolders.length && item.caption) {
    try {
      const targetSpace = db.prepare("SELECT * FROM spaces WHERE id = ?").get(spaceId) as Space;
      const { matchedFolder } = await classifySpace(
        item.caption,
        item.platform,
        item.media_type,
        [targetSpace],
        new Map([[spaceId, targetFolders]]),
      );
      folderId = matchedFolder?.id ?? null;
    } catch (err) {
      console.error("resolve folder-match failed:", err);
    }
  }

  db.prepare(
    "UPDATE items SET space_id = ?, folder_id = ?, status = 'saved', suggested_space = NULL, updated_at = ? WHERE id = ?",
  ).run(spaceId, folderId, new Date().toISOString(), id);
  touchSpace(spaceId);
  return c.json(db.prepare("SELECT * FROM items WHERE id = ?").get(id));
});

// Retry sorting for an item whose classification failed or was skipped
// (LLM error, scrape-blocked site, etc.). Re-fetches the caption if missing,
// re-runs the classifier, and applies the result. Falls back to URL tokens
// when no caption can be fetched, mirroring the save pipeline.
items.post("/:id/classify", async (c) => {
  const id = c.req.param("id");
  const item = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as Item | undefined;
  if (!item) {
    throw new ApiError(404, "not_found", "Item not found");
  }
  if (!item.url) {
    throw new ApiError(400, "not_a_url_item", "Notes can't be classified — they have no URL");
  }

  let caption = item.caption;
  if (!caption) {
    try {
      const result = await fetchCaption(item.url, item.platform);
      if (result.caption) {
        caption = result.caption;
        db.prepare(
          `UPDATE items SET caption = ?, thumbnail = COALESCE(thumbnail, ?), author = COALESCE(author, ?), description = COALESCE(description, ?) WHERE id = ?`,
        ).run(result.caption, result.thumbnail, result.author, result.description, id);
      }
    } catch (err) {
      console.error("re-classify fetchCaption failed:", err);
    }
  }

  const classifyText = caption ?? urlFallbackText(item.url);
  if (!classifyText) {
    throw new ApiError(400, "no_signal", "Nothing to classify — no caption and the URL yields no usable text");
  }

  const spaces = db.prepare("SELECT * FROM spaces ORDER BY created_at ASC").all() as Space[];
  const allFolders = db.prepare("SELECT * FROM folders ORDER BY created_at ASC").all() as Folder[];
  const foldersBySpaceId = new Map<string, Folder[]>();
  for (const folder of allFolders) {
    const list = foldersBySpaceId.get(folder.space_id) ?? [];
    list.push(folder);
    foldersBySpaceId.set(folder.space_id, list);
  }

  const { matched, matchedFolder, suggested } = await classifySpace(
    classifyText,
    item.platform,
    item.media_type,
    spaces,
    foldersBySpaceId,
  );

  if (matched) {
    db.prepare(
      "UPDATE items SET space_id = ?, folder_id = ?, status = 'saved', suggested_space = NULL, updated_at = ? WHERE id = ?",
    ).run(matched.id, matchedFolder?.id ?? null, new Date().toISOString(), id);
    touchSpace(matched.id);
  } else {
    db.prepare("UPDATE items SET suggested_space = ? WHERE id = ?").run(suggested, id);
  }

  // Keep stored captions in the same split shape the save pipeline produces.
  const current = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as Item;
  if (current.caption) {
    const { title, rest } = splitFirstSentence(current.caption);
    if (rest) {
      db.prepare("UPDATE items SET caption = ?, description = COALESCE(description, ?) WHERE id = ?").run(
        title,
        rest,
        id,
      );
    }
  }

  return c.json(db.prepare("SELECT * FROM items WHERE id = ?").get(id));
});

items.delete("/:id", (c) => {
  const id = c.req.param("id");

  const existing = db.prepare("SELECT id, thumbnail FROM items WHERE id = ?").get(id) as
    | { id: string; thumbnail: string | null }
    | undefined;
  if (!existing) {
    throw new ApiError(404, "not_found", "Item not found");
  }

  const images = db.prepare("SELECT path FROM item_images WHERE item_id = ?").all(id) as { path: string }[];

  // Foreign keys aren't PRAGMA-enabled on this connection, so the
  // item_images ON DELETE CASCADE never actually fires — clean up explicitly.
  db.prepare("DELETE FROM item_images WHERE item_id = ?").run(id);
  db.prepare("DELETE FROM items WHERE id = ?").run(id);

  unlinkMedia(existing.thumbnail);
  for (const img of images) unlinkMedia(img.path);

  return c.body(null, 204);
});
