import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import type { Folder } from "../types.js";

export const folders = new Hono();

export function findOrCreateFolderByName(spaceId: string, name: string): Folder {
  const existing = db
    .prepare("SELECT * FROM folders WHERE space_id = ? AND name = ?")
    .get(spaceId, name) as Folder | undefined;
  if (existing) return existing;

  const now = new Date().toISOString();
  const folder: Folder = {
    id: randomUUID(),
    space_id: spaceId,
    name,
    description: null,
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    `INSERT INTO folders (id, space_id, name, description, created_at, updated_at)
     VALUES (@id, @space_id, @name, @description, @created_at, @updated_at)`,
  ).run(folder);
  return folder;
}

folders.get("/", (c) => {
  const spaceId = c.req.query("space_id");

  // No space_id: return every folder (used by cross-space search).
  const rows = spaceId
    ? (db.prepare("SELECT * FROM folders WHERE space_id = ? ORDER BY created_at ASC").all(spaceId) as Folder[])
    : (db.prepare("SELECT * FROM folders ORDER BY created_at ASC").all() as Folder[]);
  return c.json(rows);
});

folders.post("/", async (c) => {
  const body = await c.req.json<{ space_id?: string; name?: string; description?: string }>();

  if (!body.space_id) {
    throw new ApiError(400, "invalid_space_id", "space_id is required");
  }
  const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(body.space_id);
  if (!space) {
    throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
  }

  if (!body.name || !body.name.trim()) {
    throw new ApiError(400, "invalid_name", "name is required");
  }
  const name = body.name.trim();

  const existing = db
    .prepare("SELECT id FROM folders WHERE space_id = ? AND name = ?")
    .get(body.space_id, name);
  if (existing) {
    throw new ApiError(409, "duplicate_name", `A folder named "${name}" already exists in this space`);
  }

  const now = new Date().toISOString();
  const folder: Folder = {
    id: randomUUID(),
    space_id: body.space_id,
    name,
    description: body.description ?? null,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO folders (id, space_id, name, description, created_at, updated_at)
     VALUES (@id, @space_id, @name, @description, @created_at, @updated_at)`,
  ).run(folder);

  return c.json(folder, 201);
});

folders.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ name?: string; description?: string; space_id?: string }>();

  const existing = db.prepare("SELECT * FROM folders WHERE id = ?").get(id) as Folder | undefined;
  if (!existing) {
    throw new ApiError(404, "not_found", "Folder not found");
  }

  let spaceId = existing.space_id;
  if (body.space_id !== undefined) {
    if (!body.space_id) {
      throw new ApiError(400, "invalid_space_id", "space_id is required");
    }
    const space = db.prepare("SELECT id FROM spaces WHERE id = ?").get(body.space_id);
    if (!space) {
      throw new ApiError(400, "invalid_space_id", "space_id does not reference an existing space");
    }
    spaceId = body.space_id;
  }

  const trimmedName = body.name?.trim();
  const finalName = trimmedName || existing.name;
  if (trimmedName !== existing.name || spaceId !== existing.space_id) {
    const nameTaken = db
      .prepare("SELECT id FROM folders WHERE space_id = ? AND name = ? AND id != ?")
      .get(spaceId, finalName, id);
    if (nameTaken) {
      throw new ApiError(409, "duplicate_name", `A folder named "${finalName}" already exists in this space`);
    }
  }

  const updated: Folder = {
    ...existing,
    name: finalName,
    description: body.description !== undefined ? body.description : existing.description,
    space_id: spaceId,
    updated_at: new Date().toISOString(),
  };

  const movingSpaces = spaceId !== existing.space_id;
  const applyUpdate = db.transaction(() => {
    db.prepare(
      `UPDATE folders SET name = @name, description = @description, space_id = @space_id, updated_at = @updated_at
       WHERE id = @id`,
    ).run(updated);
    // Items keep their own space_id independent of their folder's — moving
    // the folder to another space has to carry its items along too, or
    // they'd be left pointing at a folder no longer in their space.
    if (movingSpaces) {
      db.prepare("UPDATE items SET space_id = ? WHERE folder_id = ?").run(spaceId, id);
    }
  });
  applyUpdate();

  return c.json(updated);
});

folders.delete("/:id", (c) => {
  const id = c.req.param("id");

  const existing = db.prepare("SELECT id FROM folders WHERE id = ?").get(id);
  if (!existing) {
    throw new ApiError(404, "not_found", "Folder not found");
  }

  const deleteFolder = db.transaction((folderId: string) => {
    db.prepare("UPDATE items SET folder_id = NULL WHERE folder_id = ?").run(folderId);
    db.prepare("DELETE FROM folders WHERE id = ?").run(folderId);
  });
  deleteFolder(id);

  return c.body(null, 204);
});
