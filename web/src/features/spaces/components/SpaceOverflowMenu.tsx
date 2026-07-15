import { useEffect, useRef, useState } from "react";
import { MoreVertical, Star, Pencil, Archive, Trash2 } from "lucide-react";
import "./SpaceOverflowMenu.css";

interface SpaceOverflowMenuProps {
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function SpaceOverflowMenu({
  isFavorite,
  onToggleFavorite,
  onEdit,
  onArchive,
  onDelete,
}: SpaceOverflowMenuProps) {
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
    action();
    setOpen(false);
  }

  return (
    <div className="space-overflow" ref={rootRef}>
      <button
        type="button"
        className="space-overflow-trigger"
        aria-label="Space options"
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
        <ul className="space-overflow-menu" role="menu" onClick={(e) => e.stopPropagation()}>
          <li>
            <button type="button" role="menuitem" onClick={() => run(onToggleFavorite)}>
              <Star size={16} />
              {isFavorite ? "Unfavorite" : "Favorite"}
            </button>
          </li>
          <li>
            <button type="button" role="menuitem" onClick={() => run(onEdit)}>
              <Pencil size={16} />
              Edit Space
            </button>
          </li>
          <li>
            <button type="button" role="menuitem" onClick={() => run(onArchive)}>
              <Archive size={16} />
              Archive
            </button>
          </li>
          <li>
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={() => run(onDelete)}
            >
              <Trash2 size={16} />
              Delete
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
