export interface PlatformInfo {
  platform: string;
  mediaType: string;
}

const PATTERNS: { test: RegExp; platform: string; mediaType: string }[] = [
  // Instagram post/reel/tv URLs may or may not include the username segment:
  // instagram.com/p/CODE/ and instagram.com/username/p/CODE/ are both valid.
  { test: /instagram\.com\/(?:[^/]+\/)?(reels?|tv)\//i, platform: "Instagram", mediaType: "Short-form video" },
  { test: /instagram\.com\/(?:[^/]+\/)?p\//i, platform: "Instagram", mediaType: "Post" },
  { test: /instagram\.com\/stories\//i, platform: "Instagram", mediaType: "Story" },
  { test: /(youtube\.com\/shorts\/)/i, platform: "YouTube", mediaType: "Short-form video" },
  { test: /(youtube\.com\/watch|youtu\.be\/)/i, platform: "YouTube", mediaType: "Video" },
  { test: /(?:x|twitter)\.com\/[^/]+\/status\//i, platform: "X", mediaType: "Post" },
];

export function detectPlatform(url: string): PlatformInfo {
  for (const { test, platform, mediaType } of PATTERNS) {
    if (test.test(url)) {
      return { platform, mediaType };
    }
  }
  // Any other web link (GitHub, articles, blogs, docs…) still gets a generic
  // preview via Open Graph tags — label it "Web" (save.ts may refine this to the
  // site name from og:site_name).
  if (/^https?:\/\//i.test(url)) {
    return { platform: "Web", mediaType: "Link" };
  }
  return { platform: "Unknown", mediaType: "Unknown" };
}
