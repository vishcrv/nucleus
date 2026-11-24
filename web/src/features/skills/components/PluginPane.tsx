import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, ExternalLink } from "lucide-react";
import { api } from "../../../lib/api";
import type { PluginInfo } from "../../../types";
import { SkillBody, SkillDescription } from "./SkillProse";

/** Read-only: a plugin's details and every skill it ships. Plugin files are managed by the plugin, so no edit/archive here. */
export function PluginPane({ plugin }: { plugin: PluginInfo }) {
  const [open, setOpen] = useState<string | null>(null);
  const openSkill = plugin.skills.find((s) => s.path === open);

  const { data, isLoading } = useQuery({
    queryKey: ["plugin-skill", plugin.id, open],
    queryFn: () => api.getPluginSkill(plugin.id, open!),
    enabled: !!open,
  });

  if (openSkill) {
    return (
      <article className="skill-pane">
        <button type="button" className="skill-back" onClick={() => setOpen(null)}>
          <ArrowLeft size={14} /> {plugin.name}
        </button>
        <header className="skill-pane-head">
          <div>
            <h2 className="skill-pane-name">{openSkill.name}</h2>
            <p className="skill-pane-meta">
              <span className="skill-chip">Read-only · from {plugin.name}</span>
            </p>
          </div>
        </header>
        {isLoading || !data ? (
          <p className="skills-status">Loading…</p>
        ) : (
          <>
            <SkillDescription description={data.description} />
            <SkillBody key={openSkill.path} body={data.body} />
          </>
        )}
      </article>
    );
  }

  const details: { label: string; value: React.ReactNode }[] = [
    { label: "Version", value: plugin.version },
    { label: "Marketplace", value: plugin.marketplace },
    { label: "Scope", value: plugin.scope },
    { label: "Author", value: plugin.author },
    {
      label: "Source",
      value:
        plugin.source &&
        (/^github\.com\//.test(plugin.source) ? (
          <a href={`https://${plugin.source}`} target="_blank" rel="noreferrer">
            {plugin.source} <ExternalLink size={12} />
          </a>
        ) : (
          plugin.source
        )),
    },
    { label: "Installed at", value: plugin.installPath && <code>{plugin.installPath}</code> },
  ];

  return (
    <article className="skill-pane">
      <header className="skill-pane-head">
        <div>
          <h2 className="skill-pane-name">{plugin.name}</h2>
          <p className="skill-pane-meta">
            <span className="skill-chip">Plugin · read-only</span>
            <span>
              {plugin.skills.length} skill{plugin.skills.length === 1 ? "" : "s"}
            </span>
          </p>
        </div>
      </header>

      {plugin.description && <p className="skill-desc-lead plugin-blurb">{plugin.description}</p>}

      <dl className="plugin-details">
        {details
          .filter((d) => d.value)
          .map((d) => (
            <div key={d.label}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
      </dl>

      <h3 className="plugin-skills-title">Skills</h3>
      <ul className="plugin-skill-list">
        {plugin.skills.map((s) => (
          <li key={s.path}>
            <button type="button" onClick={() => setOpen(s.path)}>
              <span className="plugin-skill-name">{s.name}</span>
              <span className="plugin-skill-desc">{s.description}</span>
              <ChevronRight size={14} />
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}
