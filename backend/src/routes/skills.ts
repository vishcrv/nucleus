import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import type { Skill } from "../types.js";

export const skills = new Hono();

interface SkillRow {
  id: string;
  name: string;
  description: string | null;
  content: string;
  tags: string;
  author: string | null;
  notes: string | null;
  created_at: string;
}

function toSkill(row: SkillRow): Skill {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags);
    if (Array.isArray(parsed)) tags = parsed.filter((t): t is string => typeof t === "string");
  } catch {
    // leave tags empty on malformed data
  }
  return { ...row, tags };
}

skills.get("/", (c) => {
  const rows = db.prepare("SELECT * FROM skills ORDER BY created_at DESC").all() as SkillRow[];
  return c.json(rows.map(toSkill));
});

skills.post("/", async (c) => {
  const body = await c.req.json<{
    name?: string;
    description?: string;
    content?: string;
    tags?: unknown;
    author?: string;
    notes?: string;
  }>();

  const name = body.name?.trim();
  const content = body.content;
  if (!name) {
    throw new ApiError(400, "invalid_name", "name is required");
  }
  if (!content || !content.trim()) {
    throw new ApiError(400, "invalid_content", "content is required");
  }

  const tags: string[] = [];
  if (Array.isArray(body.tags)) {
    const seen = new Set<string>();
    for (const raw of body.tags) {
      if (typeof raw !== "string") continue;
      const t = raw.trim();
      const key = t.toLowerCase();
      if (t && !seen.has(key)) {
        seen.add(key);
        tags.push(t);
      }
    }
  }

  const row: SkillRow = {
    id: randomUUID(),
    name,
    description: body.description?.trim() || null,
    content,
    tags: JSON.stringify(tags),
    author: body.author?.trim() || null,
    notes: body.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO skills (id, name, description, content, tags, author, notes, created_at)
     VALUES (@id, @name, @description, @content, @tags, @author, @notes, @created_at)`,
  ).run(row);

  return c.json(toSkill(row), 201);
});

skills.delete("/:id", (c) => {
  const id = c.req.param("id");
  const existing = db.prepare("SELECT id FROM skills WHERE id = ?").get(id);
  if (!existing) {
    throw new ApiError(404, "not_found", "Skill not found");
  }
  db.prepare("DELETE FROM skills WHERE id = ?").run(id);
  return c.body(null, 204);
});
