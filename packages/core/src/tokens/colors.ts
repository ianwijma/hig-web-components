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
  // The track of the progress bar and the ring (S41): kit #787878 at 20% (light). Dark and Increase Contrast are our own
  // PROVISIONAL choices: the system fill hue at 36% in dark, and a stronger track (36% / 50%) with Increase Contrast.
  { name: 'progress-track', light: [120, 120, 120, 0.2], dark: [120, 120, 128, 0.36], lightContrast: [120, 120, 120, 0.36], darkContrast: [120, 120, 128, 0.5] },
  // The separator line (S04-a..h, owner Q1): the kit values; there is no opaque variant.
  { name: 'separator', light: [0, 0, 0, 0.12], dark: [255, 255, 255, 0.17] },
]);

/**
 * Selected rows of a list on macOS (S13). `selection-inactive` is the unemphasised grey fill a selection has while the
 * list or window is not active; `selection-text` is the text and icon colour on the accent-filled selection. Own values
 * (AppKit: unemphasizedSelectedContentBackgroundColor, white on the accent).
 */
export const SELECTION_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'selection-inactive', light: [220, 220, 220], dark: [70, 70, 70] },
  { name: 'selection-text', light: [255, 255, 255], dark: [255, 255, 255] },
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

/**
 * Overlay colours (S11). `scrim` is the dim behind a modal: black at 20% in both schemes (Apple kit, hig/10 "Sheet iPhone
 * background overlay" {10525:1634} and macOS "Dialogs > Overlay" {682:4331}). `sheet-grabber` is the grabber capsule of a sheet
 * (kit #CCCCCC light, #333333 dark). The sheet's other two colours reference tokens, see `MATERIAL_VALUE_TOKENS`.
 */
export const OVERLAY_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'scrim', light: [0, 0, 0, 0.2], dark: [0, 0, 0, 0.2] },
  // The iOS alert dim: kit "_Overlay - Alerts" #29293A at 0.23 (hig/10 {12956:27840}), the same in both schemes. The macOS alert keeps `scrim`.
  { name: 'alert-scrim', light: [41, 41, 58, 0.23], dark: [41, 41, 58, 0.23] },
  { name: 'sheet-grabber', light: [204, 204, 204], dark: [51, 51, 51] },
  // Panel (S22): the kit's window fill (#FFFFFF light, #1E1E1E dark) and its stroke, white at 0.2 in dark only (hig/10 2.8 {585:3372} {683:16443}).
  { name: 'panel-background', light: [255, 255, 255], dark: [30, 30, 30] },
  { name: 'panel-stroke', light: [255, 255, 255, 0], dark: [255, 255, 255, 0.2] },
  // The dim behind a context menu preview (S19): black at 0.23 in both schemes (hig/10:234). The kit has no macOS value: PROVISIONAL, reuses it.
  { name: 'context-scrim', light: [0, 0, 0, 0.23], dark: [0, 0, 0, 0.23] },
]);

/**
 * Text input colours (S08). The fill and the ring differ by platform, so each has an `-ios` and a `-macos` token; a field
 * picks one with the custom state `platform-ios` / `platform-macos`. The placeholder is `label-tertiary` (kit #3C3C43/0.3 in
 * light, the same token); the clear and reveal glyphs are `label-secondary`.
 *
 * - `field-fill-ios`: kit "alert text-field background" #787880/0.16 light, #767680/0.12 dark (hig/10 1.6 {5469:8387} {5469:8386}).
 * - `field-fill-macos`: kit #FFFFFF/0.5 (hig/10 2.6 {479:5520}). The dark value is PROVISIONAL (not in the kit).
 * - `field-ring-macos`: kit outer ring #000000/0.04, spread 1 (hig/10 2.6 {479:5650}). The dark value is PROVISIONAL.
 * - `field-text-macos`: kit text #000000/0.85 (hig/10 2.6 {479:5663}). The dark value is PROVISIONAL.
 */
export const FIELD_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'field-fill-ios', light: [120, 120, 128, 0.16], dark: [118, 118, 128, 0.12] },
  { name: 'field-fill-macos', light: [255, 255, 255, 0.5], dark: [255, 255, 255, 0.1] },
  { name: 'field-ring-macos', light: [0, 0, 0, 0.04], dark: [255, 255, 255, 0.08] },
  { name: 'field-text-macos', light: [0, 0, 0, 0.85], dark: [255, 255, 255, 0.85] },
]);

/**
 * Segmented control colours (S24). The iOS track is `fill-tertiary` (kit #767680/0.12, hig/10 1.5 {10460:170}), so it has
 * no token of its own.
 *
 * - `segmented-thumb`: the selected segment. Light is the kit #FFFFFF (hig/10 1.5 {10456:16912}). The dark value is
 *   PROVISIONAL (not in the kit): UIKit's dark selected segment, systemGray2 dark (99 99 102).
 * - `segmented-track-macos`: kit track #000000/0.08 (hig/10 2.5 {498:5499}). The dark value is PROVISIONAL.
 * - `segmented-separator-macos`: kit separator #000000/0.25 (hig/10 2.5 {4346:9184}). The dark value is PROVISIONAL.
 */
export const SEGMENTED_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'segmented-thumb', light: [255, 255, 255], dark: [99, 99, 102] },
  { name: 'segmented-track-macos', light: [0, 0, 0, 0.08], dark: [255, 255, 255, 0.1] },
  { name: 'segmented-separator-macos', light: [0, 0, 0, 0.25], dark: [255, 255, 255, 0.25] },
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

/** Apple's blue (index 7 above), the source of `blue-solid`. */
const BLUE = ACCENT_COLORS[7]!;

/**
 * Solid fills under white text (S05-f: the red badge, S06-a: the filled buttons). Increase Contrast must never lower
 * the contrast of the white text: light takes the darker contrast colour (red about 4.6:1 instead of 3.6:1), dark keeps the
 * normal colour (red about 3.4:1, blue about 3.2:1), because the dark contrast colours are lighter (red about 2.9:1,
 * blue about 2.15:1).
 */
export const SOLID_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'red-solid', light: RED.light, dark: RED.dark, lightContrast: RED.lightContrast!, darkContrast: RED.dark },
  { name: 'blue-solid', light: BLUE.light, dark: BLUE.dark, lightContrast: BLUE.lightContrast!, darkContrast: BLUE.dark },
]);

/**
 * Avatar fills with white initials (S03-c). One per system accent colour, in the same order. White text must reach 4.5:1
 * in light, dark, light more-contrast and dark more-contrast. Where the accent colour of that mode already does, it is
 * used as it is (every `lightContrast`, and light indigo / purple). Otherwise it is the same hue made darker, in linear
 * RGB, until it just passes (about 4.6:1). tests/tokens/avatar-colors.test.ts checks every ratio and that a darker fill
 * is used only where the accent colour fails.
 */
export const AVATAR_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'red-avatar', light: [222, 47, 51], dark: [217, 55, 57], lightContrast: [233, 21, 45], darkContrast: [200, 74, 78] },
  { name: 'orange-avatar', light: [177, 96, 24], dark: [174, 98, 29], lightContrast: [197, 83, 0], darkContrast: [165, 102, 53] },
  { name: 'yellow-avatar', light: [143, 113, 0], dark: [139, 115, 0], lightContrast: [161, 106, 0], darkContrast: [134, 116, 31] },
  { name: 'green-avatar', light: [32, 134, 58], dark: [27, 134, 54], lightContrast: [0, 137, 50], darkContrast: [42, 133, 61] },
  { name: 'mint-avatar', light: [0, 132, 118], dark: [0, 132, 118], lightContrast: [0, 133, 117], darkContrast: [45, 130, 117] },
  { name: 'teal-avatar', light: [0, 130, 138], dark: [0, 130, 138], lightContrast: [0, 129, 152], darkContrast: [30, 129, 138] },
  { name: 'cyan-avatar', light: [0, 128, 155], dark: [32, 127, 154], lightContrast: [0, 126, 174], darkContrast: [60, 125, 148] },
  { name: 'blue-avatar', light: [0, 116, 220], dark: [0, 118, 210], lightContrast: [30, 110, 244], darkContrast: [59, 122, 171] },
  { name: 'indigo-avatar', light: [97, 85, 245], dark: [93, 106, 220], lightContrast: [86, 74, 222], darkContrast: [110, 112, 170] },
  { name: 'purple-avatar', light: [192, 45, 211], dark: [192, 44, 213], lightContrast: [176, 47, 194], darkContrast: [156, 92, 171] },
  { name: 'pink-avatar', light: [224, 38, 74], dark: [220, 46, 81], lightContrast: [231, 18, 77], darkContrast: [171, 91, 131] },
  { name: 'brown-avatar', light: [148, 109, 80], dark: [146, 109, 80], lightContrast: [149, 109, 81], darkContrast: [146, 109, 79] },
]);

/**
 * The avatar grey gradient (S03-c, S03-r), top and bottom stop. Light mode is Apple's lighter grey (168 172 182 to
 * 134 138 150); white initials reach only 2.3:1 and 3.5:1 on it, a documented axe exception (S03-r, conventions section 26).
 * The dark stops (112 112 118, 80 80 86) pass (4.9:1, 8.0:1).
 *
 * The `-contrast` pair is what the avatar uses under Increase Contrast (the media query and the `contrast` setting, which
 * is why it is its own pair and not a `lightContrast` value): the former darker light stops, 4.6:1 and 6.7:1. Its dark
 * stops are the dark stops above.
 */
export const AVATAR_GRAY_COLORS: readonly ColorToken[] = Object.freeze([
  { name: 'avatar-gray-top', light: [168, 172, 182], dark: [112, 112, 118] },
  { name: 'avatar-gray-bottom', light: [134, 138, 150], dark: [80, 80, 86] },
  { name: 'avatar-gray-contrast-top', light: [114, 118, 128], dark: [112, 112, 118] },
  { name: 'avatar-gray-contrast-bottom', light: [88, 92, 104], dark: [80, 80, 86] },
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
