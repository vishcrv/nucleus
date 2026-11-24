import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Inbox, Play } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import { useTransitionLinkProps } from "../../lib/routeTransition";
import { useDragReorder } from "../../lib/useDragReorder";
import { SortDropdown } from "../../components/SortDropdown";
import type { Item } from "../../types";
import { EmptyItems } from "../items/components/EmptyItems";
import type { ResolveAction } from "../items/components/ResolveSpaceControls";
import { ResolveSpaceModal } from "../home/components/ResolveSpaceModal";
import { PendingItemCard } from "./components/PendingItemCard";
import "./PendingPage.css";

type PendingSortOption = "recently_saved" | "last_updated" | "custom";

const SORT_OPTIONS: { value: PendingSortOption; label: string }[] = [
  { value: "recently_saved", label: "Recently saved" },
  { value: "last_updated", label: "Last updated" },
  { value: "custom", label: "Custom order" },
];

export function PendingPage() {
  const queryClient = useQueryClient();
  const backLinkProps = useTransitionLinkProps("/");
  const [sort, setSort] = useState<PendingSortOption>("custom");

  // A multi-link paste lands here with the new item ids: sort them one after
  // another (wheel → card → confirm), then fall back to the grid when done.
  const location = useLocation();
  const [batch, setBatch] = useState<string[]>(
    () => (location.state as { batch?: string[] } | null)?.batch ?? [],
  );

  const { data: items, isLoading, isError } = useQuery({
    queryKey: ["items", { status: "pending_space" }],
    queryFn: () => api.getItems({ status: "pending_space" }),
  });

  const sortedItems = useMemo(() => {
    if (!items) return [];
    const sorted = [...items];
    switch (sort) {
      case "last_updated":
        sorted.sort(
          (a, b) =>
            new Date(b.updated_at ?? b.saved_at).getTime() - new Date(a.updated_at ?? a.saved_at).getTime(),
        );
        break;
      case "custom":
        sorted.sort((a, b) => {
          const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
          const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
          if (ao !== bo) return ao - bo;
          return new Date(a.saved_at).getTime() - new Date(b.saved_at).getTime();
        });
        break;
      case "recently_saved":
      default:
        sorted.sort((a, b) => new Date(b.saved_at).getTime() - new Date(a.saved_at).getTime());
        break;
    }
    return sorted;
  }, [items, sort]);

  const batchItem = useMemo(() => {
    const byId = new Map((items ?? []).map((i) => [i.id, i]));
    return batch.map((id) => byId.get(id)).find((i): i is Item => i !== undefined);
  }, [items, batch]);

  const isCustomSort = sort === "custom";
  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => api.reorderItems(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["items"] }),
  });
  const { order, draggingId, getDragProps } = useDragReorder({
    ids: useMemo(() => sortedItems.map((i) => i.id), [sortedItems]),
    enabled: isCustomSort,
    onReorder: (ids) => reorderMutation.mutate(ids),
  });
  const itemById = useMemo(() => new Map(sortedItems.map((i) => [i.id, i])), [sortedItems]);
  const orderedItems = isCustomSort
    ? order.map((id) => itemById.get(id)).filter((i): i is Item => i !== undefined)
    : sortedItems;

  // Optimistic: accept/custom/existing remove the card from Pending now; decline
  // just clears the suggestion in place. Rolls back + reconciles on settle.
  const resolve = useMutation({
    mutationFn: ({ itemId, body }: { itemId: string; body: ResolveAction }) =>
      api.resolveItem(itemId, body),
    ...optimisticList<Item, { itemId: string; body: ResolveAction }>(
      queryClient,
      ["items"],
      ({ itemId, body }) =>
        (list) =>
          body.action === "decline"
            ? list.map((i) => (i.id === itemId ? { ...i, suggested_space: null } : i))
            : list.filter((i) => i.id !== itemId),
      [["spaces"]],
    ),
  });

  const remove = useMutation({
    mutationFn: (itemId: string) => api.deleteItem(itemId),
    ...optimisticList<Item, string>(
      queryClient,
      ["items"],
      (itemId) => (list) => list.filter((i) => i.id !== itemId),
    ),
  });

  // Re-run classification for an item that failed/skipped sorting.
  const retry = useMutation({
    mutationFn: (itemId: string) => api.classifyItem(itemId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });

  return (
    <div className="pending-page">
      <Link to="/" className="pending-back" {...backLinkProps}>
        <ArrowLeft size={16} /> Home
      </Link>

      <header className="pending-header">
        <div className="pending-header-row">
          <h1>Pending</h1>
          {items && items.length > 0 && (
            <div className="pending-header-actions">
              <button
                type="button"
                className="pending-play"
                onClick={() => setBatch(orderedItems.map((i) => i.id))}
              >
                <Play size={14} /> Sort all
              </button>
              <SortDropdown value={sort} options={SORT_OPTIONS} onChange={setSort} />
            </div>
          )}
        </div>
        {items && <p className="pending-count">{items.length} item{items.length === 1 ? "" : "s"} awaiting a space</p>}
      </header>

      {isLoading && <p className="pending-status">Loading…</p>}
      {isError && <p className="pending-status">Couldn't load pending items. Is the backend running?</p>}

      {!isLoading && !isError && items && items.length === 0 && (
        <EmptyItems
          icon={<Inbox size={28} />}
          heading="All caught up"
          text="Everything you've saved has a home. New pending items will show up here."
        />
      )}

      {!isLoading && !isError && items && items.length > 0 && (
        <div className="pending-grid">
          {orderedItems.map((item) => (
            <div
              key={item.id}
              className={isCustomSort ? `sortable-item${draggingId === item.id ? " is-dragging" : ""}` : undefined}
              {...(isCustomSort ? getDragProps(item.id) : {})}
            >
              <PendingItemCard
                item={item}
                resolving={
                  (resolve.isPending && resolve.variables?.itemId === item.id) ||
                  (retry.isPending && retry.variables === item.id)
                }
                onResolve={(body) => resolve.mutate({ itemId: item.id, body })}
                onRetry={() => retry.mutate(item.id)}
                onDelete={() => remove.mutate(item.id)}
              />
            </div>
          ))}
        </div>
      )}

      {batchItem && (
        <ResolveSpaceModal
          key={batchItem.id}
          item={batchItem}
          onClose={() => setBatch([])}
          onResolved={() => setBatch((b) => b.filter((id) => id !== batchItem.id))}
        />
      )}
    </div>
  );
}
