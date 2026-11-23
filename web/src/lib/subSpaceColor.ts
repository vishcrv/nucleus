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

/** Curated one-click presets for the color picker — spans hues at the app's
 * default saturation/lightness, plus a few pastels light enough to exercise
 * the auto dark-text contrast below. */
export const SPACE_COLOR_PRESETS: SubSpaceHsl[] = [
  { h: 0, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 24, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 45, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 95, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 150, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 190, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 215, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 265, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 320, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L },
  { h: 50, s: 70, l: 85 },
  { h: 170, s: 55, l: 82 },
  { h: 330, s: 60, l: 85 },
];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sN = s / 100;
  const lN = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sN * Math.min(lN, 1 - lN);
  const f = (n: number) => lN - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

// Approximates the app's actual dark backdrop (--nc-bg) so the contrast check
// reflects what the translucent card really composites to, not the raw
// swatch — a bright pastel at the card's 0.55 alpha still reads fairly dark
// against this, so only genuinely light results flip the text color.
const CARD_BACKDROP_RGB: [number, number, number] = [5, 5, 5];

/** True when this card's color (once composited over the app's dark backdrop
 * at its actual card opacity) is light enough that dark text reads better
 * than the default white/light text. */
export function cardPrefersDarkText(color?: string | null): boolean {
  const parsed = parseSubSpaceColor(color);
  if (!parsed) return false;
  const [r, g, b] = hslToRgb(parsed.h, parsed.s, parsed.l);
  const [br, bg, bb] = CARD_BACKDROP_RGB;
  const a = SUBSPACE_COLOR_ALPHA;
  const cr = r * a + br * (1 - a);
  const cg = g * a + bg * (1 - a);
  const cb = b * a + bb * (1 - a);
  const yiq = (cr * 299 + cg * 587 + cb * 114) / 1000;
  return yiq >= 128;
}

export interface CardTexturePattern {
  id: string;
  label: string;
}

export const CARD_PATTERNS: CardTexturePattern[] = [
  { id: "grain", label: "Grain" },
  { id: "dots", label: "Dots" },
  { id: "lines", label: "Lines" },
  { id: "grid", label: "Grid" },
];

function grainDataUri(dark: boolean): string {
  // feColorMatrix tints a feTurbulence noise field to flat black or white —
  // pure CSS/SVG, no image asset to ship or fetch.
  const tint = dark ? 0 : 1;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'>` +
    `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 ${tint}  0 0 0 0 ${tint}  0 0 0 0 ${tint}  0 0 0 0.22 0'/></filter>` +
    `<rect width='100%25' height='100%25' filter='url(%23n)'/></svg>`;
  return `url("data:image/svg+xml,${svg}")`;
}

/** CSS background-image for a chosen card texture, tinted to stay visible against the card's own (possibly light) composited color. */
export function cardPatternBackgroundImage(pattern: string | null | undefined, prefersDarkText: boolean): string | undefined {
  if (!pattern) return undefined;
  const c = prefersDarkText ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)";
  switch (pattern) {
    case "grain":
      return grainDataUri(prefersDarkText);
    case "dots":
      return `radial-gradient(${c} 1px, transparent 1.6px)`;
    case "lines":
      return `repeating-linear-gradient(135deg, ${c} 0, ${c} 1px, transparent 1px, transparent 9px)`;
    case "grid":
      return (
        `repeating-linear-gradient(0deg, ${c} 0, ${c} 1px, transparent 1px, transparent 14px), ` +
        `repeating-linear-gradient(90deg, ${c} 0, ${c} 1px, transparent 1px, transparent 14px)`
      );
    default:
      return undefined;
  }
}

export function cardPatternBackgroundSize(pattern: string | null | undefined): string | undefined {
  switch (pattern) {
    case "grain":
      return "160px 160px";
    case "dots":
      return "10px 10px";
    default:
      return undefined;
  }
}

export interface CardVisualStyle {
  backgroundColor: string | undefined;
  backgroundImage?: string;
  backgroundSize?: string;
}

/** The full inline style (fill + optional texture) for a space/sub-space
 * card, plus whether its text should render dark for contrast. One place so
 * SpaceCard, SubSpaceCard, and the create-space modal preview never drift.
 * Uses the backgroundColor/backgroundImage longhands (not the `background`
 * shorthand) so the two can't accidentally reset each other. */
export function cardVisualStyle(
  color?: string | null,
  pattern?: string | null,
): { style: CardVisualStyle; prefersDarkText: boolean } {
  const prefersDarkText = cardPrefersDarkText(color);
  const backgroundImage = cardPatternBackgroundImage(pattern, prefersDarkText);
  return {
    style: {
      backgroundColor: subSpaceCardBackground(color),
      ...(backgroundImage
        ? { backgroundImage, backgroundSize: cardPatternBackgroundSize(pattern) }
        : {}),
    },
    prefersDarkText,
  };
}
