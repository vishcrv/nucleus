import { useState, type ReactNode } from "react";
import { Check, Plus, Sparkles, X, Layers } from "lucide-react";
import type { Space } from "../../../types";
import { SpaceOrbitOverlay } from "./SpaceOrbitOverlay";
import "./ResolveSpaceControls.css";

export type ResolveAction =
  | { action: "accept" }
  | { action: "custom"; spaceName: string }
  | { action: "existing"; spaceId: string }
  | { action: "decline" };

interface ResolveSpaceControlsProps {
  suggestedSpace: string | null;
  /** Raw (unflattened) spaces — parent_space_id intact. */
  spaces: Space[];
  disabled?: boolean;
  onResolve: (body: ResolveAction) => void;
  showDecline?: boolean;
  /** Open the full-page space wheel immediately instead of waiting for a "Choose a space" click — the manual add-link flow has nothing else worth showing first. */
  autoOpenPicker?: boolean;
  /** Extra content shown above the wheel in the overlay (e.g. an item preview). */
  overlayPreview?: ReactNode;
  /** Media player shown left of the wheel in the overlay, so the link can be watched before picking a space. */
  overlayPlayer?: ReactNode;
  /** Extra content shown below the wheel in the overlay (e.g. a skip action, an error message) — rendered after the "Custom" control. */
  overlayFooter?: ReactNode;
  /** Overrides the overlay's close behavior (defaults to just closing the picker) — the add-link flow wants closing the wheel to dismiss the whole resolve step instead. */
  onPickerClose?: () => void;
}

export function ResolveSpaceControls({
  suggestedSpace,
  spaces,
  disabled,
  onResolve,
  showDecline = true,
  autoOpenPicker = false,
  overlayPreview,
  overlayPlayer,
  overlayFooter,
  onPickerClose,
}: ResolveSpaceControlsProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [pickerOpen, setPickerOpen] = useState(autoOpenPicker);

  function submitCustom(e: React.FormEvent) {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    onResolve({ action: "custom", spaceName: name });
    setCustomName("");
    setCustomOpen(false);
  }

  function closePicker() {
    if (onPickerClose) onPickerClose();
    else setPickerOpen(false);
  }

  const customControl = (
    <>
      {!customOpen && (
        <button type="button" className="resolve-custom-toggle" disabled={disabled} onClick={() => setCustomOpen(true)}>
          <Plus size={14} /> Custom space
        </button>
      )}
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
    </>
  );

  // Compact inline layout — used on the Pending page's small cards, where the
  // wheel is click-to-open and everything else stays visible on the card.
  const cardActions = (
    <>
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
          <button type="button" className="resolve-accept" disabled={disabled} onClick={() => onResolve({ action: "accept" })}>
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
        <button type="button" className="resolve-custom-toggle" disabled={disabled} onClick={() => setPickerOpen(true)}>
          <Layers size={14} /> Choose a space
        </button>
        {customControl}
      </div>
    </>
  );

  return (
    <div className="resolve-controls">
      {!autoOpenPicker && cardActions}

      {pickerOpen && (
        <SpaceOrbitOverlay
          spaces={spaces}
          submitting={disabled}
          onPick={(spaceId) => {
            onResolve({ action: "existing", spaceId });
            if (!autoOpenPicker) setPickerOpen(false);
          }}
          onClose={closePicker}
          player={overlayPlayer}
          preview={
            autoOpenPicker ? (
              <>
                {overlayPreview}
                {suggestedSpace && (
                  <div className="resolve-suggestion">
                    <Sparkles size={14} />
                    <span>
                      Suggested: <strong>{suggestedSpace}</strong>
                    </span>
                  </div>
                )}
                {suggestedSpace && (
                  <div className="resolve-actions">
                    <button type="button" className="resolve-accept" disabled={disabled} onClick={() => onResolve({ action: "accept" })}>
                      <Check size={14} /> Accept
                    </button>
                    {showDecline && (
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
                  </div>
                )}
              </>
            ) : (
              overlayPreview
            )
          }
          footer={
            <>
              {autoOpenPicker && <div className="resolve-overlay-custom">{customControl}</div>}
              {overlayFooter}
            </>
          }
        />
      )}
    </div>
  );
}
