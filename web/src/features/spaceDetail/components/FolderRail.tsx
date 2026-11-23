import { Plus } from "lucide-react";
import type { Folder, Item } from "../../../types";
import type { MoveTarget } from "../../../components/MoveSubmenuItem";
import { FolderOverflowMenu } from "./FolderOverflowMenu";
import "./FolderRail.css";

interface FolderRailProps {
  folders: Folder[];
  items: Item[];
  activeFolderId: string | "all";
  onSelect: (folderId: string | "all") => void;
  onCreate: () => void;
  onRename: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
  moveTargets?: MoveTarget[];
  currentSpaceId?: string | null;
  onMove?: (folder: Folder, spaceId: string) => void;
}

export function FolderRail({
  folders,
  items,
  activeFolderId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  moveTargets,
  currentSpaceId,
  onMove,
}: FolderRailProps) {
  if (folders.length === 0) {
    return (
      <div className="folder-rail">
        <button type="button" className="folder-chip is-create" onClick={onCreate}>
          <Plus size={14} />
          New folder
        </button>
      </div>
    );
  }

  return (
    <div className="folder-rail">
      <button
        type="button"
        className={`folder-chip${activeFolderId === "all" ? " is-active" : ""}`}
        onClick={() => onSelect("all")}
      >
        All items
        <span className="folder-chip-count">{items.length}</span>
      </button>

      {folders.map((folder) => {
        const count = items.filter((i) => i.folder_id === folder.id).length;
        return (
          <div
            key={folder.id}
            className={`folder-chip${activeFolderId === folder.id ? " is-active" : ""}`}
            onClick={() => onSelect(folder.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSelect(folder.id);
            }}
          >
            {folder.name}
            <span className="folder-chip-count">{count}</span>
            <FolderOverflowMenu
              onRename={() => onRename(folder)}
              onDelete={() => onDelete(folder)}
              moveTargets={moveTargets}
              currentTargetId={currentSpaceId}
              onMove={onMove ? (spaceId) => onMove(folder, spaceId) : undefined}
            />
          </div>
        );
      })}

      <button type="button" className="folder-chip is-create" onClick={onCreate}>
        <Plus size={14} />
        New folder
      </button>
    </div>
  );
}
