import type { HTMLAttributes } from "react";
import type { Item } from "../../../types";
import type { MoveTarget } from "../../../components/MoveSubmenuItem";
import { ItemCard } from "./ItemCard";
import "./ItemGrid.css";

interface ItemGridProps {
  items: Item[];
  onOpen?: (item: Item) => void;
  onEdit?: (item: Item) => void;
  moveTargets?: MoveTarget[];
  onMoveToSpace?: (item: Item, spaceId: string) => void;
  moveToFolderTargets?: MoveTarget[];
  onMoveToFolder?: (item: Item, folderId: string) => void;
  onArchive?: (item: Item) => void;
  onDelete?: (item: Item) => void;
  dragEnabled?: boolean;
  getDragProps?: (id: string) => HTMLAttributes<HTMLDivElement>;
  draggingId?: string | null;
}

export function ItemGrid({
  items,
  onOpen,
  onEdit,
  moveTargets,
  onMoveToSpace,
  moveToFolderTargets,
  onMoveToFolder,
  onArchive,
  onDelete,
  dragEnabled,
  getDragProps,
  draggingId,
}: ItemGridProps) {
  return (
    <div className="items-grid">
      {items.map((item) => (
        <div
          key={item.id}
          className={dragEnabled ? `sortable-item${draggingId === item.id ? " is-dragging" : ""}` : undefined}
          {...(dragEnabled && getDragProps ? getDragProps(item.id) : {})}
        >
          <ItemCard
            item={item}
            onOpen={onOpen}
            onEdit={onEdit}
            moveTargets={moveTargets}
            onMoveToSpace={onMoveToSpace}
            moveToFolderTargets={moveToFolderTargets}
            onMoveToFolder={onMoveToFolder}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </div>
      ))}
    </div>
  );
}
