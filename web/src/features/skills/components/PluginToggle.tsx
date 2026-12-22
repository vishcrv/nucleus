import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import type { PluginInfo } from "../../../types";

/** Writes enabledPlugins in ~/.claude/settings.json. Claude picks it up on its next session. */
export function PluginToggle({ plugin }: { plugin: PluginInfo }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () => api.setPluginEnabled(plugin.id, !plugin.enabled),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["plugins"] }),
  });
  return (
    <button
      type="button"
      role="switch"
      aria-checked={plugin.enabled}
      className="plugin-switch"
      disabled={toggle.isPending}
      title="Takes effect in your next Claude session"
      onClick={() => toggle.mutate()}
    >
      <span className="plugin-switch-track" />
      {plugin.enabled ? "On" : "Off"}
    </button>
  );
}
