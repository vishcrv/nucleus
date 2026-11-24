/** Splits a SKILL.md into its frontmatter block (fences included) and body. */
export function splitFrontmatter(raw: string): { fm: string; body: string } {
  const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return m ? { fm: m[0], body: raw.slice(m[0].length) } : { fm: "", body: raw };
}

/** Rewrites the `description:` entry (single-line or block) in a frontmatter block, leaving every other line alone. */
export function setDescription(fm: string, description: string): string {
  const eol = fm.includes("\r\n") ? "\r\n" : "\n";
  const lines = fm.split(/\r?\n/);
  const i = lines.findIndex((l) => /^description:/.test(l));
  if (i === -1) return fm;
  let j = i + 1;
  while (j < lines.length && /^\s+\S/.test(lines[j])) j++;
  // A JSON string is a valid YAML double-quoted scalar, so any text round-trips.
  lines.splice(i, j - i, `description: ${JSON.stringify(description)}`);
  return lines.join(eol);
}

/** Reads the `description:` value (single-line, quoted or block) back out of a frontmatter block. */
export function readDescription(fm: string): string {
  const lines = fm.split(/\r?\n/);
  const i = lines.findIndex((l) => /^description:/.test(l));
  if (i === -1) return "";
  const value = lines[i].replace(/^description:\s*/, "").trim();
  if (value === "" || /^[|>][+-]?$/.test(value)) {
    const parts: string[] = [];
    for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) parts.push(lines[j].trim());
    return parts.join(value.startsWith("|") ? "\n" : " ");
  }
  if (value.startsWith('"')) {
    try {
      return JSON.parse(value) as string;
    } catch {
      // not valid JSON-style escaping — fall through to plain unquoting
    }
  }
  return value.replace(/^(["'])([\s\S]*)\1$/, "$2");
}

/** Splits a description into "what it does" and the "use when…" trigger part, for easier reading. */
export function splitDescription(description: string): { lead: string; triggers: string } {
  const m = description.match(/\b(Use (?:this skill |it )?when|Use whenever|Trigger(?:s)?[:\s]|TRIGGER|MANDATORY TRIGGERS)/);
  if (!m || m.index === undefined || m.index === 0) return { lead: description, triggers: "" };
  return { lead: description.slice(0, m.index).trim(), triggers: description.slice(m.index).trim() };
}

export function formatModified(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
