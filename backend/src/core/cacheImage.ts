import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const MEDIA_DIR = join(process.cwd(), "media");
mkdirSync(MEDIA_DIR, { recursive: true });

// Instagram thumbnails are signed CDN URLs (scontent.cdninstagram.com) that
// expire after ~a day, so a stored URL breaks even though the caption stays.
// Download the image once at save time and serve it locally so it's permanent.
// Returns a relative /media path on success, or the original URL as a fallback.
export async function cacheImage(id: string, url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = (res.headers.get("content-type") ?? "").includes("png") ? "png" : "jpg";
    writeFileSync(join(MEDIA_DIR, `${id}.${ext}`), buf);
    return `/media/${id}.${ext}`;
  } catch {
    return url;
  }
}
