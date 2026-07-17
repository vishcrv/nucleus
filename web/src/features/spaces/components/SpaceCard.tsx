import type { Space } from "../../../types";
import { formatRelativeTime } from "../../../lib/relativeTime";
import { useTransitionNavigate } from "../../../lib/routeTransition";
import { SpaceOverflowMenu } from "./SpaceOverflowMenu";
import "./SpaceCard.css";

interface SpaceCardProps {
  space: Space;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function SpaceCard({
  space,
  isFavorite,
  onToggleFavorite,
  onEdit,
  onArchive,
  onDelete,
}: SpaceCardProps) {
  const navigate = useTransitionNavigate();

  return (
    <div
      className="space-card"
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/spaces/${space.id}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter") navigate(`/spaces/${space.id}`);
      }}
    >
      <div className="space-card-top">
        <span className="space-card-title">{space.name}</span>
        <SpaceOverflowMenu
          isFavorite={isFavorite}
          onToggleFavorite={onToggleFavorite}
          onEdit={onEdit}
          onArchive={onArchive}
          onDelete={onDelete}
        />
      </div>
      <p className="space-card-body">
        {space.description?.trim() ? space.description : "No description yet."}
      </p>
      <span className="space-card-footer">Updated {formatRelativeTime(space.updated_at ?? space.created_at)}</span>
    </div>
  );
}
