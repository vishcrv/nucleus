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
}

export function SpaceGrid({
  spaces,
  favorites,
  onToggleFavorite,
  onEdit,
  onArchive,
  onDelete,
}: SpaceGridProps) {
  return (
    <div className="spaces-grid">
      {spaces.map((space) => (
        <SpaceCard
          key={space.id}
          space={space}
          isFavorite={favorites.has(space.id)}
          onToggleFavorite={() => onToggleFavorite(space.id)}
          onEdit={() => onEdit(space)}
          onArchive={() => onArchive(space.id)}
          onDelete={() => onDelete(space.id)}
        />
      ))}
    </div>
  );
}
