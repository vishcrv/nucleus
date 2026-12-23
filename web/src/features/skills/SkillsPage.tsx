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

type View = "all" | "mine" | "hidden" | "archived";

const VIEW_LABEL: Record<View, string> = { all: "Everything", mine: "My skills", hidden: "Hidden", archived: "Archived" };

// New skills Claude creates show up on their own: lists refetch on window focus and every 15s.
const LIVE = { refetchInterval: 15_000 } as const;

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.matches("input, textarea, select") || el.isContentEditable);

/** Which rows a view holds. Hidden things live only in Hidden, archived only in Archived. */
function inView(r: Row, view: View) {
  if (view === "hidden") return r.hidden && !r.archived;
  if (view === "archived") return r.archived;
  return !r.hidden && !r.archived && (view === "all" || !r.plugin);
}

export function SkillsPage() {
  const [view, setView] = useState<View>("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [pluginFilter, setPluginFilter] = useState<string | null>(null);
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

  // The sidebar and the overview only offer tags and plugins that have something in this view,
  // so hiding a whole tag group or plugin takes it off Everything and puts it under Hidden.
  const viewRows = rows.filter((r) => inView(r, view));
  const viewTags = new Map<string, Row[]>();
  for (const r of viewRows) for (const t of r.tags) viewTags.set(t, [...(viewTags.get(t) ?? []), r]);
  const tagList = [...viewTags.keys()].sort();
  const viewPlugins = plugins
    .map((p) => ({ plugin: p, rows: viewRows.filter((r) => r.plugin?.id === p.id) }))
    .filter((x) => x.rows.length > 0);
  const tag = tagFilter && viewTags.has(tagFilter) ? tagFilter : null;
  const activePlugin = viewPlugins.find((x) => x.plugin.id === pluginFilter)?.plugin;

  const q = search.trim().toLowerCase();
  const list = viewRows.filter(
    (r) =>
      // A turned-off plugin's skills stay out of Everything, but open that plugin and you see them.
      (activePlugin ? r.plugin?.id === activePlugin.id : view !== "all" || !r.plugin || r.plugin.enabled) &&
      (!tag || r.tags.includes(tag)) &&
      (!q || `${r.key} ${r.description} ${r.tags.join(" ")}`.toLowerCase().includes(q)),
  );

  // Nothing opens until you pick a skill. Once one is open, it follows its key; if it left the
  // list (hidden, archived), the one that slid into its place opens instead.
  const found = list.findIndex((r) => r.key === cursorKey);
  const idx = !cursorKey ? -1 : found >= 0 ? found : Math.min(lastIdx.current, list.length - 1);
  const current = idx >= 0 ? list[idx] : undefined;
  useEffect(() => {
    if (idx >= 0) lastIdx.current = idx;
  });

  // Never silently drop unsaved edits when jumping to another skill/view.
  function guard(action: () => void) {
    if (dirtyRef.current && !window.confirm("Discard your unsaved changes to this skill?")) return;
    dirtyRef.current = false;
    action();
  }

  function go(next: { view?: View; tag?: string | null; plugin?: string | null }) {
    guard(() => {
      if (next.view) setView(next.view);
      setTagFilter(next.tag ?? null);
      setPluginFilter(next.plugin ?? null);
      // Picking a tag starts clean: no leftover search narrowing it to nothing.
      if (next.tag) setSearch("");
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

  // Groups act on every skill with the tag, wherever it sits, not just what the current view shows.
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
    if (tagFilter === from) setTagFilter(to);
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
      } else if (e.key === "Escape") guard(() => setCursorKey(null));
      else if (!current) return;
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

  const failed = skillsQ.isError || pluginsQ.isError || archivedQ.isError;
  const loading = skillsQ.isLoading || pluginsQ.isLoading;
  const pickedRows = rows.filter((r) => picked.has(r.key));
  const pluginKeys = activePlugin ? rows.filter((r) => r.plugin?.id === activePlugin.id).map((r) => r.key) : [];
  const viewCount = (v: View) =>
    rows.filter((r) => inView(r, v) && (v !== "all" || !r.plugin || r.plugin.enabled)).length;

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
          {(Object.keys(VIEW_LABEL) as View[]).map((v) => (
            <button
              key={v}
              type="button"
              className={`triage-nav-item${view === v && !tag && !activePlugin ? " is-on" : ""}`}
              onClick={() => go({ view: v })}
            >
              <span>{VIEW_LABEL[v]}</span>
              <span className="triage-count">{viewCount(v)}</span>
            </button>
          ))}

          {tagList.length > 0 && <h5>Tags</h5>}
          {tagList.map((t) => {
            const g = group(t);
            return (
              <div key={t} className="triage-tag">
                <button
                  type="button"
                  className={`triage-nav-item${tag === t ? " is-on" : ""}`}
                  aria-pressed={tag === t}
                  onClick={() => go({ tag: tag === t ? null : t })}
                >
                  <i className="tag-dot" style={{ background: tagColor(t) }} />
                  <span>{t}</span>
                  <span className="triage-count">{viewTags.get(t)!.length}</span>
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

          {viewPlugins.length > 0 && <h5>Plugins</h5>}
          {viewPlugins.map(({ plugin: p, rows: pr }) => (
            <button
              key={p.id}
              type="button"
              className={`triage-nav-item${activePlugin?.id === p.id && !tag ? " is-on" : ""}${p.enabled ? "" : " is-off"}`}
              onClick={() => go({ view: view === "mine" ? "all" : view, plugin: p.id })}
            >
              <span>{p.name}</span>
              <span className="triage-count">{pr.length}</span>
            </button>
          ))}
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

          {activePlugin && (
            <div className="triage-plugin">
              <div className="triage-plugin-head">
                <b>{activePlugin.name}</b>
                <span>
                  {[activePlugin.version && activePlugin.version !== "unknown" && `v${activePlugin.version}`, activePlugin.author]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <button
                  type="button"
                  className="skill-btn"
                  title={view === "hidden" ? undefined : "Off your lists only; Claude still uses it"}
                  onClick={() =>
                    view === "hidden"
                      ? run(pluginKeys, "unhide", `Unhid ${activePlugin.name}`)
                      : run(pluginKeys, "hide", `Hid ${activePlugin.name}`)
                  }
                >
                  {view === "hidden" ? <Eye size={14} /> : <EyeOff size={14} />}
                  {view === "hidden" ? "Unhide plugin" : "Hide plugin"}
                </button>
                <PluginToggle plugin={activePlugin} />
              </div>
              {activePlugin.description && <p>{activePlugin.description}</p>}
              {activePlugin.source && <code>{activePlugin.source}</code>}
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
                    {r.plugin && !activePlugin && <span className="triage-src">{r.plugin.name}</span>}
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
              {q ? "No matches." : view === "hidden" ? "Nothing hidden." : view === "archived" ? "Nothing archived." : "Nothing here."}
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
                <kbd>c</kbd> copy · <kbd>esc</kbd> close
              </>
            )}
          </p>
        </section>

        <section className="skills-detail-col">
          {current?.plugin && current.ref ? (
            <PluginSkillPane key={current.key} plugin={current.plugin} skill={current.ref} knownTags={knownTags} />
          ) : current ? (
            <SkillPane
              key={`${current.archived}:${current.key}`}
              name={current.key}
              archived={current.archived}
              onDirtyChange={onDirtyChange}
              onRenamed={setCursorKey}
              knownTags={knownTags}
            />
          ) : (
            <div className="skills-overview">
              <h2>{VIEW_LABEL[view]}</h2>
              <p>
                {viewCount(view)} skill{viewCount(view) === 1 ? "" : "s"}. Pick a section, or a skill from the list.
              </p>
              {tagList.length > 0 && (
                <>
                  <h3>Tags</h3>
                  <div className="overview-grid">
                    {tagList.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`overview-card${tag === t ? " is-on" : ""}`}
                        style={{ "--tag": tagColor(t) } as React.CSSProperties}
                        onClick={() => go({ tag: t })}
                      >
                        <b>{t}</b>
                        <span className="overview-count">{viewTags.get(t)!.length}</span>
                        <span className="overview-names">
                          {viewTags
                            .get(t)!
                            .map((r) => r.name)
                            .join(" · ")}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {viewPlugins.length > 0 && (
                <>
                  <h3>Plugins</h3>
                  <div className="overview-grid">
                    {viewPlugins.map(({ plugin: p, rows: pr }) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`overview-card is-plugin${activePlugin?.id === p.id ? " is-on" : ""}${p.enabled ? "" : " is-off"}`}
                        onClick={() => go({ view: view === "mine" ? "all" : view, plugin: p.id })}
                      >
                        <b>{p.name}</b>
                        <span className="overview-count">{p.enabled ? pr.length : "off"}</span>
                        <span className="overview-names">{p.description || pr.map((r) => r.name).join(" · ")}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
