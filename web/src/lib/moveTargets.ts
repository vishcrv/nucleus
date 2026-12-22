import type { Space } from "../types";

/** Space › Sub › Sub-sub — mirrors MAX_SPACE_DEPTH in backend/src/routes/spaces.ts. */
export const MAX_SPACE_DEPTH = 3;

/** A space and its parents, root first (empty if the id is unknown). */
export function spaceChain(spaces: Space[] | undefined, id: string | null | undefined): Space[] {
  const byId = new Map((spaces ?? []).map((s) => [s.id, s]));
  const chain: Space[] = [];
  for (let cur = id ? byId.get(id) : undefined; cur; cur = cur.parent_space_id ? byId.get(cur.parent_space_id) : undefined) {
    chain.unshift(cur);
  }
  return chain;
}

/** The space and every space nested under it. */
export function spaceSubtree(spaces: Space[] | undefined, id: string): Space[] {
  const all = spaces ?? [];
  const out = all.filter((s) => s.id === id);
  for (let i = 0; i < out.length; i++) out.push(...all.filter((s) => s.parent_space_id === out[i].id));
  return out;
}

/**
 * Flatten spaces + sub-spaces (any depth) into a move/pick target list, with
 * nested ones display-prefixed as "Parent / Sub" (grouped under their parent)
 * so same-named sub-spaces under different parents stay distinguishable.
 * Display-only — the stored name is untouched.
 */
export function buildSpaceMoveTargets(spaces: Space[] | undefined): Space[] {
  if (!spaces) return [];
  const walk = (parentId: string | null, prefix: string): Space[] =>
    spaces
      .filter((s) => (s.parent_space_id ?? null) === parentId)
      .flatMap((s) => {
        const name = prefix + s.name;
        return [{ ...s, name }, ...walk(s.id, `${name} / `)];
      });
  return walk(null, "");
}
