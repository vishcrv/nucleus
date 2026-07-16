import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import type { Space } from "../types.js";

export const spaces = new Hono();

export function findOrCreateSpaceByName(name: string): Space {
  const existing = db
    .prepare("SELECT * FROM spaces WHERE name = ? AND parent_space_id IS NULL")
    .get(name) as Space | undefined;
  if (existing) return existing;

  const now = new Date().toISOString();
  const space: Space = {
    id: randomUUID(),
    name,
    emoji: null,
    description: null,
    parent_space_id: null,
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, parent_space_id, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @parent_space_id, @created_at, @updated_at)`,
  ).run(space);
  return space;
}

spaces.get("/", (c) => {
  const parentSpaceId = c.req.query("parent_space_id");
  const rows = parentSpaceId
    ? (db.prepare("SELECT * FROM spaces WHERE parent_space_id = ? ORDER BY created_at ASC").all(parentSpaceId) as Space[])
    : (db.prepare("SELECT * FROM spaces ORDER BY created_at ASC").all() as Space[]);
  return c.json(rows);
});

spaces.post("/", async (c) => {
  const body = await c.req.json<{
    id?: string;
    name?: string;
    emoji?: string;
    description?: string;
    parent_space_id?: string;
  }>();

  if (!body.name || !body.name.trim()) {
    throw new ApiError(400, "invalid_name", "name is required");
  }

  let parentSpaceId: string | null = null;
  if (body.parent_space_id) {
    const parent = db.prepare("SELECT id, parent_space_id FROM spaces WHERE id = ?").get(body.parent_space_id) as
      | { id: string; parent_space_id: string | null }
      | undefined;
    if (!parent) {
      throw new ApiError(400, "invalid_parent_space_id", "parent_space_id does not reference an existing space");
    }
    if (parent.parent_space_id !== null) {
      throw new ApiError(400, "nesting_too_deep", "Sub-spaces cannot have their own sub-spaces");
    }
    parentSpaceId = parent.id;
  }

  const name = body.name.trim();
  const existing = db
    .prepare("SELECT id FROM spaces WHERE name = ? AND COALESCE(parent_space_id, '') = COALESCE(?, '')")
    .get(name, parentSpaceId);
  if (existing) {
    throw new ApiError(
      409,
      "duplicate_name",
      `A space named "${name}" already exists${parentSpaceId ? " in this space" : ""}`,
    );
  }

  const now = new Date().toISOString();
  const space: Space = {
    id: body.id ?? randomUUID(),
    name,
    emoji: body.emoji ?? null,
    description: body.description ?? null,
    parent_space_id: parentSpaceId,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, parent_space_id, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @parent_space_id, @created_at, @updated_at)`,
  ).run(space);

  return c.json(space, 201);
});

spaces.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ name?: string; emoji?: string; description?: string }>();

  const existing = db.prepare("SELECT * FROM spaces WHERE id = ?").get(id) as Space | undefined;
  if (!existing) {
    throw new ApiError(404, "not_found", "Space not found");
  }

  const trimmedName = body.name?.trim();
  if (trimmedName && trimmedName !== existing.name) {
    const nameTaken = db
      .prepare("SELECT id FROM spaces WHERE name = ? AND id != ? AND COALESCE(parent_space_id, '') = COALESCE(?, '')")
      .get(trimmedName, id, existing.parent_space_id);
    if (nameTaken) {
      throw new ApiError(409, "duplicate_name", `A space named "${body.name}" already exists`);
    }
  }

  const updated: Space = {
    ...existing,
    name: trimmedName || existing.name,
    emoji: body.emoji !== undefined ? body.emoji : existing.emoji,
    description: body.description !== undefined ? body.description : existing.description,
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `UPDATE spaces SET name = @name, emoji = @emoji, description = @description, updated_at = @updated_at
     WHERE id = @id`,
  ).run(updated);

  return c.json(updated);
});

spaces.delete("/:id", (c) => {
  const id = c.req.param("id");

  const existing = db.prepare("SELECT id FROM spaces WHERE id = ?").get(id);
  if (!existing) {
    throw new ApiError(404, "not_found", "Space not found");
  }

  const deleteSpace = db.transaction((spaceId: string) => {
    const subSpaceIds = (
      db.prepare("SELECT id FROM spaces WHERE parent_space_id = ?").all(spaceId) as { id: string }[]
    ).map((r) => r.id);
    for (const sid of [spaceId, ...subSpaceIds]) {
      db.prepare(
        "UPDATE items SET space_id = NULL, folder_id = NULL, status = 'pending_space' WHERE space_id = ?",
      ).run(sid);
    }
    // Sub-space rows themselves cascade via the parent_space_id FK.
    db.prepare("DELETE FROM spaces WHERE id = ?").run(spaceId);
  });
  deleteSpace(id);

  return c.body(null, 204);
});
