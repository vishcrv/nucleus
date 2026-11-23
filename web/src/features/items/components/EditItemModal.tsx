import { useRef, useState } from "react";
import { X, Upload } from "lucide-react";
import type { Item } from "../../../types";
import { api } from "../../../lib/api";
import { useEscapeKey } from "../../../lib/useEscapeKey";
import { ThumbImage } from "./ThumbImage";

interface EditItemModalProps {
  item: Item;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: { caption: string }) => void;
  onThumbnailUploaded?: (item: Item) => void;
}

export function EditItemModal({
  item,
  submitting,
  error,
  onClose,
  onSubmit,
  onThumbnailUploaded,
}: EditItemModalProps) {
  const [caption, setCaption] = useState(item.caption ?? "");
  const [thumbnail, setThumbnail] = useState(item.thumbnail);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setUploadError(false);
    try {
      const updated = await api.uploadItemThumbnail(item.id, file);
      setThumbnail(updated.thumbnail);
      onThumbnailUploaded?.(updated);
    } catch {
      setUploadError(true);
    } finally {
      setUploading(false);
    }
  }

  useEscapeKey(onClose);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit({ caption: caption.trim() });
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
          <div className="modal-field">
            <span className="modal-label">Thumbnail</span>
            <div className="edit-item-thumb-row">
              <div className="edit-item-thumb-preview">
                <ThumbImage src={thumbnail} alt={caption || "Item thumbnail"} />
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} /> {uploading ? "Uploading…" : "Upload image"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleFileChange}
              />
            </div>
            {uploadError && <p className="modal-error">Couldn't upload that image.</p>}
          </div>

          <label className="modal-field">
            <span className="modal-label">Caption</span>
            <textarea
              placeholder="Caption for this item"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              autoFocus
            />
          </label>

          {error && <p className="modal-error">Couldn't save changes. Is the backend running?</p>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
