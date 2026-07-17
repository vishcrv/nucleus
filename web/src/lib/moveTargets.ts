import type { Space } from "../types";

/**
 * Flatten spaces + sub-spaces into a move/pick target list, with sub-spaces
 * display-prefixed as "Parent / Sub" (grouped under their parent) so
 * same-named sub-spaces under different parents stay distinguishable.
 * Display-only — the stored name is untouched.
 */
export function buildSpaceMoveTargets(spaces: Space[] | undefined): Space[] {
  if (!spaces) return [];
  const topLevel = spaces.filter((s) => !s.parent_space_id);
  return topLevel.flatMap((s) => [
    s,
    ...spaces
      .filter((sub) => sub.parent_space_id === s.id)
      .map((sub) => ({ ...sub, name: `${s.name} / ${sub.name}` })),
  ]);
}
