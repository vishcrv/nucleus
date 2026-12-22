/** Splits a description into "what it does" and the "use when…" trigger part, for easier reading. */
export function splitDescription(description: string): { lead: string; triggers: string } {
  const m = description.match(/\b(Use (?:this skill |it )?when|Use whenever|Trigger(?:s)?[:\s]|TRIGGER|MANDATORY TRIGGERS)/);
  if (!m || m.index === undefined || m.index === 0) return { lead: description, triggers: "" };
  return { lead: description.slice(0, m.index).trim(), triggers: description.slice(m.index).trim() };
}

export function formatModified(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
