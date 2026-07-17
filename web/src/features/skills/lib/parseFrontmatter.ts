export interface ParsedSkill {
  name: string;
  description: string;
  tags: string[];
  author: string;
}

function stripQuotes(v: string): string {
  return v.trim().replace(/^["']|["']$/g, "").trim();
}

function parseTags(raw: string): string[] {
  const inline = raw.trim();
  // tags: [a, b, c]
  if (inline.startsWith("[")) {
    return inline
      .slice(1, inline.lastIndexOf("]") === -1 ? undefined : inline.lastIndexOf("]"))
      .split(",")
      .map((t) => stripQuotes(t))
      .filter(Boolean);
  }
  return [];
}

/**
 * Best-effort parse of a skill markdown file. Reads YAML frontmatter
 * (name/description/tags) when present; otherwise falls back to the filename for
 * the name and the first paragraph for the description. Never throws.
 */
export function parseFrontmatter(content: string, filename: string): ParsedSkill {
  const fallbackName = filename.replace(/\.(md|markdown|txt)$/i, "").replace(/[-_]+/g, " ").trim();

  const fm = content.match(FRONTMATTER_RE);
  let name = "";
  let description = "";
  let tags: string[] = [];
  let author = "";

  if (fm) {
    const lines = fm[1].split("\n");
    // Long values (e.g. description) are often hand-wrapped across indented
    // continuation lines (YAML folded plain scalars). Track which field is
    // still "open" so those lines get folded back in instead of dropped.
    let openField: "name" | "description" | "author" | null = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);

      if (!m) {
        const continuation = line.match(/^\s+(\S.*)$/);
        if (openField && continuation) {
          const extra = stripQuotes(continuation[1]);
          if (extra) {
            if (openField === "name") name = `${name} ${extra}`.trim();
            else if (openField === "description") description = `${description} ${extra}`.trim();
            else if (openField === "author") author = `${author} ${extra}`.trim();
          }
        }
        continue;
      }

      const key = m[1].toLowerCase();
      const value = m[2];
      openField = null;

      if (key === "name" && value.trim()) {
        name = stripQuotes(value);
        openField = "name";
      } else if (key === "description" && value.trim()) {
        description = stripQuotes(value);
        openField = "description";
      } else if (key === "author" && value.trim()) {
        author = stripQuotes(value);
        openField = "author";
      } else if (key === "tags") {
        if (value.trim().startsWith("[")) {
          tags = parseTags(value);
        } else {
          // YAML list form:
          //   tags:
          //     - a
          //     - b
          for (let j = i + 1; j < lines.length; j++) {
            const item = lines[j].match(/^\s*-\s*(.+)$/);
            if (!item) break;
            const t = stripQuotes(item[1]);
            if (t) tags.push(t);
          }
        }
      }
    }
  }

  if (!name) name = fallbackName || "Untitled skill";

  if (!description) {
    const body = fm ? content.slice(fm[0].length) : content;
    const firstPara = body
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith("#"));
    if (firstPara) description = firstPara.replace(/\s+/g, " ").slice(0, 240);
  }

  return { name, description, tags, author };
}

const FRONTMATTER_RE = /^﻿?---\s*\n([\s\S]*?)\n---\s*(\n|$)/;

/** Strips a leading YAML frontmatter block, for display contexts where the
 * parsed name/description/tags are already shown elsewhere. */
export function stripFrontmatter(content: string): string {
  const fm = content.match(FRONTMATTER_RE);
  return fm ? content.slice(fm[0].length).trimStart() : content;
}
