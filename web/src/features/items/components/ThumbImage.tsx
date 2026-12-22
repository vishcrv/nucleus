import { useState } from "react";
import { ImageOff } from "lucide-react";
import { BASE_URL } from "../../../lib/api";
import { getInstagramEmbedUrl } from "../../../lib/instagram";
import "./ThumbImage.css";

interface ThumbImageProps {
  src: string | null;
  alt: string;
  /** The item's link: an Instagram post with no scraped thumbnail shows its live embed instead. */
  link?: string | null;
}

export function ThumbImage({ src, alt, link }: ThumbImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const embed = link ? getInstagramEmbedUrl(link) : null;
    if (embed) return <iframe className="thumb-embed" src={embed} title={alt} loading="lazy" tabIndex={-1} />;
    return (
      <div className="thumb-fallback">
        <ImageOff size={22} />
      </div>
    );
  }

  // Locally cached images come back as relative /media paths served by the API.
  const resolved = src.startsWith("/") ? `${BASE_URL}${src}` : src;

  // User-uploaded custom thumbnails (filename carries a "-custom" marker,
  // see backend/src/routes/items.ts) are shown uncropped instead of the
  // cover-crop used for scraped video/link previews.
  const isCustom = src.includes("-custom.");

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      style={isCustom ? { objectFit: "contain" } : undefined}
    />
  );
}
