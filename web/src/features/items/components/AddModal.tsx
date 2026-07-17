import { useEffect, useState } from "react";
import { X, Loader2, Link as LinkIcon, StickyNote } from "lucide-react";

interface AddModalProps {
  spaceName: string;
  submittingUrl: boolean;
  submittingNote: boolean;
  errorUrl?: boolean;
  errorNote?: boolean;
  onClose: () => void;
  onSubmitUrl: (url: string) => void;
  onSubmitNote: () => void;
}

export function AddModal({
  spaceName,
  submittingUrl,
  submittingNote,
  errorUrl,
  errorNote,
  onClose,
  onSubmitUrl,
  onSubmitNote,
}: AddModalProps) {
  const [mode, setMode] = useState<"url" | "note">("url");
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
    if (mode === "url") {
      const trimmed = url.trim();
      if (!trimmed) return;
      onSubmitUrl(trimmed);
    } else {
      onSubmitNote();
    }
  }

  const submitting = mode === "url" ? submittingUrl : submittingNote;
  const error = mode === "url" ? errorUrl : errorNote;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="add-title">Add to {spaceName}</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="add-modal-tabs">
          <button
            type="button"
            className={mode === "url" ? "is-active" : ""}
            onClick={() => setMode("url")}
          >
            <LinkIcon size={14} /> Add URL
          </button>
          <button
            type="button"
            className={mode === "note" ? "is-active" : ""}
            onClick={() => setMode("note")}
          >
            <StickyNote size={14} /> Add Note
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === "url" ? (
            <label className="modal-field">
              <span className="modal-label">URL straight into {spaceName}</span>
              <input
                type="url"
                placeholder="https://…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoFocus
                required
              />
            </label>
          ) : (
            <p className="add-modal-note-hint">
              Creates a blank note card — you'll edit its heading, description, and images right after.
            </p>
          )}

          {error && (
            <p className="modal-error">
              Couldn't {mode === "url" ? "add the link" : "create the note"}. Is the backend running?
            </p>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || (mode === "url" && !url.trim())}
            >
              {submitting ? <Loader2 size={16} className="spin" /> : mode === "url" ? "Add to space" : "Create note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
