import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, Pencil, FolderInput, Trash2 } from "lucide-react";
import { MoveSubmenuItem, type MoveTarget } from "../../../components/MoveSubmenuItem";
import "./FolderOverflowMenu.css";

interface FolderOverflowMenuProps {
  onRename: () => void;
  onDelete: () => void;
  moveTargets?: MoveTarget[];
  currentTargetId?: string | null;
  onMove?: (targetId: string) => void;
}

export function FolderOverflowMenu({ onRename, onDelete, moveTargets, currentTargetId, onMove }: FolderOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement;
      // The move-submenu's flyout panel is portaled to document.body, so it
      // isn't a descendant of triggerRef/menuRef even while open.
      if (target.closest?.(".move-submenu-panel")) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleScrollOrResize(e: Event) {
      // Scrolling inside the move-submenu's own (portaled) list shouldn't
      // close the parent menu.
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(".move-submenu-panel")) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    // Any ancestor scroll (e.g. the folder rail's horizontal scroll) would leave
    // the fixed-position menu misaligned with its trigger — close it instead.
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open]);

  function run(action: () => void) {
    return (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      action();
      setOpen(false);
    };
  }

  function toggleOpen(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPosition({ top: rect.bottom + 6, left: rect.left });
    }
    setOpen((o) => !o);
  }

  return (
    <div className="folder-overflow">
      <button
        type="button"
        ref={triggerRef}
        className="folder-overflow-trigger"
        aria-label="Folder options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggleOpen}
      >
        <MoreVertical size={14} />
      </button>
      {open &&
        createPortal(
          <ul
            ref={menuRef}
            className="folder-overflow-menu"
            role="menu"
            style={{ position: "fixed", top: position.top, left: position.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <li>
              <button type="button" role="menuitem" onClick={run(onRename)}>
                <Pencil size={14} />
                Rename
              </button>
            </li>
            {moveTargets && onMove && (
              <MoveSubmenuItem
                icon={<FolderInput size={14} />}
                label="Move to space"
                targets={moveTargets}
                currentTargetId={currentTargetId}
                onSelect={onMove}
                onDone={() => setOpen(false)}
              />
            )}
            <li>
              <button type="button" role="menuitem" className="is-danger" onClick={run(onDelete)}>
                <Trash2 size={14} />
                Delete
              </button>
            </li>
          </ul>,
          document.body,
        )}
    </div>
  );
}
