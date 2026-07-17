import type { HTMLAttributes } from "react";
import type { Item } from "../../../types";
import { ItemCard } from "./ItemCard";
import "./ItemGrid.css";

interface ItemGridProps {
  items: Item[];
  onOpen?: (item: Item) => void;
  onEdit?: (item: Item) => void;
  onMove?: (item: Item) => void;
  onMoveToFolder?: (item: Item) => void;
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
  onMove,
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
            onMove={onMove}
            onMoveToFolder={onMoveToFolder}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </div>
      ))}
    </div>
  );
}
