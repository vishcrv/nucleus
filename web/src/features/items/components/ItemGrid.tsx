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
}

export function ItemGrid({ items, onOpen, onEdit, onMove, onMoveToFolder, onArchive, onDelete }: ItemGridProps) {
  return (
    <div className="items-grid">
      {items.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          onOpen={onOpen}
          onEdit={onEdit}
          onMove={onMove}
          onMoveToFolder={onMoveToFolder}
          onArchive={onArchive}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
