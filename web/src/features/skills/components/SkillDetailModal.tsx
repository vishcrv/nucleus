import { useEffect, useMemo, useState } from "react";
import { X, Download, BookOpen, Code, Pencil, Trash2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Skill } from "../../../types";
import { stripFrontmatter } from "../lib/parseFrontmatter";
import "./SkillDetailModal.css";

interface SkillDetailModalProps {
  skill: Skill;
  onClose: () => void;
  onEdit: (skill: Skill) => void;
  onDelete: (skill: Skill) => void;
}

export function SkillDetailModal({ skill, onClose, onEdit, onDelete }: SkillDetailModalProps) {
  const [mode, setMode] = useState<"reader" | "raw">("reader");
  // Reader mode already shows name/description/tags on the left — hide the
  // redundant frontmatter block from the rendered body. Raw mode keeps the
  // exact file content.
  const readerContent = useMemo(() => stripFrontmatter(skill.content), [skill.content]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function download() {
    const slug =
      skill.name
        .slice(0, 60)
        .replace(/[^\w\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-") || "skill";
    const blob = new Blob([skill.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog skill-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={skill.name}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close skill-detail-close" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>

        <div className="skill-detail-grid">
          <div className="skill-detail-left">
            <h2 className="skill-detail-title">{skill.name}</h2>
            {skill.author && <p className="skill-detail-author">by {skill.author}</p>}
            {skill.description && <p className="skill-detail-description">{skill.description}</p>}

            {skill.tags.length > 0 && (
              <div className="skill-detail-tags">
                {skill.tags.map((tag) => (
                  <span key={tag} className="tag-chip">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {skill.notes && (
              <div className="skill-detail-notes">
                <span className="skill-detail-notes-label">Notes</span>
                <p>{skill.notes}</p>
              </div>
            )}

            <div className="skill-detail-left-actions">
              <button type="button" className="skill-detail-edit" onClick={() => onEdit(skill)}>
                <Pencil size={14} /> Edit skill
              </button>
              <button type="button" className="skill-detail-delete" onClick={() => onDelete(skill)}>
                <Trash2 size={14} /> Delete skill
              </button>
            </div>
          </div>

          <div className="skill-detail-right">
            <div className="skill-detail-bar">
              <div className="skill-detail-tabs">
                <button
                  type="button"
                  className={mode === "reader" ? "is-active" : ""}
                  onClick={() => setMode("reader")}
                >
                  <BookOpen size={14} /> Reader
                </button>
                <button
                  type="button"
                  className={mode === "raw" ? "is-active" : ""}
                  onClick={() => setMode("raw")}
                >
                  <Code size={14} /> Raw
                </button>
              </div>
              <button type="button" className="skill-detail-export" onClick={download} title="Download .md">
                <Download size={14} /> .md
              </button>
            </div>

            {mode === "reader" ? (
              <div className="skill-detail-content markdown-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{readerContent}</ReactMarkdown>
              </div>
            ) : (
              <pre className="skill-detail-content skill-detail-raw">{skill.content}</pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
