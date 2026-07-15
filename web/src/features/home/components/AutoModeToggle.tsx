import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import "./AutoModeToggle.css";

export function AutoModeToggle() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["settings", "auto_mode"], queryFn: api.getAutoMode });
  const enabled = data?.value ?? false;

  const mutation = useMutation({
    mutationFn: (value: boolean) => api.setAutoMode(value),
    onSuccess: (result) => {
      queryClient.setQueryData(["settings", "auto_mode"], result);
    },
  });

  return (
    <div className="auto-mode-toggle">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Auto-organize"
        className={`auto-mode-switch${enabled ? " is-on" : ""}`}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!enabled)}
      >
        <span className="auto-mode-knob" />
      </button>
      <div className="auto-mode-copy">
        <span className="auto-mode-label">auto</span>
      </div>
    </div>
  );
}
