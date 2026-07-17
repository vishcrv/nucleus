// Sub-space cards can have a custom hue, saturation, and lightness. Older
// stored colors are a bare hue number (from before S/L became adjustable);
// those fall back to these defaults so existing sub-spaces keep looking
// exactly as they did.
export const SUBSPACE_COLOR_S = 55;
export const SUBSPACE_COLOR_L = 24;
// Matches --nc-card's glass opacity (rgba(12,12,14,0.55)) so a tinted card
// keeps the same backdrop-filter blur showing through, just tinted.
export const SUBSPACE_COLOR_ALPHA = 0.55;

export interface SubSpaceHsl {
  h: number;
  s: number;
  l: number;
}

/** Parses a stored color string: either "h" (legacy) or "h,s,l". */
export function parseSubSpaceColor(color?: string | null): SubSpaceHsl | null {
  if (!color) return null;
  const parts = color.split(",").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  const [h, s, l] = parts;
  return {
    h,
    s: s ?? SUBSPACE_COLOR_S,
    l: l ?? SUBSPACE_COLOR_L,
  };
}

export function formatSubSpaceColor({ h, s, l }: SubSpaceHsl): string {
  return `${h},${s},${l}`;
}

/** Opaque swatch color — used for the picker preview/thumb, where a clear solid color reads better than a translucent one. */
export function subSpaceHslToCss({ h, s, l }: SubSpaceHsl): string {
  return `hsl(${h}, ${s}%, ${l}%)`;
}

/** Translucent card background — keeps the glass/blur effect, just tinted. */
export function subSpaceCardBackground(color?: string | null): string | undefined {
  const parsed = parseSubSpaceColor(color);
  if (!parsed) return undefined;
  return `hsla(${parsed.h}, ${parsed.s}%, ${parsed.l}%, ${SUBSPACE_COLOR_ALPHA})`;
}
