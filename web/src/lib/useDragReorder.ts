import { useLayoutEffect, useRef, useState } from "react";

interface UseDragReorderOptions {
  ids: string[];
  enabled: boolean;
  onReorder: (orderedIds: string[]) => void;
}

/**
 * Native HTML5 drag-and-drop reordering for a flex/grid list, with a FLIP
 * animation so siblings visibly slide open a gap instead of snapping.
 * Consumers wrap each item in a plain element carrying `getDragProps(id)`.
 */
export function useDragReorder({ ids, enabled, onReorder }: UseDragReorderOptions) {
  const [order, setOrder] = useState<string[]>(ids);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);
  // Native dragover fires continuously (many times a second) while the
  // pointer sits over the same target, not just once on entry — without
  // this guard every one of those events re-runs the swap, and since a
  // swap moves the target out from under the pointer, the very next event
  // swaps it right back, producing rapid left/right flicker in a grid.
  const lastOverIdRef = useRef<string | null>(null);
  const nodesRef = useRef(new Map<string, HTMLElement>());
  const prevRectsRef = useRef(new Map<string, DOMRect>());

  // Stay in sync with the underlying list (filter change, new/removed item)
  // without discarding in-progress drag order.
  useLayoutEffect(() => {
    setOrder((prev) => {
      const incomingSet = new Set(ids);
      const kept = prev.filter((id) => incomingSet.has(id));
      const prevSet = new Set(prev);
      const added = ids.filter((id) => !prevSet.has(id));
      const next = [...kept, ...added];
      const unchanged = next.length === prev.length && next.every((id, i) => id === prev[i]);
      return unchanged ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(",")]);

  useLayoutEffect(() => {
    for (const [id, node] of nodesRef.current) {
      const prev = prevRectsRef.current.get(id);
      if (!prev) continue;
      const next = node.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (dx || dy) {
        node.style.transition = "none";
        node.style.transform = `translate(${dx}px, ${dy}px)`;
        node.getBoundingClientRect();
        node.style.transition = "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)";
        node.style.transform = "";
      }
    }
    prevRectsRef.current.clear();
  }, [order]);

  function captureRects() {
    prevRectsRef.current.clear();
    for (const [id, node] of nodesRef.current) {
      prevRectsRef.current.set(id, node.getBoundingClientRect());
    }
  }

  function getDragProps(id: string) {
    if (!enabled) return {};
    return {
      draggable: true,
      onDragStart: () => {
        dragIdRef.current = id;
        lastOverIdRef.current = id;
        setDraggingId(id);
        // The browser snapshots the drag ghost synchronously at dragstart,
        // before this task queue turn — hiding the source a tick later
        // leaves that ghost following the cursor while the source's own
        // grid cell shows as an empty gap (not display:none, so the cell
        // stays reserved instead of collapsing).
        const node = nodesRef.current.get(id);
        if (node) {
          setTimeout(() => {
            node.style.visibility = "hidden";
          }, 0);
        }
      },
      onDragOver: (e: React.DragEvent) => {
        const draggedId = dragIdRef.current;
        if (!draggedId || draggedId === id) return;
        e.preventDefault();
        // Already swapped for this target — later events while still
        // hovering it are just dragover noise, not a new crossing.
        if (lastOverIdRef.current === id) return;
        lastOverIdRef.current = id;
        setOrder((prev) => {
          const from = prev.indexOf(draggedId);
          const to = prev.indexOf(id);
          if (from === -1 || to === -1 || from === to) return prev;
          captureRects();
          const next = [...prev];
          next.splice(from, 1);
          next.splice(to, 0, draggedId);
          return next;
        });
      },
      // Un-stick the "already swapped here" guard once the pointer actually
      // leaves this card, so swapping straight back onto it (e.g. moving
      // one cell forward then immediately back) isn't silently ignored.
      onDragLeave: () => {
        if (lastOverIdRef.current === id) lastOverIdRef.current = null;
      },
      onDrop: (e: React.DragEvent) => e.preventDefault(),
      onDragEnd: () => {
        const node = nodesRef.current.get(id);
        if (node) node.style.visibility = "";
        dragIdRef.current = null;
        lastOverIdRef.current = null;
        setDraggingId(null);
        onReorder(order);
      },
      ref: (node: HTMLElement | null) => {
        if (node) nodesRef.current.set(id, node);
        else nodesRef.current.delete(id);
      },
    };
  }

  return { order, draggingId, getDragProps };
}
