/**
 * Type, spacing, radius and size token data: the single source of the
 * `--glass-font-*`, `--glass-space-*`, `--glass-radius-*` and `--glass-size-*` custom properties.
 *
 * Plain data only. `scripts/build-tokens.ts` turns it into CSS
 * (`metrics.generated.ts`, `dist/tokens.css`) through `generate.ts`.
 * Numbers are points (pt), which equal CSS px at 1x.
 *
 * Source comments: `D10:n` = docs/hig/10-figma-metrics.md line n, `D4:n` =
 * docs/hig/04-typography-icons-licensing.md, `D1:n` = docs/hig/01-foundations.md.
 */

/** The two metric sets (D: P3). `auto` is resolved to one of these before tokens are chosen. */
export type MetricPlatform = 'ios' | 'macos';

/** Metrics of one text style on one platform. */
export interface TextMetrics {
  /** Font size in pt. */
  readonly size: number;
  /** Line height in pt. */
  readonly lineHeight: number;
  readonly weight: number;
  /** Weight of the emphasized variant. Omitted where the kit has none. */
  readonly emphasizedWeight?: number;
  /** Letter spacing in px (`ls` in the kit). */
  readonly tracking: number;
}

/** One text style with its iOS and macOS metrics. */
export interface TextStyle {
  /** Name without the `--glass-font-` prefix. */
  readonly name: string;
  readonly ios: TextMetrics;
  readonly macos: TextMetrics;
}

/**
 * The 11 text styles. iOS: D10:613-623 (table 5.1, tracking = "ls").
 * macOS: D4:68-78 (tracking 0; the doc lists none). The macOS emphasized weights
 * are the doc's words: Bold 700, Heavy 800, Semibold 600, Medium 500.
 * The macOS "Title 2 / Emphasized" is unreliable in the kit (D10:607: family
 * "Inter", weight 700 doubtful); the doc 04 value (Bold) is kept.
 * iOS Headline has no emphasized variant (D10:617), so it has no `emphasizedWeight`.
 */
export const TEXT_STYLES: readonly TextStyle[] = Object.freeze([
  {
    name: 'large-title',
    ios: { size: 34, lineHeight: 41, weight: 400, emphasizedWeight: 700, tracking: 0.4 },
    macos: { size: 26, lineHeight: 32, weight: 400, emphasizedWeight: 700, tracking: 0 },
  },
  {
    name: 'title-1',
    ios: { size: 28, lineHeight: 34, weight: 400, emphasizedWeight: 700, tracking: 0.38 },
    macos: { size: 22, lineHeight: 26, weight: 400, emphasizedWeight: 700, tracking: 0 },
  },
  {
    name: 'title-2',
    ios: { size: 22, lineHeight: 28, weight: 400, emphasizedWeight: 700, tracking: -0.26 },
    // Emphasized flagged unreliable in the kit (D10:607).
    macos: { size: 17, lineHeight: 22, weight: 400, emphasizedWeight: 700, tracking: 0 },
  },
  {
    name: 'title-3',
    ios: { size: 20, lineHeight: 25, weight: 400, emphasizedWeight: 590, tracking: -0.45 },
    macos: { size: 15, lineHeight: 20, weight: 400, emphasizedWeight: 600, tracking: 0 },
  },
  {
    name: 'headline',
    ios: { size: 17, lineHeight: 22, weight: 590, tracking: -0.43 },
    macos: { size: 13, lineHeight: 16, weight: 700, emphasizedWeight: 800, tracking: 0 },
  },
  {
    name: 'body',
    ios: { size: 17, lineHeight: 22, weight: 400, emphasizedWeight: 590, tracking: -0.43 },
    macos: { size: 13, lineHeight: 16, weight: 400, emphasizedWeight: 600, tracking: 0 },
  },
  {
    name: 'callout',
    ios: { size: 16, lineHeight: 21, weight: 400, emphasizedWeight: 590, tracking: -0.31 },
    macos: { size: 12, lineHeight: 15, weight: 400, emphasizedWeight: 600, tracking: 0 },
  },
  {
    name: 'subheadline',
    ios: { size: 15, lineHeight: 20, weight: 400, emphasizedWeight: 590, tracking: -0.23 },
    macos: { size: 11, lineHeight: 14, weight: 400, emphasizedWeight: 600, tracking: 0 },
  },
  {
    name: 'footnote',
    ios: { size: 13, lineHeight: 18, weight: 400, emphasizedWeight: 590, tracking: -0.08 },
    macos: { size: 10, lineHeight: 13, weight: 400, emphasizedWeight: 600, tracking: 0 },
  },
  {
    name: 'caption-1',
    ios: { size: 12, lineHeight: 16, weight: 400, emphasizedWeight: 590, tracking: 0 },
    macos: { size: 10, lineHeight: 13, weight: 400, emphasizedWeight: 500, tracking: 0 },
  },
  {
    name: 'caption-2',
    ios: { size: 11, lineHeight: 13, weight: 400, emphasizedWeight: 590, tracking: 0.06 },
    macos: { size: 10, lineHeight: 13, weight: 500, emphasizedWeight: 600, tracking: 0 },
  },
]);

/** An icon scale step: the icon box is the text style's font size times this factor (decision G5-2). */
export interface IconScale {
  /** Name without the `--glass-icon-scale-` prefix. */
  readonly name: 'small' | 'medium' | 'large';
  readonly value: number;
}

/** Icon scales (decision G5-2): small 0.8, medium 1 (default), large 1.25. */
export const ICON_SCALES: readonly IconScale[] = Object.freeze([
  { name: 'small', value: 0.8 },
  { name: 'medium', value: 1 },
  { name: 'large', value: 1.25 },
]);

/** Icon stroke width for regular text weights, in icon units (decision G5-3). */
export const ICON_STROKE_REGULAR = 1.5;

/** Icon stroke width for semibold and bold text weights, in icon units (decision G5-3). */
export const ICON_STROKE_STRONG = 2;

/** First weight that counts as semibold: iOS 590, macOS 600 (decision G5-3). Lighter is regular. */
export const ICON_STRONG_WEIGHT = 590;

/**
 * Default icon stroke width for a text weight (decision G5-3): 1.5 below semibold,
 * 2 for semibold (590/600) and bold (700) and heavier. Uses the style's regular `weight`.
 */
export function iconStrokeWidth(weight: number): number {
  return weight < ICON_STRONG_WEIGHT ? ICON_STROKE_REGULAR : ICON_STROKE_STRONG;
}

/** One font family stack. */
export interface FontFamily {
  /** Name without the `--glass-font-` prefix. */
  readonly name: string;
  /** CSS value. */
  readonly value: string;
}

/**
 * Font stacks (D: Q14, D4:171-174). `sans` is the default text font and yields to the
 * `--glass-font` setting (G3); with no font set the system stack applies. The family
 * names in quotes are unverified as installed-font names (D4:168).
 */
export const FONT_FAMILIES: readonly FontFamily[] = Object.freeze([
  {
    name: 'sans',
    value: 'var(--glass-font, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", sans-serif)',
  },
  { name: 'rounded', value: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif' },
  { name: 'mono', value: 'ui-monospace, "SF Mono", Menlo, Consolas, "Cascadia Mono", monospace' },
  { name: 'serif', value: 'ui-serif, "New York", Georgia, serif' },
]);

/** A length that differs by platform, in pt (emitted as px). */
export interface PlatformLength {
  /** Name without the group prefix (`--glass-space-`, `--glass-radius-` or `--glass-size-`). */
  readonly name: string;
  readonly ios: number;
  readonly macos: number;
  /** Where the values come from (doc line references). */
  readonly ref: string;
}

/**
 * Spacing (`--glass-space-*`). Inline = left/right, block = top/bottom.
 * macOS has one push-button size (D10:278), so its three control steps are equal.
 */
export const SPACING: readonly PlatformLength[] = Object.freeze([
  { name: 'row-inline', ios: 16, macos: 14, ref: 'D10:242 list row / D10:385 sidebar list' },
  { name: 'bar-inline', ios: 16, macos: 8, ref: 'D10:154 / D10:367' },
  { name: 'bar-gap', ios: 5, macos: 8, ref: 'D10:154 / D10:367' },
  { name: 'content', ios: 16, macos: 20, ref: 'D10:203 sheet content top / D10:375 content area' },
  // macOS alert padding is 20 top and 16 on the sides and bottom (D10:408); 16 is used.
  { name: 'alert', ios: 14, macos: 16, ref: 'D10:209 / D10:408' },
  { name: 'menu-inline', ios: 16, macos: 12, ref: 'D10:224 / D10:400' },
  { name: 'menu-block', ios: 10, macos: 5, ref: 'D10:226 / D10:400' },
  { name: 'field-inline', ios: 10, macos: 8, ref: 'D10:116 / D10:339' },
  { name: 'control-inline-small', ios: 10, macos: 16, ref: 'D10:30 / D10:284' },
  { name: 'control-inline-medium', ios: 14, macos: 16, ref: 'D10:31 / D10:284' },
  { name: 'control-inline-large', ios: 20, macos: 16, ref: 'D10:32 / D10:284' },
  { name: 'control-block-small', ios: 4, macos: 0, ref: 'D10:30 / D10:284' },
  { name: 'control-block-medium', ios: 7, macos: 0, ref: 'D10:31 / D10:284' },
  { name: 'control-block-large', ios: 14, macos: 0, ref: 'D10:32 / D10:284' },
]);

/** A length that is the same everywhere. */
export interface FixedLength {
  readonly name: string;
  readonly value: number;
  readonly ref: string;
}

/** Spacing between targets (`--glass-space-target-gap-*`), platform independent (D1:192). */
export const TARGET_GAPS: readonly FixedLength[] = Object.freeze([
  { name: 'target-gap-bezeled', value: 12, ref: 'D1:192' },
  { name: 'target-gap-unbezeled', value: 24, ref: 'D1:192' },
]);

/**
 * Corner radii (`--glass-radius-*`), in px. `capsule` and `control` are 1000 so any
 * height gives a full capsule (kit value, D10:33).
 */
export const RADII: readonly PlatformLength[] = Object.freeze([
  { name: 'capsule', ios: 1000, macos: 1000, ref: 'D10:33 / D10:300' },
  { name: 'control', ios: 1000, macos: 6, ref: 'D10:33 bordered button capsule / D10:284 push button' },
  { name: 'field', ios: 26, macos: 6, ref: 'D10:115 / D10:339' },
  { name: 'menu', ios: 34, macos: 12, ref: 'D10:225 / D10:400' },
  { name: 'popover', ios: 38, macos: 20, ref: 'D10:217 / D10:406' },
  { name: 'sheet', ios: 38, macos: 16, ref: 'D10:200 / D10:377 sheet (the window radius is D10:359, also 16)' },
  { name: 'alert', ios: 34, macos: 10, ref: 'D10:210 / D10:408' },
  // Size names for a surface that is not tied to one control (decisions G24a-d, G24a-e; chosen from a picture, not from the kit).
  { name: 'small', ios: 12, macos: 6, ref: 'G24a-e' },
  { name: 'medium', ios: 26, macos: 12, ref: 'G24a-e' },
  { name: 'large', ios: 38, macos: 20, ref: 'G24a-e' },
  // The kit has no iOS focus ring radius: iOS uses the macOS kit value (decision G4b-b).
  { name: 'focus-ring', ios: 6, macos: 6, ref: 'iOS not in kit, macOS value per G4b-b / D10:341' },
]);

/** A radius derived from an outer radius and the padding inside it (concentric corners). */
export interface DerivedRadius {
  /** Name without the `--glass-radius-` prefix. */
  readonly name: string;
  /** Name of the outer radius token (in {@link RADII}). */
  readonly outer: string;
  /** Name of the padding token (in {@link SPACING}). */
  readonly padding: string;
}

/** Inner radius = outer radius - padding. */
export const DERIVED_RADII: readonly DerivedRadius[] = Object.freeze([
  { name: 'menu-inner', outer: 'menu', padding: 'menu-block' },
  { name: 'sheet-inner', outer: 'sheet', padding: 'content' },
  { name: 'alert-inner', outer: 'alert', padding: 'alert' },
]);

/**
 * CSS for a concentric inner radius: outer minus padding, never negative.
 * Both arguments are CSS lengths, such as `var(--glass-radius-menu)`.
 */
export function concentricRadius(outer: string, padding: string): string {
  return `max(0px, calc(${outer} - ${padding}))`;
}

/**
 * Sizes (`--glass-size-*`). The Figma kit has only one macOS push-button height (24, D10:278,
 * D10:284). macOS small (20) and large (32) are Apple AppKit control heights, not from the kit:
 * decision G4b-c, an exception to Q27.
 */
export const SIZES: readonly PlatformLength[] = Object.freeze([
  { name: 'control-height-small', ios: 28, macos: 20, ref: 'D10:26 / AppKit small, not from the kit (G4b-c)' },
  { name: 'control-height-medium', ios: 34, macos: 24, ref: 'D10:27 / D10:284' },
  { name: 'control-height-large', ios: 50, macos: 32, ref: 'D10:28 / AppKit large, not from the kit (G4b-c)' },
  { name: 'bar-height', ios: 54, macos: 44, ref: 'D10:154 compact nav bar / D10:367 toolbar row' },
  { name: 'bar-item-height', ios: 44, macos: 24, ref: 'D10:159 / D10:368' },
  { name: 'row-height', ios: 52, macos: 32, ref: 'D10:242 / D10:386 sidebar row Medium' },
  { name: 'menu-item-height', ios: 40, macos: 24, ref: 'D10:227 / D10:401' },
  { name: 'field-height', ios: 44, macos: 24, ref: 'D10:116 search capsule / D10:339' },
  { name: 'alert-width', ios: 300, macos: 260, ref: 'D10:210 / D10:408' },
]);

/**
 * Border, separator, stroke and focus-ring widths (`--glass-width-*`), in px (decision G4b-d).
 * Where the kit has no iOS value, the macOS value is reused. The macOS focus ring is 3.5 plus a
 * 1 inner line (D10:341, D10:682), not the 3 of D10:745 (decision G4b-e).
 */
export const WIDTHS: readonly PlatformLength[] = Object.freeze([
  { name: 'separator', ios: 1, macos: 1, ref: 'D10:229 / D10:244 iOS; D10:403 menu / D10:322 stepper' },
  { name: 'field-ring', ios: 1, macos: 1, ref: 'iOS not in kit, macOS value per G4b-d / D10:339 text field outer ring' },
  { name: 'stroke', ios: 0.5, macos: 0.5, ref: 'D10:65 pressed knob glass stroke / D10:406 popover, D10:351 progress' },
  { name: 'stroke-tooltip', ios: 0.6, macos: 0.6, ref: 'iOS not in kit, macOS value per G4b-d / D10:412' },
  { name: 'focus-ring', ios: 3.5, macos: 3.5, ref: 'iOS not in kit, macOS value per G4b-d / D10:341, D10:682 (not 3 of D10:745, G4b-e)' },
  { name: 'focus-ring-inner', ios: 1, macos: 1, ref: 'iOS not in kit, macOS value per G4b-d / D10:341, D10:682' },
]);

/**
 * Aliases that follow the control size (`small`, `medium`, `large`). The alias
 * `--glass-<base>` is `var(--glass-<base>-<step>)`. Each base names a group (`size` or `space`).
 */
export const CONTROL_ALIASES: readonly string[] = Object.freeze([
  'size-control-height',
  'space-control-inline',
  'space-control-block',
]);

/** The control size steps in order. */
export const CONTROL_SIZE_STEPS = Object.freeze(['small', 'medium', 'large'] as const);

/** The step the aliases use when no control size is set (D: A2 default `medium`). */
export const DEFAULT_CONTROL_SIZE_STEP = 'medium';

/** A size that depends on the pointer, not the platform (D1:181-192). */
export interface PointerLength {
  /** Name without the `--glass-size-` prefix. */
  readonly name: string;
  /** Mouse and trackpad (the macOS row). */
  readonly fine: number;
  /** Touch (the iOS row). */
  readonly coarse: number;
  readonly ref: string;
}

/** Hit targets, chosen by `@media (pointer: coarse)` and not by platform (D1:186-187). */
export const HIT_TARGETS: readonly PointerLength[] = Object.freeze([
  { name: 'hit-target', fine: 28, coarse: 44, ref: 'D1:186-187 default control' },
  { name: 'hit-target-min', fine: 20, coarse: 28, ref: 'D1:186-187 minimum control' },
]);
