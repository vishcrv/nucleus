import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { api } from "../../../lib/api";

interface SkillTagsProps {
  name: string;
  tags: string[];
  /** Every tag in use, offered as suggestions. */
  known: string[];
}

/** Add/remove tags on a skill. Saved immediately, to a sidecar file — never into SKILL.md. */
export function SkillTags({ name, tags, known }: SkillTagsProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");

  const save = useMutation({
    mutationFn: (next: string[]) => api.saveSkillTags(name, next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["skills"] });
      queryClient.invalidateQueries({ queryKey: ["skills-archived"] });
      queryClient.invalidateQueries({ queryKey: ["skill", name] });
    },
  });

  function add() {
    const t = draft.trim().toLowerCase();
    setDraft("");
    if (t && !tags.includes(t)) save.mutate([...tags, t]);
  }

  return (
    <div className="skill-tags">
      {tags.map((t) => (
        <span key={t} className="skill-tag">
          {t}
          <button
            type="button"
            aria-label={`Remove tag ${t}`}
            disabled={save.isPending}
            onClick={() => save.mutate(tags.filter((x) => x !== t))}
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
          list={`tags-${name}`}
          placeholder={tags.length ? "Add tag" : "Add a tag, e.g. design"}
          maxLength={24}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          aria-label="Add tag"
        />
        <datalist id={`tags-${name}`}>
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
