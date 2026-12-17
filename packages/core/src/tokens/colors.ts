/**
 * Colour token data: the single source of the `--glass-color-*` custom properties.
 *
 * Plain data only. `scripts/build-tokens.ts` turns it into CSS
 * (`colors.generated.ts`, `dist/tokens.css`) through `generate.ts`.
 * The values are measurements from docs/hig/01-foundations.md, typed in by hand.
 */

/** A colour as `[r, g, b]` (0-255) or `[r, g, b, alpha]` (alpha 0-1). */
export type ColorTuple = readonly [number, number, number] | readonly [number, number, number, number];

/** One colour token. The contrast variants are only set where the HIG prints them. */
export interface ColorToken {
  /** Name without the `--glass-color-` prefix. */
  readonly name: string;
  readonly light: ColorTuple;
  readonly dark: ColorTuple;
  /** Light with increased contrast. */
  readonly lightContrast?: ColorTuple;
  /** Dark with increased contrast. */
  readonly darkContrast?: ColorTuple;
}

/** The 12 system accent colours: doc 01 table 1a (verified, iOS 26). */
export const ACCENT_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'red', light: [255, 56, 60], dark: [255, 66, 69], lightContrast: [233, 21, 45], darkContrast: [255, 97, 101] },
  { name: 'orange', light: [255, 141, 40], dark: [255, 146, 48], lightContrast: [197, 83, 0], darkContrast: [255, 160, 86] },
  { name: 'yellow', light: [255, 204, 0], dark: [255, 214, 0], lightContrast: [161, 106, 0], darkContrast: [254, 223, 67] },
  { name: 'green', light: [52, 199, 89], dark: [48, 209, 88], lightContrast: [0, 137, 50], darkContrast: [74, 217, 104] },
  { name: 'mint', light: [0, 200, 179], dark: [0, 218, 195], lightContrast: [0, 133, 117], darkContrast: [84, 223, 203] },
  { name: 'teal', light: [0, 195, 208], dark: [0, 210, 224], lightContrast: [0, 129, 152], darkContrast: [59, 221, 236] },
  { name: 'cyan', light: [0, 192, 232], dark: [60, 211, 254], lightContrast: [0, 126, 174], darkContrast: [109, 217, 255] },
  { name: 'blue', light: [0, 136, 255], dark: [0, 145, 255], lightContrast: [30, 110, 244], darkContrast: [92, 184, 255] },
  { name: 'indigo', light: [97, 85, 245], dark: [109, 124, 255], lightContrast: [86, 74, 222], darkContrast: [167, 170, 255] },
  { name: 'purple', light: [203, 48, 224], dark: [219, 52, 242], lightContrast: [176, 47, 194], darkContrast: [234, 141, 255] },
  { name: 'pink', light: [255, 45, 85], dark: [255, 55, 95], lightContrast: [231, 18, 77], darkContrast: [255, 138, 196] },
  { name: 'brown', light: [172, 127, 94], dark: [183, 138, 102], lightContrast: [149, 109, 81], darkContrast: [219, 166, 121] },
]);

/** The 6 system grays (UIKit systemGray to systemGray6): doc 01 table 1b (verified). */
export const GRAY_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'gray', light: [142, 142, 147], dark: [142, 142, 147], lightContrast: [108, 108, 112], darkContrast: [174, 174, 178] },
  { name: 'gray-2', light: [174, 174, 178], dark: [99, 99, 102], lightContrast: [142, 142, 147], darkContrast: [124, 124, 128] },
  { name: 'gray-3', light: [199, 199, 204], dark: [72, 72, 74], lightContrast: [174, 174, 178], darkContrast: [84, 84, 86] },
  { name: 'gray-4', light: [209, 209, 214], dark: [58, 58, 60], lightContrast: [188, 188, 192], darkContrast: [68, 68, 70] },
  { name: 'gray-5', light: [229, 229, 234], dark: [44, 44, 46], lightContrast: [216, 216, 220], darkContrast: [54, 54, 56] },
  { name: 'gray-6', light: [242, 242, 247], dark: [28, 28, 30], lightContrast: [235, 235, 240], darkContrast: [36, 36, 38] },
]);

/** Text colours: doc 01 table 1c (secondary source, iOS 13 era; no contrast variants known). */
export const LABEL_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'label', light: [0, 0, 0], dark: [255, 255, 255] },
  { name: 'label-secondary', light: [60, 60, 67, 0.6], dark: [235, 235, 245, 0.6] },
  { name: 'label-tertiary', light: [60, 60, 67, 0.3], dark: [235, 235, 245, 0.3] },
  { name: 'label-quaternary', light: [60, 60, 67, 0.18], dark: [235, 235, 245, 0.18] },
]);

/** Fills for controls, tracks and wells: doc 01 table 1d (secondary source; no contrast variants known). */
export const FILL_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'fill', light: [120, 120, 128, 0.2], dark: [120, 120, 128, 0.36] },
  { name: 'fill-secondary', light: [120, 120, 128, 0.16], dark: [120, 120, 128, 0.32] },
  { name: 'fill-tertiary', light: [118, 118, 128, 0.12], dark: [118, 118, 128, 0.24] },
  { name: 'fill-quaternary', light: [116, 116, 128, 0.08], dark: [118, 118, 128, 0.18] },
]);

/**
 * Background tiers: doc 01 table 1e, light and dark base columns only.
 * The dark elevated column is unverified and left out.
 */
export const BACKGROUND_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'background', light: [255, 255, 255], dark: [0, 0, 0] },
  { name: 'background-secondary', light: [242, 242, 247], dark: [28, 28, 30] },
  { name: 'background-tertiary', light: [255, 255, 255], dark: [44, 44, 46] },
  { name: 'background-grouped', light: [242, 242, 247], dark: [0, 0, 0] },
  { name: 'background-grouped-secondary', light: [255, 255, 255], dark: [28, 28, 30] },
  { name: 'background-grouped-tertiary', light: [242, 242, 247], dark: [44, 44, 46] },
]);

/** The dark text shades reuse the Increase Contrast dark colours of red (index 0) and blue (index 7) above (G24b-s); tests/tokens/accent.test.ts checks that. */
const RED_DARK_CONTRAST = ACCENT_COLORS[0]!.darkContrast!;
const BLUE_DARK_CONTRAST = ACCENT_COLORS[7]!.darkContrast!;

/**
 * Coloured text on its own background (G24b-s): darker in light mode and lighter in dark mode than
 * the fill colour, so a coloured label reaches 4.5:1 on white, on the grays and on its own 20% tint.
 * The light shades are the owner's picks; the dark shades are the Increase Contrast colours.
 * `accent-text` is declared with the accent (see `ACCENT_TEXT_BOUNDS`).
 */
export const TEXT_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'red-text', light: [182, 40, 43], dark: RED_DARK_CONTRAST },
]);

/** Apple's red (index 0 above), the source of `red-solid`. */
const RED = ACCENT_COLORS[0]!;

/**
 * Solid fills under white text (S05-f: the red badge). Increase Contrast must never lower the contrast
 * of the white text: light takes the darker contrast red (about 4.6:1 instead of 3.6:1), dark keeps the
 * normal red (about 3.4:1), because the dark contrast red is lighter (about 2.9:1).
 */
export const SOLID_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'red-solid', light: RED.light, dark: RED.dark, lightContrast: RED.lightContrast!, darkContrast: RED.dark },
]);

/** The apple-blue text shade: what `--glass-color-accent-text` is when no custom accent applies. */
export const ACCENT_TEXT_DEFAULT: ColorToken = {
  name: 'accent-text',
  light: [0, 97, 182],
  dark: BLUE_DARK_CONTRAST,
};

/**
 * How a custom accent (any CSS colour, or the browser `AccentColor`) becomes its text shade: the
 * colour keeps its chroma and hue, and its OKLCH lightness is clamped. Light: at most `lightMax`.
 * Dark: at least `darkMin`. A colour already past the bound is unchanged. Apple blue (L 0.495
 * light, 0.756 dark) is within the bounds, which is why the default shades sit on them.
 */
export const ACCENT_TEXT_BOUNDS = Object.freeze({ lightMax: 0.5, darkMin: 0.75 });

/** Name of the accent token (no colour of its own: it follows `--glass-accent`). */
export const ACCENT_TOKEN = 'accent';

/** Name of the accent colour used when no accent setting applies (`apple-blue`). */
export const DEFAULT_ACCENT_COLOR = 'blue';
