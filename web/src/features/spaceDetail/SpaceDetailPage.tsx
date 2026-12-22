import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import { buildSpaceMoveTargets, MAX_SPACE_DEPTH, spaceChain, spaceSubtree } from "../../lib/moveTargets";
import { useDragReorder } from "../../lib/useDragReorder";
import { SortDropdown } from "../../components/SortDropdown";
import type { Folder, Item, Space } from "../../types";
import { ItemGrid } from "../items/components/ItemGrid";
import { EditItemModal } from "../items/components/EditItemModal";
import { ItemDetailModal } from "../items/components/ItemDetailModal";
import { AddModal } from "../items/components/AddModal";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyItems } from "../items/components/EmptyItems";
import { FolderRail } from "./components/FolderRail";
import { CreateFolderModal } from "./components/CreateFolderModal";
import { SubSpaceGrid } from "./components/SubSpaceGrid";
import { CreateSpaceModal } from "../spaces/components/CreateSpaceModal";
import "./SpaceDetailPage.css";

type ItemSortOption = "last_updated" | "recently_saved" | "caption" | "custom";

const ITEM_SORT_OPTIONS: { value: ItemSortOption; label: string }[] = [
  { value: "last_updated", label: "Last updated" },
  { value: "recently_saved", label: "Recently saved" },
  { value: "caption", label: "Name (A-Z)" },
  { value: "custom", label: "Custom order" },
];

export function SpaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const rawNavigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState<ItemSortOption>("custom");
  const [groupedByFolder, setGroupedByFolder] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);

  // Deep-link from the graph view (?folder=<id>) opens straight into that folder.
  const [activeFolderId, setActiveFolderId] = useState<string | "all">(() => searchParams.get("folder") ?? "all");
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
  const subSpaces = useMemo(() => {
    const list = (spaces ?? []).filter((s) => s.parent_space_id === id);
    return [...list].sort((a, b) => {
      const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
      const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
  }, [spaces, id]);

  const reorderSubSpacesMutation = useMutation({
    mutationFn: (ids: string[]) => api.reorderSpaces(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["spaces"] }),
  });
  const {
    order: subSpaceOrder,
    draggingId: draggingSubSpaceId,
    getDragProps: getSubSpaceDragProps,
  } = useDragReorder({
    ids: useMemo(() => subSpaces.map((s) => s.id), [subSpaces]),
    enabled: true,
    onReorder: (ids) => reorderSubSpacesMutation.mutate(ids),
  });
  const subSpaceById = useMemo(() => new Map(subSpaces.map((s) => [s.id, s])), [subSpaces]);
  const orderedSubSpaces = subSpaceOrder
    .map((sid) => subSpaceById.get(sid))
    .filter((s): s is Space => s !== undefined);

  const moveTargets = useMemo(() => buildSpaceMoveTargets(spaces), [spaces]);
  const moveToFolderTargets = useMemo(
    () => [{ id: "__none__", name: "No folder" }, ...(folders ?? [])],
    [folders],
  );

  // Spaces a sub-space can be re-parented under: not itself or anything inside
  // it, and only where its whole subtree still fits MAX_SPACE_DEPTH. Plus an
  // option to promote it back to top-level.
  const canNest = spaceChain(spaces, id).length < MAX_SPACE_DEPTH;
  const getSubSpaceMoveTargets = (sub: Space) => {
    const inside = spaceSubtree(spaces, sub.id);
    const insideIds = new Set(inside.map((s) => s.id));
    const height = Math.max(...inside.map((s) => spaceChain(spaces, s.id).length)) - spaceChain(spaces, sub.id).length + 1;
    const targets = buildSpaceMoveTargets(spaces).filter(
      (s) => !insideIds.has(s.id) && s.id !== id && spaceChain(spaces, s.id).length + height <= MAX_SPACE_DEPTH,
    );
    return [{ id: "__top__", name: "Top-level (no parent)" }, ...targets];
  };

  const moveSubSpaceMutation = useMutation({
    mutationFn: ({ subSpaceId, parentSpaceId }: { subSpaceId: string; parentSpaceId: string | null }) =>
      api.updateSpace(subSpaceId, { parent_space_id: parentSpaceId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["spaces"] }),
  });

  const createSubSpaceMutation = useMutation({
    mutationFn: (data: {
      name: string;
      description: string;
      parent_space_id?: string;
      color?: string | null;
      pattern?: string | null;
    }) => api.createSpace(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setCreatingSubSpace(false);
    },
  });

  const renameSubSpaceMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { name: string; description: string; color?: string | null; pattern?: string | null };
    }) => api.updateSpace(id, data),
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

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => api.reorderItems(ids),
    onSuccess: () => invalidate(),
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
  });

  const addMutation = useMutation({
    mutationFn: (url: string) => api.saveUrl(url, id),
    onSuccess: () => {
      invalidate();
      setAdding(false);
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: () => api.createNote({ space_id: id }),
    onSuccess: (item) => {
      invalidate();
      setAdding(false);
      setDetail(item);
    },
  });

  // Notes auto-save from the detail modal — fire-and-forget (notes aren't shown
  // on the grid, so no need to refetch on every keystroke). Freshness is
  // restored by the invalidate() when the modal closes.
  const notesMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      api.updateItem(id, { notes }),
  });

  // Note-card heading/description auto-save the same way as notes.
  const noteFieldsMutation = useMutation({
    mutationFn: ({ id, caption, description }: { id: string; caption: string; description: string }) =>
      api.updateItem(id, { caption, description }),
  });

  const uploadImagesMutation = useMutation({
    mutationFn: ({ id, files }: { id: string; files: File[] }) => api.uploadItemImages(id, files),
    onSuccess: (images) => {
      setDetail((prev) => (prev ? { ...prev, images } : prev));
    },
  });

  const deleteImageMutation = useMutation({
    mutationFn: ({ id, imageId }: { id: string; imageId: string }) => api.deleteItemImage(id, imageId),
    onSuccess: (_data, { imageId }) => {
      setDetail((prev) => (prev ? { ...prev, images: (prev.images ?? []).filter((img) => img.id !== imageId) } : prev));
    },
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

  // Moving a folder takes its items with it (they carry their own space_id,
  // handled server-side) — so both the folder list and the item list need
  // to refresh, plus the cross-space folder cache the home search bar uses.
  const moveFolderMutation = useMutation({
    mutationFn: ({ folderId, spaceId }: { folderId: string; spaceId: string }) =>
      api.updateFolder(folderId, { space_id: spaceId }),
    onSuccess: (_, { folderId }) => {
      invalidateFolders();
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["folders", "all"] });
      setActiveFolderId((current) => (current === folderId ? "all" : current));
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

  const shown = useMemo(() => {
    const list = showArchived ? archived : active;
    const sorted = [...list];
    switch (sort) {
      case "recently_saved":
        sorted.sort((a, b) => new Date(b.saved_at).getTime() - new Date(a.saved_at).getTime());
        break;
      case "caption":
        sorted.sort((a, b) => (a.caption ?? "").localeCompare(b.caption ?? ""));
        break;
      case "custom":
        sorted.sort((a, b) => {
          const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
          const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
          if (ao !== bo) return ao - bo;
          return new Date(a.saved_at).getTime() - new Date(b.saved_at).getTime();
        });
        break;
      case "last_updated":
      default:
        sorted.sort(
          (a, b) => new Date(b.updated_at ?? b.saved_at).getTime() - new Date(a.updated_at ?? a.saved_at).getTime(),
        );
        break;
    }
    return sorted;
  }, [showArchived, archived, active, sort]);

  const isCustomSort = sort === "custom" && !groupedByFolder;
  const { order, draggingId, getDragProps } = useDragReorder({
    ids: useMemo(() => shown.map((i) => i.id), [shown]),
    enabled: isCustomSort,
    onReorder: (ids) => reorderMutation.mutate(ids),
  });
  const shownById = useMemo(() => new Map(shown.map((i) => [i.id, i])), [shown]);
  const orderedShown = isCustomSort
    ? order.map((id) => shownById.get(id)).filter((i): i is Item => i !== undefined)
    : shown;

  // Group-by-folder view: every shown item appears under its own folder's
  // heading (creation order, matching FolderRail), with an "No folder"
  // bucket last for items that aren't filed into one.
  const folderGroups = useMemo(() => {
    if (!groupedByFolder) return [];
    const byFolder = new Map<string, Item[]>();
    for (const item of shown) {
      const key = item.folder_id ?? "__none__";
      const arr = byFolder.get(key) ?? [];
      arr.push(item);
      byFolder.set(key, arr);
    }
    const named: [string, Item[]][] = (folders ?? [])
      .filter((f) => byFolder.has(f.id))
      .map((f) => [f.name, byFolder.get(f.id)!]);
    const none = byFolder.get("__none__");
    const noneGroup: [string, Item[]][] = none && none.length ? [["No folder", none]] : [];
    return [...named, ...noneGroup];
  }, [groupedByFolder, shown, folders]);

  return (
    <div className="space-detail-page">
      <header className="space-detail-header">
        <h1
          className="space-detail-title-link"
          role="button"
          tabIndex={0}
          onClick={() => {
            document.documentElement.dataset.direction = "back";
            rawNavigate(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              document.documentElement.dataset.direction = "back";
              rawNavigate(-1);
            }
          }}
        >
          {space?.name ?? "Space"}
        </h1>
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
          <div className="space-detail-actions">
            {shown.length > 0 && (
              <SortDropdown value={sort} options={ITEM_SORT_OPTIONS} onChange={setSort} />
            )}
            {(folders ?? []).length > 0 && (
              <button
                type="button"
                className={`space-detail-group-toggle${groupedByFolder ? " is-active" : ""}`}
                onClick={() => setGroupedByFolder((g) => !g)}
                title="Group by folder"
              >
                <Layers size={16} /> Group by folder
              </button>
            )}
            {canNest && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setCreatingSubSpace(true)}
              >
                <Plus size={16} /> New sub-space
              </button>
            )}
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => setAdding(true)}
            >
              <Plus size={16} /> Add
            </button>
          </div>
        </div>
      </header>

      {canNest && (
        <SubSpaceGrid
          subSpaces={orderedSubSpaces}
          onRename={setEditingSubSpace}
          onDelete={setDeletingSubSpace}
          getMoveTargets={getSubSpaceMoveTargets}
          onMove={(subSpace, targetId) =>
            moveSubSpaceMutation.mutate({
              subSpaceId: subSpace.id,
              parentSpaceId: targetId === "__top__" ? null : targetId,
            })
          }
          getDragProps={getSubSpaceDragProps}
          draggingId={draggingSubSpaceId}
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
        moveTargets={moveTargets}
        currentSpaceId={id}
        onMove={(folder, spaceId) => moveFolderMutation.mutate({ folderId: folder.id, spaceId })}
      />

      {isLoading && <p className="space-detail-status">Loading…</p>}
      {isError && <p className="space-detail-status">Couldn't load items. Is the backend running?</p>}

      {!isLoading &&
        !isError &&
        shown.length === 0 &&
        (showArchived || (subSpaces.length === 0 && (folders ?? []).length === 0)) && (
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

      {!isLoading && !isError && shown.length > 0 && !groupedByFolder && (
        <ItemGrid
          items={orderedShown}
          onOpen={setDetail}
          onEdit={setEditing}
          moveTargets={spaces ?? []}
          onMoveToSpace={(item, spaceId) => moveMutation.mutate({ id: item.id, spaceId })}
          moveToFolderTargets={moveToFolderTargets}
          onMoveToFolder={(item, folderId) =>
            moveToFolderMutation.mutate({ id: item.id, folderId: folderId === "__none__" ? null : folderId })
          }
          onArchive={handleArchive}
          onDelete={setDeleting}
          dragEnabled={isCustomSort}
          getDragProps={getDragProps}
          draggingId={draggingId}
        />
      )}

      {!isLoading && !isError && shown.length > 0 && groupedByFolder && (
        <div className="space-detail-groups">
          {folderGroups.map(([label, groupItems]) => (
            <section key={label} className="space-detail-group">
              <h2 className="space-detail-group-heading">{label}</h2>
              <ItemGrid
                items={groupItems}
                onOpen={setDetail}
                onEdit={setEditing}
                moveTargets={spaces ?? []}
                onMoveToSpace={(item, spaceId) => moveMutation.mutate({ id: item.id, spaceId })}
                moveToFolderTargets={moveToFolderTargets}
                onMoveToFolder={(item, folderId) =>
                  moveToFolderMutation.mutate({ id: item.id, folderId: folderId === "__none__" ? null : folderId })
                }
                onArchive={handleArchive}
                onDelete={setDeleting}
              />
            </section>
          ))}
        </div>
      )}

      {detail && (
        <ItemDetailModal
          item={detail}
          onClose={() => {
            setDetail(null);
            invalidate();
          }}
          onSaveNotes={(notes) => notesMutation.mutate({ id: detail.id, notes })}
          onSaveNoteFields={(data) => noteFieldsMutation.mutate({ id: detail.id, ...data })}
          onUploadImages={(files) => uploadImagesMutation.mutate({ id: detail.id, files })}
          onDeleteImage={(imageId) => deleteImageMutation.mutate({ id: detail.id, imageId })}
          uploadingImages={uploadImagesMutation.isPending}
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
        <AddModal
          spaceName={space?.name ?? "this space"}
          submittingUrl={addMutation.isPending}
          submittingNote={createNoteMutation.isPending}
          errorUrl={addMutation.isError}
          errorNote={createNoteMutation.isError}
          onClose={() => {
            setAdding(false);
            addMutation.reset();
            createNoteMutation.reset();
          }}
          onSubmitUrl={(url) => addMutation.mutate(url)}
          onSubmitNote={() => createNoteMutation.mutate()}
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
          submitting={updateMutation.isPending}
          error={updateMutation.isError}
          onClose={() => {
            setEditing(null);
            updateMutation.reset();
          }}
          onSubmit={(data) => updateMutation.mutate({ id: editing.id, data })}
          onThumbnailUploaded={invalidate}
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
