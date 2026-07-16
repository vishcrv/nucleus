import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Folder } from "../../../types";

interface CreateFolderModalProps {
  folder: Folder | null;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string }) => void;
}

export function CreateFolderModal({ folder, submitting, error, onClose, onSubmit }: CreateFolderModalProps) {
  const [name, setName] = useState(folder?.name ?? "");
  const [description, setDescription] = useState(folder?.description ?? "");
  const isEdit = !!folder;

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
    onSubmit({ name: name.trim(), description: description.trim() });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-folder-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="create-folder-title">{isEdit ? "Rename Folder" : "New Folder"}</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="modal-field">
            <span className="modal-label">Folder name</span>
            <input
              type="text"
              placeholder="Name your folder"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </label>

          <label className="modal-field">
            <span className="modal-label">Description (optional)</span>
            <textarea
              placeholder="What goes in this folder?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          {error && (
            <p className="modal-error">
              Couldn't {isEdit ? "save changes" : "create the folder"}. Is the backend running?
            </p>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting || !name.trim()}>
              {isEdit ? "Save changes" : "Create Folder"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
