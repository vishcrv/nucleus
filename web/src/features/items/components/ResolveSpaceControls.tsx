import { useState } from "react";
import { Check, Plus, Sparkles, X, Layers } from "lucide-react";
import type { Space } from "../../../types";
import { MoveToModal } from "./MoveToModal";
import "./ResolveSpaceControls.css";

export type ResolveAction =
  | { action: "accept" }
  | { action: "custom"; spaceName: string }
  | { action: "existing"; spaceId: string }
  | { action: "decline" };

interface ResolveSpaceControlsProps {
  suggestedSpace: string | null;
  spaces: Space[];
  disabled?: boolean;
  onResolve: (body: ResolveAction) => void;
  showDecline?: boolean;
}

export function ResolveSpaceControls({
  suggestedSpace,
  spaces,
  disabled,
  onResolve,
  showDecline = true,
}: ResolveSpaceControlsProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  function submitCustom(e: React.FormEvent) {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    onResolve({ action: "custom", spaceName: name });
    setCustomName("");
    setCustomOpen(false);
  }

  return (
    <div className="resolve-controls">
      {suggestedSpace && (
        <div className="resolve-suggestion">
          <Sparkles size={14} />
          <span>
            Suggested: <strong>{suggestedSpace}</strong>
          </span>
        </div>
      )}

      <div className="resolve-actions">
        {suggestedSpace && (
          <button
            type="button"
            className="resolve-accept"
            disabled={disabled}
            onClick={() => onResolve({ action: "accept" })}
          >
            <Check size={14} /> Accept
          </button>
        )}
        {suggestedSpace && showDecline && (
          <button
            type="button"
            className="resolve-decline"
            disabled={disabled}
            aria-label="Decline suggestion"
            title="Decline suggestion"
            onClick={() => onResolve({ action: "decline" })}
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          className="resolve-custom-toggle"
          disabled={disabled}
          onClick={() => setPickerOpen(true)}
        >
          <Layers size={14} /> Choose a space
        </button>
        {!customOpen && (
          <button
            type="button"
            className="resolve-custom-toggle"
            disabled={disabled}
            onClick={() => setCustomOpen(true)}
          >
            <Plus size={14} /> Custom
          </button>
        )}
      </div>

      {customOpen && (
        <form className="resolve-custom-form" onSubmit={submitCustom}>
          <input
            type="text"
            placeholder="New space name"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            autoFocus
            disabled={disabled}
          />
          <button type="submit" disabled={disabled || !customName.trim()}>
            Add
          </button>
          <button type="button" onClick={() => setCustomOpen(false)} disabled={disabled}>
            Cancel
          </button>
        </form>
      )}

      {pickerOpen && (
        <MoveToModal
          title="Choose a space"
          targets={spaces}
          submitting={!!disabled}
          onClose={() => setPickerOpen(false)}
          onMove={(spaceId) => {
            onResolve({ action: "existing", spaceId });
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
