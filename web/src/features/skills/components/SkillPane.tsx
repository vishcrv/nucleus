import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, FileText, Pencil, Save, X } from "lucide-react";
import { api } from "../../../lib/api";
import { NoteEditor } from "../../items/components/NoteEditor";
import { SkillDescription } from "./SkillProse";
import { SkillTags } from "./SkillTags";
import { applyEdits } from "../lib/skillPatch";
import { formatModified, setDescription, splitFrontmatter } from "../lib/skillText";
import "../../items/components/ItemDetailModal.css";

interface SkillPaneProps {
  name: string;
  archived: boolean;
  /** Reports unsaved edits so the page can warn before switching away. */
  onDirtyChange: (dirty: boolean) => void;
  /** Called after archive/unarchive so the page can move on. */
  onMoved: () => void;
  knownTags: string[];
}

export function SkillPane({ name, archived, onDirtyChange, onMoved, knownTags }: SkillPaneProps) {
  const queryClient = useQueryClient();
  const { data: skill, isLoading, isError } = useQuery({
    queryKey: ["skill", name, archived],
    queryFn: () => api.getSkill(name, archived),
  });

  const [editing, setEditing] = useState(false);
  const [description, setDesc] = useState("");
  const [current, setCurrent] = useState<string | null>(null);
  // What the editor itself produced for the untouched body: the reference edits are measured against.
  const baseline = useRef<string | null>(null);
  // Bumped to remount the editor (after save / discard) so it re-reads the body.
  const [epoch, setEpoch] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    if (!skill) return;
    setDesc(skill.description);
    setCurrent(null);
    setError(null);
    setEditing(true);
  }

  function stopEditing() {
    setEditing(false);
    setCurrent(null);
    setError(null);
    setEpoch((e) => e + 1);
  }

  const bodyEdited = current !== null && current !== baseline.current;
  const descEdited = !!skill && description !== skill.description;
  const dirty = editing && (bodyEdited || descEdited);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const save = useMutation({
    mutationFn: () => {
      if (!skill) throw new Error("no skill");
      const { fm, body } = splitFrontmatter(skill.raw);
      // Only the lines the user changed are rewritten; everything else stays exactly as it was on disk.
      const nextBody = bodyEdited ? applyEdits(body, baseline.current ?? "", current ?? "") : body;
      if (nextBody === null) throw new Error("PATCH_FAILED");
      const nextFm = descEdited ? setDescription(fm, description) : fm;
      return api.saveSkill(name, nextFm + nextBody, skill.mtime);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["skill", name, false], saved);
      queryClient.invalidateQueries({ queryKey: ["skills"] });
      setEditing(false);
      setCurrent(null);
      setError(null);
      setEpoch((e) => e + 1);
    },
    onError: (e) =>
      setError(
        String(e).includes("PATCH_FAILED")
          ? "Couldn't place that edit safely in the file, so nothing was saved. Try a smaller edit."
          : String(e).includes("409")
            ? "This skill changed on disk since you opened it. Close and reopen it, then redo your edit."
            : "Couldn't save. Is the backend running?",
      ),
  });

  const move = useMutation({
    mutationFn: () => (archived ? api.unarchiveSkill(name) : api.archiveSkill(name)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["skills"] });
      queryClient.invalidateQueries({ queryKey: ["skills-archived"] });
      onMoved();
    },
    onError: (e) =>
      setError(
        String(e).includes("409")
          ? `A skill named "${name}" already exists in the other folder.`
          : "Couldn't move it. Is the backend running?",
      ),
  });

  if (isLoading) return <p className="skills-status">Loading…</p>;
  if (isError || !skill) return <p className="skills-status">Couldn't load this skill.</p>;

  return (
    <article className="skill-pane">
      <header className="skill-pane-head">
        <div>
          <h2 className="skill-pane-name">{skill.name}</h2>
          <p className="skill-pane-meta">
            {archived && <span className="skill-chip is-archived">Archived</span>}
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
              <button type="button" className="skill-btn" disabled={move.isPending} onClick={() => move.mutate()}>
                {archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                {archived ? "Unarchive" : "Archive"}
              </button>
            </>
          )}
        </div>
      </header>

      <SkillTags name={name} tags={skill.tags} known={knownTags} />

      {archived && (
        <p className="skill-note">Archived — Claude Code can't see this skill. Unarchive to bring it back.</p>
      )}
      {error && <p className="skill-note is-error">{error}</p>}

      {editing ? (
        <label className="skill-field">
          <span>Description</span>
          <textarea value={description} rows={3} onChange={(e) => setDesc(e.target.value.replace(/[\r\n]+/g, " "))} />
        </label>
      ) : (
        <SkillDescription description={skill.description} />
      )}

      <div className="note-card skill-editor-card">
        <NoteEditor
          key={epoch}
          value={skill.body}
          editable={editing}
          onChange={setCurrent}
          onBaseline={(md) => {
            baseline.current = md;
          }}
          placeholder="Skill instructions…"
        />
      </div>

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
