import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { NoteEditor } from "../../items/components/NoteEditor";
import { splitDescription } from "../lib/skillText";
import "../../items/components/ItemDetailModal.css";

/** The description, set apart and easy to read: what the skill does, then when Claude reaches for it. */
export function SkillDescription({ description }: { description: string }) {
  const { lead, triggers } = splitDescription(description);
  if (!description) return null;
  return (
    <section className="skill-desc">
      <h3>What it does</h3>
      <p className="skill-desc-lead">{lead || description}</p>
      {triggers && (
        <>
          <h3>When Claude uses it</h3>
          <p className="skill-desc-triggers">{triggers}</p>
        </>
      )}
    </section>
  );
}

/** A skill's body in the same editor the notes use, read-only. */
export function SkillBody({ body }: { body: string }) {
  return (
    <div className="note-card skill-editor-card">
      <NoteEditor value={body} onChange={() => {}} editable={false} />
    </div>
  );
}

/** How to run it: the slash command, one click to copy. */
export function SkillUse({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="skill-use">
      <h3>How to use it</h3>
      <p>
        Type{" "}
        <button
          type="button"
          className={`skill-invoke${copied ? " is-copied" : ""}`}
          onClick={() => {
            navigator.clipboard?.writeText(command).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
        >
          {command} {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>{" "}
        in Claude Code, or just describe the job and Claude picks it up.
      </p>
    </section>
  );
}
