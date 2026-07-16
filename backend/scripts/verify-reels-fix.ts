import { detectPlatform } from "../src/core/detectPlatform.js";

const cases = [
  "https://www.instagram.com/reels/Da0aKFdy1RE/", // plural (address bar) — was broken
  "https://www.instagram.com/reel/Da0aKFdy1RE/?utm_source=ig_web_copy_link&igsh=NTc4MTIwNjQ2YQ==", // singular share link
  "https://www.instagram.com/username/reel/ABC123/", // singular with username
  "https://www.instagram.com/username/reels/ABC123/", // plural with username
  "https://www.instagram.com/p/XYZ/", // post (unchanged)
  "https://www.instagram.com/tv/QQQ/", // tv (unchanged)
];

for (const url of cases) {
  const d = detectPlatform(url);
  const norm = url.replace(/\/reels\//i, "/reel/");
  console.log(`${d.platform.padEnd(10)} ${d.mediaType.padEnd(18)} apify-url=${norm}`);
}
