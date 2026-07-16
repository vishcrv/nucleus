import { useEffect, useRef, useState } from "react";
import { MoreVertical, Pencil, FolderInput, FolderTree, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import "./ItemOverflowMenu.css";

interface ItemOverflowMenuProps {
  archived: boolean;
  onEdit: () => void;
  onMove: () => void;
  onMoveToFolder?: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function ItemOverflowMenu({
  archived,
  onEdit,
  onMove,
  onMoveToFolder,
  onArchive,
  onDelete,
}: ItemOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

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
          <li>
            <button type="button" role="menuitem" onClick={run(onMove)}>
              <FolderInput size={16} />
              Move to space
            </button>
          </li>
          {onMoveToFolder && (
            <li>
              <button type="button" role="menuitem" onClick={run(onMoveToFolder)}>
                <FolderTree size={16} />
                Move to folder
              </button>
            </li>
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
