import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Search } from "lucide-react";
import Lenis from "lenis";
import { api } from "../../lib/api";
import type { Space } from "../../types";
import { SortDropdown } from "../../components/SortDropdown";
import { useDragReorder } from "../../lib/useDragReorder";
import { SpaceGrid } from "./components/SpaceGrid";
import { EmptyItems } from "../items/components/EmptyItems";
import { CreateSpaceModal } from "./components/CreateSpaceModal";
import { SORT_OPTIONS, type SpaceSortOption } from "./types";
import "./SpacesPage.css";

export function SpacesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: allSpaces, isLoading, isError } = useQuery({
    queryKey: ["spaces"],
    queryFn: () => api.getSpaces(),
  });
  // Sub-spaces have their own detail-page rail; keep them out of the top-level grid.
  const spaces = useMemo(() => allSpaces?.filter((s) => !s.parent_space_id), [allSpaces]);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SpaceSortOption>("custom");
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [archived, setArchived] = useState<Set<string>>(new Set());
  const [modalTarget, setModalTarget] = useState<Space | null | "new">(null);

  // Eased wheel scrolling for the card area (Lenis lerps toward the wheel target).
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lenis = new Lenis({ wrapper: scrollRef.current!, content: scrollContentRef.current!, lerp: 0.12, autoRaf: true });
    return () => lenis.destroy();
  }, []);

  useEffect(() => {
    if ((location.state as { openCreate?: boolean } | null)?.openCreate) {
      setModalTarget("new");
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description: string; color?: string | null; pattern?: string | null }) =>
      api.createSpace({ name: data.name, description: data.description || undefined, color: data.color, pattern: data.pattern }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setModalTarget(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { name: string; description: string; color?: string | null; pattern?: string | null };
    }) => api.updateSpace(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setModalTarget(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteSpace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => api.reorderSpaces(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });

  function closeModal() {
    setModalTarget(null);
    createMutation.reset();
    updateMutation.reset();
  }

  function toggleFavorite(id: string) {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleArchive(id: string) {
    setArchived((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const visibleSpaces = useMemo(() => {
    if (!spaces) return [];
    const query = search.trim().toLowerCase();

    const filtered = spaces.filter((space) => {
      if (archived.has(space.id)) return false;
      if (query && !space.name.toLowerCase().includes(query)) return false;
      return true;
    });

    const sorted = [...filtered];
    switch (sort) {
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "recently_created":
        sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        break;
      case "favorites":
        sorted.sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));
        break;
      case "custom":
        sorted.sort((a, b) => {
          const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
          const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
          if (ao !== bo) return ao - bo;
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        });
        break;
      case "last_updated":
      default:
        sorted.sort(
          (a, b) =>
            new Date(b.updated_at ?? b.created_at).getTime() -
            new Date(a.updated_at ?? a.created_at).getTime(),
        );
        break;
    }
    return sorted;
  }, [spaces, search, sort, archived, favorites]);

  const isCustomSort = sort === "custom";

  // The divider's position is just an index into the custom-sorted id list —
  // persisted the same way as everything else in Settings.
  const { data: dividerSetting, isLoading: dividerLoading } = useQuery({
    queryKey: ["settings", "spaces_divider_index"],
    queryFn: () => api.getSetting<number>("spaces_divider_index"),
    enabled: isCustomSort,
  });
  const setDividerMutation = useMutation({
    mutationFn: (index: number) => api.setSetting("spaces_divider_index", index),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "spaces_divider_index"] }),
  });

  const DIVIDER_ID = "__divider__";
  // The drag hook adopts whatever `ids` it's first given as its order, then
  // only ever adds/removes ids from that — it never re-sorts on a later
  // prop change. So if spaces load before the divider setting does, it'd
  // seed on a divider-less list, and the divider would land at the very end
  // once it finally arrives instead of its saved spot. Stay at an empty list
  // (not the spaces-only list) until BOTH are loaded, so there's exactly one
  // transition: empty → the fully correct, divider-included order.
  const dividerReady = !isCustomSort || (!dividerLoading && !isLoading);
  const idsWithDivider = useMemo(() => {
    if (!isCustomSort) return visibleSpaces.map((s) => s.id);
    if (!dividerReady) return [];
    const ids = visibleSpaces.map((s) => s.id);
    const index = Math.max(0, Math.min(dividerSetting?.value ?? ids.length, ids.length));
    ids.splice(index, 0, DIVIDER_ID);
    return ids;
  }, [visibleSpaces, isCustomSort, dividerReady, dividerSetting]);

  const { order, draggingId, getDragProps } = useDragReorder({
    ids: idsWithDivider,
    enabled: isCustomSort && dividerReady,
    onReorder: (fullOrder) => {
      const dividerIndex = fullOrder.indexOf(DIVIDER_ID);
      reorderMutation.mutate(fullOrder.filter((id) => id !== DIVIDER_ID));
      setDividerMutation.mutate(dividerIndex);
    },
  });
  const spaceById = useMemo(() => new Map(visibleSpaces.map((s) => [s.id, s])), [visibleSpaces]);
  const orderedVisibleSpaces = isCustomSort
    ? order.map((id) => spaceById.get(id)).filter((s): s is Space => s !== undefined)
    : visibleSpaces;

  const dividerIndexInOrder = order.indexOf(DIVIDER_ID);
  const showDivider = isCustomSort && dividerReady && dividerIndexInOrder !== -1;
  const aboveDivider = showDivider
    ? order.slice(0, dividerIndexInOrder).map((id) => spaceById.get(id)).filter((s): s is Space => s !== undefined)
    : orderedVisibleSpaces;
  const belowDivider = showDivider
    ? order.slice(dividerIndexInOrder + 1).map((id) => spaceById.get(id)).filter((s): s is Space => s !== undefined)
    : [];

  const editingSpace = modalTarget && modalTarget !== "new" ? modalTarget : null;

  return (
    <div className="spaces-page">
      <header className="spaces-header">
        <h1 className="spaces-title">Spaces</h1>
        <div className="spaces-toolbar">
          <div className="spaces-search">
            <Search size={15} className="spaces-search-icon" />
            <input
              type="text"
              placeholder="Search spaces..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <SortDropdown value={sort} options={SORT_OPTIONS} onChange={setSort} />
          <button type="button" className="btn-primary btn-sm" onClick={() => setModalTarget("new")}>
            New Space
          </button>
        </div>
      </header>

      <div className="spaces-scroll" ref={scrollRef}>
      <div ref={scrollContentRef}>
      {isLoading && <p className="spaces-status">Loading spaces…</p>}
      {isError && <p className="spaces-status">Couldn't load spaces. Is the backend running?</p>}

      {!isLoading && !isError && visibleSpaces.length === 0 && (
        <EmptyItems
          icon={<Layers size={28} />}
          heading="No spaces yet"
          text="Create your first space to start organizing your work."
          action={
            <button type="button" className="btn-primary" onClick={() => setModalTarget("new")}>
              Create Space
            </button>
          }
        />
      )}

      {!isLoading && !isError && visibleSpaces.length > 0 && !showDivider && (
        <SpaceGrid
          spaces={orderedVisibleSpaces}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onEdit={(space) => setModalTarget(space)}
          onArchive={toggleArchive}
          onDelete={(id) => deleteMutation.mutate(id)}
          dragEnabled={isCustomSort}
          getDragProps={getDragProps}
          draggingId={draggingId}
        />
      )}

      {!isLoading && !isError && visibleSpaces.length > 0 && showDivider && (
        <>
          <SpaceGrid
            spaces={aboveDivider}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onEdit={(space) => setModalTarget(space)}
            onArchive={toggleArchive}
            onDelete={(id) => deleteMutation.mutate(id)}
            dragEnabled
            getDragProps={getDragProps}
            draggingId={draggingId}
          />
          <div
            className={`spaces-divider${draggingId === DIVIDER_ID ? " is-dragging" : ""}`}
            title="Drag to move this line — drag a space above or below it to split it into its own section"
            {...getDragProps(DIVIDER_ID)}
          />
          <SpaceGrid
            spaces={belowDivider}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onEdit={(space) => setModalTarget(space)}
            onArchive={toggleArchive}
            onDelete={(id) => deleteMutation.mutate(id)}
            dragEnabled
            getDragProps={getDragProps}
            draggingId={draggingId}
          />
        </>
      )}
      </div>
      </div>

      {modalTarget && (
        <CreateSpaceModal
          space={editingSpace}
          submitting={createMutation.isPending || updateMutation.isPending}
          error={createMutation.isError || updateMutation.isError}
          onClose={closeModal}
          onSubmit={(data) => {
            if (editingSpace) {
              updateMutation.mutate({ id: editingSpace.id, data });
            } else {
              createMutation.mutate(data);
            }
          }}
        />
      )}
    </div>
  );
}
