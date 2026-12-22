import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Download, ImagePlus, Trash2 } from "lucide-react";
import type { Item } from "../../../types";
import { ItemPlayer } from "./ItemPlayer";
import { ThumbImage } from "./ThumbImage";
import { NoteEditor } from "./NoteEditor";
import { formatRelativeTime } from "../../../lib/relativeTime";
import { useEscapeKey } from "../../../lib/useEscapeKey";
import "./ItemDetailModal.css";

interface ItemDetailModalProps {
  item: Item;
  onClose: () => void;
  onSaveNotes: (notes: string) => void;
  onSaveNoteFields?: (data: { caption: string; description: string }) => void;
  onUploadImages?: (files: File[]) => void;
  onDeleteImage?: (imageId: string) => void;
  uploadingImages?: boolean;
  /** Sorting flow: shows a confirm button that files the item (notes optional). */
  confirm?: { label: string; pending?: boolean; onConfirm: (notes: string) => void; onDiscard?: () => void };
}

export function ItemDetailModal({
  item,
  onClose,
  onSaveNotes,
  onSaveNoteFields,
  onUploadImages,
  onDeleteImage,
  uploadingImages,
  confirm,
}: ItemDetailModalProps) {
  const isNote = item.type === "note";
  // A note with no images is just the editor, centered; adding one brings the gallery back on the left.
  const solo = isNote && !(item.images ?? []).length;
  const [notes, setNotes] = useState(item.notes ?? "");
  const [heading, setHeading] = useState(item.caption ?? "");
  const [description, setDescription] = useState(item.description ?? "");
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Refs so the debounce/unmount-flush always see the latest values without
  // re-subscribing on every keystroke.
  const savedRef = useRef(item.notes ?? "");
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const saveRef = useRef(onSaveNotes);
  saveRef.current = onSaveNotes;

  useEscapeKey(onClose);

  // Debounced auto-save while typing.
  useEffect(() => {
    if (notes === savedRef.current) return;
    const t = setTimeout(() => {
      savedRef.current = notes;
      saveRef.current(notes);
    }, 600);
    return () => clearTimeout(t);
  }, [notes]);

  // Flush any unsaved notes on close/unmount.
  useEffect(
    () => () => {
      if (notesRef.current !== savedRef.current) saveRef.current(notesRef.current);
    },
    [],
  );

  // Title (and a note's description) are edited inline, debounced the same way as notes.
  const savedNoteFieldsRef = useRef({ heading: item.caption ?? "", description: item.description ?? "" });
  const noteFieldsRef = useRef({ heading, description });
  noteFieldsRef.current = { heading, description };
  const saveNoteFieldsRef = useRef(onSaveNoteFields);
  saveNoteFieldsRef.current = onSaveNoteFields;

  useEffect(() => {
    const current = { heading, description };
    if (
      current.heading === savedNoteFieldsRef.current.heading &&
      current.description === savedNoteFieldsRef.current.description
    ) {
      return;
    }
    const t = setTimeout(() => {
      savedNoteFieldsRef.current = current;
      saveNoteFieldsRef.current?.({ caption: current.heading, description: current.description });
    }, 600);
    return () => clearTimeout(t);
  }, [heading, description]);

  useEffect(
    () => () => {
      const current = noteFieldsRef.current;
      if (
        current.heading !== savedNoteFieldsRef.current.heading ||
        current.description !== savedNoteFieldsRef.current.description
      ) {
        saveNoteFieldsRef.current?.({ caption: current.heading, description: current.description });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function handleGalleryFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length) onUploadImages?.(files);
  }

  function exportMd() {
    const slug =
      (item.caption ?? "notes")
        .slice(0, 60)
        .replace(/[^\w\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-") || "notes";
    const blob = new Blob([notes], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }


  const gallery = (
    <div className="item-detail-gallery">
      <div className="item-detail-gallery-grid">
        {(item.images ?? []).map((img) => (
          <div key={img.id} className="item-detail-gallery-item">
            <ThumbImage src={img.path} alt="Note image" />
            <button
              type="button"
              className="item-detail-gallery-remove"
              aria-label="Remove image"
              onClick={() => onDeleteImage?.(img.id)}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="item-detail-gallery-add"
          disabled={uploadingImages}
          onClick={() => galleryInputRef.current?.click()}
        >
          <ImagePlus size={20} />
          <span>{uploadingImages ? "Uploading…" : "Add images"}</span>
        </button>
      </div>
    </div>
  );

  const previewCard = (
    <div className="item-detail-preview-card">
      <ItemPlayer item={item} />
      <div className="item-detail-info">
        <textarea
          className="item-detail-title"
          rows={1}
          value={heading}
          onChange={(e) => setHeading(e.target.value.replace(/[\r\n]+/g, " "))}
          placeholder="Untitled"
          aria-label="Title"
          spellCheck={false}
        />
        <p className="item-detail-meta">
          {[item.platform, item.author, item.media_type, formatRelativeTime(item.saved_at)]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {item.description && <p className="item-detail-desc">{item.description}</p>}
      </div>
    </div>
  );

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog item-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Item details"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close item-detail-close" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>

        <input ref={galleryInputRef} type="file" accept="image/*" multiple hidden onChange={handleGalleryFiles} />
        <div className={`item-detail-grid${solo ? " is-solo" : ""}`}>
          {!solo && <div className={`item-detail-left${isNote ? "" : " is-link"}`}>{isNote ? gallery : previewCard}</div>}

          <div className="note-card">
            <div className="note-card-head">
              {isNote ? (
                <input
                  className="note-card-title-input"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  placeholder="Untitled note"
                />
              ) : (
                <span className="note-card-label">Notes</span>
              )}
              {solo && onUploadImages && (
                <button
                  type="button"
                  className="note-tool"
                  disabled={uploadingImages}
                  onClick={() => galleryInputRef.current?.click()}
                  title="Add images"
                  aria-label="Add images"
                >
                  <ImagePlus size={15} />
                </button>
              )}
              <button
                type="button"
                className="note-tool"
                onClick={exportMd}
                title="Export notes as .md"
                aria-label="Export notes as .md"
              >
                <Download size={15} />
              </button>
            </div>
            {isNote && (
              <textarea
                className="note-card-description-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description…"
              />
            )}
            <NoteEditor value={notes} onChange={setNotes} placeholder="Write notes…" autoFocus={!isNote} />
            {confirm && (
              <div className="note-card-actions">
                {confirm.onDiscard && (
                  <button
                    type="button"
                    className="note-tool note-card-discard"
                    disabled={confirm.pending}
                    onClick={confirm.onDiscard}
                    title="Discard this link"
                    aria-label="Discard this link"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button
                  type="button"
                  className="note-card-confirm"
                  disabled={confirm.pending}
                  onClick={() => confirm.onConfirm(notes)}
                >
                  {confirm.pending ? "Moving…" : `Move to ${confirm.label}`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
