import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { Hono } from "hono";
import { ApiError } from "../lib/errors.js";

// Real skills, read straight from disk — no copy in the database.
// Active:   ~/.agents/skills/<name>/SKILL.md
// Archived: ~/.agents/skills-archive/<name>/
const CLAUDE_DIR = join(homedir(), ".claude");
const AGENTS_DIR = join(homedir(), ".agents");
const SKILLS_DIR = join(AGENTS_DIR, "skills");
const ARCHIVE_DIR = join(AGENTS_DIR, "skills-archive");
const PLUGINS_DIR = join(CLAUDE_DIR, "plugins");

export const skills = new Hono();
export const plugins = new Hono();

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    // Block scalars (`|`, `>`) and empty values continue on indented lines.
    if (value === "" || /^[|>][+-]?$/.test(value)) {
      const parts: string[] = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) parts.push(lines[++i].trim());
      value = parts.join(value.startsWith("|") ? "\n" : " ");
    }
    const unquoted = value.replace(/^(["'])([\s\S]*)\1$/, "$2");
    meta[kv[1]] = value.startsWith('"') ? unquoted.replace(/\\"/g, '"').replace(/\\\\/g, "\\") : unquoted;
  }
  return { meta, body: raw.slice(m[0].length) };
}

function listFiles(dir: string, base = dir, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(relative(base, p).split(sep).join("/"));
    if (out.length >= 300) break;
  }
  return out;
}

// Tags live beside the skills, not inside SKILL.md: Claude Code never sees them and they survive archiving.
const TAGS_FILE = join(CLAUDE_DIR, "nucleus-skill-tags.json");

function readTags(): Record<string, string[]> {
  try {
    return JSON.parse(readFileSync(TAGS_FILE, "utf8")) as Record<string, string[]>;
  } catch {
    return {};
  }
}

// Hidden = off the Nucleus list only; Claude still loads the skill. Keys: "<name>" or "<plugin>:<skill>".
const HIDDEN_FILE = join(CLAUDE_DIR, "nucleus-skill-hidden.json");

function readHidden(): Set<string> {
  try {
    return new Set(JSON.parse(readFileSync(HIDDEN_FILE, "utf8")) as string[]);
  } catch {
    return new Set();
  }
}

function skillSummary(root: string, name: string, archived: boolean, tags: Record<string, string[]>, hidden: Set<string>) {
  const file = join(root, name, "SKILL.md");
  if (!existsSync(file)) return null;
  const { meta } = parseFrontmatter(readFileSync(file, "utf8"));
  return {
    name,
    description: meta.description ?? "",
    mtime: statSync(file).mtimeMs,
    archived,
    hidden: hidden.has(name),
    tags: tags[name] ?? [],
  };
}

function listSkills(root: string, archived: boolean) {
  if (!existsSync(root)) return [];
  const tags = readTags();
  const hidden = readHidden();
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() || e.isSymbolicLink())
    .map((e) => skillSummary(root, e.name, archived, tags, hidden))
    .filter((s): s is NonNullable<typeof s> => s !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function skillDetail(file: string, name: string, archived: boolean) {
  const raw = readFileSync(file, "utf8");
  const { meta, body } = parseFrontmatter(raw);
  return {
    name,
    archived,
    raw,
    body,
    description: meta.description ?? "",
    meta,
    mtime: statSync(file).mtimeMs,
    hidden: readHidden().has(name),
    tags: readTags()[name] ?? [],
    files: listFiles(join(file, "..")),
  };
}

// Skill names become folder names: reject anything that could escape the skills dir.
function safeName(name: string): string {
  if (!/^[\w][\w.-]*$/.test(name)) throw new ApiError(400, "invalid_name", "invalid skill name");
  return name;
}

skills.get("/", (c) => c.json(listSkills(SKILLS_DIR, false)));

skills.get("/archived", (c) => c.json(listSkills(ARCHIVE_DIR, true)));

skills.get("/:name", (c) => {
  const name = safeName(c.req.param("name"));
  const archived = c.req.query("archived") === "1";
  const file = join(archived ? ARCHIVE_DIR : SKILLS_DIR, name, "SKILL.md");
  if (!existsSync(file)) throw new ApiError(404, "not_found", "skill not found");
  return c.json(skillDetail(file, name, archived));
});

// Save the whole SKILL.md. The previous version is kept as SKILL.md.bak, and a
// stale expectedMtime (Claude or you edited it elsewhere meanwhile) is refused.
skills.put("/:name", async (c) => {
  const name = safeName(c.req.param("name"));
  const file = join(SKILLS_DIR, name, "SKILL.md");
  if (!existsSync(file)) throw new ApiError(404, "not_found", "skill not found");
  const body = await c.req.json<{ raw?: string; expectedMtime?: number }>();
  if (typeof body.raw !== "string" || !body.raw.trim()) {
    throw new ApiError(400, "invalid_content", "raw is required");
  }
  if (body.expectedMtime !== undefined && Math.abs(statSync(file).mtimeMs - body.expectedMtime) > 1) {
    throw new ApiError(409, "stale", "This skill changed on disk since you opened it. Reload and re-apply your edit.");
  }
  copyFileSync(file, `${file}.bak`);
  writeFileSync(file, body.raw, "utf8");

  // `name:` in the frontmatter is the skill's identity: if it changed, the folder (and its tags) follow.
  const newName = parseFrontmatter(body.raw).meta.name?.trim();
  if (!newName || newName === name) return c.json(skillDetail(file, name, false));
  if (!/^[\w][\w.-]*$/.test(newName)) {
    throw new ApiError(422, "invalid_name", `Saved, but "${newName}" can't be a folder name, so the skill kept "${name}".`);
  }
  const to = join(SKILLS_DIR, newName);
  if (existsSync(to)) {
    throw new ApiError(422, "exists", `Saved, but a skill named "${newName}" already exists, so this one kept "${name}".`);
  }
  renameSync(join(SKILLS_DIR, name), to);
  const all = readTags();
  if (all[name]) {
    all[newName] = all[name];
    delete all[name];
    writeFileSync(TAGS_FILE, JSON.stringify(all, null, 2), "utf8");
  }
  const hidden = readHidden();
  if (hidden.delete(name)) writeFileSync(HIDDEN_FILE, JSON.stringify([...hidden.add(newName)], null, 2), "utf8");
  return c.json(skillDetail(join(to, "SKILL.md"), newName, false));
});

function moveSkill(name: string, archive: boolean) {
  const [fromDir, toDir] = archive ? [SKILLS_DIR, ARCHIVE_DIR] : [ARCHIVE_DIR, SKILLS_DIR];
  if (!existsSync(join(fromDir, name, "SKILL.md"))) throw new Error("not found");
  if (existsSync(join(toDir, name))) throw new Error(`a skill named "${name}" is already ${archive ? "archived" : "active"}`);
  mkdirSync(toDir, { recursive: true });
  renameSync(join(fromDir, name), join(toDir, name));
}

type BulkAction = "tag-add" | "tag-remove" | "hide" | "unhide" | "archive" | "unarchive";
const BULK_ACTIONS: BulkAction[] = ["tag-add", "tag-remove", "hide", "unhide", "archive", "unarchive"];

// One endpoint for single and group changes (a tick-selection, or every skill with a tag).
// Keys are skill names, or "<plugin>:<skill>" for plugin skills, which can be tagged and hidden but not archived.
skills.post("/bulk", async (c) => {
  const body = await c.req.json<{ keys?: unknown; action?: BulkAction; tag?: string }>();
  if (!Array.isArray(body.keys) || !body.action || !BULK_ACTIONS.includes(body.action)) {
    throw new ApiError(400, "invalid_content", "keys[] and a valid action are required");
  }
  const tag = String(body.tag ?? "").trim().toLowerCase().slice(0, 24);
  if (body.action.startsWith("tag") && !tag) throw new ApiError(400, "invalid_content", "tag is required");

  const keys = [...new Set(body.keys.map(String))].filter((k) => /^[\w][\w.-]*(:[\w][\w.-]*)?$/.test(k));
  const tags = readTags();
  const hidden = readHidden();
  const failed: { key: string; reason: string }[] = [];
  for (const key of keys) {
    if (body.action === "tag-add") tags[key] = [...new Set([...(tags[key] ?? []), tag])];
    else if (body.action === "tag-remove") {
      tags[key] = (tags[key] ?? []).filter((t) => t !== tag);
      if (!tags[key].length) delete tags[key];
    } else if (body.action === "hide") hidden.add(key);
    else if (body.action === "unhide") hidden.delete(key);
    else if (key.includes(":")) failed.push({ key, reason: "plugin skills can't be archived; turn the plugin off" });
    else {
      try {
        moveSkill(key, body.action === "archive");
      } catch (e) {
        failed.push({ key, reason: (e as Error).message });
      }
    }
  }
  writeFileSync(TAGS_FILE, JSON.stringify(tags, null, 2), "utf8");
  writeFileSync(HIDDEN_FILE, JSON.stringify([...hidden], null, 2), "utf8");
  return c.json({ done: keys.length - failed.length, failed });
});

// ---- Plugins (files read-only; on/off lives in ~/.claude/settings.json enabledPlugins) ----

const SETTINGS_FILE = join(CLAUDE_DIR, "settings.json");

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function findSkillFiles(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 7) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) findSkillFiles(p, depth + 1, out);
    else if (e.name === "SKILL.md") out.push(p);
  }
  return out;
}

interface InstalledPlugins {
  plugins?: Record<string, { scope?: string; installPath?: string; version?: string }[]>;
}
interface Marketplaces {
  [name: string]: { source?: { source?: string; repo?: string; path?: string } };
}
interface PluginManifest {
  description?: string;
  homepage?: string;
  author?: string | { name?: string };
}

plugins.get("/", (c) => {
  const installed = readJson<InstalledPlugins>(join(PLUGINS_DIR, "installed_plugins.json"))?.plugins ?? {};
  const markets = readJson<Marketplaces>(join(PLUGINS_DIR, "known_marketplaces.json")) ?? {};
  const enabled = readJson<{ enabledPlugins?: Record<string, boolean> }>(SETTINGS_FILE)?.enabledPlugins ?? {};
  const tags = readTags();
  const hidden = readHidden();

  const result = Object.entries(installed).flatMap(([id, entries]) =>
    entries.map((entry) => {
      const [name, marketplace = ""] = id.split("@");
      const installPath = entry.installPath ?? "";
      const root = installPath && existsSync(installPath) ? installPath : null;
      const manifest = root
        ? (readJson<PluginManifest>(join(root, ".claude-plugin", "plugin.json")) ?? null)
        : null;
      const src = markets[marketplace]?.source;
      const pluginSkills = root
        ? findSkillFiles(root).map((file) => {
            const { meta } = parseFrontmatter(readFileSync(file, "utf8"));
            const dir = join(file, "..");
            const skillName = meta.name || dir.split(sep).pop() || "skill";
            const key = `${name}:${skillName}`;
            return {
              key,
              name: skillName,
              tags: tags[key] ?? [],
              hidden: hidden.has(key),
              description: meta.description ?? "",
              path: relative(root, file).split(sep).join("/"),
            };
          })
        : [];
      return {
        id,
        name,
        marketplace,
        enabled: enabled[id] !== false,
        version: entry.version ?? null,
        scope: entry.scope ?? null,
        installPath,
        source: src?.repo ? `github.com/${src.repo}` : (src?.path ?? null),
        description: manifest?.description ?? null,
        homepage: manifest?.homepage ?? null,
        author: typeof manifest?.author === "string" ? manifest.author : (manifest?.author?.name ?? null),
        // Some plugins ship the same skill in two folders; Claude lists it once, so do we.
        skills: [...new Map(pluginSkills.map((s) => [s.key, s])).values()].sort((a, b) => a.name.localeCompare(b.name)),
      };
    }),
  );
  return c.json(result.sort((a, b) => a.name.localeCompare(b.name)));
});

// One plugin skill's content, read-only. `path` is relative to the plugin's install dir.
plugins.get("/:id/skill", (c) => {
  const id = c.req.param("id");
  const rel = c.req.query("path") ?? "";
  const installed = readJson<InstalledPlugins>(join(PLUGINS_DIR, "installed_plugins.json"))?.plugins ?? {};
  const installPath = installed[id]?.[0]?.installPath;
  if (!installPath) throw new ApiError(404, "not_found", "plugin not found");
  const file = resolve(installPath, rel);
  if (!file.startsWith(resolve(installPath) + sep) || !file.endsWith("SKILL.md") || !existsSync(file)) {
    throw new ApiError(404, "not_found", "skill not found");
  }
  const { meta, body } = parseFrontmatter(readFileSync(file, "utf8"));
  return c.json({ name: meta.name ?? "", description: meta.description ?? "", body, meta });
});

// Claude Code reads this on its next session start, not live.
plugins.put("/:id/enabled", async (c) => {
  const id = c.req.param("id");
  const installed = readJson<InstalledPlugins>(join(PLUGINS_DIR, "installed_plugins.json"))?.plugins ?? {};
  if (!installed[id]) throw new ApiError(404, "not_found", "plugin not found");
  const { enabled } = await c.req.json<{ enabled?: boolean }>();
  if (typeof enabled !== "boolean") throw new ApiError(400, "invalid_content", "enabled must be a boolean");
  const settings = readJson<Record<string, unknown> & { enabledPlugins?: Record<string, boolean> }>(SETTINGS_FILE);
  if (!settings) throw new ApiError(500, "settings_unreadable", "couldn't read ~/.claude/settings.json");
  copyFileSync(SETTINGS_FILE, `${SETTINGS_FILE}.bak`);
  settings.enabledPlugins = { ...settings.enabledPlugins, [id]: enabled };
  writeFileSync(SETTINGS_FILE, `${JSON.stringify(settings, null, 2)}\n`, "utf8");
  return c.json({ id, enabled });
});
