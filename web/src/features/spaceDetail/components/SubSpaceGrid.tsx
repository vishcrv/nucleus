import type { Space } from "../../../types";
import { SubSpaceCard } from "./SubSpaceCard";
import "./SubSpaceGrid.css";

interface SubSpaceGridProps {
  subSpaces: Space[];
  onRename: (subSpace: Space) => void;
  onDelete: (subSpace: Space) => void;
}

export function SubSpaceGrid({ subSpaces, onRename, onDelete }: SubSpaceGridProps) {
  if (subSpaces.length === 0) return null;

  return (
    <div className="sub-space-section">
      <h2 className="sub-space-section-title">Sub-spaces</h2>
      <div className="sub-space-grid">
        {subSpaces.map((sub) => (
          <SubSpaceCard
            key={sub.id}
            subSpace={sub}
            onRename={() => onRename(sub)}
            onDelete={() => onDelete(sub)}
          />
        ))}
      </div>
    </div>
  );
}
