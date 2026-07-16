import { Plus } from "lucide-react";
import type { Space } from "../../../types";
import { FolderOverflowMenu } from "./FolderOverflowMenu";
import "./SubSpaceRail.css";

interface SubSpaceRailProps {
  subSpaces: Space[];
  onSelect: (subSpaceId: string) => void;
  onCreate: () => void;
  onRename: (subSpace: Space) => void;
  onDelete: (subSpace: Space) => void;
}

export function SubSpaceRail({ subSpaces, onSelect, onCreate, onRename, onDelete }: SubSpaceRailProps) {
  return (
    <div className="sub-space-rail">
      {subSpaces.map((sub) => (
        <div
          key={sub.id}
          className="sub-space-chip"
          onClick={() => onSelect(sub.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSelect(sub.id);
          }}
        >
          {sub.emoji && <span className="sub-space-chip-emoji">{sub.emoji}</span>}
          {sub.name}
          <FolderOverflowMenu onRename={() => onRename(sub)} onDelete={() => onDelete(sub)} />
        </div>
      ))}

      <button type="button" className="sub-space-chip is-create" onClick={onCreate}>
        <Plus size={14} />
        New sub-space
      </button>
    </div>
  );
}
