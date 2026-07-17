import type { Space } from "../../../types";
import { formatRelativeTime } from "../../../lib/relativeTime";
import { useTransitionNavigate } from "../../../lib/routeTransition";
import { subSpaceCardBackground } from "../../../lib/subSpaceColor";
import { FolderOverflowMenu } from "./FolderOverflowMenu";
import "./SubSpaceCard.css";

interface SubSpaceCardProps {
  subSpace: Space;
  onRename: () => void;
  onDelete: () => void;
}

export function SubSpaceCard({ subSpace, onRename, onDelete }: SubSpaceCardProps) {
  const navigate = useTransitionNavigate();

  return (
    <div
      className="sub-space-card"
      role="button"
      tabIndex={0}
      style={{ background: subSpaceCardBackground(subSpace.color) }}
      onClick={() => navigate(`/spaces/${subSpace.id}`, { direction: "forward" })}
      onKeyDown={(e) => {
        if (e.key === "Enter") navigate(`/spaces/${subSpace.id}`, { direction: "forward" });
      }}
    >
      <div className="sub-space-card-top">
        <span className="sub-space-card-title">{subSpace.name}</span>
        <FolderOverflowMenu onRename={onRename} onDelete={onDelete} />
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
