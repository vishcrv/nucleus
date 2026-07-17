import { useState } from "react";
import { ImageOff } from "lucide-react";
import { BASE_URL } from "../../../lib/api";
import "./ThumbImage.css";

interface ThumbImageProps {
  src: string | null;
  alt: string;
}

export function ThumbImage({ src, alt }: ThumbImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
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
