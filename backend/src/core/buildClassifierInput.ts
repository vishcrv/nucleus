const MAX_CAPTION_CHARS = 300;

/**
 * Take the opening hook of a caption: up to two sentences, hard-capped at
 * ~300 chars as a safety net for captions with no sentence punctuation.
 * A boundary is `.`/`!`/`?` followed by whitespace/end, or a line break.
 */
function firstTwoSentences(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";

  const re = /[.!?](?=\s|$)|\n/g;
  let count = 0;
  let end = trimmed.length;
  for (const m of trimmed.matchAll(re)) {
    if (m.index === undefined) continue;
    count++;
    if (count === 2) {
      end = trimmed[m.index] === "\n" ? m.index : m.index + 1;
      break;
    }
  }

  let result = trimmed.slice(0, end).trim();
  if (result.length > MAX_CAPTION_CHARS) {
    result = result.slice(0, MAX_CAPTION_CHARS);
    // Don't cut through a surrogate pair (e.g. an emoji straddling the boundary).
    const last = result.charCodeAt(result.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) result = result.slice(0, -1);
    result = result.trim();
  }
  return result;
}

/**
 * Build a compact classifier input from a caption, to cut the tokens sent to
 * the LLM without touching the stored caption. Hashtags carry the most signal
 * per token, so they are extracted into a deduped list up top and stripped from
 * the body; only the opening hook of the remaining prose is kept.
 */
export function buildClassifierInput(
  caption: string,
  platform: string,
  mediaType: string,
): string {
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const m of caption.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const key = m[1].toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(m[1]);
    }
  }

  const body = caption
    // Eat one whitespace before each hashtag so removing e.g. "hike #tag."
    // doesn't leave "hike ." with a floating space before the punctuation.
    .replace(/\s?#[\p{L}\p{N}_]+/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const hook = firstTwoSentences(body);

  const lines = [`${platform} ${mediaType}.`];
  if (tags.length) lines.push(`Tags: ${tags.join(", ")}`);
  if (hook) lines.push(`Caption: ${hook}`);
  return lines.join("\n");
}
