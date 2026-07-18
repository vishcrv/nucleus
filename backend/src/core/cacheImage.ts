import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ApiError } from "../lib/errors.js";

export const MEDIA_DIR = join(process.cwd(), "media");
mkdirSync(MEDIA_DIR, { recursive: true });

// Only /media/-prefixed values are locally cached files — thumbnails on
// non-Instagram platforms keep their original CDN URL and must not be touched.
export function unlinkMedia(value: string | null | undefined) {
  if (!value || !value.startsWith("/media/")) return;
  try {
    unlinkSync(join(MEDIA_DIR, value.slice("/media/".length)));
  } catch {
    // already gone or never existed — nothing to clean up
  }
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAGIC = {
  jpg: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8,
  png: (b: Buffer) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  webp: (b: Buffer) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
};

export function assertValidImage(buf: Buffer) {
  if (buf.byteLength > MAX_UPLOAD_BYTES) {
    throw new ApiError(400, "file_too_large", "file exceeds 15MB");
  }
  if (!MAGIC.jpg(buf) && !MAGIC.png(buf) && !MAGIC.webp(buf)) {
    throw new ApiError(400, "invalid_file", "file is not a valid jpg/png/webp image");
  }
}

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
