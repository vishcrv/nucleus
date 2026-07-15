import { useState } from "react";
import { Link2 } from "lucide-react";
import "./PlatformBadge.css";

interface PlatformBadgeProps {
  platform: string;
  url?: string;
  size?: number;
}

function faviconUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    return `https://icons.duckduckgo.com/ip3/${host}.ico`;
  } catch {
    return null;
  }
}

function YouTubeGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none">
      <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
      <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="white" />
    </svg>
  );
}

function InstagramGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="none">
      <defs>
        <linearGradient id="ig-badge-grad" x1="0" y1="24" x2="24" y2="0">
          <stop offset="0%" stopColor="#FEDA75" />
          <stop offset="35%" stopColor="#D62976" />
          <stop offset="70%" stopColor="#962FBF" />
          <stop offset="100%" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-badge-grad)" />
      <rect x="6.5" y="6.5" width="11" height="11" rx="3.5" stroke="white" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.1" stroke="white" strokeWidth="1.6" />
      <circle cx="16.3" cy="7.7" r="1" fill="white" />
    </svg>
  );
}

function XGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#000000" />
      <path
        d="M7 7L11.2 12.4L7 17H8.6L11.9 13.3L14.8 17H17L12.6 11.4L16.6 7H15L12 10.4L9.3 7H7Z"
        fill="white"
      />
    </svg>
  );
}

const GLYPHS: Record<string, () => React.ReactElement> = {
  YouTube: YouTubeGlyph,
  Instagram: InstagramGlyph,
  X: XGlyph,
};

export function PlatformBadge({ platform, url, size = 26 }: PlatformBadgeProps) {
  const Glyph = GLYPHS[platform];
  const [faviconFailed, setFaviconFailed] = useState(false);

  // Generic web links (GitHub, articles…) have no built-in glyph — show the
  // site's favicon, falling back to a plain link icon.
  const favicon = !Glyph && url && !faviconFailed ? faviconUrl(url) : null;

  return (
    <span
      className="platform-badge"
      style={{ width: size, height: size }}
      role="img"
      aria-label={platform}
      title={platform}
    >
      {Glyph ? (
        <Glyph />
      ) : favicon ? (
        <img
          className="platform-badge-favicon"
          src={favicon}
          alt=""
          onError={() => setFaviconFailed(true)}
        />
      ) : (
        <Link2 size={size * 0.55} className="platform-badge-fallback-icon" />
      )}
    </span>
  );
}
