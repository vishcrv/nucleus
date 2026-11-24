/**
 * Undoes the escaping the editor's markdown serializer adds to plain text (`&lt;`, `\~`, `\_`)
 * and turns auto-linked bare URLs back into bare URLs. Fenced code blocks are left alone.
 */
export function cleanMarkdown(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((segment, i) =>
      i % 2
        ? segment
        : segment
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&")
            .replace(/\\([~_])/g, "$1")
            .replace(/\[(https?:\/\/[^\]\s]+)\]\(\1\)/g, "$1"),
    )
    .join("");
}
