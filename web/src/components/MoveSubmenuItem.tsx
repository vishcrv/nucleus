import { useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Search, Check, ChevronRight } from "lucide-react";
import "./MoveSubmenuItem.css";

export interface MoveTarget {
  id: string;
  name: string;
  emoji?: string | null;
}

interface MoveSubmenuItemProps {
  icon: ReactNode;
  label: string;
  targets: MoveTarget[];
  currentTargetId?: string | null;
  onSelect: (targetId: string) => void;
  /** Closes the parent overflow menu once a target is picked. */
  onDone: () => void;
}

export function MoveSubmenuItem({ icon, label, targets, currentTargetId, onSelect, onDone }: MoveSubmenuItemProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function openSubmenu() {
    clearTimeout(closeTimer.current);
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const panelWidth = 220;
      const overflowsRight = rect.right + 6 + panelWidth > window.innerWidth;
      setPosition({
        top: rect.top,
        left: overflowsRight ? rect.left - panelWidth - 6 : rect.right + 6,
      });
    }
    setSearch("");
    setOpen(true);
  }

  function scheduleClose() {
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? targets.filter((t) => t.name.toLowerCase().includes(q)) : targets;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [targets, search]);

  return (
    <li onMouseEnter={openSubmenu} onMouseLeave={scheduleClose}>
      <button type="button" role="menuitem" ref={triggerRef} className="move-submenu-trigger">
        {icon}
        {label}
        <ChevronRight size={14} className="move-submenu-caret" />
      </button>
      {open &&
        createPortal(
          <div
            className="move-submenu-panel"
            style={{ top: position.top, left: position.left }}
            onMouseEnter={() => clearTimeout(closeTimer.current)}
            onMouseLeave={scheduleClose}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="move-submenu-search">
              <Search size={13} />
              <input
                type="text"
                autoFocus
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <ul className="move-submenu-list">
              {filtered.length === 0 && <li className="move-submenu-empty">No matches found.</li>}
              {filtered.map((target) => {
                const isCurrent = target.id === currentTargetId;
                return (
                  <li key={target.id}>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        onSelect(target.id);
                        setOpen(false);
                        onDone();
                      }}
                    >
                      <span className="move-submenu-name">
                        {target.emoji && <span>{target.emoji}</span>}
                        {target.name}
                      </span>
                      {isCurrent && <Check size={13} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body,
        )}
    </li>
  );
}
