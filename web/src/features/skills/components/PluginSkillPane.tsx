import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { api } from "../../../lib/api";
import type { PluginInfo, PluginSkillRef } from "../../../types";
import { SkillBody, SkillDescription, SkillUse } from "./SkillProse";
import { SkillTags } from "./SkillTags";
import { PluginToggle } from "./PluginToggle";
import { useSkillBulk } from "../lib/useSkillBulk";

/** A skill shipped by a plugin: its files are the plugin's, so read-only. Tags and hide are ours; on/off is per plugin. */
export function PluginSkillPane({ plugin, skill, knownTags }: { plugin: PluginInfo; skill: PluginSkillRef; knownTags: string[] }) {
  const bulk = useSkillBulk();
  const { data, isLoading } = useQuery({
    queryKey: ["plugin-skill", plugin.id, skill.path],
    queryFn: () => api.getPluginSkill(plugin.id, skill.path),
  });

  return (
    <article className="skill-pane">
      <header className="skill-pane-head">
        <div>
          <h2 className="skill-pane-name">{skill.name}</h2>
          <p className="skill-pane-meta">
            <span className="skill-chip">From {plugin.name} · read-only</span>
            {skill.hidden && <span className="skill-chip">Hidden</span>}
            {!plugin.enabled && <span className="skill-chip is-archived">Plugin off</span>}
          </p>
        </div>
        <div className="skill-pane-actions">
          <button
            type="button"
            className="skill-btn"
            disabled={bulk.isPending}
            title="Only off this list; Claude still uses it"
            onClick={() => bulk.mutate({ keys: [skill.key], action: skill.hidden ? "unhide" : "hide" })}
          >
            {skill.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
            {skill.hidden ? "Unhide" : "Hide"}
          </button>
          <PluginToggle plugin={plugin} />
        </div>
      </header>

      <SkillTags skillKey={skill.key} tags={skill.tags} known={knownTags} />

      {!plugin.enabled && (
        <p className="skill-note">{plugin.name} is off, so Claude won't load this skill. Turn the plugin on to use it.</p>
      )}

      {isLoading || !data ? (
        <p className="skills-status">Loading…</p>
      ) : (
        <>
          <SkillDescription description={data.description} />
          <SkillUse command={`/${skill.key}`} />
          <SkillBody key={skill.path} body={data.body} />
        </>
      )}
    </article>
  );
}
