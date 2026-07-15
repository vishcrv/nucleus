import { useEffect, useState } from "react";
import { X, Loader2 } from "lucide-react";

interface AddUrlModalProps {
  spaceName: string;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (url: string) => void;
}

export function AddUrlModal({ spaceName, submitting, error, onClose, onSubmit }: AddUrlModalProps) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-url-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="add-url-title">Add a link</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="modal-field">
            <span className="modal-label">URL — saved straight into {spaceName}</span>
            <input
              type="url"
              placeholder="https://…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              autoFocus
              required
            />
          </label>

          {error && <p className="modal-error">Couldn't add the link. Is the backend running?</p>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting || !url.trim()}>
              {submitting ? <Loader2 size={16} className="spin" /> : "Add to space"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
