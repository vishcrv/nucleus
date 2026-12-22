import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, SkipForward, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { spaceChain } from "../../../lib/moveTargets";
import type { Item } from "../../../types";
import { ItemPlayer } from "../../items/components/ItemPlayer";
import { ItemDetailModal } from "../../items/components/ItemDetailModal";
import { ResolveSpaceControls, type ResolveAction } from "../../items/components/ResolveSpaceControls";
import "./ResolveSpaceModal.css";

interface ResolveSpaceModalProps {
  item: Item;
  onClose: () => void;
  /** Called after the item is filed — lets a batch flow advance to the next item. */
  onResolved?: () => void;
  /** Sort-all only: leave this one pending and move on. */
  onSkip?: () => void;
  /** Sort-all only: where this item sits in the pass (0-based index). */
  position?: { index: number; total: number };
  /** Sort-all only: look at the previous/next item without filing or skipping this one. */
  onPeek?: (step: 1 | -1) => void;
}

export function ResolveSpaceModal({ item, onClose, onResolved, onSkip, position, onPeek }: ResolveSpaceModalProps) {
  const queryClient = useQueryClient();
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });
  // Step 1 picks a space on the wheel; step 2 shows the card (preview + note)
  // and files the item on confirm.
  const [chosen, setChosen] = useState<ResolveAction | null>(null);

  const resolve = useMutation({
    mutationFn: async ({ body, notes }: { body: ResolveAction; notes: string }) => {
      if (notes.trim()) await api.updateItem(item.id, { notes });
      return api.resolveItem(item.id, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      (onResolved ?? onClose)();
    },
  });

  // Drop the link entirely (bin button) and move on to the next one.
  const discard = useMutation({
    mutationFn: () => api.deleteItem(item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      (onResolved ?? onClose)();
    },
  });
  const busy = resolve.isPending || discard.isPending;

  // Peek: Ctrl+Shift+←/→ (same as the ‹ › buttons) or ↑/↓. Plain ←/→ belong
  // to the wheel. Wheel step only, never while typing.
  const peekRef = useRef(onPeek);
  peekRef.current = chosen || busy ? undefined : onPeek;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement | null)?.closest("input, textarea, [contenteditable='true']")) return;
      const chord = e.ctrlKey && e.shiftKey;
      const step =
        e.key === "ArrowDown" || (chord && e.key === "ArrowRight")
          ? 1
          : e.key === "ArrowUp" || (chord && e.key === "ArrowLeft")
            ? -1
            : 0;
      if (!step || !peekRef.current) return;
      e.preventDefault();
      peekRef.current(step);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function targetLabel(body: ResolveAction) {
    if (body.action === "custom") return body.spaceName;
    if (body.action === "accept") return item.suggested_space ?? "suggested space";
    if (body.action !== "existing") return "space";
    const chain = spaceChain(spaces, body.spaceId);
    return chain.length ? chain.map((s) => s.name).join(" › ") : "space";
  }

  if (chosen) {
    return (
      <ItemDetailModal
        item={item}
        onClose={() => setChosen(null)}
        onSaveNotes={() => {}}
        onSaveNoteFields={(data) => api.updateItem(item.id, data)}
        confirm={{
          label: targetLabel(chosen),
          pending: busy,
          onConfirm: (notes) => resolve.mutate({ body: chosen, notes }),
          onDiscard: () => discard.mutate(),
        }}
      />
    );
  }

  const peekNav =
    onPeek && position && position.total > 1
      ? createPortal(
          <>
            <button
              type="button"
              className="sort-peek is-prev"
              disabled={busy || position.index === 0}
              onClick={() => onPeek(-1)}
              title="Previous (Ctrl+Shift+←)"
              aria-label="Previous item"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              className="sort-peek is-next"
              disabled={busy || position.index === position.total - 1}
              onClick={() => onPeek(1)}
              title="Next (Ctrl+Shift+→)"
              aria-label="Next item"
            >
              <ChevronRight size={22} />
            </button>
          </>,
          document.body,
        )
      : null;

  return (
    <>
      {peekNav}
      <ResolveSpaceControls
        suggestedSpace={item.suggested_space}
        spaces={spaces ?? []}
        disabled={busy}
        onResolve={setChosen}
        showDecline={false}
        autoOpenPicker
        onPickerClose={onClose}
        overlayPlayer={<ItemPlayer item={item} />}
        overlayPreview={<p className="resolve-modal-caption">{item.caption ?? "No caption"}</p>}
        overlayFooter={
          <>
            <button type="button" className="resolve-custom-toggle" disabled={busy} onClick={() => discard.mutate()}>
              <Trash2 size={14} /> Discard link
            </button>
            {onSkip && (
              <button type="button" className="resolve-custom-toggle" disabled={busy} onClick={onSkip}>
                <SkipForward size={14} /> Skip
                {position ? ` · ${position.index + 1} of ${position.total}` : ""}
              </button>
            )}
            {(resolve.isError || discard.isError) && (
              <p className="modal-error">Couldn't save that. Is the backend running?</p>
            )}
          </>
        }
      />
    </>
  );
}
