import { useEffect, useRef, useState } from "react";
import { X, Download, Eye, Pencil, ExternalLink, ImagePlus } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Item } from "../../../types";
import { PlatformBadge } from "./PlatformBadge";
import { ThumbImage } from "./ThumbImage";
import { formatRelativeTime } from "../../../lib/relativeTime";
import { getYoutubeEmbedUrl } from "../../../lib/youtube";
import "./ItemDetailModal.css";

interface ItemDetailModalProps {
  item: Item;
  onClose: () => void;
  onSaveNotes: (notes: string) => void;
  onSaveNoteFields?: (data: { caption: string; description: string }) => void;
  onUploadImages?: (files: File[]) => void;
  onDeleteImage?: (imageId: string) => void;
  uploadingImages?: boolean;
}

export function ItemDetailModal({
  item,
  onClose,
  onSaveNotes,
  onSaveNoteFields,
  onUploadImages,
  onDeleteImage,
  uploadingImages,
}: ItemDetailModalProps) {
  const isNote = item.type === "note";
  const [notes, setNotes] = useState(item.notes ?? "");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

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

  // Note cards: heading + description are edited inline, debounced the same way as notes.
  const savedNoteFieldsRef = useRef({ heading: item.caption ?? "", description: item.description ?? "" });
  const noteFieldsRef = useRef({ heading, description });
  noteFieldsRef.current = { heading, description };
  const saveNoteFieldsRef = useRef(onSaveNoteFields);
  saveNoteFieldsRef.current = onSaveNoteFields;

  useEffect(() => {
    if (!isNote) return;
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
  }, [heading, description, isNote]);

  useEffect(
    () => () => {
      const current = noteFieldsRef.current;
      if (
        isNote &&
        (current.heading !== savedNoteFieldsRef.current.heading ||
          current.description !== savedNoteFieldsRef.current.description)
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

  const meta = isNote ? "" : [item.platform, item.author].filter(Boolean).join(" · ");
  const youtubeEmbedUrl =
    item.url && item.platform.toLowerCase() === "youtube" ? getYoutubeEmbedUrl(item.url) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-dialog item-detail-dialog${youtubeEmbedUrl ? " has-video" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Item details"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close item-detail-close" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>

        <div className={`item-detail-grid${youtubeEmbedUrl ? " has-video" : ""}`}>
          <div className="item-detail-left">
            {isNote ? (
              <>
                <input
                  className="item-detail-title-input"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  placeholder="Untitled note"
                  autoFocus
                />
                <textarea
                  className="item-detail-description-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description…"
                />
              </>
            ) : (
              <h2 className="item-detail-title">{item.caption ?? "Untitled"}</h2>
            )}
            {meta && <p className="item-detail-meta">{meta}</p>}

            <div className="item-detail-notes">
              <div className="item-detail-notes-bar">
                <div className="item-detail-tabs">
                  <button
                    type="button"
                    className={mode === "edit" ? "is-active" : ""}
                    onClick={() => setMode("edit")}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className={mode === "preview" ? "is-active" : ""}
                    onClick={() => setMode("preview")}
                  >
                    <Eye size={14} /> Preview
                  </button>
                </div>
                <button
                  type="button"
                  className="item-detail-export"
                  onClick={exportMd}
                  title="Export notes as .md"
                >
                  <Download size={14} /> .md
                </button>
              </div>

              {mode === "edit" ? (
                <textarea
                  className="item-detail-editor"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write notes in markdown…"
                  autoFocus
                />
              ) : (
                <div className="item-detail-preview markdown-body">
                  {notes.trim() ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{notes}</ReactMarkdown>
                  ) : (
                    <p className="item-detail-empty">Nothing to preview yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="item-detail-right">
            {isNote ? (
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
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handleGalleryFiles}
                />
              </div>
            ) : (
              <div className="item-detail-preview-card">
                <div className="item-detail-thumb">
                  {youtubeEmbedUrl ? (
                    <iframe
                      className="item-detail-youtube"
                      src={youtubeEmbedUrl}
                      title={item.caption ?? "YouTube video player"}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  ) : (
                    <a href={item.url ?? undefined} target="_blank" rel="noreferrer" className="item-detail-thumb-link">
                      <ThumbImage src={item.thumbnail} alt={item.caption ?? `${item.platform} preview`} />
                      <span className="item-detail-open">
                        <ExternalLink size={14} /> Open link
                      </span>
                    </a>
                  )}
                  <PlatformBadge platform={item.platform} url={item.url ?? ""} />
                </div>
                <a href={item.url ?? undefined} target="_blank" rel="noreferrer" className="item-detail-preview-body">
                  <p className="item-detail-preview-caption">{item.caption ?? "No caption"}</p>
                  <p className="item-detail-preview-meta">
                    {item.media_type} · {formatRelativeTime(item.saved_at)}
                  </p>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
