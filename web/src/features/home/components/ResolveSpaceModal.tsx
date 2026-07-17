import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { api } from "../../../lib/api";
import { buildSpaceMoveTargets } from "../../../lib/moveTargets";
import type { Item } from "../../../types";
import { ThumbImage } from "../../items/components/ThumbImage";
import { ResolveSpaceControls, type ResolveAction } from "../../items/components/ResolveSpaceControls";
import "./ResolveSpaceModal.css";

interface ResolveSpaceModalProps {
  item: Item;
  onClose: () => void;
}

export function ResolveSpaceModal({ item, onClose }: ResolveSpaceModalProps) {
  const queryClient = useQueryClient();
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });

  const resolve = useMutation({
    mutationFn: (body: ResolveAction) => api.resolveItem(item.id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      onClose();
    },
  });

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog resolve-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolve-space-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="resolve-space-title">Where does this go?</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="resolve-modal-preview">
          <div className="resolve-modal-thumb">
            <ThumbImage
              src={item.thumbnail}
              alt={item.caption ? item.caption.slice(0, 80) : `${item.platform} preview`}
            />
          </div>
          <p className="resolve-modal-caption">{item.caption ?? "No caption"}</p>
        </div>

        <ResolveSpaceControls
          suggestedSpace={item.suggested_space}
          spaces={buildSpaceMoveTargets(spaces)}
          disabled={resolve.isPending}
          onResolve={(body) => resolve.mutate(body)}
          showDecline={false}
        />

        {resolve.isError && (
          <p className="modal-error">Couldn't save that. Is the backend running?</p>
        )}

        <div className="resolve-modal-footer">
          <button type="button" className="resolve-modal-skip" onClick={onClose} disabled={resolve.isPending}>
            I'll do this later
          </button>
        </div>
      </div>
    </div>
  );
}
