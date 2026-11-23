import type { Space } from "../../../types";
import type { MoveTarget } from "../../../components/MoveSubmenuItem";
import { formatRelativeTime } from "../../../lib/relativeTime";
import { useTransitionNavigate } from "../../../lib/routeTransition";
import { cardVisualStyle } from "../../../lib/subSpaceColor";
import { FolderOverflowMenu } from "./FolderOverflowMenu";
import "./SubSpaceCard.css";

interface SubSpaceCardProps {
  subSpace: Space;
  onRename: () => void;
  onDelete: () => void;
  moveTargets?: MoveTarget[];
  onMove?: (targetId: string) => void;
}

export function SubSpaceCard({ subSpace, onRename, onDelete, moveTargets, onMove }: SubSpaceCardProps) {
  const navigate = useTransitionNavigate();
  const { style, prefersDarkText } = cardVisualStyle(subSpace.color, subSpace.pattern);

  return (
    <div
      className={`sub-space-card${prefersDarkText ? " has-light-bg" : ""}`}
      role="button"
      tabIndex={0}
      style={style}
      onClick={() => navigate(`/spaces/${subSpace.id}`, { direction: "forward" })}
      onKeyDown={(e) => {
        if (e.key === "Enter") navigate(`/spaces/${subSpace.id}`, { direction: "forward" });
      }}
    >
      <div className="sub-space-card-top">
        <span className="sub-space-card-title">{subSpace.name}</span>
        <FolderOverflowMenu
          onRename={onRename}
          onDelete={onDelete}
          moveTargets={moveTargets}
          currentTargetId={subSpace.parent_space_id}
          onMove={onMove}
        />
      </div>
      <p className="sub-space-card-body">
        {subSpace.description?.trim() ? subSpace.description : "No description yet."}
      </p>
      <span className="sub-space-card-footer">
        {formatRelativeTime(subSpace.updated_at ?? subSpace.created_at)}
      </span>
    </div>
  );
}
