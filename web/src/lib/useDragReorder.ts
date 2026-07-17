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
      const unchanged = next.length === ids.length && next.every((id, i) => id === ids[i]);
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
        node.style.transition = "transform 220ms ease";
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
        setDraggingId(id);
      },
      onDragOver: (e: React.DragEvent) => {
        const draggedId = dragIdRef.current;
        if (!draggedId || draggedId === id) return;
        e.preventDefault();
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
      onDrop: (e: React.DragEvent) => e.preventDefault(),
      onDragEnd: () => {
        dragIdRef.current = null;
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
