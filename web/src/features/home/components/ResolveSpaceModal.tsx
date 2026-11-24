import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api";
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
}

export function ResolveSpaceModal({ item, onClose, onResolved }: ResolveSpaceModalProps) {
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

  function targetLabel(body: ResolveAction) {
    if (body.action === "custom") return body.spaceName;
    if (body.action === "accept") return item.suggested_space ?? "suggested space";
    if (body.action !== "existing") return "space";
    const byId = new Map((spaces ?? []).map((s) => [s.id, s]));
    const space = byId.get(body.spaceId);
    const parent = space?.parent_space_id ? byId.get(space.parent_space_id) : undefined;
    return space ? (parent ? `${parent.name} › ${space.name}` : space.name) : "space";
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

  return (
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
          {(resolve.isError || discard.isError) && (
            <p className="modal-error">Couldn't save that. Is the backend running?</p>
          )}
        </>
      }
    />
  );
}
