export interface CaptionResult {
  caption: string | null;
  thumbnail: string | null;
  author: string | null;
  description: string | null;
  siteName?: string | null;
}

const EMPTY: CaptionResult = { caption: null, thumbnail: null, author: null, description: null };

async function runApifyActor(actorPath: string, body: unknown): Promise<unknown[] | null> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) {
    throw new Error("APIFY_API_TOKEN is not configured");
  }

  const controller = new AbortController();
  // run-sync-get-dataset-items waits for the actor to finish before responding —
  // for Instagram this routinely takes 10-20s+, so a short timeout here aborts
  // runs that were about to succeed (previously 8s; measured real runs up to ~20s).
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(
      `https://api.apify.com/v2/acts/${actorPath}/run-sync-get-dataset-items?token=${token}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      },
    );
    if (!res.ok) {
      console.error(`Apify actor ${actorPath} returned ${res.status}:`, await res.text());
      return null;
    }

    const items = await res.json();
    return Array.isArray(items) && items.length > 0 ? items : null;
  } catch (err) {
    console.error(`Apify actor ${actorPath} failed:`, err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchInstagram(url: string): Promise<CaptionResult> {
  // Instagram aggressively blocks server-side scraping, so it's the one
  // platform that genuinely needs Apify (see ref.md).
  // The address bar uses the plural "/reels/" form; normalize to the canonical
  // singular "/reel/" that the scraper reliably accepts.
  const directUrl = url.replace(/\/reels\//i, "/reel/");
  const items = await runApifyActor("apify~instagram-scraper", {
    directUrls: [directUrl],
    resultsType: "posts",
    resultsLimit: 1,
  });
  const post = items?.[0] as
    | { caption?: string; alt?: string; displayUrl?: string; ownerFullName?: string; ownerUsername?: string }
    | undefined;
  if (!post) return EMPTY;
  const author = post.ownerFullName?.trim() || (post.ownerUsername ? `@${post.ownerUsername}` : null);
  return {
    caption: post.caption?.trim() || post.alt?.trim() || null,
    thumbnail: post.displayUrl ?? null,
    author,
    description: null,
  };
}

async function fetchYouTube(url: string): Promise<CaptionResult> {
  // No scraper needed — YouTube's public oEmbed endpoint returns title,
  // channel and a stable (non-expiring) thumbnail with a plain GET.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { signal: controller.signal },
    );
    if (!res.ok) return EMPTY;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      caption: data.title?.trim() || null,
      thumbnail: data.thumbnail_url ?? null,
      author: data.author_name?.trim() || null,
      description: null,
    };
  } catch {
    return EMPTY;
  } finally {
    clearTimeout(timeout);
  }
}

interface FxTweet {
  text?: string;
  author?: { name?: string; screen_name?: string };
  media?: {
    photos?: { url?: string }[];
    videos?: { thumbnail_url?: string }[];
  };
}

async function fetchX(url: string): Promise<CaptionResult> {
  // No scraper needed — the fxtwitter/vxtwitter mirror services expose full
  // tweet metadata (text, author, media) as JSON with a plain GET, no auth.
  const path = url.replace(/^https?:\/\/(?:x|twitter)\.com/i, "").split("?")[0];
  for (const host of ["api.fxtwitter.com", "api.vxtwitter.com"]) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`https://${host}${path}`, { signal: controller.signal });
      if (!res.ok) continue;
      const data = (await res.json()) as { tweet?: FxTweet };
      const tweet = data.tweet;
      if (!tweet) continue;
      const author = tweet.author?.name
        ? `${tweet.author.name}${tweet.author.screen_name ? ` (@${tweet.author.screen_name})` : ""}`
        : null;
      const thumbnail =
        tweet.media?.photos?.[0]?.url ?? tweet.media?.videos?.[0]?.thumbnail_url ?? null;
      return {
        caption: tweet.text?.trim() || null,
        thumbnail,
        author,
        description: null,
      };
    } catch {
      // try next mirror
    } finally {
      clearTimeout(timeout);
    }
  }
  return EMPTY;
}

function extractMeta(html: string, property: string): string | null {
  // Match <meta property="og:x" content="..."> in either attribute order.
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m && m[1]) return decodeEntities(m[1].trim());
  }
  return null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

async function fetchGeneric(url: string): Promise<CaptionResult> {
  // Most sites (GitHub, Medium, news, blogs, docs) expose Open Graph tags in
  // their initial HTML — a plain GET + parse is enough, no scraper needed.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) return EMPTY;
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) return EMPTY;

    const html = (await res.text()).slice(0, 500_000);
    const title = extractMeta(html, "og:title") ?? extractMeta(html, "twitter:title");
    const rawImage = extractMeta(html, "og:image") ?? extractMeta(html, "twitter:image");
    const description =
      extractMeta(html, "og:description") ?? extractMeta(html, "twitter:description");
    const siteName = extractMeta(html, "og:site_name");

    let thumbnail: string | null = null;
    if (rawImage) {
      try {
        thumbnail = new URL(rawImage, res.url || url).toString();
      } catch {
        thumbnail = rawImage;
      }
    }

    let host: string | null = null;
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      host = null;
    }

    return {
      caption: title,
      thumbnail,
      author: null,
      description,
      siteName: siteName || host,
    };
  } catch {
    return EMPTY;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchCaption(url: string, platform: string): Promise<CaptionResult> {
  if (platform === "Instagram") return fetchInstagram(url);
  if (platform === "YouTube") return fetchYouTube(url);
  if (platform === "X") return fetchX(url);
  if (/^https?:\/\//i.test(url)) return fetchGeneric(url);
  return EMPTY;
}
