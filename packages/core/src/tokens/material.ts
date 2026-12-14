/**
 * Glass material token data: the single source of the `--glass-material-*` custom properties of the
 * regular level.
 *
 * Plain data only. `scripts/build-tokens.ts` turns it into `material.generated.ts` and
 * `dist/tokens.css` through `generate.ts`. Placeholder look: these are the regular-glass values of the
 * prototype (`prototypes/glass-switch/renderer-css.js`), until the G8b levels are confirmed.
 *
 * - Backdrop: `blur`, `saturate` and `brightness` of the lens (what is behind the glass). A number
 *   cannot go in `light-dark()`, so brightness has a light and a dark token; the surface picks one.
 * - `tint`: the colour laid over the backdrop.
 * - Large surfaces (shorter side above {@link GLASS_MATERIAL_LARGE_MIN}) use `blur-large` and `tint-large`.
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

/** The shorter side in px above which a surface counts as large (bigger blur, stronger tint). */
export const GLASS_MATERIAL_LARGE_MIN = 120;

/** SVG renderer lens: how far in from the edge the glass bends the backdrop, in px (capped to half the shorter side). */
export const GLASS_LENS_BEZEL = 22;

/** SVG renderer lens: the largest shift of a backdrop pixel, at the very edge, in px. */
export const GLASS_LENS_STRENGTH = 14;

/** SVG renderer lens: px of backdrop the lens reads beyond each edge (clipped away), so edges and blur do not smear. */
export const GLASS_LENS_OVERSCAN = 32;

/** SVG renderer lens: the most px per side of the displacement map canvas; a bigger surface gets a downscaled map that is stretched. */
export const GLASS_LENS_MAP_MAX = 2048;

/** Tokens with the same value in light and dark, in output order. */
export const MATERIAL_VALUE_TOKENS: readonly MaterialValueToken[] = Object.freeze([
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
  {
    name: '--glass-material-shadow',
    value: '0 10px 30px var(--_glass-material-shadow-1), 0 2px 6px var(--_glass-material-shadow-2)',
  },
]);

/** Colour tokens with a light and a dark value, in output order. */
export const MATERIAL_COLOR_TOKENS: readonly MaterialColorToken[] = Object.freeze([
  { name: '--glass-material-tint', light: 'rgb(255 255 255 / 0.14)', dark: 'rgb(24 24 28 / 0.3)' },
  { name: '--glass-material-tint-large', light: 'rgb(255 255 255 / 0.34)', dark: 'rgb(24 24 28 / 0.5)' },
  { name: '--glass-material-rim', light: 'rgb(255 255 255 / 0.8)', dark: 'rgb(255 255 255 / 0.55)' },
  { name: '--glass-material-rim-faint', light: 'rgb(255 255 255 / 0.22)', dark: 'rgb(255 255 255 / 0.15)' },
  { name: '--_glass-material-shadow-1', light: 'rgb(0 0 0 / 0.16)', dark: 'rgb(0 0 0 / 0.42)' },
  { name: '--_glass-material-shadow-2', light: 'rgb(0 0 0 / 0.088)', dark: 'rgb(0 0 0 / 0.231)' },
]);
