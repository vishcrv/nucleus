import { useLayoutEffect, useRef, useState } from "react";

interface UseDragReorderOptions {
  ids: string[];
  enabled: boolean;
  onReorder: (orderedIds: string[]) => void;
}

const DRAG_THRESHOLD = 5;
const EDGE = 70;
const FLIP = "transform 520ms cubic-bezier(0.25, 1, 0.5, 1)";

/**
 * Pointer-driven drag reordering for a flex/grid list. The real card follows
 * the cursor on a transform every frame (no native drag ghost), siblings FLIP
 * into their new slots, and the nearest scroll container auto-scrolls at its
 * edges. Consumers wrap each item in a plain element carrying `getDragProps(id)`.
 */
export function useDragReorder({ ids, enabled, onReorder }: UseDragReorderOptions) {
  const [order, setOrder] = useState<string[]>(ids);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const nodesRef = useRef(new Map<string, HTMLElement>());
  const prevRectsRef = useRef(new Map<string, DOMRect>());
  const dragIdRef = useRef<string | null>(null);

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

  // FLIP: every moved sibling starts where it was drawn and glides to its new slot.
  // The dragged card is skipped; it is positioned by the pointer loop instead.
  useLayoutEffect(() => {
    for (const [id, node] of nodesRef.current) {
      const prev = prevRectsRef.current.get(id);
      if (!prev || id === dragIdRef.current) continue;
      node.style.transition = "none";
      node.style.transform = "";
      const next = node.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (!dx && !dy) continue;
      node.style.transform = `translate(${dx}px, ${dy}px)`;
      node.getBoundingClientRect();
      node.style.transition = FLIP;
      node.style.transform = "";
    }
    prevRectsRef.current.clear();
  }, [order]);

  function startDrag(id: string, down: PointerEvent) {
    const node = nodesRef.current.get(id);
    if (!node) return;
    const start = node.getBoundingClientRect();
    const grabX = down.clientX - start.left;
    const grabY = down.clientY - start.top;
    const scroller = scrollParent(node);
    let pointer = { x: down.clientX, y: down.clientY };
    let shift = { x: 0, y: 0 };
    let dragging = false;
    let frame = 0;

    const tick = () => {
      frame = requestAnimationFrame(tick);
      autoScroll(scroller, pointer.y);
      // Untransformed slot = drawn rect minus our own offset; re-read each frame
      // because a swap or a scroll moves the slot under the card.
      const rect = node.getBoundingClientRect();
      shift = {
        x: pointer.x - grabX - (rect.left - shift.x),
        y: pointer.y - grabY - (rect.top - shift.y),
      };
      node.style.transform = `translate(${shift.x}px, ${shift.y}px) scale(1.03)`;

      // Pointer over a card's slot = the dragged card takes that slot and the
      // cards between shift one place to fill the gap. In a gap: nothing moves.
      const overId = slotAt(pointer.x, pointer.y);
      if (!overId || overId === id) return;
      const prev = orderRef.current;
      const from = prev.indexOf(id);
      const to = prev.indexOf(overId);
      if (from === -1 || to === -1) return;
      prevRectsRef.current.clear();
      for (const [nid, n] of nodesRef.current) prevRectsRef.current.set(nid, n.getBoundingClientRect());
      const next = [...prev];
      next.splice(from, 1);
      next.splice(to, 0, id);
      orderRef.current = next;
      setOrder(next);
    };

    const onMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (dragging) return;
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < DRAG_THRESHOLD) return;
      dragging = true;
      dragIdRef.current = id;
      setDraggingId(id);
      node.style.transition = "none";
      node.style.zIndex = "20";
      node.style.pointerEvents = "none";
      node.style.willChange = "transform";
      document.body.style.userSelect = "none";
      document.body.style.cursor = "grabbing";
      frame = requestAnimationFrame(tick);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (!dragging) return;
      cancelAnimationFrame(frame);
      // A drag isn't a click: swallow the click the browser fires after pointerup.
      window.addEventListener("click", stop, true);
      setTimeout(() => window.removeEventListener("click", stop, true), 0);
      node.style.transition = FLIP;
      node.style.transform = "";
      node.style.pointerEvents = "";
      node.style.willChange = "";
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      node.addEventListener("transitionend", () => (node.style.zIndex = ""), { once: true });
      dragIdRef.current = null;
      setDraggingId(null);
      onReorderRef.current(orderRef.current);
    };
    const stop = (e: Event) => e.stopPropagation();

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  // Hit-tests the slots cards rest in, not where they're drawn mid-slide, so a
  // card gliding past the pointer can't trigger a swap back.
  function slotAt(x: number, y: number) {
    for (const [id, node] of nodesRef.current) {
      const r = slotRect(node);
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
    }
    return null;
  }

  function getDragProps(id: string) {
    if (!enabled) return {};
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0 || (e.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
        startDrag(id, e.nativeEvent);
      },
      // Stops the browser's own image/link drag from hijacking the gesture.
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
      ref: (node: HTMLElement | null) => {
        if (node) nodesRef.current.set(id, node);
        else nodesRef.current.delete(id);
      },
    };
  }

  return { order, draggingId, getDragProps };
}

function scrollParent(node: HTMLElement): HTMLElement {
  for (let el = node.parentElement; el; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
  }
  return document.scrollingElement as HTMLElement;
}

/** Scrolls faster the deeper the pointer sits in the top/bottom edge band. */
function autoScroll(scroller: HTMLElement, y: number) {
  const box = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
  if (y < box.top + EDGE) scroller.scrollTop -= Math.ceil(((box.top + EDGE - y) / EDGE) * 14);
  else if (y > box.bottom - EDGE) scroller.scrollTop += Math.ceil(((y - box.bottom + EDGE) / EDGE) * 14);
}

/** Where the node sits in layout: its drawn rect with the current transform (translate + centred scale) undone. */
function slotRect(node: HTMLElement) {
  const r = node.getBoundingClientRect();
  const t = getComputedStyle(node).transform;
  const m = t === "none" ? new DOMMatrix() : new DOMMatrix(t);
  const w = node.offsetWidth;
  const h = node.offsetHeight;
  const left = r.left - m.e + ((m.a - 1) * w) / 2;
  const top = r.top - m.f + ((m.d - 1) * h) / 2;
  return { left, top, right: left + w, bottom: top + h };
}
