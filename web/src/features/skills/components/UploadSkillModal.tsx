import { useRef, useState } from "react";
import { X, Upload } from "lucide-react";
import { parseFrontmatter } from "../lib/parseFrontmatter";
import { TagInput } from "./TagInput";
import type { Skill } from "../../../types";

interface UploadSkillModalProps {
  skill?: Skill | null;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    description: string;
    content: string;
    tags: string[];
    author: string;
    notes: string;
  }) => void;
}

export function UploadSkillModal({ skill, submitting, error, onClose, onSubmit }: UploadSkillModalProps) {
  const isEdit = !!skill;
  const [fileName, setFileName] = useState("");
  const [content, setContent] = useState(skill?.content ?? "");
  const [name, setName] = useState(skill?.name ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [tags, setTags] = useState<string[]>(skill?.tags ?? []);
  const [author, setAuthor] = useState(skill?.author ?? "");
  const [notes, setNotes] = useState(skill?.notes ?? "");
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    const text = await file.text();
    const parsed = parseFrontmatter(text, file.name);
    setFileName(file.name);
    setContent(text);
    setName(parsed.name);
    setDescription(parsed.description);
    setTags(parsed.tags);
    setAuthor(parsed.author);
    if (!isEdit) setNotes("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !content.trim()) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      content,
      tags,
      author: author.trim(),
      notes: notes.trim(),
    });
  }

  function handleDrop(e: React.DragEvent<HTMLButtonElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-skill-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="upload-skill-title">{isEdit ? "Edit skill" : "Upload a skill"}</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />

          <button
            type="button"
            className={`skill-upload-drop${isDragging ? " is-dragging" : ""}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <Upload size={18} />
            <span>
              {fileName
                ? fileName
                : isEdit
                  ? "Drop a .md file to replace content (optional)"
                  : "Choose or drop a .md file"}
            </span>
          </button>

          {content && (
            <>
              <label className="modal-field">
                <span className="modal-label">Name</span>
                <input
                  type="text"
                  placeholder="Skill name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>

              <label className="modal-field">
                <span className="modal-label">Description</span>
                <textarea
                  placeholder="What this skill does…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              <div className="modal-field">
                <span className="modal-label">Tags</span>
                <TagInput tags={tags} onChange={setTags} />
              </div>

              <label className="modal-field">
                <span className="modal-label">Author</span>
                <input
                  type="text"
                  placeholder="Who wrote this skill"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                />
              </label>

              <label className="modal-field">
                <span className="modal-label">Notes</span>
                <textarea
                  placeholder="Any notes for yourself about this skill…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </>
          )}

          {error && (
            <p className="modal-error">
              Couldn't {isEdit ? "save changes" : "upload the skill"}. Is the backend running?
            </p>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || !name.trim() || !content.trim()}
            >
              {isEdit ? "Save changes" : "Save skill"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
