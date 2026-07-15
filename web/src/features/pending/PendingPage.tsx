import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Inbox } from "lucide-react";
import { api } from "../../lib/api";
import { optimisticList } from "../../lib/optimistic";
import type { Item } from "../../types";
import { EmptyItems } from "../items/components/EmptyItems";
import type { ResolveAction } from "../items/components/ResolveSpaceControls";
import { PendingItemCard } from "./components/PendingItemCard";
import "./PendingPage.css";

export function PendingPage() {
  const queryClient = useQueryClient();

  const { data: items, isLoading, isError } = useQuery({
    queryKey: ["items", { status: "pending_space" }],
    queryFn: () => api.getItems({ status: "pending_space" }),
  });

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

  return (
    <div className="pending-page">
      <Link to="/" className="pending-back">
        <ArrowLeft size={16} /> Home
      </Link>

      <header className="pending-header">
        <h1>Pending</h1>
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
          {items.map((item) => (
            <PendingItemCard
              key={item.id}
              item={item}
              resolving={resolve.isPending && resolve.variables?.itemId === item.id}
              onResolve={(body) => resolve.mutate({ itemId: item.id, body })}
              onDelete={() => remove.mutate(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
