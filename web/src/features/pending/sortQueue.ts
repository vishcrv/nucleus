import type { Item } from "../../types";

/** Custom order: explicit sort_order first, then oldest saved — the order Sort-all walks. */
export function byCustomOrder(a: Item, b: Item) {
  const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
  const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
  if (ao !== bo) return ao - bo;
  return new Date(a.saved_at).getTime() - new Date(b.saved_at).getTime();
}

/** Full pending order with `id` moved last — sent whole to /reorder so indices never collide. */
export function skipToEnd(order: string[], id: string): string[] {
  return [...order.filter((x) => x !== id), id];
}

// Sort-all left open (closed mid-queue) → Pending reopens it on the next visit.
const RESUME_KEY = "nucleus.sortAll.unfinished";

export function readResume(): boolean {
  try {
    return localStorage.getItem(RESUME_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeResume(on: boolean) {
  try {
    if (on) localStorage.setItem(RESUME_KEY, "1");
    else localStorage.removeItem(RESUME_KEY);
  } catch {
    // storage blocked: resume just won't survive a reload
  }
}

/**
 * What Sort-all shows: the pass's ids still pending, and which one is on screen.
 * `cursor` only moves when peeking (‹ ›), so filing/skipping the current item
 * leaves it pointing at the next one; past the end it clamps to the last.
 */
export function queueView(ids: string[], pending: Set<string>, cursor: number) {
  const live = ids.filter((id) => pending.has(id));
  const index = Math.max(0, Math.min(cursor, live.length - 1));
  return { live, index, current: live[index] as string | undefined };
}
