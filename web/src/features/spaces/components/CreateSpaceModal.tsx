import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Space } from "../../../types";

interface CreateSpaceModalProps {
  space: Space | null;
  /** When set, this modal creates a sub-space nested under this parent space. */
  parentSpace?: Space | null;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string; parent_space_id?: string }) => void;
}

export function CreateSpaceModal({
  space,
  parentSpace,
  submitting,
  error,
  onClose,
  onSubmit,
}: CreateSpaceModalProps) {
  const [name, setName] = useState(space?.name ?? "");
  const [description, setDescription] = useState(space?.description ?? "");
  const isEdit = !!space;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      ...(parentSpace ? { parent_space_id: parentSpace.id } : {}),
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-space-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="create-space-title">
            {isEdit ? "Edit Space" : parentSpace ? `Create a sub-space of ${parentSpace.name}` : "Create a Space"}
          </h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="modal-field">
            <span className="modal-label">What are you working on?</span>
            <input
              type="text"
              placeholder="Name your space"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </label>

          <label className="modal-field">
            <span className="modal-label">What are you trying to achieve?</span>
            <textarea
              placeholder="Describe your space, goals, purpose, or context..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          {error && (
            <p className="modal-error">
              Couldn't {isEdit ? "save changes" : "create the space"}. Is the backend running?
            </p>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting || !name.trim()}>
              {isEdit ? "Save changes" : "Create Space"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
