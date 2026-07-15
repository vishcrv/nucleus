import { useEffect, useRef, useState } from "react";
import { X, Download, Eye, Pencil, ExternalLink } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Item } from "../../../types";
import { PlatformBadge } from "./PlatformBadge";
import { ThumbImage } from "./ThumbImage";
import { formatRelativeTime } from "../../../lib/relativeTime";
import "./ItemDetailModal.css";

interface ItemDetailModalProps {
  item: Item;
  onClose: () => void;
  onSaveNotes: (notes: string) => void;
}

export function ItemDetailModal({ item, onClose, onSaveNotes }: ItemDetailModalProps) {
  const [notes, setNotes] = useState(item.notes ?? "");
  const [mode, setMode] = useState<"edit" | "preview">("edit");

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

  const meta = [item.platform, item.author].filter(Boolean).join(" · ");

  return (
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

        <div className="item-detail-grid">
          <div className="item-detail-left">
            <h2 className="item-detail-title">{item.caption ?? "Untitled"}</h2>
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
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="item-detail-preview-card"
            >
              <div className="item-detail-thumb">
                <ThumbImage src={item.thumbnail} alt={item.caption ?? `${item.platform} preview`} />
                <PlatformBadge platform={item.platform} url={item.url} />
                <span className="item-detail-open">
                  <ExternalLink size={14} /> Open link
                </span>
              </div>
              <div className="item-detail-preview-body">
                <p className="item-detail-preview-caption">{item.caption ?? "No caption"}</p>
                <p className="item-detail-preview-meta">
                  {item.media_type} · {formatRelativeTime(item.saved_at)}
                </p>
              </div>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
