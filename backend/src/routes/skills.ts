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

function skillSummary(root: string, name: string, archived: boolean, tags: Record<string, string[]>) {
  const file = join(root, name, "SKILL.md");
  if (!existsSync(file)) return null;
  const { meta } = parseFrontmatter(readFileSync(file, "utf8"));
  return {
    name,
    description: meta.description ?? "",
    mtime: statSync(file).mtimeMs,
    archived,
    tags: tags[name] ?? [],
  };
}

function listSkills(root: string, archived: boolean) {
  if (!existsSync(root)) return [];
  const tags = readTags();
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() || e.isSymbolicLink())
    .map((e) => skillSummary(root, e.name, archived, tags))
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
  return c.json(skillDetail(join(to, "SKILL.md"), newName, false));
});

skills.put("/:name/tags", async (c) => {
  const name = safeName(c.req.param("name"));
  if (!existsSync(join(SKILLS_DIR, name, "SKILL.md")) && !existsSync(join(ARCHIVE_DIR, name, "SKILL.md"))) {
    throw new ApiError(404, "not_found", "skill not found");
  }
  const body = await c.req.json<{ tags?: unknown }>();
  if (!Array.isArray(body.tags)) throw new ApiError(400, "invalid_content", "tags must be an array");
  const clean = [...new Set(body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 20);
  const all = readTags();
  if (clean.length) all[name] = clean;
  else delete all[name];
  writeFileSync(TAGS_FILE, JSON.stringify(all, null, 2), "utf8");
  return c.json({ name, tags: clean });
});

skills.post("/:name/archive", (c) => {
  const name = safeName(c.req.param("name"));
  const from = join(SKILLS_DIR, name);
  const to = join(ARCHIVE_DIR, name);
  if (!existsSync(join(from, "SKILL.md"))) throw new ApiError(404, "not_found", "skill not found");
  if (existsSync(to)) throw new ApiError(409, "exists", `"${name}" already exists in the archive`);
  mkdirSync(ARCHIVE_DIR, { recursive: true });
  renameSync(from, to);
  return c.json({ name, archived: true });
});

skills.post("/:name/unarchive", (c) => {
  const name = safeName(c.req.param("name"));
  const from = join(ARCHIVE_DIR, name);
  const to = join(SKILLS_DIR, name);
  if (!existsSync(join(from, "SKILL.md"))) throw new ApiError(404, "not_found", "archived skill not found");
  if (existsSync(to)) {
    throw new ApiError(409, "exists", `A skill named "${name}" already exists. Archive or rename it first.`);
  }
  mkdirSync(SKILLS_DIR, { recursive: true });
  renameSync(from, to);
  return c.json({ name, archived: false });
});

// ---- Plugins (read-only) ----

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
            return {
              name: meta.name || dir.split(sep).pop() || "skill",
              description: meta.description ?? "",
              path: relative(root, file).split(sep).join("/"),
            };
          })
        : [];
      return {
        id,
        name,
        marketplace,
        version: entry.version ?? null,
        scope: entry.scope ?? null,
        installPath,
        source: src?.repo ? `github.com/${src.repo}` : (src?.path ?? null),
        description: manifest?.description ?? null,
        homepage: manifest?.homepage ?? null,
        author: typeof manifest?.author === "string" ? manifest.author : (manifest?.author?.name ?? null),
        skills: pluginSkills.sort((a, b) => a.name.localeCompare(b.name)),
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
