import { useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw, X } from "lucide-react";
import { api } from "../../../lib/api";
import type { Item } from "../../../types";
import { PlatformBadge } from "../../items/components/PlatformBadge";
import { ThumbImage } from "../../items/components/ThumbImage";
import { ItemPlayer } from "../../items/components/ItemPlayer";
import { ResolveSpaceControls, type ResolveAction } from "../../items/components/ResolveSpaceControls";
import { formatRelativeTime } from "../../../lib/relativeTime";
import "./PendingItemCard.css";

interface PendingItemCardProps {
  item: Item;
  resolving: boolean;
  onResolve: (body: ResolveAction) => void;
  onRetry: () => void;
  onDelete: () => void;
}

export function PendingItemCard({ item, resolving, onResolve, onRetry, onDelete }: PendingItemCardProps) {
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });

  return (
    <div className="pending-item-card">
      <div className="pending-item-thumb">
        <ThumbImage
          src={item.thumbnail}
          alt={item.caption ? item.caption.slice(0, 80) : `${item.platform} preview`}
          link={item.url}
        />
        <PlatformBadge platform={item.platform} url={item.url ?? ""} />
        <button
          type="button"
          className="pending-item-delete"
          aria-label="Delete pending item"
          title="Delete"
          disabled={resolving}
          onClick={onDelete}
        >
          <X size={14} />
        </button>
        <a
          href={item.url ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="pending-item-open"
          aria-label="Open original link"
        >
          <ExternalLink size={14} />
        </a>
      </div>

      <div className="pending-item-body">
        <p className="pending-item-caption">{item.caption ?? "No caption"}</p>
        <p className="pending-item-author">{item.author ?? " "}</p>
        <div className="pending-item-footer">
          <span>{item.media_type}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRelativeTime(item.saved_at)}</span>
          <button
            type="button"
            className="pending-item-retry"
            title="Retry auto-sort"
            disabled={resolving}
            onClick={onRetry}
          >
            <RefreshCw size={12} /> Retry sort
          </button>
        </div>

        <ResolveSpaceControls
          suggestedSpace={item.suggested_space}
          spaces={spaces ?? []}
          disabled={resolving}
          onResolve={onResolve}
          overlayPlayer={<ItemPlayer item={item} />}
          overlayPreview={<p className="resolve-modal-caption">{item.caption ?? "No caption"}</p>}
        />
      </div>
    </div>
  );
}
