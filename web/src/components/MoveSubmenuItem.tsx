import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Search, Check, ChevronRight, ChevronLeft } from "lucide-react";
import "./MoveSubmenuItem.css";

export interface MoveTarget {
  id: string;
  name: string;
  emoji?: string | null;
  /** Set on raw spaces; lets `hierarchical` mode group sub-spaces under their parent. */
  parent_space_id?: string | null;
}

interface Row {
  id: string;
  name: string;
  emoji?: string | null;
  hasChildren: boolean;
  isLounge?: boolean;
}

interface MoveSubmenuItemProps {
  icon: ReactNode;
  label: string;
  targets: MoveTarget[];
  currentTargetId?: string | null;
  onSelect: (targetId: string) => void;
  /** Closes the parent overflow menu once a target is picked. */
  onDone: () => void;
  /** Spaces only: list top-level spaces first, drill into one to pick a sub-space or its Lounge. Targets must be raw spaces (parent_space_id intact). */
  hierarchical?: boolean;
}

export function MoveSubmenuItem({
  icon,
  label,
  targets,
  currentTargetId,
  onSelect,
  onDone,
  hierarchical = false,
}: MoveSubmenuItemProps) {
  const [open, setOpen] = useState(false);
  // Drill-down path (top -> deepest) for hierarchical mode.
  const [stack, setStack] = useState<MoveTarget[]>([]);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const byId = useMemo(() => new Map(targets.map((t) => [t.id, t])), [targets]);
  const childrenOf = useMemo(() => {
    const map = new Map<string, MoveTarget[]>();
    for (const t of targets) {
      if (!t.parent_space_id) continue;
      map.set(t.parent_space_id, [...(map.get(t.parent_space_id) ?? []), t]);
    }
    return map;
  }, [targets]);

  // Parents of a space, top-down.
  const ancestorsOf = useCallback(
    (id: string | null | undefined): MoveTarget[] => {
    const chain: MoveTarget[] = [];
    let cur = id ? byId.get(id) : undefined;
    while (cur?.parent_space_id) {
      const parent = byId.get(cur.parent_space_id);
      if (!parent) break;
      chain.unshift(parent);
      cur = parent;
    }
    return chain;
    },
    [byId],
  );

  // Where the item lives today.
  const ancestors = useMemo(() => ancestorsOf(currentTargetId), [ancestorsOf, currentTargetId]);
  const ancestorIds = useMemo(() => new Set(ancestors.map((a) => a.id)), [ancestors]);
  const currentTarget = currentTargetId ? byId.get(currentTargetId) : undefined;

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
    // Start inside the current space if it has sub-spaces to choose from; otherwise start at the top-level spaces.
    const hasKids = !!currentTarget && (childrenOf.get(currentTarget.id)?.length ?? 0) > 0;
    setStack(hierarchical && hasKids && currentTarget ? [...ancestors, currentTarget] : []);
    setOpen(true);
  }

  function drill(next: MoveTarget[]) {
    setSearch("");
    setStack(next);
  }

  function scheduleClose() {
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  }

  const level = stack[stack.length - 1];

  const rows: Row[] = useMemo(() => {
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    let list: Row[];
    if (!hierarchical) {
      list = [...targets].sort(byName).map((t) => ({ ...t, hasChildren: false }));
    } else {
      const toRow = (t: MoveTarget): Row => ({ ...t, hasChildren: (childrenOf.get(t.id)?.length ?? 0) > 0 });
      const pool = level ? (childrenOf.get(level.id) ?? []) : targets.filter((t) => !t.parent_space_id);
      list = [...pool].sort(byName).map(toRow);
      if (level) list.unshift({ id: level.id, name: "Lounge", emoji: level.emoji, hasChildren: false, isLounge: true });
    }
    const q = search.trim().toLowerCase();
    if (!q) return list;
    if (hierarchical) {
      // Searching looks everywhere, so any space or sub-space is one step away from any level.
      return targets
        .map((t) => ({ ...t, name: [...ancestorsOf(t.id), t].map((x) => x.name).join(" › "), hasChildren: false }))
        .filter((r) => r.name.toLowerCase().includes(q))
        .sort(byName);
    }
    return list.filter((r) => r.name.toLowerCase().includes(q));
  }, [hierarchical, targets, childrenOf, ancestorsOf, level, search]);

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
            {hierarchical && currentTarget && (
              <p className="move-submenu-here">
                In: {[...ancestors, currentTarget].map((t) => t.name).join(" › ")}
              </p>
            )}
            {level && !search && (
              <>
                <button type="button" className="move-submenu-back" onClick={() => drill(stack.slice(0, -1))}>
                  <ChevronLeft size={14} /> {stack.length > 1 ? stack[stack.length - 2].name : "All spaces"}
                </button>
                <p className="move-submenu-level">{level.name}</p>
              </>
            )}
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
              {rows.length === 0 && <li className="move-submenu-empty">No matches found.</li>}
              {rows.map((row) => {
                const isCurrent = row.id === currentTargetId;
                const leadsToCurrent = row.hasChildren && ancestorIds.has(row.id);
                return (
                  <li key={row.id + (row.isLounge ? ":lounge" : "")}>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        if (row.hasChildren) {
                          drill([...stack, byId.get(row.id)!]);
                          return;
                        }
                        onSelect(row.id);
                        setOpen(false);
                        onDone();
                      }}
                    >
                      <span className="move-submenu-name">
                        {row.emoji && <span>{row.emoji}</span>}
                        {row.name}
                      </span>
                      {isCurrent && <Check size={13} />}
                      {leadsToCurrent && <span className="move-submenu-dot" title="Current section" />}
                      {row.hasChildren && <ChevronRight size={13} />}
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
