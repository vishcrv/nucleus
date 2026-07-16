import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Layers, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import type { Folder, Item, Space } from "../../types";
import { ItemGrid } from "../items/components/ItemGrid";
import { EditItemModal } from "../items/components/EditItemModal";
import { ItemDetailModal } from "../items/components/ItemDetailModal";
import { MoveToModal } from "../items/components/MoveToModal";
import { AddUrlModal } from "../items/components/AddUrlModal";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyItems } from "../items/components/EmptyItems";
import { FolderRail } from "./components/FolderRail";
import { CreateFolderModal } from "./components/CreateFolderModal";
import { SubSpaceRail } from "./components/SubSpaceRail";
import { CreateSpaceModal } from "../spaces/components/CreateSpaceModal";
import "./SpaceDetailPage.css";

export function SpaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const [activeFolderId, setActiveFolderId] = useState<string | "all">("all");
  const [movingToFolder, setMovingToFolder] = useState<Item | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [creatingSubSpace, setCreatingSubSpace] = useState(false);
  const [editingSubSpace, setEditingSubSpace] = useState<Space | null>(null);
  const [deletingSubSpace, setDeletingSubSpace] = useState<Space | null>(null);

  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });
  const { data: items, isLoading, isError } = useQuery({
    queryKey: ["items", { space_id: id }],
    queryFn: () => api.getItems({ space_id: id }),
    enabled: !!id,
  });
  const { data: folders } = useQuery({
    queryKey: ["folders", { space_id: id }],
    queryFn: () => api.getFolders(id!),
    enabled: !!id,
  });

  const space = spaces?.find((s) => s.id === id);
  const parentSpace = space?.parent_space_id ? spaces?.find((s) => s.id === space.parent_space_id) : null;
  const subSpaces = useMemo(
    () => (spaces ?? []).filter((s) => s.parent_space_id === id),
    [spaces, id],
  );

  const moveTargets = useMemo(() => {
    if (!spaces) return [];
    const topLevel = spaces.filter((s) => !s.parent_space_id);
    return topLevel.flatMap((s) => [
      s,
      ...spaces
        .filter((sub) => sub.parent_space_id === s.id)
        .map((sub) => ({ ...sub, name: `${s.name} / ${sub.name}` })),
    ]);
  }, [spaces]);

  const createSubSpaceMutation = useMutation({
    mutationFn: (data: { name: string; description: string; parent_space_id?: string }) => api.createSpace(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setCreatingSubSpace(false);
    },
  });

  const renameSubSpaceMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { name: string; description: string } }) =>
      api.updateSpace(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setEditingSubSpace(null);
    },
  });

  const deleteSubSpaceMutation = useMutation({
    mutationFn: (subSpaceId: string) => api.deleteSpace(subSpaceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      invalidate();
      setDeletingSubSpace(null);
    },
  });

  function confirmDeleteSubSpace() {
    if (!deletingSubSpace) return;
    deleteSubSpaceMutation.mutate(deletingSubSpace.id);
  }

  const folderFilteredItems = useMemo(() => {
    if (activeFolderId === "all") return items ?? [];
    return (items ?? []).filter((i) => i.folder_id === activeFolderId);
  }, [items, activeFolderId]);

  const { active, archived } = useMemo(() => {
    const active: Item[] = [];
    const archived: Item[] = [];
    for (const item of folderFilteredItems) {
      (item.status === "archived" ? archived : active).push(item);
    }
    return { active, archived };
  }, [folderFilteredItems]);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["items"] });
  }

  function invalidateFolders() {
    queryClient.invalidateQueries({ queryKey: ["folders", { space_id: id }] });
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

  // Optimistic: flip folder_id in place so the item leaves the active folder view immediately.
  const moveToFolderMutation = useMutation({
    mutationFn: ({ id, folderId }: { id: string; folderId: string | null }) =>
      api.updateItem(id, { folder_id: folderId }),
    ...optimisticList<Item, { id: string; folderId: string | null }>(
      queryClient,
      ["items"],
      ({ id, folderId }) => (list) => list.map((i) => (i.id === id ? { ...i, folder_id: folderId } : i)),
    ),
    onSuccess: () => setMovingToFolder(null),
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

  const createFolderMutation = useMutation({
    mutationFn: (data: { name: string; description: string }) =>
      api.createFolder({ space_id: id!, name: data.name, description: data.description || undefined }),
    onSuccess: () => {
      invalidateFolders();
      setCreatingFolder(false);
    },
  });

  const renameFolderMutation = useMutation({
    mutationFn: ({ folderId, data }: { folderId: string; data: { name: string; description: string } }) =>
      api.updateFolder(folderId, data),
    onSuccess: () => {
      invalidateFolders();
      setEditingFolder(null);
    },
  });

  const deleteFolderMutation = useMutation({
    mutationFn: (folderId: string) => api.deleteFolder(folderId),
    onSuccess: () => {
      invalidateFolders();
      invalidate();
      setDeletingFolder(null);
      setActiveFolderId((current) => (current === deletingFolder?.id ? "all" : current));
    },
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

  function confirmDeleteFolder() {
    if (!deletingFolder) return;
    deleteFolderMutation.mutate(deletingFolder.id);
  }

  const shown = showArchived ? archived : active;

  return (
    <div className="space-detail-page">
      <Link to="/spaces" className="space-detail-back">
        <ArrowLeft size={16} /> Spaces
      </Link>
      {parentSpace && (
        <Link to={`/spaces/${parentSpace.id}`} className="space-detail-back">
          <ArrowLeft size={16} /> {parentSpace.name}
        </Link>
      )}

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

      {!space?.parent_space_id && (
        <SubSpaceRail
          subSpaces={subSpaces}
          onSelect={(subId) => navigate(`/spaces/${subId}`)}
          onCreate={() => setCreatingSubSpace(true)}
          onRename={setEditingSubSpace}
          onDelete={setDeletingSubSpace}
        />
      )}

      <FolderRail
        folders={folders ?? []}
        items={items ?? []}
        activeFolderId={activeFolderId}
        onSelect={setActiveFolderId}
        onCreate={() => setCreatingFolder(true)}
        onRename={setEditingFolder}
        onDelete={setDeletingFolder}
      />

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
          onMoveToFolder={setMovingToFolder}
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

      {deletingFolder && (
        <ConfirmDialog
          title="Delete this folder?"
          message="Items in this folder stay in the space but lose their folder assignment. This can't be undone."
          confirmLabel="Delete"
          onConfirm={confirmDeleteFolder}
          onCancel={() => setDeletingFolder(null)}
        />
      )}

      {deletingSubSpace && (
        <ConfirmDialog
          title="Delete this sub-space?"
          message="Items in this sub-space become unsorted. This can't be undone."
          confirmLabel="Delete"
          onConfirm={confirmDeleteSubSpace}
          onCancel={() => setDeletingSubSpace(null)}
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
          currentTargetId={moving.space_id}
          targets={moveTargets}
          submitting={moveMutation.isPending}
          onClose={() => setMoving(null)}
          onMove={(spaceId) => moveMutation.mutate({ id: moving.id, spaceId })}
        />
      )}

      {movingToFolder && (
        <MoveToModal
          title="Move to folder"
          currentTargetId={movingToFolder.folder_id ?? "__none__"}
          targets={[{ id: "__none__", name: "No folder" }, ...(folders ?? [])]}
          submitting={moveToFolderMutation.isPending}
          onClose={() => setMovingToFolder(null)}
          onMove={(folderId) =>
            moveToFolderMutation.mutate({
              id: movingToFolder.id,
              folderId: folderId === "__none__" ? null : folderId,
            })
          }
        />
      )}

      {(creatingFolder || editingFolder) && (
        <CreateFolderModal
          folder={editingFolder}
          submitting={createFolderMutation.isPending || renameFolderMutation.isPending}
          error={createFolderMutation.isError || renameFolderMutation.isError}
          onClose={() => {
            setCreatingFolder(false);
            setEditingFolder(null);
            createFolderMutation.reset();
            renameFolderMutation.reset();
          }}
          onSubmit={(data) => {
            if (editingFolder) {
              renameFolderMutation.mutate({ folderId: editingFolder.id, data });
            } else {
              createFolderMutation.mutate(data);
            }
          }}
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

      {(creatingSubSpace || editingSubSpace) && space && (
        <CreateSpaceModal
          space={editingSubSpace}
          parentSpace={editingSubSpace ? undefined : space}
          submitting={createSubSpaceMutation.isPending || renameSubSpaceMutation.isPending}
          error={createSubSpaceMutation.isError || renameSubSpaceMutation.isError}
          onClose={() => {
            setCreatingSubSpace(false);
            setEditingSubSpace(null);
            createSubSpaceMutation.reset();
            renameSubSpaceMutation.reset();
          }}
          onSubmit={(data) => {
            if (editingSubSpace) {
              renameSubSpaceMutation.mutate({ id: editingSubSpace.id, data });
            } else {
              createSubSpaceMutation.mutate(data);
            }
          }}
        />
      )}
    </div>
  );
}
