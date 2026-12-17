/**
 * Glass material token data: the single source of the `--glass-material-*` custom properties.
 *
 * Plain data only. `scripts/build-tokens.ts` turns it into `material.generated.ts` and
 * `dist/tokens.css` through `generate.ts`. The look of the five levels is decided (D: G8b-a..d, Q7).
 *
 * - Levels: {@link GLASS_MATERIAL_LEVELS} is the one table of blur, tint alpha and dim per level.
 *   Per level it makes `-blur`, `-tint`, `-tint-contrast` (Increase Contrast), `-blur-reduced` and
 *   `-tint-reduced` (Reduce Transparency), `-dim`, and for the svg and webgl renderers `-refract-depth`
 *   and `-refract-shift` (D: G24a-b). The renderer only picks the token name.
 * - Backdrop: `saturate` and `brightness` of the lens (what is behind the glass). A number
 *   cannot go in `light-dark()`, so brightness has a light and a dark token; the surface picks one.
 * - Modes: `reduced-*` are the Reduce Transparency floors, `-tint-reduced-contrast` (per level) is both modes at once,
 *   `contrast-border*` the 2px outline of Increase Contrast.
 * - Rim: `rim-width` is the specular edge width, `rim` the bright edge colour, `rim-faint` the inner ring,
 *   `rim-glow` the full inset shadow of the soft glow under the top edge.
 * - `edge`: the thin dark line at the outer edge.
 * - `shadow`: the full `box-shadow` value of the drop shadow. `light-dark()` takes colours only,
 *   so the two shadow colours are private helpers.
 */

/** A token with one value for both colour schemes. */
export interface MaterialValueToken {
  /** The full custom property name. */
  readonly name: string;
  readonly value: string;
}

/** A colour token with a light and a dark value. It becomes `light-dark(light, dark)`. */
export interface MaterialColorToken {
  /** The full custom property name. */
  readonly name: string;
  readonly light: string;
  readonly dark: string;
}

/** One glass level: blur in px, tint alpha per scheme, and the dim laid over the backdrop. */
export interface MaterialLevel {
  /** Backdrop blur radius in px. */
  readonly blur: number;
  /** Alpha of the tint in the light scheme. */
  readonly tintLight: number;
  /** Alpha of the tint in the dark scheme. */
  readonly tintDark: number;
  /** Dim over the backdrop and under the content, or `null` for none (D: G8b-d). */
  readonly dim: string | null;
  /** SVG and WebGL renderers: how far in from the edge the glass bends the backdrop, in px (D: G24a-b). */
  readonly refractDepth: number;
  /** SVG and WebGL renderers: the largest shift of a backdrop pixel, at the very edge, in px (D: G24a-b). */
  readonly refractShift: number;
}

/** The five levels, from frosted to clear. The keys equal `GLASS_LEVELS` in `config/settings.ts` (a unit test checks it). */
export const GLASS_MATERIAL_LEVELS = Object.freeze({
  frosted: { blur: 40, tintLight: 0.92, tintDark: 0.92, dim: null, refractDepth: 10, refractShift: 6 },
  thick: { blur: 30, tintLight: 0.7, tintDark: 0.72, dim: null, refractDepth: 13, refractShift: 9 },
  regular: { blur: 20, tintLight: 0.48, tintDark: 0.52, dim: null, refractDepth: 16, refractShift: 12 },
  thin: { blur: 10, tintLight: 0.25, tintDark: 0.3, dim: null, refractDepth: 22, refractShift: 16 },
  clear: { blur: 1, tintLight: 0.03, tintDark: 0.04, dim: 'rgb(0 0 0 / 0.35)', refractDepth: 30, refractShift: 22 },
} as const satisfies Record<string, MaterialLevel>);

/** Reduce Transparency: the blur never goes below this (px). */
export const GLASS_REDUCED_BLUR = 30;
/** Reduce Transparency: the tint alpha never goes below this, light and dark. */
export const GLASS_REDUCED_TINT = { light: 0.86, dark: 0.88 } as const;
/**
 * Increase Contrast: alpha added to the level tint (capped at 1). Both modes together use the higher
 * of the two modes' alphas per level and scheme, so adding a mode never makes glass more see-through.
 */
export const GLASS_CONTRAST_TINT_BOOST = 0.6;

/** The shorter side in px above which a surface counts as large. Kept from G8a; the level ramp no longer uses it. */
export const GLASS_MATERIAL_LARGE_MIN = 120;

/** SVG renderer lens: px of backdrop the lens reads beyond each edge (clipped away), so edges and blur do not smear. */
export const GLASS_LENS_OVERSCAN = 32;

/** SVG renderer lens: the most px per side of the displacement map canvas; a bigger surface gets a downscaled map that is stretched. */
export const GLASS_LENS_MAP_MAX = 2048;

// The per-level tokens below are written out, not computed: the conventions check allows no call at
// module load. `tests/tokens/material-levels.test.ts` derives them from the table above and the
// rules (blur max 30px, tint max .86/.88, contrast +0.6) and fails when they drift.

/** Per-level tokens that hold one value for both colour schemes: blur, Reduce Transparency blur, dim. */
const LEVEL_VALUE_TOKENS: readonly MaterialValueToken[] = [
  { name: '--glass-material-frosted-blur', value: '40px' },
  { name: '--glass-material-frosted-blur-reduced', value: '40px' },
  { name: '--glass-material-frosted-dim', value: 'transparent' },
  { name: '--glass-material-frosted-refract-depth', value: '10px' },
  { name: '--glass-material-frosted-refract-shift', value: '6px' },
  { name: '--glass-material-thick-blur', value: '30px' },
  { name: '--glass-material-thick-blur-reduced', value: '30px' },
  { name: '--glass-material-thick-dim', value: 'transparent' },
  { name: '--glass-material-thick-refract-depth', value: '13px' },
  { name: '--glass-material-thick-refract-shift', value: '9px' },
  { name: '--glass-material-regular-blur', value: '20px' },
  { name: '--glass-material-regular-blur-reduced', value: '30px' },
  { name: '--glass-material-regular-dim', value: 'transparent' },
  { name: '--glass-material-regular-refract-depth', value: '16px' },
  { name: '--glass-material-regular-refract-shift', value: '12px' },
  { name: '--glass-material-thin-blur', value: '10px' },
  { name: '--glass-material-thin-blur-reduced', value: '30px' },
  { name: '--glass-material-thin-dim', value: 'transparent' },
  { name: '--glass-material-thin-refract-depth', value: '22px' },
  { name: '--glass-material-thin-refract-shift', value: '16px' },
  { name: '--glass-material-clear-blur', value: '1px' },
  { name: '--glass-material-clear-blur-reduced', value: '30px' },
  { name: '--glass-material-clear-dim', value: 'rgb(0 0 0 / 0.35)' },
  // Content on `clear` sits on the 35% dim, so it uses the dark-scheme text colours in both schemes (D: G8b-d, G24b).
  // They equal the dark values of `--glass-color-label*` and `--glass-color-red-text`.
  { name: '--glass-material-clear-label', value: 'rgb(255 255 255)' },
  { name: '--glass-material-clear-label-secondary', value: 'rgb(235 235 245 / 0.6)' },
  { name: '--glass-material-clear-label-tertiary', value: 'rgb(235 235 245 / 0.3)' },
  { name: '--glass-material-clear-label-quaternary', value: 'rgb(235 235 245 / 0.18)' },
  { name: '--glass-material-clear-red-text', value: 'rgb(255 97 101)' },
  { name: '--glass-material-clear-refract-depth', value: '30px' },
  { name: '--glass-material-clear-refract-shift', value: '22px' },
];

/** Per-level colour tokens: the tint, the Increase Contrast tint, the Reduce Transparency tint and both modes at once. */
const LEVEL_COLOR_TOKENS: readonly MaterialColorToken[] = [
  { name: '--glass-material-frosted-tint', light: 'rgb(255 255 255 / 0.92)', dark: 'rgb(24 24 28 / 0.92)' },
  { name: '--glass-material-frosted-tint-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-frosted-tint-reduced', light: 'rgb(255 255 255 / 0.92)', dark: 'rgb(24 24 28 / 0.92)' },
  { name: '--glass-material-frosted-tint-reduced-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-thick-tint', light: 'rgb(255 255 255 / 0.7)', dark: 'rgb(24 24 28 / 0.72)' },
  { name: '--glass-material-thick-tint-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-thick-tint-reduced', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
  { name: '--glass-material-thick-tint-reduced-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-regular-tint', light: 'rgb(255 255 255 / 0.48)', dark: 'rgb(24 24 28 / 0.52)' },
  { name: '--glass-material-regular-tint-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-regular-tint-reduced', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
  { name: '--glass-material-regular-tint-reduced-contrast', light: 'rgb(255 255 255 / 1)', dark: 'rgb(24 24 28 / 1)' },
  { name: '--glass-material-thin-tint', light: 'rgb(255 255 255 / 0.25)', dark: 'rgb(24 24 28 / 0.3)' },
  { name: '--glass-material-thin-tint-contrast', light: 'rgb(255 255 255 / 0.85)', dark: 'rgb(24 24 28 / 0.9)' },
  { name: '--glass-material-thin-tint-reduced', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
  { name: '--glass-material-thin-tint-reduced-contrast', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.9)' },
  { name: '--glass-material-clear-tint', light: 'rgb(255 255 255 / 0.03)', dark: 'rgb(24 24 28 / 0.04)' },
  { name: '--glass-material-clear-tint-contrast', light: 'rgb(255 255 255 / 0.63)', dark: 'rgb(24 24 28 / 0.64)' },
  { name: '--glass-material-clear-tint-reduced', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
  { name: '--glass-material-clear-tint-reduced-contrast', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
];

/** Tokens with the same value in light and dark, in output order. */
export const MATERIAL_VALUE_TOKENS: readonly MaterialValueToken[] = Object.freeze([
  ...LEVEL_VALUE_TOKENS,
  { name: '--glass-material-reduced-blur', value: '30px' },
  { name: '--glass-material-contrast-border-width', value: '2px' },
  // G8a tokens, kept (not used by the level ramp).
  { name: '--glass-material-blur', value: '8px' },
  { name: '--glass-material-blur-large', value: '12px' },
  { name: '--glass-material-saturate', value: '1.7' },
  { name: '--glass-material-brightness-light', value: '1.04' },
  { name: '--glass-material-brightness-dark', value: '1' },
  { name: '--glass-material-rim-width', value: '1.5px' },
  {
    name: '--glass-material-rim-glow',
    value: 'inset 0 6px 8px -6px color-mix(in srgb, var(--glass-material-rim) 35%, transparent)',
  },
  { name: '--glass-material-edge', value: 'rgb(0 0 0 / 0.04)' },
  // Scroll edge effect blur (S04, hig/10:593-594): soft 10px, hard 6px.
  { name: '--glass-material-scroll-edge-soft-blur', value: '10px' },
  { name: '--glass-material-scroll-edge-hard-blur', value: '6px' },
  {
    name: '--glass-material-shadow',
    value: '0 10px 30px var(--_glass-material-shadow-1), 0 2px 6px var(--_glass-material-shadow-2)',
  },
  // Sheet look (S11, Apple kit): the "Large shadow" of a sheet (hig/10), identical in both schemes.
  { name: '--glass-shadow-sheet', value: '0 15px 75px rgb(0 0 0 / 0.18)' },
  // The sheet when it is opaque at its largest detent (Q5): the system background colour.
  { name: '--glass-color-sheet-opaque', value: 'var(--glass-color-background)' },
  // The grabber while pressed (Q18, the kit has none): the secondary label colour, which is darker in light and lighter in dark.
  { name: '--glass-color-sheet-grabber-pressed', value: 'var(--glass-color-label-secondary)' },
]);

/** Colour tokens with a light and a dark value, in output order. */
export const MATERIAL_COLOR_TOKENS: readonly MaterialColorToken[] = Object.freeze([
  ...LEVEL_COLOR_TOKENS,
  { name: '--glass-material-reduced-tint', light: 'rgb(255 255 255 / 0.86)', dark: 'rgb(24 24 28 / 0.88)' },
  { name: '--glass-material-contrast-border', light: 'rgb(0 0 0)', dark: 'rgb(255 255 255)' },
  // G8a tokens, kept (not used by the level ramp).
  { name: '--glass-material-tint', light: 'rgb(255 255 255 / 0.14)', dark: 'rgb(24 24 28 / 0.3)' },
  { name: '--glass-material-tint-large', light: 'rgb(255 255 255 / 0.34)', dark: 'rgb(24 24 28 / 0.5)' },
  { name: '--glass-material-rim', light: 'rgb(255 255 255 / 0.8)', dark: 'rgb(255 255 255 / 0.55)' },
  { name: '--glass-material-rim-faint', light: 'rgb(255 255 255 / 0.22)', dark: 'rgb(255 255 255 / 0.15)' },
  // Scroll edge effect, hard style (S04, hig/10:593-594).
  { name: '--glass-material-scroll-edge-hard-fill', light: 'rgb(255 255 255 / 0.85)', dark: 'rgb(0 0 0 / 0.55)' },
  { name: '--glass-material-scroll-edge-hard-stroke', light: 'rgb(0 0 0 / 0.05)', dark: 'rgb(0 0 0 / 0.1)' },
  { name: '--_glass-material-shadow-1', light: 'rgb(0 0 0 / 0.16)', dark: 'rgb(0 0 0 / 0.42)' },
  { name: '--_glass-material-shadow-2', light: 'rgb(0 0 0 / 0.088)', dark: 'rgb(0 0 0 / 0.231)' },
]);
