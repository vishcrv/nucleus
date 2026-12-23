/** Splits a description into "what it does" and the "use when…" trigger part, for easier reading. */
export function splitDescription(description: string): { lead: string; triggers: string } {
  const m = description.match(/\b(Use (?:this skill |it )?when|Use whenever|Trigger(?:s)?[:\s]|TRIGGER|MANDATORY TRIGGERS)/);
  if (!m || m.index === undefined || m.index === 0) return { lead: description, triggers: "" };
  return { lead: description.slice(0, m.index).trim(), triggers: description.slice(m.index).trim() };
}

export function formatModified(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const TAG_COLORS = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#2dd4bf", "#60a5fa", "#a78bfa", "#f472b6"];

/** Stable colour per tag name, so a tag looks the same everywhere without storing anything. */
export function tagColor(tag: string): string {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}

/** Copies text. The app runs on plain http://nucleus.local, which isn't a secure
 *  context, so navigator.clipboard is undefined there; fall back to execCommand. */
export function copyText(text: string) {
  if (navigator.clipboard) return void navigator.clipboard.writeText(text).catch(() => {});
  const prev = document.activeElement as HTMLElement | null;
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.append(el);
  el.select();
  document.execCommand("copy");
  el.remove();
  prev?.focus();
}
