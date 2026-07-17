import type { HTMLAttributes } from "react";
import type { Space } from "../../../types";
import { SpaceCard } from "./SpaceCard";
import "./SpaceGrid.css";

interface SpaceGridProps {
  spaces: Space[];
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onEdit: (space: Space) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  dragEnabled?: boolean;
  getDragProps?: (id: string) => HTMLAttributes<HTMLDivElement>;
  draggingId?: string | null;
}

export function SpaceGrid({
  spaces,
  favorites,
  onToggleFavorite,
  onEdit,
  onArchive,
  onDelete,
  dragEnabled,
  getDragProps,
  draggingId,
}: SpaceGridProps) {
  return (
    <div className="spaces-grid">
      {spaces.map((space) => (
        <div
          key={space.id}
          className={dragEnabled ? `sortable-item${draggingId === space.id ? " is-dragging" : ""}` : undefined}
          {...(dragEnabled && getDragProps ? getDragProps(space.id) : {})}
        >
          <SpaceCard
            space={space}
            isFavorite={favorites.has(space.id)}
            onToggleFavorite={() => onToggleFavorite(space.id)}
            onEdit={() => onEdit(space)}
            onArchive={() => onArchive(space.id)}
            onDelete={() => onDelete(space.id)}
          />
        </div>
      ))}
    </div>
  );
}
