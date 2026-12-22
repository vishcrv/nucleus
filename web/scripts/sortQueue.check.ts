// Sort-all queue check. Run: ../backend/node_modules/.bin/tsx scripts/sortQueue.check.ts
import assert from "node:assert/strict";
import type { Item } from "../src/types";
import { byCustomOrder, queueView, readResume, skipToEnd, writeResume } from "../src/features/pending/sortQueue";

const mk = (id: string, sort_order: number | null, saved_at: string) => ({ id, sort_order, saved_at }) as Item;
const order = (items: Item[]) => [...items].sort(byCustomOrder).map((i) => i.id);

// Explicit order first, then never-ordered items oldest-first (fresh pastes land at the end).
let items = [mk("c", null, "2026-01-03"), mk("a", 1, "2026-01-09"), mk("b", null, "2026-01-01"), mk("z", 0, "2026-01-05")];
assert.deepEqual(order(items), ["z", "a", "b", "c"]);

// Skip sends the whole list, so the skipped one gets the highest index and nothing collides.
const afterSkip = skipToEnd(order(items), "z");
assert.deepEqual(afterSkip, ["a", "b", "c", "z"]);
assert.deepEqual(skipToEnd(afterSkip, "z"), afterSkip, "double skip is a no-op");
assert.deepEqual(skipToEnd(["a"], "a"), ["a"], "skipping the only item");

// Resume after a session: "a" was filed, "z" skipped → next pass starts at the first untouched item.
items = afterSkip.filter((id) => id !== "a").map((id, i) => mk(id, i, "2026-01-01"));
assert.deepEqual(order(items), ["b", "c", "z"]);

// Peek: cursor moves, nothing leaves the pass; clamps at both ends.
const pend = new Set(["b", "c", "z"]);
assert.equal(queueView(["b", "c", "z"], pend, 1).current, "c");
assert.equal(queueView(["b", "c", "z"], pend, 9).current, "z");
assert.equal(queueView(["b", "c", "z"], pend, -1).current, "b");
// Filing the peeked item ("c" at cursor 1) shows the one after it, not the front.
assert.equal(queueView(["b", "z"], pend, 1).current, "z");
// Filing the last item steps back to the new last; an empty pass has no current (= done).
assert.equal(queueView(["b"], pend, 1).current, "b");
assert.equal(queueView(["c"], new Set(), 0).current, undefined);

// Resume flag survives a missing/blocked localStorage (node has none) without throwing.
writeResume(true);
assert.equal(readResume(), false);

console.log("sortQueue ok");
