export interface SplitCaption {
  title: string;
  rest: string;
}

/**
 * Split a caption into its first sentence (title) and the remainder (rest).
 * The boundary is the first sentence-ending punctuation (`.`/`!`/`?` followed by
 * whitespace or end) or the first line break — whichever comes first. If there is
 * no boundary (a single sentence), `rest` is empty and the caption is unchanged.
 *
 * Used for long captions (e.g. Instagram) that pack a whole post into the title.
 */
export function splitFirstSentence(text: string): SplitCaption {
  const trimmed = text.trim();
  const m = trimmed.match(/[.!?](?=\s|$)|\n/);
  if (!m || m.index === undefined) {
    return { title: trimmed, rest: "" };
  }
  const idx = m.index;
  const isNewline = trimmed[idx] === "\n";
  // Keep the punctuation on the title; drop the newline between the two parts.
  const title = trimmed.slice(0, isNewline ? idx : idx + 1).trim();
  const rest = trimmed.slice(idx + 1).trim();
  return { title, rest };
}
