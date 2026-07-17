import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Plus, Layers } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import type { Skill } from "../../types";
import { SkillGrid } from "./components/SkillGrid";
import { TagFilter } from "./components/TagFilter";
import { UploadSkillModal } from "./components/UploadSkillModal";
import { SkillDetailModal } from "./components/SkillDetailModal";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyItems } from "../items/components/EmptyItems";
import "./SkillsPage.css";

const UNTAGGED = "Untagged";

export function SkillsPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [grouped, setGrouped] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detail, setDetail] = useState<Skill | null>(null);
  const [editing, setEditing] = useState<Skill | null>(null);
  const [deleting, setDeleting] = useState<Skill | null>(null);

  const { data: skills, isLoading, isError } = useQuery({
    queryKey: ["skills"],
    queryFn: api.getSkills,
  });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["skills"] });
  }

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string;
      description: string;
      content: string;
      tags: string[];
      author: string;
      notes: string;
    }) => api.createSkill(data),
    onSuccess: () => {
      invalidate();
      setUploadOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { name: string; description: string; content: string; tags: string[]; author: string; notes: string };
    }) => api.updateSkill(id, data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteSkill(id),
    ...optimisticList<Skill, string>(
      queryClient,
      ["skills"],
      (id) => (list) => list.filter((s) => s.id !== id),
    ),
  });

  // All tags across skills, deduped case-insensitively, alphabetical.
  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of skills ?? []) {
      for (const t of s.tags) {
        const key = t.toLowerCase();
        if (!map.has(key)) map.set(key, t);
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b));
  }, [skills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (skills ?? []).filter((s) => {
      if (selectedTag && !s.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description ?? "").toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [skills, search, selectedTag]);

  // Group-by-tag view: a skill appears under each of its tags (alphabetical),
  // with an "Untagged" bucket last.
  const groups = useMemo(() => {
    if (!grouped) return [];
    const byTag = new Map<string, Skill[]>();
    for (const s of filtered) {
      const keys = s.tags.length ? s.tags : [UNTAGGED];
      for (const t of keys) {
        const arr = byTag.get(t) ?? [];
        arr.push(s);
        byTag.set(t, arr);
      }
    }
    return [...byTag.entries()].sort(([a], [b]) => {
      if (a === UNTAGGED) return 1;
      if (b === UNTAGGED) return -1;
      return a.localeCompare(b);
    });
  }, [grouped, filtered]);

  function confirmDelete() {
    if (!deleting) return;
    deleteMutation.mutate(deleting.id);
    if (detail?.id === deleting.id) setDetail(null);
    if (editing?.id === deleting.id) setEditing(null);
    setDeleting(null);
  }

  return (
    <div className="skills-page">
      <header className="skills-header">
        <h1 className="skills-title">Skills</h1>
        <div className="skills-toolbar">
          <div className="skills-search">
            <Search size={16} className="skills-search-icon" />
            <input
              type="text"
              placeholder="Search skills"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`skills-group-toggle${grouped ? " is-active" : ""}`}
            onClick={() => setGrouped((g) => !g)}
            title="Group by tag"
          >
            <Layers size={16} /> Group by tag
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={() => setUploadOpen(true)}>
            <Plus size={16} /> Upload
          </button>
        </div>
      </header>

      {allTags.length > 0 && (
        <TagFilter tags={allTags} selected={selectedTag} onSelect={setSelectedTag} />
      )}

      {isLoading && <p className="skills-status">Loading…</p>}
      {isError && <p className="skills-status">Couldn't load skills. Is the backend running?</p>}

      {!isLoading && !isError && filtered.length === 0 && (
        <EmptyItems
          icon={<Plus size={28} />}
          heading={skills && skills.length > 0 ? "No matching skills" : "No skills yet"}
          text={
            skills && skills.length > 0
              ? "Try a different search or tag."
              : "Upload a skill .md file to get started."
          }
        />
      )}

      {!isLoading && !isError && filtered.length > 0 && !grouped && (
        <SkillGrid skills={filtered} onOpen={setDetail} onEdit={setEditing} onDelete={setDeleting} />
      )}

      {!isLoading && !isError && filtered.length > 0 && grouped && (
        <div className="skills-groups">
          {groups.map(([tag, tagSkills]) => (
            <section key={tag} className="skills-group">
              <h2 className="skills-group-heading">{tag}</h2>
              <SkillGrid skills={tagSkills} onOpen={setDetail} onEdit={setEditing} onDelete={setDeleting} />
            </section>
          ))}
        </div>
      )}

      {(uploadOpen || editing) && (
        <UploadSkillModal
          skill={editing}
          submitting={editing ? updateMutation.isPending : createMutation.isPending}
          error={editing ? updateMutation.isError : createMutation.isError}
          onClose={() => {
            setUploadOpen(false);
            setEditing(null);
            createMutation.reset();
            updateMutation.reset();
          }}
          onSubmit={(data) =>
            editing ? updateMutation.mutate({ id: editing.id, data }) : createMutation.mutate(data)
          }
        />
      )}

      {detail && (
        <SkillDetailModal
          skill={detail}
          onClose={() => setDetail(null)}
          onEdit={(skill) => {
            setDetail(null);
            setEditing(skill);
          }}
          onDelete={setDeleting}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this skill?"
          message={`"${deleting.name}" will be removed. This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
