// Tracking params that never change what content a URL points at.
const TRACKING_PARAM = /^(utm_.+|fbclid|gclid|igsh|mc_cid|mc_eid|ref_src)$/i;

/**
 * Canonicalize a URL for dedup + storage: lowercase host, strip known
 * tracking params, and normalize Instagram's address-bar "/reels/" to the
 * canonical "/reel/" so the same post saved via share-link and address bar
 * dedupes to one item. Returns the input unchanged if it doesn't parse.
 */
export function normalizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }

  if (/(^|\.)instagram\.com$/i.test(url.hostname)) {
    url.pathname = url.pathname.replace(/^\/reels\//i, "/reel/");
  }

  const toDelete: string[] = [];
  for (const key of url.searchParams.keys()) {
    if (TRACKING_PARAM.test(key)) toDelete.push(key);
  }
  for (const key of toDelete) url.searchParams.delete(key);

  return url.toString();
}

/**
 * Fallback classification text for saves where no caption could be fetched
 * (scrape-blocking or JS-rendered sites): hostname + path words, e.g.
 * "https://www.aura.build/pricing" -> "aura build pricing". The hostname
 * alone often carries enough signal to sort the item.
 */
export function urlFallbackText(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.replace(/^www\./, "").replace(/\./g, " ");
    const path = url.pathname
      .split("/")
      .filter(Boolean)
      .map((seg) => seg.replace(/[-_]+/g, " "))
      .join(" ");
    const text = `${host} ${path}`.trim();
    return text || null;
  } catch {
    return null;
  }
}
