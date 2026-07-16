import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { findOrCreateSpaceByName } from "./spaces.js";
import type { Item } from "../types.js";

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
    conditions.push("(caption LIKE @q ESCAPE '\\' OR author LIKE @q ESCAPE '\\' OR url LIKE @q ESCAPE '\\')");
    params.q = `%${q.trim().replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = q ? "LIMIT 50" : "";
  const rows = db
    .prepare(`SELECT * FROM items ${where} ORDER BY saved_at DESC ${limit}`)
    .all(params) as Item[];
  return c.json(rows);
});

// Partial update: caption (edit), space_id (move), status (archive/unarchive).
items.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    caption?: string;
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

  db.prepare(`UPDATE items SET ${fields.join(", ")} WHERE id = @id`).run(params);

  const updated = db.prepare("SELECT * FROM items WHERE id = ?").get(id);
  return c.json(updated);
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

  db.prepare("UPDATE items SET space_id = ?, status = 'saved', suggested_space = NULL WHERE id = ?").run(
    spaceId,
    id,
  );
  return c.json(db.prepare("SELECT * FROM items WHERE id = ?").get(id));
});

items.delete("/:id", (c) => {
  const id = c.req.param("id");

  const existing = db.prepare("SELECT id FROM items WHERE id = ?").get(id);
  if (!existing) {
    throw new ApiError(404, "not_found", "Item not found");
  }

  db.prepare("DELETE FROM items WHERE id = ?").run(id);
  return c.body(null, 204);
});
