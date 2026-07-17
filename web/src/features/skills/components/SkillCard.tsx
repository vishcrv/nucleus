import { useEffect, useRef, useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import type { Skill } from "../../../types";

interface SkillCardProps {
  skill: Skill;
  onOpen: (skill: Skill) => void;
  onEdit: (skill: Skill) => void;
  onDelete: (skill: Skill) => void;
}

export function SkillCard({ skill, onOpen, onEdit, onDelete }: SkillCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  return (
    <div className="skill-card">
      <button type="button" className="skill-card-body" onClick={() => onOpen(skill)}>
        <span className="skill-card-name">{skill.name}</span>
        <p className="skill-card-desc">
          {skill.description?.trim() ? skill.description : "No description."}
        </p>
        {skill.tags.length > 0 && (
          <div className="skill-card-tags">
            {skill.tags.map((tag) => (
              <span key={tag} className="tag-chip">
                {tag}
              </span>
            ))}
          </div>
        )}
      </button>

      <div className="skill-card-menu" ref={menuRef}>
        <button
          type="button"
          className="skill-card-menu-trigger"
          aria-label="Skill options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
        >
          <MoreVertical size={16} />
        </button>
        {menuOpen && (
          <ul className="skill-card-menu-list" role="menu">
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(skill);
                }}
              >
                <Pencil size={16} /> Edit
              </button>
            </li>
            <li>
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(skill);
                }}
              >
                <Trash2 size={16} /> Delete
              </button>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
