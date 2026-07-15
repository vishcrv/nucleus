import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Layers, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import type { Item } from "../../types";
import { ItemGrid } from "../items/components/ItemGrid";
import { EditItemModal } from "../items/components/EditItemModal";
import { ItemDetailModal } from "../items/components/ItemDetailModal";
import { MoveToModal } from "../items/components/MoveToModal";
import { AddUrlModal } from "../items/components/AddUrlModal";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyItems } from "../items/components/EmptyItems";
import "./SpaceDetailPage.css";

export function SpaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: api.getSpaces });
  const { data: items, isLoading, isError } = useQuery({
    queryKey: ["items", { space_id: id }],
    queryFn: () => api.getItems({ space_id: id }),
    enabled: !!id,
  });

  const space = spaces?.find((s) => s.id === id);

  const { active, archived } = useMemo(() => {
    const active: Item[] = [];
    const archived: Item[] = [];
    for (const item of items ?? []) {
      (item.status === "archived" ? archived : active).push(item);
    }
    return { active, archived };
  }, [items]);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["items"] });
  }

  // Edit is behind a modal (less latency-sensitive) — plain invalidate is fine.
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { caption?: string; space_id?: string; status?: "saved" | "archived" } }) =>
      api.updateItem(id, data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });

  // Optimistic: the card leaves the grid on click, before the server responds.
  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => api.deleteItem(itemId),
    ...optimisticList<Item, string>(
      queryClient,
      ["items"],
      (itemId) => (list) => list.filter((i) => i.id !== itemId),
      [["spaces"]],
    ),
  });

  // Optimistic: flip status in place → moves between active/archived sections now.
  const archiveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "saved" | "archived" }) =>
      api.updateItem(id, { status }),
    ...optimisticList<Item, { id: string; status: "saved" | "archived" }>(
      queryClient,
      ["items"],
      ({ id, status }) => (list) => list.map((i) => (i.id === id ? { ...i, status } : i)),
    ),
  });

  // Optimistic: remove from the current view immediately; the target space
  // refetches on settle.
  const moveMutation = useMutation({
    mutationFn: ({ id, spaceId }: { id: string; spaceId: string }) =>
      api.updateItem(id, { space_id: spaceId }),
    ...optimisticList<Item, { id: string; spaceId: string }>(
      queryClient,
      ["items"],
      ({ id }) => (list) => list.filter((i) => i.id !== id),
      [["spaces"]],
    ),
    onSuccess: () => setMoving(null),
  });

  const addMutation = useMutation({
    mutationFn: (url: string) => api.saveUrl(url, id),
    onSuccess: () => {
      invalidate();
      setAdding(false);
    },
  });

  // Notes auto-save from the detail modal — fire-and-forget (notes aren't shown
  // on the grid, so no need to refetch on every keystroke). Freshness is
  // restored by the invalidate() when the modal closes.
  const notesMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      api.updateItem(id, { notes }),
  });

  function handleArchive(item: Item) {
    archiveMutation.mutate({
      id: item.id,
      status: item.status === "archived" ? "saved" : "archived",
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    deleteMutation.mutate(deleting.id);
    setDeleting(null);
  }

  const shown = showArchived ? archived : active;

  return (
    <div className="space-detail-page">
      <Link to="/spaces" className="space-detail-back">
        <ArrowLeft size={16} /> Spaces
      </Link>

      <header className="space-detail-header">
        <h1>{space?.name ?? "Space"}</h1>
        {space?.description && <p className="space-detail-description">{space.description}</p>}
        <div className="space-detail-meta">
          {items && (
            <span className="space-detail-count">
              {active.length} item{active.length === 1 ? "" : "s"}
            </span>
          )}
          {(archived.length > 0 || showArchived) && (
            <button
              type="button"
              className={`space-detail-toggle${showArchived ? " is-active" : ""}`}
              onClick={() => setShowArchived((v) => !v)}
            >
              {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
            </button>
          )}
          <button
            type="button"
            className="btn-primary btn-sm space-detail-add"
            onClick={() => setAdding(true)}
          >
            <Plus size={16} /> Add URL
          </button>
        </div>
      </header>

      {isLoading && <p className="space-detail-status">Loading…</p>}
      {isError && <p className="space-detail-status">Couldn't load items. Is the backend running?</p>}

      {!isLoading && !isError && shown.length === 0 && (
        <EmptyItems
          icon={<Layers size={28} />}
          heading={showArchived ? "No archived items" : "No items yet"}
          text={
            showArchived
              ? "Items you archive from this space will show up here."
              : "Save a link from the home page and assign it to this space."
          }
        />
      )}

      {!isLoading && !isError && shown.length > 0 && (
        <ItemGrid
          items={shown}
          onOpen={setDetail}
          onEdit={setEditing}
          onMove={setMoving}
          onArchive={handleArchive}
          onDelete={setDeleting}
        />
      )}

      {detail && (
        <ItemDetailModal
          item={detail}
          onClose={() => {
            setDetail(null);
            invalidate();
          }}
          onSaveNotes={(notes) => notesMutation.mutate({ id: detail.id, notes })}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this item?"
          message="This permanently removes the saved link. This can't be undone."
          confirmLabel="Delete"
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      {adding && (
        <AddUrlModal
          spaceName={space?.name ?? "this space"}
          submitting={addMutation.isPending}
          error={addMutation.isError}
          onClose={() => {
            setAdding(false);
            addMutation.reset();
          }}
          onSubmit={(url) => addMutation.mutate(url)}
        />
      )}

      {moving && (
        <MoveToModal
          currentSpaceId={moving.space_id}
          spaces={spaces ?? []}
          submitting={moveMutation.isPending}
          onClose={() => setMoving(null)}
          onMove={(spaceId) => moveMutation.mutate({ id: moving.id, spaceId })}
        />
      )}

      {editing && (
        <EditItemModal
          item={editing}
          spaces={spaces ?? []}
          submitting={updateMutation.isPending}
          error={updateMutation.isError}
          onClose={() => {
            setEditing(null);
            updateMutation.reset();
          }}
          onSubmit={(data) => updateMutation.mutate({ id: editing.id, data })}
        />
      )}
    </div>
  );
}
