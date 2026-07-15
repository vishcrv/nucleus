import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Item, Space } from "../../../types";

interface EditItemModalProps {
  item: Item;
  spaces: Space[];
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: { caption: string; space_id: string }) => void;
}

export function EditItemModal({
  item,
  spaces,
  submitting,
  error,
  onClose,
  onSubmit,
}: EditItemModalProps) {
  const [caption, setCaption] = useState(item.caption ?? "");
  const [spaceId, setSpaceId] = useState(item.space_id ?? "");

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!spaceId) return;
    onSubmit({ caption: caption.trim(), space_id: spaceId });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-item-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="edit-item-title">Edit item</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="modal-field">
            <span className="modal-label">Caption</span>
            <textarea
              placeholder="Caption for this item"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              autoFocus
            />
          </label>

          <label className="modal-field">
            <span className="modal-label">Space</span>
            <select value={spaceId} onChange={(e) => setSpaceId(e.target.value)} required>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          {error && <p className="modal-error">Couldn't save changes. Is the backend running?</p>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting || !spaceId}>
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
