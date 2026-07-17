/** Extracts a YouTube video ID from watch/shorts/youtu.be/embed URL forms. */
export function getYoutubeEmbedUrl(url: string): string | null {
  let id: string | null = null;
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") {
      id = u.pathname.slice(1);
    } else if (u.hostname.includes("youtube.com")) {
      if (u.pathname === "/watch") {
        id = u.searchParams.get("v");
      } else if (u.pathname.startsWith("/shorts/")) {
        id = u.pathname.split("/")[2];
      } else if (u.pathname.startsWith("/embed/")) {
        id = u.pathname.split("/")[2];
      }
    }
  } catch {
    return null;
  }
  return id ? `https://www.youtube.com/embed/${id}` : null;
}
