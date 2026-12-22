import type { HTMLAttributes } from "react";
import type { Space } from "../../../types";
import type { MoveTarget } from "../../../components/MoveSubmenuItem";
import { SubSpaceCard } from "./SubSpaceCard";
import "./SubSpaceGrid.css";

interface SubSpaceGridProps {
  subSpaces: Space[];
  onRename: (subSpace: Space) => void;
  onDelete: (subSpace: Space) => void;
  /** Valid new parents for one sub-space (depth cap and no moving inside itself). */
  getMoveTargets?: (subSpace: Space) => MoveTarget[];
  onMove?: (subSpace: Space, targetId: string) => void;
  getDragProps: (id: string) => HTMLAttributes<HTMLDivElement>;
  draggingId: string | null;
}

export function SubSpaceGrid({
  subSpaces,
  onRename,
  onDelete,
  getMoveTargets,
  onMove,
  getDragProps,
  draggingId,
}: SubSpaceGridProps) {
  if (subSpaces.length === 0) return null;

  return (
    <div className="sub-space-section">
      <h2 className="sub-space-section-title">Sub-spaces</h2>
      <div className="sub-space-grid">
        {subSpaces.map((sub) => (
          <div
            key={sub.id}
            className={`sortable-item${draggingId === sub.id ? " is-dragging" : ""}`}
            {...getDragProps(sub.id)}
          >
            <SubSpaceCard
              subSpace={sub}
              onRename={() => onRename(sub)}
              onDelete={() => onDelete(sub)}
              moveTargets={getMoveTargets?.(sub)}
              onMove={onMove ? (targetId) => onMove(sub, targetId) : undefined}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
