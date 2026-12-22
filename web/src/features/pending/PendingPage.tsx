import { useEffect, useMemo, useRef, useState } from "react";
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
import { byCustomOrder, queueView, readResume, skipToEnd, writeResume } from "./sortQueue";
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

  // Sort-all walks pending items one by one (wheel → card → confirm). One pass:
  // filed/discarded/skipped ids leave `ids`; skipped ones also move to the end
  // of the saved order, so the next pass starts at the first untouched item.
  // ‹ › only move `cursor` (peek), leaving the item in the pass.
  const location = useLocation();
  const [session, setSession] = useState<{ ids: string[]; skipped: number; cursor: number } | null>(null);
  const [doneSkipped, setDoneSkipped] = useState<number | null>(null);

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
        sorted.sort(byCustomOrder);
        break;
      case "recently_saved":
      default:
        sorted.sort((a, b) => new Date(b.saved_at).getTime() - new Date(a.saved_at).getTime());
        break;
    }
    return sorted;
  }, [items, sort]);

  const queueIds = useMemo(() => [...(items ?? [])].sort(byCustomOrder).map((i) => i.id), [items]);

  const view = useMemo(() => {
    if (!session) return null;
    return queueView(session.ids, new Set((items ?? []).map((i) => i.id)), session.cursor);
  }, [items, session]);
  const batchItem = view?.current ? items?.find((i) => i.id === view.current) : undefined;

  function startSort(ids: string[]) {
    writeResume(true);
    setDoneSkipped(null);
    setSession({ ids, skipped: 0, cursor: 0 });
  }

  function dropFromSession(id: string, skipped: boolean) {
    setSession((s) => s && { ...s, ids: s.ids.filter((x) => x !== id), skipped: s.skipped + (skipped ? 1 : 0) });
  }

  function peek(step: 1 | -1) {
    setSession((s) => s && view && { ...s, cursor: Math.max(0, Math.min(view.index + step, view.live.length - 1)) });
  }

  // First load: a multi-link paste from Home starts its batch; otherwise reopen
  // a Sort-all that was closed mid-queue.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current || !items) return;
    startedRef.current = true;
    const pasted = (location.state as { batch?: string[] } | null)?.batch;
    if (pasted?.length) startSort(pasted);
    else if (readResume()) {
      if (items.length) startSort(queueIds);
      else writeResume(false);
    }
  }, [items, location.state, queueIds]);

  // Pass finished (nothing left in it that's still pending).
  useEffect(() => {
    if (!session || !items || batchItem) return;
    writeResume(false);
    setDoneSkipped(session.skipped);
    setSession(null);
  }, [session, items, batchItem]);

  // Optimistic so a quick second skip builds on the first; one scope so the
  // requests land in order and a stale order can't overwrite a newer one.
  const skip = useMutation({
    scope: { id: "pending-order" },
    mutationFn: (ids: string[]) => api.reorderItems(ids),
    ...optimisticList<Item, string[]>(queryClient, ["items"], (ids) => (list) => {
      const pos = new Map(ids.map((id, i) => [id, i]));
      return list.map((i) => (pos.has(i.id) ? { ...i, sort_order: pos.get(i.id)! } : i));
    }),
  });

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
                onClick={() => startSort(queueIds)}
              >
                <Play size={14} /> Sort all
              </button>
              <SortDropdown value={sort} options={SORT_OPTIONS} onChange={setSort} />
            </div>
          )}
        </div>
        {items && (
          <p className="pending-count">
            {items.length} item{items.length === 1 ? "" : "s"} awaiting a space
            {doneSkipped !== null && ` · Sort-all done${doneSkipped ? `, ${doneSkipped} skipped` : ""}`}
          </p>
        )}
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
          position={view ? { index: view.index, total: view.live.length } : undefined}
          onPeek={peek}
          // Closing mid-queue leaves the resume flag set, so Pending reopens here next visit.
          onClose={() => setSession(null)}
          onResolved={() => dropFromSession(batchItem.id, false)}
          onSkip={() => {
            skip.mutate(skipToEnd(queueIds, batchItem.id));
            dropFromSession(batchItem.id, true);
          }}
        />
      )}
    </div>
  );
}
