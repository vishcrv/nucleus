import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Eye, EyeOff, FileText, Pencil, Save, X } from "lucide-react";
import { api } from "../../../lib/api";
import { NoteEditor } from "../../items/components/NoteEditor";
import { SkillDescription, SkillUse } from "./SkillProse";
import { SkillTags } from "./SkillTags";
import { formatModified } from "../lib/skillText";
import { useSkillBulk } from "../lib/useSkillBulk";
import "../../items/components/ItemDetailModal.css";

interface SkillPaneProps {
  name: string;
  archived: boolean;
  /** Reports unsaved edits so the page can warn before switching away. */
  onDirtyChange: (dirty: boolean) => void;
  /** Called when saving changed the skill's `name:`, so the page can follow it. */
  onRenamed: (name: string) => void;
  knownTags: string[];
}

export function SkillPane({ name, archived, onDirtyChange, onRenamed, knownTags }: SkillPaneProps) {
  const queryClient = useQueryClient();
  const { data: skill, isLoading, isError } = useQuery({
    queryKey: ["skill", name, archived],
    queryFn: () => api.getSkill(name, archived),
  });

  const [editing, setEditing] = useState(false);
  // The whole SKILL.md as plain text: edited and saved verbatim, never round-tripped through the rich editor.
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    if (!skill) return;
    setText(skill.raw);
    setError(null);
    setEditing(true);
  }

  function stopEditing() {
    setEditing(false);
    setError(null);
  }

  const dirty = editing && !!skill && text !== skill.raw;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const save = useMutation({
    mutationFn: () => {
      if (!skill) throw new Error("no skill");
      return api.saveSkill(name, text, skill.mtime);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["skill", saved.name, false], saved);
      queryClient.invalidateQueries({ queryKey: ["skills"] });
      setEditing(false);
      setError(null);
      // The list, title and selection all key off the name, so a rename in the frontmatter moves them together.
      if (saved.name !== name) onRenamed(saved.name);
    },
    onError: (e) =>
      setError(
        String(e).includes("409")
          ? "This skill changed on disk since you opened it. Close and reopen it, then redo your edit."
          : String(e).includes("422")
            ? "Saved, but the new name in the frontmatter is invalid or already taken, so the skill kept its old name."
            : "Couldn't save. Is the backend running?",
      ),
  });

  const bulk = useSkillBulk();
  function act(action: "hide" | "unhide" | "archive" | "unarchive") {
    setError(null);
    bulk.mutate(
      { keys: [name], action },
      {
        onSuccess: (r) => r.failed[0] && setError(`Couldn't move it: ${r.failed[0].reason}.`),
        onError: () => setError("Couldn't reach the backend."),
      },
    );
  }

  if (isLoading) return <p className="skills-status">Loading…</p>;
  if (isError || !skill) return <p className="skills-status">Couldn't load this skill.</p>;

  return (
    <article className="skill-pane">
      <header className="skill-pane-head">
        <div>
          <h2 className="skill-pane-name">{skill.name}</h2>
          <p className="skill-pane-meta">
            {archived && <span className="skill-chip is-archived">Archived</span>}
            {skill.hidden && !archived && <span className="skill-chip">Hidden</span>}
            <span>Edited {formatModified(skill.mtime)}</span>
            <span>
              {skill.files.length} file{skill.files.length === 1 ? "" : "s"}
            </span>
          </p>
        </div>
        <div className="skill-pane-actions">
          {editing ? (
            <>
              <button type="button" className="skill-btn" onClick={stopEditing} disabled={save.isPending}>
                <X size={14} /> {dirty ? "Discard" : "Done"}
              </button>
              <button
                type="button"
                className="skill-btn is-primary"
                disabled={!dirty || save.isPending}
                onClick={() => save.mutate()}
              >
                <Save size={14} /> {save.isPending ? "Saving…" : "Save"}
              </button>
            </>
          ) : (
            <>
              {!archived && (
                <button type="button" className="skill-btn" onClick={startEditing}>
                  <Pencil size={14} /> Edit
                </button>
              )}
              {!archived && (
                <button
                  type="button"
                  className="skill-btn"
                  disabled={bulk.isPending}
                  title="Only off this list; Claude still uses it"
                  onClick={() => act(skill.hidden ? "unhide" : "hide")}
                >
                  {skill.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                  {skill.hidden ? "Unhide" : "Hide"}
                </button>
              )}
              <button
                type="button"
                className="skill-btn"
                disabled={bulk.isPending}
                title={archived ? undefined : "Claude stops seeing it"}
                onClick={() => act(archived ? "unarchive" : "archive")}
              >
                {archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                {archived ? "Unarchive" : "Archive"}
              </button>
            </>
          )}
        </div>
      </header>

      <SkillTags skillKey={name} tags={skill.tags} known={knownTags} />

      {archived && (
        <p className="skill-note">Archived — Claude Code can't see this skill. Unarchive to bring it back.</p>
      )}
      {error && <p className="skill-note is-error">{error}</p>}

      {editing ? (
        <textarea
          className="skill-raw"
          value={text}
          spellCheck={false}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          aria-label="SKILL.md"
        />
      ) : (
        <>
          <SkillDescription description={skill.description} />
          {!archived && <SkillUse command={`/${skill.name}`} />}
          <div className="note-card skill-editor-card">
            <NoteEditor key={skill.mtime} value={skill.body} editable={false} onChange={() => {}} />
          </div>
        </>
      )}

      {!editing && skill.files.length > 1 && (
        <details className="skill-files">
          <summary>
            <FileText size={14} /> Files in this skill ({skill.files.length})
          </summary>
          <ul>
            {skill.files.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
