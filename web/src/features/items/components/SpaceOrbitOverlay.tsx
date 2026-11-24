import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useEscapeKey } from "../../../lib/useEscapeKey";
import type { Space } from "../../../types";
import { SpaceOrbitPicker } from "./SpaceOrbitPicker";
import "./SpaceOrbitOverlay.css";

interface SpaceOrbitOverlayProps {
  /** Raw (unflattened) spaces — parent_space_id intact. */
  spaces: Space[];
  submitting?: boolean;
  onPick: (spaceId: string) => void;
  onClose: () => void;
  /** Extra content above the wheel — e.g. an item preview, suggestion/custom controls. */
  preview?: ReactNode;
  /** A media player shown on the left; the wheel moves to the right so you can watch before picking. */
  player?: ReactNode;
  /** Extra content below the wheel — e.g. a skip action, an error message. */
  footer?: ReactNode;
}

/** Full-page picker surface: blurred backdrop + the space wheel, nothing boxed in. */
export function SpaceOrbitOverlay({ spaces, submitting, onPick, onClose, preview, player, footer }: SpaceOrbitOverlayProps) {
  useEscapeKey(onClose);

  // Lock the page behind the overlay so scrolling can't leak through to it.
  useEffect(() => {
    const { documentElement: html, body } = document;
    const prev = [html.style.overflow, body.style.overflow];
    html.style.overflow = body.style.overflow = "hidden";
    return () => {
      [html.style.overflow, body.style.overflow] = prev;
    };
  }, []);

  // Portaled to <body> — rendered from small cards whose backdrop-filter
  // creates its own containing block, which would otherwise trap this
  // position:fixed overlay inside the card instead of covering the viewport.
  return createPortal(
    <div className="modal-backdrop orbit-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <button type="button" className="orbit-overlay-close" aria-label="Close" onClick={onClose}>
        <X size={22} />
      </button>

      <div
        className={`orbit-overlay-content${player ? " has-player" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        {player && <div className="orbit-overlay-player">{player}</div>}

        <div className="orbit-overlay-main">
          {preview && <div className="orbit-overlay-preview">{preview}</div>}

          <div className="orbit-overlay-wheel">
            <SpaceOrbitPicker spaces={spaces} submitting={submitting} onPick={onPick} />
          </div>

          {footer && <div className="orbit-overlay-footer">{footer}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
