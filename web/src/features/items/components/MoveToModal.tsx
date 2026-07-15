import { useEffect, useMemo, useState } from "react";
import { X, Search, Check } from "lucide-react";
import type { Space } from "../../../types";
import "./MoveToModal.css";

interface MoveToModalProps {
  title?: string;
  /** The space the item is already in (marked "Current", not selectable). */
  currentSpaceId?: string | null;
  spaces: Space[];
  submitting: boolean;
  onClose: () => void;
  onMove: (spaceId: string) => void;
}

export function MoveToModal({
  title = "Move to space",
  currentSpaceId,
  spaces,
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
    const list = q ? spaces.filter((s) => s.name.toLowerCase().includes(q)) : spaces;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [spaces, search]);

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
            placeholder="Search spaces…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        <ul className="move-list">
          {filtered.length === 0 && <li className="move-empty">No spaces found.</li>}
          {filtered.map((space) => {
            const isCurrent = space.id === currentSpaceId;
            return (
              <li key={space.id}>
                <button
                  type="button"
                  className="move-space"
                  disabled={isCurrent || submitting}
                  onClick={() => onMove(space.id)}
                >
                  <span className="move-space-name">
                    {space.emoji && <span className="move-space-emoji">{space.emoji}</span>}
                    {space.name}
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
