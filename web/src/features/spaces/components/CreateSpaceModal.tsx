import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Space } from "../../../types";
import {
  formatSubSpaceColor,
  parseSubSpaceColor,
  subSpaceCardBackground,
  SUBSPACE_COLOR_S,
  SUBSPACE_COLOR_L,
  type SubSpaceHsl,
} from "../../../lib/subSpaceColor";
import { HueSlider } from "./HueSlider";
import "../../spaceDetail/components/SubSpaceCard.css";

interface CreateSpaceModalProps {
  space: Space | null;
  /** When set, this modal creates a sub-space nested under this parent space. */
  parentSpace?: Space | null;
  submitting: boolean;
  error?: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string; parent_space_id?: string; color?: string | null }) => void;
}

const DEFAULT_COLOR: SubSpaceHsl = { h: 210, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L };

export function CreateSpaceModal({
  space,
  parentSpace,
  submitting,
  error,
  onClose,
  onSubmit,
}: CreateSpaceModalProps) {
  const [name, setName] = useState(space?.name ?? "");
  const [description, setDescription] = useState(space?.description ?? "");
  const [color, setColor] = useState<SubSpaceHsl | null>(parseSubSpaceColor(space?.color));
  const [colorEnabled, setColorEnabled] = useState(space?.color != null);
  const isEdit = !!space;
  // Color is a sub-space-only concept: shown when creating a sub-space
  // (parentSpace passed) or editing an existing one (space.parent_space_id set).
  const isSubSpaceContext = !!parentSpace || !!space?.parent_space_id;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      ...(parentSpace ? { parent_space_id: parentSpace.id } : {}),
      ...(isSubSpaceContext ? { color: colorEnabled ? formatSubSpaceColor(color ?? DEFAULT_COLOR) : null } : {}),
    });
  }

  const previewColor = isSubSpaceContext && colorEnabled ? formatSubSpaceColor(color ?? DEFAULT_COLOR) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-dialog${isSubSpaceContext ? " has-preview" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-space-title"
        onClick={(e) => e.stopPropagation()}
      >
        {isSubSpaceContext && (
          <div className="modal-preview-pane">
            <span className="modal-preview-label">Preview</span>
            <div className="sub-space-card" style={{ background: subSpaceCardBackground(previewColor) }}>
              <div className="sub-space-card-top">
                <span className="sub-space-card-title">{name.trim() || "Sub-space name"}</span>
              </div>
              <p className="sub-space-card-body">
                {description.trim() ? description : "No description yet."}
              </p>
              <span className="sub-space-card-footer">Just now</span>
            </div>
          </div>
        )}

        <div className="modal-form-pane">
          <div className="modal-header">
            <h2 id="create-space-title">
              {isEdit ? "Edit Space" : parentSpace ? `Create a sub-space of ${parentSpace.name}` : "Create a Space"}
            </h2>
            <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <label className="modal-field">
              <span className="modal-label">What are you working on?</span>
              <input
                type="text"
                placeholder="Name your space"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                required
              />
            </label>

            <label className="modal-field">
              <span className="modal-label">What are you trying to achieve?</span>
              <textarea
                placeholder="Describe your space, goals, purpose, or context..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            {isSubSpaceContext && (
              <div className="modal-field">
                <div className="modal-label-row">
                  <span className="modal-label">Card color</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={colorEnabled}
                    aria-label="Enable card color"
                    className={`color-toggle-switch${colorEnabled ? " is-on" : ""}`}
                    onClick={() => setColorEnabled((v) => !v)}
                  >
                    <span className="color-toggle-knob" />
                  </button>
                </div>
                {colorEnabled ? (
                  <HueSlider value={color} onChange={setColor} />
                ) : (
                  <p className="modal-color-off-hint">{(color ?? DEFAULT_COLOR).h}° (inactive)</p>
                )}
              </div>
            )}

            {error && (
              <p className="modal-error">
                Couldn't {isEdit ? "save changes" : "create the space"}. Is the backend running?
              </p>
            )}

            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting || !name.trim()}>
                {isEdit ? "Save changes" : "Create Space"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
