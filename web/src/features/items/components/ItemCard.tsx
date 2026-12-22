import type { Item } from "../../../types";
import type { MoveTarget } from "../../../components/MoveSubmenuItem";
import { PlatformBadge } from "./PlatformBadge";
import { ThumbImage } from "./ThumbImage";
import { ItemOverflowMenu } from "./ItemOverflowMenu";
import { formatRelativeTime } from "../../../lib/relativeTime";
import "./ItemCard.css";

interface ItemCardProps {
  item: Item;
  onOpen?: (item: Item) => void;
  onEdit?: (item: Item) => void;
  moveTargets?: MoveTarget[];
  onMoveToSpace?: (item: Item, spaceId: string) => void;
  moveToFolderTargets?: MoveTarget[];
  onMoveToFolder?: (item: Item, folderId: string) => void;
  onArchive?: (item: Item) => void;
  onDelete?: (item: Item) => void;
}

export function ItemCard({
  item,
  onOpen,
  onEdit,
  moveTargets,
  onMoveToSpace,
  moveToFolderTargets,
  onMoveToFolder,
  onArchive,
  onDelete,
}: ItemCardProps) {
  const hasMenu = onEdit || (moveTargets && onMoveToSpace) || onArchive || onDelete;
  const archived = item.status === "archived";
  const isNote = item.type === "note";
  const thumbnail = item.thumbnail ?? item.images?.[0]?.path ?? null;

  return (
    <div className={`item-card${archived ? " is-archived" : ""}`}>
      <button
        type="button"
        className="item-card-link"
        onClick={(e) => {
          if ((e.ctrlKey || e.metaKey) && item.url) {
            window.open(item.url, "_blank", "noopener,noreferrer");
            return;
          }
          onOpen?.(item);
        }}
      >
        <div className="item-card-thumb">
          <ThumbImage
            src={thumbnail}
            alt={item.caption ? item.caption.slice(0, 80) : `${item.platform} preview`}
            link={item.url}
          />
          {!isNote && <PlatformBadge platform={item.platform} url={item.url ?? ""} />}
          {archived && <span className="item-card-archived-badge">Archived</span>}
        </div>

        <div className="item-card-body">
          <p className="item-card-caption">{item.caption ?? "No caption"}</p>
          <p className="item-card-author">{item.author ?? " "}</p>
          <div className="item-card-footer">
            <span>{item.media_type}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(item.saved_at)}</span>
          </div>
        </div>
      </button>

      {hasMenu && (
        <div className="item-card-menu">
          <ItemOverflowMenu
            archived={archived}
            onEdit={() => onEdit?.(item)}
            moveTargets={moveTargets ?? []}
            currentSpaceId={item.space_id}
            onMoveToSpace={(spaceId) => onMoveToSpace?.(item, spaceId)}
            moveToFolderTargets={moveToFolderTargets}
            currentFolderId={item.folder_id ?? "__none__"}
            onMoveToFolder={onMoveToFolder ? (folderId) => onMoveToFolder(item, folderId) : undefined}
            onArchive={() => onArchive?.(item)}
            onDelete={() => onDelete?.(item)}
          />
        </div>
      )}
    </div>
  );
}
