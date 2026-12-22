import { useCallback, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, RefreshCw, X } from "lucide-react";
import { api } from "../../lib/api";
import { SkillPane } from "./components/SkillPane";
import { PluginPane } from "./components/PluginPane";
import "./SkillsPage.css";

type Tab = "skills" | "plugins" | "archived";
const TABS: Tab[] = ["skills", "plugins", "archived"];

// New skills Claude creates show up on their own: lists refetch on window focus and every 15s.
const LIVE = { refetchInterval: 15_000 } as const;

export function SkillsPage() {
  const [tab, setTab] = useState<Tab>("skills");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const onDirtyChange = useCallback((d: boolean) => {
    dirtyRef.current = d;
  }, []);

  const skillsQ = useQuery({ queryKey: ["skills"], queryFn: api.getSkills, ...LIVE });
  const archivedQ = useQuery({ queryKey: ["skills-archived"], queryFn: api.getArchivedSkills, ...LIVE });
  const pluginsQ = useQuery({ queryKey: ["plugins"], queryFn: api.getPlugins, ...LIVE });

  // Never silently drop unsaved edits when jumping to another skill/tab.
  function guard(action: () => void) {
    if (dirtyRef.current && !window.confirm("Discard your unsaved changes to this skill?")) return;
    dirtyRef.current = false;
    action();
  }

  const q = search.trim().toLowerCase();
  const matches = (name: string, description: string) =>
    !q || name.toLowerCase().includes(q) || description.toLowerCase().includes(q);

  // Tag filter applies to the skills/archived lists; a tag nobody uses any more quietly stops filtering.
  const pool = tab === "archived" ? (archivedQ.data ?? []) : (skillsQ.data ?? []);
  const tagCounts = new Map<string, number>();
  for (const s of pool) for (const t of s.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const activeTag = tag && tagCounts.has(tag) ? tag : null;
  const knownTags = [
    ...new Set([...(skillsQ.data ?? []), ...(archivedQ.data ?? [])].flatMap((s) => s.tags)),
  ].sort();
  const byTag = (s: { tags: string[] }) => !activeTag || s.tags.includes(activeTag);

  const skills = (skillsQ.data ?? []).filter((s) => byTag(s) && matches(s.name, s.description));
  const archived = (archivedQ.data ?? []).filter((s) => byTag(s) && matches(s.name, s.description));
  const plugins = (pluginsQ.data ?? []).filter(
    (p) => matches(p.name, p.description ?? "") || p.skills.some((s) => matches(s.name, s.description)),
  );

  const counts = {
    skills: skillsQ.data?.length ?? 0,
    plugins: pluginsQ.data?.length ?? 0,
    archived: archivedQ.data?.length ?? 0,
  };
  const loading = tab === "skills" ? skillsQ.isLoading : tab === "plugins" ? pluginsQ.isLoading : archivedQ.isLoading;
  const failed = skillsQ.isError || pluginsQ.isError || archivedQ.isError;
  const plugin = tab === "plugins" ? plugins.find((p) => p.id === selected) : undefined;
  const visibleCount = (tab === "skills" ? skills : tab === "archived" ? archived : plugins).length;

  return (
    <div className="skills-page">
      <header className="skills-header">
        <h1 className="skills-title">Skills</h1>
        <button
          type="button"
          className="skill-btn"
          onClick={() => {
            skillsQ.refetch();
            archivedQ.refetch();
            pluginsQ.refetch();
          }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </header>

      <div className="skills-layout">
        <aside className="skills-list-col">
          <label className="skills-search">
            <Search size={15} />
            <input
              type="text"
              placeholder={`Search ${tab}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={`Search ${tab}`}
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={13} />
              </button>
            )}
          </label>

          <div className="skills-tabs" role="tablist" style={{ "--i": TABS.indexOf(tab) } as React.CSSProperties}>
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? "is-active" : ""}
                onClick={() => guard(() => (setTab(t), setSelected(null)))}
              >
                {t[0].toUpperCase() + t.slice(1)}
                <span>{counts[t]}</span>
              </button>
            ))}
          </div>

          {tab !== "plugins" && tagCounts.size > 0 && (
            <div className="skills-tagbar" role="group" aria-label="Filter by tag">
              <button type="button" className={activeTag ? "" : "is-on"} onClick={() => setTag(null)}>
                All
              </button>
              {[...tagCounts.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([t, n]) => (
                  <button
                    key={t}
                    type="button"
                    className={activeTag === t ? "is-on" : ""}
                    aria-pressed={activeTag === t}
                    onClick={() => setTag(activeTag === t ? null : t)}
                  >
                    {t}
                    <span>{n}</span>
                  </button>
                ))}
            </div>
          )}

          {failed && <p className="skills-status">Couldn't reach the backend.</p>}
          {loading && <p className="skills-status">Loading…</p>}

          <ul className="skills-list">
            {tab !== "plugins" &&
              (tab === "skills" ? skills : archived).map((s) => (
                <li key={s.name}>
                  <button
                    type="button"
                    className={selected === s.name ? "is-selected" : ""}
                    onClick={() => guard(() => setSelected(s.name))}
                  >
                    <span className="skills-list-name">{s.name}</span>
                  </button>
                </li>
              ))}
            {tab === "plugins" &&
              plugins.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className={selected === p.id ? "is-selected" : ""}
                    onClick={() => guard(() => setSelected(p.id))}
                  >
                    <span className="skills-list-name">{p.name}</span>
                    <span className="skills-list-meta">{p.skills.length}</span>
                  </button>
                </li>
              ))}
          </ul>
          {!loading && visibleCount === 0 && (
            <p className="skills-status">
              {tab === "archived" ? "Nothing archived." : q || activeTag ? "No matches." : "Nothing here yet."}
            </p>
          )}
        </aside>

        <section className="skills-detail-col">
          {tab === "plugins" ? (
            plugin ? (
              <PluginPane key={plugin.id} plugin={plugin} />
            ) : (
              <p className="skills-placeholder">Pick a plugin to see its details and skills.</p>
            )
          ) : selected ? (
            <SkillPane
              key={`${tab}:${selected}`}
              name={selected}
              archived={tab === "archived"}
              onDirtyChange={onDirtyChange}
              onMoved={() => setSelected(null)}
              onRenamed={setSelected}
              knownTags={knownTags}
            />
          ) : (
            <p className="skills-placeholder">
              {tab === "archived"
                ? "Pick an archived skill to read it or bring it back."
                : "Pick a skill to read, refine or archive it."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
