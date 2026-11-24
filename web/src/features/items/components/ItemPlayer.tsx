import { ExternalLink } from "lucide-react";
import type { Item } from "../../../types";
import { getYoutubeEmbedUrl } from "../../../lib/youtube";
import { getInstagramEmbedUrl } from "../../../lib/instagram";
import { ThumbImage } from "./ThumbImage";
import "./ItemPlayer.css";

type Shape = "landscape" | "portrait" | "tall" | "fill";

/** Picks the frame shape from the link: shorts/reels are portrait, plain videos landscape, posts 4:5, everything else fills. */
function getShape(url: string | null, hasEmbed: boolean): Shape {
  if (!url || !hasEmbed) return "fill";
  if (/youtube\.com\/shorts\/|instagram\.com\/(?:[^/]+\/)?(?:reels?|tv)\//i.test(url)) return "portrait";
  if (/instagram\.com/i.test(url)) return "tall";
  return "landscape";
}

/** Plays the saved link in place (YouTube / Instagram embed); anything else shows its thumbnail, which opens the URL. */
export function ItemPlayer({ item }: { item: Item }) {
  const embed = item.url ? (getYoutubeEmbedUrl(item.url) ?? getInstagramEmbedUrl(item.url)) : null;
  const shape = getShape(item.url, !!embed);

  return (
    <div className="item-player">
      <div className="item-player-frame">
        <div className={`item-player-box is-${shape}`}>
          {embed ? (
            <iframe
              src={embed}
              title={item.caption ?? "Video player"}
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <a href={item.url ?? undefined} target="_blank" rel="noreferrer">
              <ThumbImage src={item.thumbnail} alt={item.caption ?? `${item.platform} preview`} />
            </a>
          )}
        </div>
      </div>
      {item.url && (
        <a className="item-player-open" href={item.url} target="_blank" rel="noreferrer">
          <ExternalLink size={13} /> Open original
        </a>
      )}
    </div>
  );
}
