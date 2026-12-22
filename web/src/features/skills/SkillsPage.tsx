import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Eye, EyeOff, MoreHorizontal, RefreshCw, Search, Tag, X } from "lucide-react";
import { api, type SkillBulkAction } from "../../lib/api";
import type { PluginInfo, PluginSkillRef } from "../../types";
import { SkillPane } from "./components/SkillPane";
import { PluginSkillPane } from "./components/PluginSkillPane";
import { PluginToggle } from "./components/PluginToggle";
import { splitDescription, tagColor } from "./lib/skillText";
import { useSkillBulk } from "./lib/useSkillBulk";
import "./SkillsPage.css";

/** One line in the list: your own skill (active or archived) or a plugin's skill. */
interface Row {
  key: string;
  name: string;
  description: string;
  tags: string[];
  hidden: boolean;
  archived: boolean;
  plugin: PluginInfo | null;
  ref: PluginSkillRef | null;
}

/** "all" | "mine" | "hidden" | "archived" | a plugin id */
type Scope = string;

// New skills Claude creates show up on their own: lists refetch on window focus and every 15s.
const LIVE = { refetchInterval: 15_000 } as const;

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.matches("input, textarea, select") || el.isContentEditable);

export function SkillsPage() {
  const [scope, setScope] = useState<Scope>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [cursorKey, setCursorKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [tagPicker, setTagPicker] = useState(false);
  const [groupMenu, setGroupMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const lastIdx = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const dirtyRef = useRef(false);
  const onDirtyChange = useCallback((d: boolean) => {
    dirtyRef.current = d;
  }, []);
  const bulk = useSkillBulk();

  const skillsQ = useQuery({ queryKey: ["skills"], queryFn: api.getSkills, ...LIVE });
  const archivedQ = useQuery({ queryKey: ["skills-archived"], queryFn: api.getArchivedSkills, ...LIVE });
  const pluginsQ = useQuery({ queryKey: ["plugins"], queryFn: api.getPlugins, ...LIVE });
  const plugins = pluginsQ.data ?? [];

  const rows: Row[] = [
    ...[...(skillsQ.data ?? []), ...(archivedQ.data ?? [])].map((s) => ({
      key: s.name,
      name: s.name,
      description: s.description,
      tags: s.tags,
      hidden: s.hidden,
      archived: s.archived,
      plugin: null,
      ref: null,
    })),
    ...plugins.flatMap((p) =>
      p.skills.map((s) => ({ key: s.key, name: s.name, description: s.description, tags: s.tags, hidden: s.hidden, archived: false, plugin: p, ref: s })),
    ),
  ];
  const knownTags = [...new Set(rows.flatMap((r) => r.tags))].sort();

  const inScope = (r: Row) =>
    scope === "all"
      ? !r.hidden && !r.archived && (!r.plugin || r.plugin.enabled)
      : scope === "mine"
        ? !r.plugin && !r.hidden && !r.archived
        : scope === "hidden"
          ? r.hidden && !r.archived
          : scope === "archived"
            ? r.archived
            : r.plugin?.id === scope;
  const q = search.trim().toLowerCase();
  const list = rows.filter(
    (r) =>
      inScope(r) &&
      (!tag || r.tags.includes(tag)) &&
      (!q || `${r.key} ${r.description} ${r.tags.join(" ")}`.toLowerCase().includes(q)),
  );

  // The open skill follows its key; if it left the list (hidden, archived), the next one takes its place.
  const found = list.findIndex((r) => r.key === cursorKey);
  const idx = found >= 0 ? found : Math.min(lastIdx.current, list.length - 1);
  const current = idx >= 0 ? list[idx] : undefined;
  useEffect(() => {
    if (idx >= 0) lastIdx.current = idx;
  });

  // Never silently drop unsaved edits when jumping to another skill/scope.
  function guard(action: () => void) {
    if (dirtyRef.current && !window.confirm("Discard your unsaved changes to this skill?")) return;
    dirtyRef.current = false;
    action();
  }

  function go(next: Scope, nextTag: string | null = null) {
    guard(() => {
      setScope(next);
      setTag(nextTag);
      setPicked(new Set());
      setCursorKey(null);
      lastIdx.current = 0;
    });
  }

  function run(keys: string[], action: SkillBulkAction, label: string, tagName?: string) {
    if (!keys.length) return;
    setNotice(null);
    bulk.mutate(
      { keys, action, tag: tagName },
      {
        onSuccess: (r) =>
          setNotice(
            r.failed.length
              ? `${label}: ${r.done} done, ${r.failed.length} skipped (${r.failed[0].key}: ${r.failed[0].reason})`
              : `${label}: ${r.done} skill${r.done === 1 ? "" : "s"}`,
          ),
        onError: () => setNotice("Couldn't reach the backend."),
      },
    );
    setPicked(new Set());
    setTagPicker(false);
    setGroupMenu(null);
  }

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  // Groups act on every skill with the tag, wherever it sits, not just what the current filter shows.
  function group(t: string) {
    const members = rows.filter((r) => r.tags.includes(t));
    return {
      members,
      hideable: members.filter((r) => !r.hidden && !r.archived),
      hidden: members.filter((r) => r.hidden && !r.archived),
      archivable: members.filter((r) => !r.plugin && !r.archived),
      archived: members.filter((r) => r.archived),
    };
  }

  async function renameTag(from: string) {
    const to = renaming.trim().toLowerCase();
    setGroupMenu(null);
    if (!to || to === from) return;
    const keys = group(from).members.map((r) => r.key);
    await bulk.mutateAsync({ keys, action: "tag-add", tag: to });
    await bulk.mutateAsync({ keys, action: "tag-remove", tag: from });
    if (tag === from) setTag(to);
    setNotice(`Renamed ${from} to ${to}`);
  }

  const togglePick = (key: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (!n.delete(key)) n.add(key);
      return n;
    });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const move = (d: number) => {
        const next = list[Math.max(0, Math.min(list.length - 1, idx + d))];
        if (next) guard(() => setCursorKey(next.key));
      };
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        move(1);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        move(-1);
      } else if (!current) return;
      else if (e.key === "x") togglePick(current.key);
      else if (e.key === "h" && !current.archived) run([current.key], current.hidden ? "unhide" : "hide", current.hidden ? "Unhidden" : "Hidden");
      else if (e.key === "e" && !current.plugin) run([current.key], current.archived ? "unarchive" : "archive", current.archived ? "Unarchived" : "Archived");
      else if (e.key === "c") {
        navigator.clipboard?.writeText(`/${current.key}`).catch(() => {});
        setNotice(`Copied /${current.key}`);
      } else if (e.key === "t") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>(".skill-tag-add input")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const count = (f: (r: Row) => boolean) => rows.filter(f).length;
  const failed = skillsQ.isError || pluginsQ.isError || archivedQ.isError;
  const loading = skillsQ.isLoading || pluginsQ.isLoading;
  const scopePlugin = plugins.find((p) => p.id === scope);
  const pickedRows = rows.filter((r) => picked.has(r.key));
  const navItem = (key: Scope, label: string, n: number, off = false) => (
    <button
      key={key}
      type="button"
      className={`triage-nav-item${scope === key && !tag ? " is-on" : ""}${off ? " is-off" : ""}`}
      onClick={() => go(key)}
    >
      <span>{label}</span>
      <span className="triage-count">{n}</span>
    </button>
  );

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

      <div className="triage">
        <nav className="triage-nav" aria-label="Skill groups">
          <h5>Library</h5>
          {navItem("all", "Everything", count((r) => !r.hidden && !r.archived && (!r.plugin || r.plugin.enabled)))}
          {navItem("mine", "My skills", count((r) => !r.plugin && !r.hidden && !r.archived))}
          {navItem("hidden", "Hidden", count((r) => r.hidden && !r.archived))}
          {navItem("archived", "Archived", count((r) => r.archived))}

          <h5>Tags</h5>
          {knownTags.length === 0 && <p className="triage-hint">Tag a skill and it shows up here.</p>}
          {knownTags.map((t) => {
            const g = group(t);
            return (
              <div key={t} className="triage-tag">
                <button
                  type="button"
                  className={`triage-nav-item${tag === t ? " is-on" : ""}`}
                  aria-pressed={tag === t}
                  onClick={() => guard(() => (setTag(tag === t ? null : t), setPicked(new Set())))}
                >
                  <i className="tag-dot" style={{ background: tagColor(t) }} />
                  <span>{t}</span>
                  <span className="triage-count">{g.members.length}</span>
                </button>
                <button
                  type="button"
                  className="triage-tag-more"
                  aria-label={`${t} group actions`}
                  aria-expanded={groupMenu === t}
                  onClick={() => (setGroupMenu(groupMenu === t ? null : t), setRenaming(t))}
                >
                  <MoreHorizontal size={14} />
                </button>
                {groupMenu === t && (
                  <div className="triage-menu" role="menu">
                    {g.hideable.length > 0 && (
                      <button type="button" onClick={() => run(g.hideable.map((r) => r.key), "hide", `Hid ${t}`)}>
                        <EyeOff size={14} /> Hide group <span>{g.hideable.length}</span>
                      </button>
                    )}
                    {g.hidden.length > 0 && (
                      <button type="button" onClick={() => run(g.hidden.map((r) => r.key), "unhide", `Unhid ${t}`)}>
                        <Eye size={14} /> Unhide group <span>{g.hidden.length}</span>
                      </button>
                    )}
                    {g.archivable.length > 0 && (
                      <button type="button" onClick={() => run(g.archivable.map((r) => r.key), "archive", `Archived ${t}`)}>
                        <Archive size={14} /> Archive group <span>{g.archivable.length}</span>
                      </button>
                    )}
                    {g.archived.length > 0 && (
                      <button type="button" onClick={() => run(g.archived.map((r) => r.key), "unarchive", `Unarchived ${t}`)}>
                        <ArchiveRestore size={14} /> Unarchive group <span>{g.archived.length}</span>
                      </button>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        renameTag(t);
                      }}
                    >
                      <input
                        value={renaming}
                        maxLength={24}
                        onChange={(e) => setRenaming(e.target.value)}
                        aria-label={`Rename ${t}`}
                      />
                      <button type="submit" disabled={!renaming.trim() || renaming.trim().toLowerCase() === t}>
                        Rename
                      </button>
                    </form>
                    <button
                      type="button"
                      className="is-danger"
                      onClick={() =>
                        window.confirm(`Remove the "${t}" tag from ${g.members.length} skill(s)? The skills stay.`) &&
                        run(g.members.map((r) => r.key), "tag-remove", `Deleted tag ${t}`, t)
                      }
                    >
                      <X size={14} /> Delete tag
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <h5>Plugins</h5>
          {plugins.map((p) => navItem(p.id, p.name, p.skills.length, !p.enabled))}
        </nav>

        <section className="triage-list" aria-label="Skills">
          <label className="skills-search">
            <Search size={15} />
            <input
              ref={searchRef}
              type="text"
              placeholder="Filter  /"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
              aria-label="Filter skills"
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={13} />
              </button>
            )}
          </label>

          {scopePlugin && (
            <div className="triage-plugin">
              <div className="triage-plugin-head">
                <b>{scopePlugin.name}</b>
                <span>
                  {[scopePlugin.version && scopePlugin.version !== "unknown" && `v${scopePlugin.version}`, scopePlugin.author]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <PluginToggle plugin={scopePlugin} />
              </div>
              {scopePlugin.description && <p>{scopePlugin.description}</p>}
              {scopePlugin.source && <code>{scopePlugin.source}</code>}
            </div>
          )}

          {failed && <p className="skills-status">Couldn't reach the backend.</p>}
          {loading && <p className="skills-status">Loading…</p>}

          <ul className="triage-rows">
            {list.map((r) => (
              <li
                key={`${r.archived ? "a" : ""}${r.key}`}
                className={`triage-row${r === current ? " is-current" : ""}`}
                onClick={() => guard(() => setCursorKey(r.key))}
              >
                <input
                  type="checkbox"
                  checked={picked.has(r.key)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => togglePick(r.key)}
                  aria-label={`Select ${r.name}`}
                />
                <div>
                  <div className="triage-row-name">
                    {r.name}
                    {r.plugin && <span className="triage-src">{r.plugin.name}</span>}
                    {r.hidden && scope !== "hidden" && <span className="triage-src">hidden</span>}
                  </div>
                  <p className="triage-row-desc">{splitDescription(r.description).lead || r.description}</p>
                  {r.tags.length > 0 && (
                    <div className="triage-row-tags">
                      {r.tags.map((t) => (
                        <span key={t}>
                          <i className="tag-dot" style={{ background: tagColor(t) }} />
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!loading && list.length === 0 && (
            <p className="skills-status">
              {scope === "hidden" ? "Nothing hidden." : scope === "archived" ? "Nothing archived." : "No matches."}
            </p>
          )}

          {picked.size > 0 && (
            <div className="triage-bulk">
              <b>{picked.size} selected</b>
              <button type="button" className="skill-btn" onClick={() => setTagPicker(!tagPicker)}>
                <Tag size={14} /> Tag
              </button>
              {pickedRows.some((r) => !r.hidden && !r.archived) && (
                <button type="button" className="skill-btn" onClick={() => run([...picked], "hide", "Hidden")}>
                  <EyeOff size={14} /> Hide
                </button>
              )}
              {pickedRows.some((r) => r.hidden) && (
                <button type="button" className="skill-btn" onClick={() => run([...picked], "unhide", "Unhidden")}>
                  <Eye size={14} /> Unhide
                </button>
              )}
              {pickedRows.some((r) => !r.plugin && !r.archived) && (
                <button type="button" className="skill-btn" onClick={() => run([...picked], "archive", "Archived")}>
                  <Archive size={14} /> Archive
                </button>
              )}
              {pickedRows.some((r) => r.archived) && (
                <button type="button" className="skill-btn" onClick={() => run([...picked], "unarchive", "Unarchived")}>
                  <ArchiveRestore size={14} /> Unarchive
                </button>
              )}
              <button type="button" className="skill-btn" aria-label="Clear selection" onClick={() => setPicked(new Set())}>
                <X size={14} />
              </button>
              {tagPicker && (
                <div className="triage-menu is-up" role="menu">
                  {knownTags.map((t) => (
                    <button key={t} type="button" onClick={() => run([...picked], "tag-add", `Tagged ${t}`, t)}>
                      <i className="tag-dot" style={{ background: tagColor(t) }} /> {t}
                    </button>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = new FormData(e.currentTarget).get("tag")?.toString().trim().toLowerCase();
                      if (t) run([...picked], "tag-add", `Tagged ${t}`, t);
                    }}
                  >
                    <input name="tag" placeholder="New tag" maxLength={24} autoFocus aria-label="New tag" />
                  </form>
                </div>
              )}
            </div>
          )}

          <p className="triage-keys">
            {notice ?? (
              <>
                <kbd>j</kbd>
                <kbd>k</kbd> move · <kbd>x</kbd> select · <kbd>t</kbd> tag · <kbd>h</kbd> hide · <kbd>e</kbd> archive ·{" "}
                <kbd>c</kbd> copy command
              </>
            )}
          </p>
        </section>

        <section className="skills-detail-col">
          {!current ? (
            <p className="skills-placeholder">Nothing to show here.</p>
          ) : current.plugin && current.ref ? (
            <PluginSkillPane key={current.key} plugin={current.plugin} skill={current.ref} knownTags={knownTags} />
          ) : (
            <SkillPane
              key={`${current.archived}:${current.key}`}
              name={current.key}
              archived={current.archived}
              onDirtyChange={onDirtyChange}
              onRenamed={setCursorKey}
              knownTags={knownTags}
            />
          )}
        </section>
      </div>
    </div>
  );
}
