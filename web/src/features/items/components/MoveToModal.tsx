import { useEffect, useMemo, useState } from "react";
import { X, Search, Check } from "lucide-react";
import "./MoveToModal.css";

interface MoveTarget {
  id: string;
  name: string;
  emoji?: string | null;
}

interface MoveToModalProps {
  title?: string;
  /** The target the item is already in (marked "Current", not selectable). */
  currentTargetId?: string | null;
  targets: MoveTarget[];
  submitting: boolean;
  onClose: () => void;
  onMove: (targetId: string) => void;
}

export function MoveToModal({
  title = "Move to space",
  currentTargetId,
  targets,
  submitting,
  onClose,
  onMove,
}: MoveToModalProps) {
  const [search, setSearch] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? targets.filter((t) => t.name.toLowerCase().includes(q)) : targets;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [targets, search]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog move-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="move-search">
          <Search size={16} className="move-search-icon" />
          <input
            type="text"
            placeholder="Search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        <ul className="move-list">
          {filtered.length === 0 && <li className="move-empty">No matches found.</li>}
          {filtered.map((target) => {
            const isCurrent = target.id === currentTargetId;
            return (
              <li key={target.id}>
                <button
                  type="button"
                  className="move-space"
                  disabled={isCurrent || submitting}
                  onClick={() => onMove(target.id)}
                >
                  <span className="move-space-name">
                    {target.emoji && <span className="move-space-emoji">{target.emoji}</span>}
                    {target.name}
                  </span>
                  {isCurrent && (
                    <span className="move-space-current">
                      <Check size={13} /> Current
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
