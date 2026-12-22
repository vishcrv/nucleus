import { useState } from "react";
import { Plus, X } from "lucide-react";
import { tagColor } from "../lib/skillText";
import { useSkillBulk } from "../lib/useSkillBulk";

interface SkillTagsProps {
  /** Skill name, or "<plugin>:<skill>" for a plugin skill. */
  skillKey: string;
  tags: string[];
  /** Every tag in use, offered as suggestions. */
  known: string[];
}

/** Add/remove tags on a skill. Saved immediately, to a sidecar file — never into SKILL.md. */
export function SkillTags({ skillKey, tags, known }: SkillTagsProps) {
  const bulk = useSkillBulk();
  const [draft, setDraft] = useState("");

  function add() {
    const t = draft.trim().toLowerCase();
    setDraft("");
    if (t && !tags.includes(t)) bulk.mutate({ keys: [skillKey], action: "tag-add", tag: t });
  }

  return (
    <div className="skill-tags">
      {tags.map((t) => (
        <span key={t} className="skill-tag">
          <i className="tag-dot" style={{ background: tagColor(t) }} />
          {t}
          <button
            type="button"
            aria-label={`Remove tag ${t}`}
            disabled={bulk.isPending}
            onClick={() => bulk.mutate({ keys: [skillKey], action: "tag-remove", tag: t })}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <form
        className="skill-tag-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Plus size={12} />
        <input
          value={draft}
          list={`tags-${skillKey}`}
          placeholder={tags.length ? "Add tag" : "Add a tag, e.g. design"}
          maxLength={24}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          aria-label="Add tag"
        />
        <datalist id={`tags-${skillKey}`}>
          {known
            .filter((k) => !tags.includes(k))
            .map((k) => (
              <option key={k} value={k} />
            ))}
        </datalist>
      </form>
    </div>
  );
}
