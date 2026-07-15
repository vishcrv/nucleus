import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import type { Space } from "../types.js";

export const spaces = new Hono();

export function findOrCreateSpaceByName(name: string): Space {
  const existing = db.prepare("SELECT * FROM spaces WHERE name = ?").get(name) as Space | undefined;
  if (existing) return existing;

  const now = new Date().toISOString();
  const space: Space = {
    id: randomUUID(),
    name,
    emoji: null,
    description: null,
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @created_at, @updated_at)`,
  ).run(space);
  return space;
}

spaces.get("/", (c) => {
  const rows = db.prepare("SELECT * FROM spaces ORDER BY created_at ASC").all() as Space[];
  return c.json(rows);
});

spaces.post("/", async (c) => {
  const body = await c.req.json<{ id?: string; name?: string; emoji?: string; description?: string }>();

  if (!body.name || !body.name.trim()) {
    throw new ApiError(400, "invalid_name", "name is required");
  }

  const existing = db.prepare("SELECT id FROM spaces WHERE name = ?").get(body.name.trim());
  if (existing) {
    throw new ApiError(409, "duplicate_name", `A space named "${body.name}" already exists`);
  }

  const now = new Date().toISOString();
  const space: Space = {
    id: body.id ?? randomUUID(),
    name: body.name.trim(),
    emoji: body.emoji ?? null,
    description: body.description ?? null,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @created_at, @updated_at)`,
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
    const nameTaken = db.prepare("SELECT id FROM spaces WHERE name = ? AND id != ?").get(trimmedName, id);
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
    db.prepare("UPDATE items SET space_id = NULL, status = 'pending_space' WHERE space_id = ?").run(spaceId);
    db.prepare("DELETE FROM spaces WHERE id = ?").run(spaceId);
  });
  deleteSpace(id);

  return c.body(null, 204);
});
