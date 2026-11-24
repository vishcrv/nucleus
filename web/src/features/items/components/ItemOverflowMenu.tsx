import { useRef, useState } from "react";
import { MoreVertical, Pencil, FolderInput, FolderTree, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useClickOutside } from "../../../lib/useClickOutside";
import { MoveSubmenuItem, type MoveTarget } from "../../../components/MoveSubmenuItem";
import "./ItemOverflowMenu.css";

interface ItemOverflowMenuProps {
  archived: boolean;
  onEdit: () => void;
  moveTargets: MoveTarget[];
  currentSpaceId?: string | null;
  onMoveToSpace: (spaceId: string) => void;
  moveToFolderTargets?: MoveTarget[];
  currentFolderId?: string | null;
  onMoveToFolder?: (folderId: string) => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function ItemOverflowMenu({
  archived,
  onEdit,
  moveTargets,
  currentSpaceId,
  onMoveToSpace,
  moveToFolderTargets,
  currentFolderId,
  onMoveToFolder,
  onArchive,
  onDelete,
}: ItemOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useClickOutside(rootRef, () => setOpen(false), open);

  function run(action: () => void) {
    return (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      action();
      setOpen(false);
    };
  }

  return (
    <div className="item-overflow" ref={rootRef}>
      <button
        type="button"
        className="item-overflow-trigger"
        aria-label="Item options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        <MoreVertical size={16} />
      </button>
      {open && (
        <ul className="item-overflow-menu" role="menu" onClick={(e) => e.stopPropagation()}>
          <li>
            <button type="button" role="menuitem" onClick={run(onEdit)}>
              <Pencil size={16} />
              Edit
            </button>
          </li>
          <MoveSubmenuItem
            icon={<FolderInput size={16} />}
            label="Move to space"
            targets={moveTargets}
            currentTargetId={currentSpaceId}
            onSelect={onMoveToSpace}
            onDone={() => setOpen(false)}
            hierarchical
          />
          {onMoveToFolder && moveToFolderTargets && (
            <MoveSubmenuItem
              icon={<FolderTree size={16} />}
              label="Move to folder"
              targets={moveToFolderTargets}
              currentTargetId={currentFolderId}
              onSelect={onMoveToFolder}
              onDone={() => setOpen(false)}
            />
          )}
          <li>
            <button type="button" role="menuitem" onClick={run(onArchive)}>
              {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
              {archived ? "Unarchive" : "Archive"}
            </button>
          </li>
          <li>
            <button type="button" role="menuitem" className="is-danger" onClick={run(onDelete)}>
              <Trash2 size={16} />
              Delete
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
