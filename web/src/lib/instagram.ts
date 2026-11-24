/** Instagram post/reel/tv URL → its iframe embed URL (plays the video), or null. */
export function getInstagramEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith("instagram.com")) return null;
    const m = u.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([\w-]+)/);
    return m ? `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/embed` : null;
  } catch {
    return null;
  }
}
