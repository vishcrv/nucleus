import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import type { Space } from "../types.js";

export const spaces = new Hono();

// Sub-space cards can have a custom accent color, stored as either a bare
// hue "h" (legacy — pre-dates adjustable saturation/lightness) or "h,s,l".
function parseColor(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value === "") return null;
  const parts = value.split(",").map(Number);
  if (parts.length !== 1 && parts.length !== 3) {
    throw new ApiError(400, "invalid_color", "color must be \"h\" or \"h,s,l\"");
  }
  const [h, s, l] = parts;
  if (!Number.isInteger(h) || h < 0 || h > 359) {
    throw new ApiError(400, "invalid_color", "hue must be an integer between 0 and 359");
  }
  if (parts.length === 3) {
    for (const [name, n] of [["saturation", s], ["lightness", l]] as const) {
      if (!Number.isInteger(n) || n < 0 || n > 100) {
        throw new ApiError(400, "invalid_color", `${name} must be an integer between 0 and 100`);
      }
    }
  }
  return parts.join(",");
}

const VALID_PATTERNS = new Set(["grain", "dots", "lines", "grid"]);

// Optional texture overlay for a card's color — kept separate from `color`
// (rather than folded into that string) so the two can be validated and
// cleared independently.
function parsePattern(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!VALID_PATTERNS.has(value)) {
    throw new ApiError(400, "invalid_pattern", `pattern must be one of: ${[...VALID_PATTERNS].join(", ")}`);
  }
  return value;
}

// Space › Sub › Sub-sub. The wheel drills any depth; 3 keeps sorting to a few clicks.
export const MAX_SPACE_DEPTH = 3;

// Ancestors from the space itself up to its root (self first).
function ancestry(spaceId: string): Space[] {
  return db
    .prepare(
      `WITH RECURSIVE up(id, parent_space_id, lvl) AS (
         SELECT id, parent_space_id, 0 FROM spaces WHERE id = ?
         UNION ALL SELECT s.id, s.parent_space_id, up.lvl + 1 FROM spaces s JOIN up ON s.id = up.parent_space_id
       )
       SELECT spaces.* FROM up JOIN spaces ON spaces.id = up.id ORDER BY up.lvl`,
    )
    .all(spaceId) as Space[];
}

// The space plus every space nested under it, with its level (self = 1).
function subtree(spaceId: string): { id: string; lvl: number }[] {
  return db
    .prepare(
      `WITH RECURSIVE down(id, lvl) AS (
         SELECT id, 1 FROM spaces WHERE id = ?
         UNION ALL SELECT s.id, down.lvl + 1 FROM spaces s JOIN down ON s.parent_space_id = down.id
       )
       SELECT id, lvl FROM down`,
    )
    .all(spaceId) as { id: string; lvl: number }[];
}

// Human-readable "Parent > Child > Grandchild" path, or null if spaceId is null/unresolved.
export function getSpacePath(spaceId: string | null): string | null {
  if (!spaceId) return null;
  const chain = ancestry(spaceId);
  return chain.length ? chain.reverse().map((s) => s.name).join(" > ") : null;
}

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
    color: null,
    pattern: null,
    sort_order: null,
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, parent_space_id, color, pattern, sort_order, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @parent_space_id, @color, @pattern, @sort_order, @created_at, @updated_at)`,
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

// Custom drag-and-drop ordering: assigns sort_order = array index for each
// id, scoped to whatever group the frontend reordered (top-level spaces, or
// the sub-spaces of one parent).
spaces.post("/reorder", async (c) => {
  const body = await c.req.json<{ ids: string[] }>();
  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    throw new ApiError(400, "invalid_ids", "ids must be a non-empty array");
  }
  const placeholders = body.ids.map(() => "?").join(",");
  const found = db.prepare(`SELECT id FROM spaces WHERE id IN (${placeholders})`).all(...body.ids) as {
    id: string;
  }[];
  if (found.length !== body.ids.length) {
    throw new ApiError(400, "invalid_ids", "one or more ids do not exist");
  }
  const setOrder = db.prepare("UPDATE spaces SET sort_order = ? WHERE id = ?");
  db.transaction(() => {
    body.ids.forEach((id, index) => setOrder.run(index, id));
  })();
  return c.json({ ok: true });
});

spaces.post("/", async (c) => {
  const body = await c.req.json<{
    id?: string;
    name?: string;
    emoji?: string;
    description?: string;
    parent_space_id?: string;
    color?: string | null;
    pattern?: string | null;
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
    if (ancestry(parent.id).length >= MAX_SPACE_DEPTH) {
      throw new ApiError(400, "nesting_too_deep", `Spaces nest at most ${MAX_SPACE_DEPTH} levels deep`);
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
    color: parseColor(body.color),
    pattern: parsePattern(body.pattern),
    sort_order: null,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO spaces (id, name, emoji, description, parent_space_id, color, pattern, sort_order, created_at, updated_at)
     VALUES (@id, @name, @emoji, @description, @parent_space_id, @color, @pattern, @sort_order, @created_at, @updated_at)`,
  ).run(space);

  return c.json(space, 201);
});

spaces.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    name?: string;
    emoji?: string;
    description?: string;
    color?: string | null;
    pattern?: string | null;
    parent_space_id?: string | null;
  }>();

  const existing = db.prepare("SELECT * FROM spaces WHERE id = ?").get(id) as Space | undefined;
  if (!existing) {
    throw new ApiError(404, "not_found", "Space not found");
  }

  let parentSpaceId = existing.parent_space_id;
  if (body.parent_space_id !== undefined) {
    if (body.parent_space_id === id) {
      throw new ApiError(400, "invalid_parent_space_id", "A space cannot be its own parent");
    }
    if (body.parent_space_id) {
      const parent = db.prepare("SELECT id, parent_space_id FROM spaces WHERE id = ?").get(body.parent_space_id) as
        | { id: string; parent_space_id: string | null }
        | undefined;
      if (!parent) {
        throw new ApiError(400, "invalid_parent_space_id", "parent_space_id does not reference an existing space");
      }
      const below = subtree(id);
      if (below.some((s) => s.id === parent.id)) {
        throw new ApiError(400, "invalid_parent_space_id", "A space can't move inside its own sub-space");
      }
      const height = Math.max(...below.map((s) => s.lvl));
      if (ancestry(parent.id).length + height > MAX_SPACE_DEPTH) {
        throw new ApiError(400, "nesting_too_deep", `Spaces nest at most ${MAX_SPACE_DEPTH} levels deep`);
      }
      parentSpaceId = parent.id;
    } else {
      parentSpaceId = null;
    }
  }

  const trimmedName = body.name?.trim();
  const finalName = trimmedName || existing.name;
  if (trimmedName !== existing.name || parentSpaceId !== existing.parent_space_id) {
    const nameTaken = db
      .prepare("SELECT id FROM spaces WHERE name = ? AND id != ? AND COALESCE(parent_space_id, '') = COALESCE(?, '')")
      .get(finalName, id, parentSpaceId);
    if (nameTaken) {
      throw new ApiError(409, "duplicate_name", `A space named "${finalName}" already exists`);
    }
  }

  const updated: Space = {
    ...existing,
    name: finalName,
    emoji: body.emoji !== undefined ? body.emoji : existing.emoji,
    description: body.description !== undefined ? body.description : existing.description,
    color: body.color !== undefined ? parseColor(body.color) : existing.color,
    pattern: body.pattern !== undefined ? parsePattern(body.pattern) : existing.pattern,
    parent_space_id: parentSpaceId,
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `UPDATE spaces SET name = @name, emoji = @emoji, description = @description, color = @color, pattern = @pattern,
       parent_space_id = @parent_space_id, updated_at = @updated_at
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
    const allIds = subtree(spaceId).map((r) => r.id);
    for (const sid of allIds) {
      db.prepare(
        "UPDATE items SET space_id = NULL, folder_id = NULL, status = 'pending_space' WHERE space_id = ?",
      ).run(sid);
    }
    // Foreign keys aren't PRAGMA-enabled on this connection, so ON DELETE CASCADE
    // never fires — clean up folders and sub-space rows explicitly.
    const idPlaceholders = allIds.map(() => "?").join(",");
    db.prepare(`DELETE FROM folders WHERE space_id IN (${idPlaceholders})`).run(...allIds);
    db.prepare(`DELETE FROM spaces WHERE id IN (${idPlaceholders})`).run(...allIds);
  });
  deleteSpace(id);

  return c.body(null, 204);
});
