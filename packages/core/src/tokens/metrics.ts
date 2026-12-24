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
/** Apple HIG Widgets page (sizes in the Specifications tables; read 2026-12-19 from its JSON). Source of the S46 widget refs. */
const WIDGETS_HIG = 'https://developer.apple.com/design/human-interface-guidelines/widgets';

/** Apple HIG App icons page (Specifications: 1024x1024 px layout size only). Source note of the S46 app icon refs. */
const APP_ICONS_HIG = 'https://developer.apple.com/design/human-interface-guidelines/app-icons';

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

/** Name of a text style (`--glass-font-<name>-*`), see {@link TEXT_STYLES}. */
export type GlassTextStyleName =
  | 'large-title'
  | 'title-1'
  | 'title-2'
  | 'title-3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subheadline'
  | 'footnote'
  | 'caption-1'
  | 'caption-2';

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
  /** The length follows the text settings (`textSizing`, `textScale`), like text: emitted as `calc(n * text unit)` and not as px. */
  readonly scales?: boolean;
  /** Where the values come from (doc line references). */
  readonly ref: string;
}

/**
 * Spacing (`--glass-space-*`). Inline = left/right, block = top/bottom.
 * macOS has one push-button size (D10:278), so its three control steps are equal.
 */
export const SPACING: readonly PlatformLength[] = Object.freeze([
  { name: 'row-inline', ios: 16, macos: 14, ref: 'D10:242 list row / D10:385 sidebar list' },
  // List row (S13): space above and below a two-line row, and between the leading, content, trailing and accessory parts. Own values.
  { name: 'row-block', ios: 8, macos: 4, ref: 'S13, own value' },
  { name: 'row-gap', ios: 12, macos: 8, ref: 'S13, own value' },
  // Swipe action (S14): space left and right of the label, and between the icon and the label. Own values, PROVISIONAL.
  { name: 'swipe-action-inline', ios: 16, macos: 12, ref: 'S14, PROVISIONAL, no Apple number' },
  { name: 'swipe-action-gap', ios: 4, macos: 2, ref: 'S14, PROVISIONAL, no Apple number' },
  // Table cell (S16): the space at the inline edges of a cell and of a header cell. PROVISIONAL, not in the kit.
  { name: 'table-cell-inline', ios: 16, macos: 8, ref: 'S16, PROVISIONAL' },
  { name: 'bar-inline', ios: 16, macos: 8, ref: 'D10:154 / D10:367' },
  { name: 'bar-gap', ios: 5, macos: 8, ref: 'D10:154 / D10:367' },
  { name: 'content', ios: 16, macos: 20, ref: 'D10:203 sheet content top / D10:375 content area' },
  // macOS alert padding is 20 top and 16 on the sides and bottom (D10:408); 16 is used.
  { name: 'alert', ios: 14, macos: 16, ref: 'D10:209 / D10:408' },
  { name: 'menu-inline', ios: 16, macos: 12, ref: 'D10:224 / D10:400' },
  { name: 'menu-block', ios: 10, macos: 5, ref: 'D10:226 / D10:400' },
  // Menu items, separators, section titles and the small / medium tile rows (S10). iOS: D10:227 to D10:231 (item pad 0/8/0/6,
  // gap 6, separator pad 10/8, title pad 4/8/10/8, control group pad 10 gap 6, tile pad 6/4 gap 5). macOS: the separator is
  // 11 high with a 1 px line (5 + 1 + 5, D10:403), the header pad is 5/0/4/0 with a 20 inset (D10:404). PROVISIONAL, not in the
  // kit: the macOS item padding 8 and gap 6 (the iOS gap reused). The tile layouts exist on iOS only; macOS repeats the iOS values.
  { name: 'menu-item-start', ios: 6, macos: 8, ref: 'D10:227 / macOS PROVISIONAL, not in the kit' },
  { name: 'menu-item-end', ios: 8, macos: 8, ref: 'D10:227 / macOS PROVISIONAL, not in the kit' },
  { name: 'menu-item-gap', ios: 6, macos: 6, ref: 'D10:227 / macOS PROVISIONAL (iOS reused)' },
  { name: 'menu-separator-block', ios: 10, macos: 5, ref: 'D10:229 / D10:403' },
  { name: 'menu-separator-inline', ios: 8, macos: 0, ref: 'D10:229 / macOS: the line spans the menu content' },
  { name: 'menu-title-top', ios: 4, macos: 5, ref: 'D10:230 / D10:404' },
  { name: 'menu-title-bottom', ios: 10, macos: 4, ref: 'D10:230 / D10:404' },
  { name: 'menu-title-inline', ios: 8, macos: 20, ref: 'D10:230 / D10:404' },
  { name: 'menu-group-inline', ios: 10, macos: 10, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-group-gap', ios: 6, macos: 6, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-tile-inline', ios: 4, macos: 4, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-tile-block', ios: 6, macos: 6, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-tile-gap', ios: 5, macos: 5, ref: 'D10:231 (iOS only layout)' },
  // Point anchor (S19): the least distance of a menu opened at a point from the window edge. PROVISIONAL, not in the kit.
  { name: 'menu-window-margin', ios: 8, macos: 8, ref: 'PROVISIONAL, not in the kit' },
  // Menu buttons (S19). The pop-up button is iOS 65 x 44 with padding 13/0/13/0 and gap 3 (hig/10:120); macOS pop-up and pull-down are
  // 100 x 24 with padding 0/0/0/12 and gap 8 (hig/10:292-293). PROVISIONAL, not in the kit: the iOS pull-down reuses the iOS pop-up values.
  { name: 'menu-button-block', ios: 13, macos: 0, ref: 'hig/10:120 / hig/10:292, iOS pull-down PROVISIONAL' },
  { name: 'menu-button-start', ios: 0, macos: 12, ref: 'hig/10:120 / hig/10:292, iOS pull-down PROVISIONAL' },
  { name: 'menu-button-end', ios: 0, macos: 0, ref: 'hig/10:120 / hig/10:292, iOS pull-down PROVISIONAL' },
  { name: 'menu-button-gap', ios: 3, macos: 8, ref: 'hig/10:120 / hig/10:292, iOS pull-down PROVISIONAL' },
  // Edit menu bar (S19): padding 0 / 4 / 0 / 20 (top, right, bottom, left, hig/10:235). The kit has the iOS bar only; macOS reuses it, PROVISIONAL.
  { name: 'edit-bar-block', ios: 0, macos: 0, ref: 'hig/10:235 / macOS PROVISIONAL' },
  { name: 'edit-bar-end', ios: 4, macos: 4, ref: 'hig/10:235 / macOS PROVISIONAL' },
  { name: 'edit-bar-start', ios: 20, macos: 20, ref: 'hig/10:235 / macOS PROVISIONAL' },
  { name: 'field-inline', ios: 10, macos: 8, ref: 'D10:116 / D10:339' },
  // Text input (S08): inline padding of a text field (iOS list row 16, macOS 8) and the gap to the clear / reveal button
  // (PROVISIONAL, not in the kit).
  { name: 'text-field-inline', ios: 16, macos: 8, ref: 'D10:112 / D10:339' },
  { name: 'text-field-gap', ios: 8, macos: 4, ref: 'PROVISIONAL, not in the kit' },
  { name: 'control-inline-small', ios: 10, macos: 16, ref: 'D10:30 / D10:284' },
  { name: 'control-inline-medium', ios: 14, macos: 16, ref: 'D10:31 / D10:284' },
  { name: 'control-inline-large', ios: 20, macos: 16, ref: 'D10:32 / D10:284' },
  { name: 'control-block-small', ios: 4, macos: 0, ref: 'D10:30 / D10:284' },
  { name: 'control-block-medium', ios: 7, macos: 0, ref: 'D10:31 / D10:284' },
  { name: 'control-block-large', ios: 14, macos: 0, ref: 'D10:32 / D10:284' },
  // Button paddings and icon-to-label gaps (G6). iOS: D10:30-32 (padding 10/14/20, gap 3/4/4).
  // macOS medium: D10:284 (padding 16). The kit has no macOS icon-to-label gap in a push button.
  // PROVISIONAL (not in the kit): macOS small 12 and large 20 (the 16 scaled by the height steps 20/24 and
  // 32/24, rounded to even), and every macOS gap (the iOS gap values reused).
  { name: 'button-inline-small', ios: 10, macos: 12, ref: 'D10:30 / macOS small PROVISIONAL' },
  { name: 'button-inline-medium', ios: 14, macos: 16, ref: 'D10:31 / D10:284' },
  { name: 'button-inline-large', ios: 20, macos: 20, ref: 'D10:32 / macOS large PROVISIONAL' },
  { name: 'button-gap-small', ios: 3, macos: 3, ref: 'D10:30 / macOS PROVISIONAL (iOS reused)' },
  { name: 'button-gap-medium', ios: 4, macos: 4, ref: 'D10:31 / macOS PROVISIONAL (iOS reused)' },
  { name: 'button-gap-large', ios: 4, macos: 4, ref: 'D10:32 / macOS PROVISIONAL (iOS reused)' },
  // Tab bar (S34), all PROVISIONAL: the padding between the capsule and the selected item, the gap between the icon and the
  // label of an item, and the gap between the accessory and the bar (also the gap beside the minimised bar).
  { name: 'tab-bar-padding', ios: 4, macos: 3, ref: 'S34 PROVISIONAL' },
  { name: 'tab-item-gap', ios: 2, macos: 2, ref: 'S34 PROVISIONAL' },
  { name: 'tab-bar-accessory-gap', ios: 8, macos: 6, ref: 'S34 PROVISIONAL' },
  // Segmented control (S24). Padding between the track and the thumb: iOS 2 (D10:103), macOS 2 (D10:333 toolbar). Inline
  // padding of a segment label: iOS 6 (option pad 3/6, D10:99), macOS 10 (D10:331).
  { name: 'segmented-pad', ios: 2, macos: 2, ref: 'D10:103 / D10:333' },
  { name: 'segmented-inline', ios: 6, macos: 10, ref: 'D10:99 / D10:331' },
  // Rating (S24): the gap between two stars. PROVISIONAL, Apple gives no number.
  { name: 'rating-star-gap', ios: 8, macos: 4, ref: 'S24 PROVISIONAL, no Apple number' },
  // Wheel pickers (S27): the room beside the text inside a wheel, and the gap between two wheels. PROVISIONAL, the kit has no wheel.
  { name: 'wheel-inline', ios: 8, macos: 6, ref: 'S27 PROVISIONAL, no Apple number' },
  { name: 'wheel-gap', ios: 4, macos: 2, ref: 'S27 PROVISIONAL, no Apple number' },
  // Colour picker (S30): the gap between its parts. Image well (S30): the space between the edge and the picture.
  { name: 'color-picker-gap', ios: 12, macos: 10, ref: 'S30 PROVISIONAL, no Apple number' },
  { name: 'image-well-pad', ios: 6, macos: 4, ref: 'S30 PROVISIONAL, no Apple number' },
  // Toolbars (S32). The padding of the top bar is `bar-inline` on the sides and `toolbar-block-end` below (iOS 0/16/10/16, macOS
  // 0/8/8/8, D10:154 / D10:367); a regular horizontal size class (the iPad bar, 0/10/10/10, D10:158) uses `toolbar-inline-regular`.
  // The iPad has no platform value of its own, so its kit numbers follow the size class (S32 own mapping). The bottom bar is
  // 4/28/32/28 on iPhone and 4/10/10/10 on iPad (D10:166, D10:167); macOS has no bottom bar in the kit, so its values are the
  // macOS toolbar row padding (S32 PROVISIONAL). The window toolbar is a macOS bar: its values are the macOS ones on both
  // platforms (D10:366, D10:367).
  { name: 'toolbar-block-end', ios: 10, macos: 8, ref: 'D10:154 / D10:367' },
  { name: 'toolbar-inline-regular', ios: 10, macos: 8, ref: 'D10:158 iPad / D10:367' },
  { name: 'bottom-bar-block-start', ios: 4, macos: 4, ref: 'D10:166 / macOS S32 PROVISIONAL' },
  { name: 'bottom-bar-block-end', ios: 32, macos: 8, ref: 'D10:166 / macOS S32 PROVISIONAL' },
  { name: 'bottom-bar-inline', ios: 28, macos: 8, ref: 'D10:166 / macOS S32 PROVISIONAL' },
  { name: 'bottom-bar-block-end-regular', ios: 10, macos: 8, ref: 'D10:167 iPad / macOS S32 PROVISIONAL' },
  { name: 'bottom-bar-inline-regular', ios: 10, macos: 8, ref: 'D10:167 iPad / macOS S32 PROVISIONAL' },
  { name: 'window-toolbar-inline', ios: 8, macos: 8, ref: 'D10:366 / D10:367' },
  { name: 'window-toolbar-gap', ios: 8, macos: 8, ref: 'D10:367' },
  { name: 'window-toolbar-title-gap', ios: 16, macos: 16, ref: 'D10:366' },
  // Sheet (S11, Apple kit): the grabber sits 6 from the top (a 10 high slot, padding-top 6); at a partial detent
  // the sheet floats 6 from the sides and the bottom (390 of 402 wide at medium, Q10). macOS uses the same values (Q13).
  { name: 'sheet-grabber-top', ios: 6, macos: 6, ref: 'S11 / kit hig/10 grabber slot' },
  { name: 'sheet-inset', ios: 6, macos: 6, ref: 'S11 Q10 / kit 390 of 402' },
  // Activity view (S21): between an icon or preview and its text.
  { name: 'activity-gap', ios: 12, macos: 8, ref: 'S21 PROVISIONAL, no Apple number' },
  // Disclosure (S18-b): the gap between the triangle and the label of a `glass-disclosure-group`, and the gap between
  // a summary and the content that it reveals. Our own values: the kit has no disclosure group.
  { name: 'disclosure-gap', ios: 6, macos: 6, ref: 'S18-b, own value' },
  { name: 'disclosure-content-gap', ios: 8, macos: 6, ref: 'S18-b, own value' },
  // Box (S18-m): the padding inside a `glass-box` and the gap between its title and the content. Our own values: the kit has no group box.
  { name: 'box-padding', ios: 12, macos: 12, ref: 'S18-m, own value' },
  { name: 'box-title-gap', ios: 8, macos: 6, ref: 'S18-m, own value' },
  // Widget (S46-b): the standard content margin of a widget. iOS 16: HIG Widgets "Choosing margins and padding" ("16 points
  // for most widgets", 11 when tighter). The page says Mac desktop and Lock Screen margins are smaller but gives no number.
  { name: 'widget-padding', ios: 16, macos: 16, ref: 'iOS: ' + WIDGETS_HIG + ' margins; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-accessory-padding', ios: 8, macos: 8, ref: 'S46 PROVISIONAL, no Apple number' },
  // App icon label (S46-f): the gap between the icon and its label.
  { name: 'app-icon-label-gap', ios: 6, macos: 4, ref: 'S46 PROVISIONAL, no Apple number' },
  // Shortcut tile (S46-k): the padding inside the tile and the gap between its icon and its label. Our own values.
  { name: 'shortcut-tile-padding', ios: 12, macos: 10, ref: 'S46 PROVISIONAL, no Apple number' },
  { name: 'shortcut-tile-gap', ios: 4, macos: 4, ref: 'S46 PROVISIONAL, no Apple number' },
  // Sidebar (S37). The inset is the room between the glass edge and the rows: iOS 10 (floating window, kit 1.14), macOS 14 inline
  // (kit 2.9 list inset); the block insets are 10 on both (kit macOS bottom 10; the top is our own value, so the first row clears the
  // corner). Indent per level: iOS +20 (kit 1.14), macOS +12 (kit 2.9). Row padding and the gap between the icon and the label:
  // iOS 10 and 8 (kit 1.14); macOS gap 4 (kit 2.9), the macOS row padding is not in the kit (own value 8).
  { name: 'sidebar-inset-inline', ios: 10, macos: 14, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-inset-block-start', ios: 10, macos: 10, ref: 'S37, kit 1.14; macOS own value' },
  { name: 'sidebar-inset-block-end', ios: 10, macos: 10, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-indent', ios: 20, macos: 12, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-row-inline', ios: 10, macos: 8, ref: 'S37, kit 1.14; macOS own value' },
  { name: 'sidebar-row-gap', ios: 8, macos: 4, ref: 'S37, kit 1.14 / 2.9' },
  // Collection (S15): the gap between items (iOS 2 like Photos' grid, macOS 12 like Finder icon view) and the carousel's gap
  // between slides and inset at the ends (aligns with content margins, the App Store shelf). Apple gives no numbers.
  { name: 'collection-gap', ios: 2, macos: 12, ref: 'S15 PROVISIONAL, no Apple number' },
  { name: 'carousel-gap', ios: 12, macos: 16, ref: 'S15 PROVISIONAL, no Apple number' },
  { name: 'carousel-inset', ios: 20, macos: 20, ref: 'S15 PROVISIONAL, no Apple number' },
  // Digit entry (S26): the gap between two digit cells. The HIG page is tvOS only and has no numbers.
  { name: 'digit-entry-gap', ios: 8, macos: 6, ref: 'S26 PROVISIONAL, no Apple number' },
  // Keyboard accessory (S26): the room round the bar (to the keyboard and to the sides), the padding at its ends and the gap between its items.
  { name: 'keyboard-accessory-margin', ios: 8, macos: 8, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'keyboard-accessory-inline', ios: 8, macos: 6, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'keyboard-accessory-gap', ios: 8, macos: 6, ref: 'S26 PROVISIONAL, no Apple number' },
  // Command palette (S31): the least room to the edges of the window, and the padding round the commands. Spotlight is not in the kit.
  { name: 'command-palette-margin', ios: 8, macos: 20, ref: 'S31 PROVISIONAL, no Apple number' },
  { name: 'command-palette-padding', ios: 8, macos: 8, ref: 'S31 PROVISIONAL, no Apple number' },
]);

/** A length that is the same everywhere. */
export interface FixedLength {
  readonly name: string;
  readonly value: number;
  readonly ref: string;
}

/**
 * Spacing between targets (`--glass-space-target-gap-*`), platform independent (D1:192), and the distance at which glass
 * shapes of a `glass-effect-group` start to merge (`--glass-space-effect-group`, S01-a: Apple documents no default; fixed px, iOS and macOS the same).
 */
export const TARGET_GAPS: readonly FixedLength[] = Object.freeze([
  { name: 'target-gap-bezeled', value: 12, ref: 'D1:192' },
  { name: 'target-gap-unbezeled', value: 24, ref: 'D1:192' },
  { name: 'effect-group', value: 16, ref: 'S01-a' },
  // The effect group spacing of a toolbar (S32 PROVISIONAL): below half the gap between its items (5 on iOS), so separate items stay
  // separate shapes (the shapes merge from twice the spacing). A `glass-toolbar-group` merges its own items through its gap of 0.
  { name: 'toolbar-effect-group', value: 2, ref: 'S32 PROVISIONAL' },
  // The gap between the buttons of a `glass-button-group` (S06-f): Apple groups toolbar items in one capsule, no gap, iOS and macOS the same.
  { name: 'button-group', value: 0, ref: 'S06-f' },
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
  // Panel (S22): the macOS utility panel is 15 (D10:360). The kit has no iOS panel: iOS uses the medium size name, PROVISIONAL.
  { name: 'panel', ios: 26, macos: 15, ref: 'S22 PROVISIONAL, not in the kit / D10:360' },
  // Menu item highlight (S10): the open row is r 100 on iOS (D10:232), the hover row r 8 on macOS (D10:401). The tile of the iOS control group is r 20 (D10:231).
  { name: 'menu-item', ios: 100, macos: 8, ref: 'D10:232 / D10:401' },
  { name: 'menu-tile', ios: 20, macos: 20, ref: 'D10:231 (iOS only layout)' },
  // Context menu preview (S19): r 30 on iOS (hig/10:233). The kit has no macOS preview: PROVISIONAL, reuses it.
  { name: 'context-preview', ios: 30, macos: 30, ref: 'hig/10:233 / macOS PROVISIONAL, not in the kit' },
  // Edit menu bar (S19): a capsule (r 100, hig/10:235). The kit has the iOS bar only; macOS reuses it, PROVISIONAL.
  { name: 'edit-bar', ios: 100, macos: 100, ref: 'hig/10:235 / macOS PROVISIONAL' },
  // Menu buttons (S19): pop-up and pull-down r 6 on macOS (hig/10:292-293); the iOS buttons are round (r 100), PROVISIONAL. Icon-only r 100 (hig/10:292).
  { name: 'menu-button', ios: 100, macos: 6, ref: 'macOS hig/10:292 / iOS PROVISIONAL, not in the kit' },
  { name: 'menu-button-icon-only', ios: 100, macos: 100, ref: 'hig/10:292' },
  // Size names for a surface that is not tied to one control (decisions G24a-d, G24a-e; chosen from a picture, not from the kit).
  { name: 'small', ios: 12, macos: 6, ref: 'G24a-e' },
  { name: 'medium', ios: 26, macos: 12, ref: 'G24a-e' },
  { name: 'large', ios: 38, macos: 20, ref: 'G24a-e' },
  // The kit has no iOS focus ring radius: iOS uses the macOS kit value (decision G4b-b).
  { name: 'focus-ring', ios: 6, macos: 6, ref: 'iOS not in kit, macOS value per G4b-b / D10:341' },
  // Our own value, no kit value (S03-e).
  { name: 'keycap', ios: 6, macos: 4, ref: 'S03-e, own value' },
  // Disclosure button (S18-d): kit macOS 24x24, radius 6 (D10 section 2.1, node 4346:6468). iOS has no kit value, the same is used.
  { name: 'disclosure-button', ios: 6, macos: 6, ref: 'S18-d, kit macOS 4346:6468; iOS not in kit' },
  // Our own values, no kit value (S18-m): the group box and the card.
  { name: 'box', ios: 12, macos: 6, ref: 'S18-m, own value' },
  { name: 'card', ios: 20, macos: 12, ref: 'S18-n, own value' },
  // Segmented control (S24): the track is a capsule on iOS (D10:98) and radius 6 on macOS (D10:330); the thumb is a capsule on
  // iOS (D10:100). The macOS thumb radius 4 is PROVISIONAL (not in the kit): the track radius minus the padding (concentric).
  { name: 'segmented-track', ios: 1000, macos: 6, ref: 'D10:98 / D10:330' },
  { name: 'segmented-thumb', ios: 1000, macos: 4, ref: 'D10:100 / macOS PROVISIONAL, 6 - 2' },
  // Widget (S46-b): the HIG Widgets page gives no radius (it says to use a SwiftUI container for the correct one), so
  // 22 and 20 and the rectangular accessory 12 are PROVISIONAL.
  { name: 'widget', ios: 22, macos: 20, ref: 'S46 PROVISIONAL, no Apple number (' + WIDGETS_HIG + ' gives none)' },
  { name: 'widget-accessory', ios: 12, macos: 12, ref: 'S46 PROVISIONAL, no Apple number' },
  // Shortcut tile (S46-k): the corner radius of the Spotlight App Shortcuts tile.
  { name: 'shortcut-tile', ios: 16, macos: 12, ref: 'S46 PROVISIONAL, no Apple number' },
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
  { name: 'command-palette-inner', outer: 'popover', padding: 'command-palette-padding' },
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
  // Menu (S10): iOS width 238 (D10:224). macOS has no fixed width, a menu is as wide as its items: 184 is the narrowest kit item (160) plus the
  // inline padding 12 twice (D10:400, D10:401). An item with a subtitle is 60 high on iOS (D10:227); the kit has no macOS value, so the
  // minimum stays the item height and the row grows with its text. The check column (the checkmark of a toggle item) is PROVISIONAL, not
  // in the kit. The tile height of the iOS control group is D10:231.
  { name: 'menu-width', ios: 238, macos: 184, ref: 'D10:224 / D10:400, D10:401' },
  { name: 'menu-item-height-subtitle', ios: 60, macos: 24, ref: 'D10:227 / macOS: not in the kit, the item height' },
  { name: 'menu-check-width', ios: 20, macos: 16, ref: 'PROVISIONAL, not in the kit' },
  { name: 'menu-tile-height', ios: 56, macos: 56, ref: 'D10:231 (iOS only layout)' },
  // Context menu (S19): iOS width 250 (hig/10:224). macOS keeps the menu minimum (S10-e), no new value.
  { name: 'context-menu-width', ios: 250, macos: 184, ref: 'hig/10:224 / macOS S10-e' },
  // Edit menu bar (S19): 232 x 44 (hig/10:235). The kit has the iOS bar only; macOS reuses it, PROVISIONAL.
  { name: 'edit-bar-width', ios: 232, macos: 232, ref: 'hig/10:235 / macOS PROVISIONAL' },
  { name: 'edit-bar-height', ios: 44, macos: 44, ref: 'hig/10:235 / macOS PROVISIONAL' },
  // Menu buttons (S19). Pop-up: iOS 65 x 44 (hig/10:120), macOS 100 x 24 (hig/10:292), also the macOS pull-down (hig/10:293). The iOS
  // pull-down reuses the iOS pop-up size, PROVISIONAL. Icon-only 24 x 24 (hig/10:292).
  { name: 'pop-up-width', ios: 65, macos: 100, ref: 'hig/10:120 / hig/10:292' },
  { name: 'pop-up-height', ios: 44, macos: 24, ref: 'hig/10:120 / hig/10:292' },
  { name: 'pull-down-width', ios: 65, macos: 100, ref: 'hig/10:293 / iOS PROVISIONAL, reuses the pop-up' },
  { name: 'pull-down-height', ios: 44, macos: 24, ref: 'hig/10:293 / iOS PROVISIONAL, reuses the pop-up' },
  { name: 'menu-button-icon-only', ios: 24, macos: 24, ref: 'hig/10:292' },
  { name: 'field-height', ios: 44, macos: 24, ref: 'D10:116 search capsule / D10:339' },
  // Text input (S08): the text field row is 52 high on iOS (the radius `field` 26 makes it a capsule) and 24 on macOS.
  // The minimum width is the kit's background component (160) and the macOS text field (120). The glyph is the clear and
  // reveal icon: macOS 16 is the search glyph (D10:349), iOS 20 is PROVISIONAL (not in the kit).
  { name: 'text-field-height', ios: 52, macos: 24, ref: 'D10:112 / D10:339' },
  { name: 'text-field-min-width', ios: 160, macos: 120, ref: 'D10:115 / D10:339' },
  { name: 'text-field-glyph', ios: 20, macos: 16, ref: 'iOS PROVISIONAL / D10:349' },
  { name: 'alert-width', ios: 300, macos: 260, ref: 'D10:210 / D10:408' },
  // Scroll view (S04-f): edge effect band depth, owner choice 48 on both platforms; thin scrollbar for the
  // `::-webkit-scrollbar` fallback (no kit value).
  { name: 'scroll-edge', ios: 48, macos: 48, ref: 'S04-f' },
  { name: 'scrollbar-thin', ios: 8, macos: 8, ref: 'S04-g, no kit value' },
  // Disclosure button (S18-d): kit macOS 24x24 (D10 section 2.1, 4346:6468); iOS has no kit value, the same size is used.
  { name: 'disclosure-button', ios: 24, macos: 24, ref: 'S18-d, kit macOS 4346:6468; iOS not in kit' },
  // Collection and carousel (S15): minimum item size of the auto-fill grid (iOS about a Photos thumbnail on a phone, macOS a Finder
  // icon), carousel slide inline size (App Store card shelf) and the round prev / next button. Apple gives no numbers.
  { name: 'collection-item-min-size', ios: 96, macos: 96, ref: 'S15 PROVISIONAL, no Apple number' },
  { name: 'carousel-item-size', ios: 280, macos: 320, ref: 'S15 PROVISIONAL, no Apple number' },
  { name: 'carousel-button-size', ios: 32, macos: 32, ref: 'S15 PROVISIONAL, no Apple number' },

  // Switch (G6, decisions G24b-j). Track: iOS 64x28 is the kit (D10:59); iOS small 44x20 and large 80x36 are
  // owner sizes (G24b-j, the kit's macOS Small / XL boxes, D10:302); macOS 44x20 / 54x24 / 64x28 are kit boxes.
  { name: 'switch-track-width-small', ios: 44, macos: 44, ref: 'G24b-j / D10:302' },
  { name: 'switch-track-width-medium', ios: 64, macos: 54, ref: 'D10:59 / D10:300' },
  { name: 'switch-track-width-large', ios: 80, macos: 64, ref: 'G24b-j / D10:302' },
  { name: 'switch-track-height-small', ios: 20, macos: 20, ref: 'G24b-j / D10:302' },
  { name: 'switch-track-height-medium', ios: 28, macos: 24, ref: 'D10:59 / D10:300' },
  { name: 'switch-track-height-large', ios: 36, macos: 28, ref: 'G24b-j / D10:302' },
  // Knob at rest. Kit: iOS medium 38x24 (D10:63), macOS medium 32x20 (D10:300). PROVISIONAL (scaled from the
  // medium kit ratio by track width and height, rounded): every other size.
  { name: 'switch-knob-width-small', ios: 26, macos: 26, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-width-medium', ios: 38, macos: 32, ref: 'D10:63 / D10:300' },
  { name: 'switch-knob-width-large', ios: 48, macos: 38, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-height-small', ios: 17, macos: 17, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-height-medium', ios: 24, macos: 20, ref: 'D10:63 / D10:300' },
  { name: 'switch-knob-height-large', ios: 31, macos: 23, ref: 'PROVISIONAL, kit ratio' },
  // Knob while pressed. Kit: iOS medium 58x38 (D10:64), macOS medium 50x31 (D10:303). PROVISIONAL: scaled
  // from those by the track size, rounded.
  { name: 'switch-knob-pressed-width-small', ios: 40, macos: 41, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-pressed-width-medium', ios: 58, macos: 50, ref: 'D10:64 / D10:303' },
  { name: 'switch-knob-pressed-width-large', ios: 73, macos: 59, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-pressed-height-small', ios: 27, macos: 26, ref: 'PROVISIONAL, kit ratio' },
  { name: 'switch-knob-pressed-height-medium', ios: 38, macos: 31, ref: 'D10:64 / D10:303' },
  { name: 'switch-knob-pressed-height-large', ios: 49, macos: 36, ref: 'PROVISIONAL, kit ratio' },

  // Slider (S23, decisions S23-b). Track 6 high, radius 3 (D10:75, D10:312). Thumb at rest: iOS 38x24 (the switch knob, D10:63);
  // macOS 25x20 is the kit's clicked knob (D10 section 05 #2), used at rest too (S23-b). Lens while pressed: iOS 58x38 (D10:64);
  // macOS has no kit value, so the same growth ratio (38 and 32, rounded). Gap between the track and a min or max symbol: 12.
  { name: 'slider-track-height', ios: 6, macos: 6, ref: 'D10:75 / D10:312' },
  { name: 'slider-track-radius', ios: 3, macos: 3, ref: 'D10:75' },
  { name: 'slider-thumb-width', ios: 38, macos: 25, ref: 'D10:63 / S23-b, kit clicked knob' },
  { name: 'slider-thumb-height', ios: 24, macos: 20, ref: 'D10:63 / S23-b, kit clicked knob' },
  { name: 'slider-lens-width', ios: 58, macos: 38, ref: 'D10:64 / S23-b, same growth ratio' },
  { name: 'slider-lens-height', ios: 38, macos: 32, ref: 'D10:64 / S23-b, same growth ratio' },
  { name: 'slider-symbol-gap', ios: 12, macos: 12, ref: 'D10 1.3, kit' },
  { name: 'slider-min-width', ios: 100, macos: 100, ref: 'D10:312, kit macOS slider 100x24' },

  // Stepper (S23-g). iOS: a 92x32 capsule, halves 46x32, separator 1x24, glyph 17 (D10 section 1.4). macOS: a 20x24 control with
  // radius 6, halves 20x12, separator 14x1, glyph 12 (D10 section 2.4). One size per platform: the kit has no other.
  { name: 'stepper-width', ios: 92, macos: 20, ref: 'D10 1.4 {5415:17699} / D10 2.4 {121:12080}' },
  { name: 'stepper-height', ios: 32, macos: 24, ref: 'D10 1.4 {5415:17699} / D10 2.4 {121:12080}' },
  { name: 'stepper-radius', ios: 16, macos: 6, ref: 'D10 1.4 (r 100, a capsule) / D10 2.4' },
  { name: 'stepper-half-width', ios: 46, macos: 20, ref: 'D10 1.4 {5415:17689} / D10 2.4' },
  { name: 'stepper-half-height', ios: 32, macos: 12, ref: 'D10 1.4 {5415:17689} / D10 2.4' },
  { name: 'stepper-separator-width', ios: 1, macos: 14, ref: 'D10 1.4 {5415:17700} / D10 2.4' },
  { name: 'stepper-separator-height', ios: 24, macos: 1, ref: 'D10 1.4 {5415:17700} / D10 2.4' },
  { name: 'stepper-glyph', ios: 17, macos: 12, ref: 'D10 1.4 {5415:17690} / D10 2.4' },

  // Spinner box (G6, G24b-q). iOS 14 / 20 / 35 (D10:129). macOS small 16 and large 32 (D10:352); macOS medium
  // 24 is the owner's choice (G24b-q), not in the kit.
  { name: 'spinner-small', ios: 14, macos: 16, ref: 'D10:129 / D10:352' },
  { name: 'spinner-medium', ios: 20, macos: 24, ref: 'D10:129 / G24b-q' },
  { name: 'spinner-large', ios: 35, macos: 32, ref: 'D10:129 / D10:352' },

  // Progress (S41). The progress circle has no size tokens of its own: its box is the spinner box (`--glass-size-spinner`,
  // S41 spec section 5, same sizes, same control size alias).
  // Bar thickness: iOS 4 (one size, kit "Progress bar"); macOS small 6 and medium 10 (kit). The kit has no large bar, so large
  // is the medium value (PROVISIONAL). `control-size` is ignored on iOS, so all three iOS rows are 4.
  { name: 'progress-bar-thickness-small', ios: 4, macos: 6, ref: 'P19, Apple kit progress bar' },
  { name: 'progress-bar-thickness-medium', ios: 4, macos: 10, ref: 'P19, Apple kit progress bar' },
  { name: 'progress-bar-thickness-large', ios: 4, macos: 10, ref: 'PROVISIONAL, the medium value, no kit large bar' },
  // Ring stroke of the determinate circle (S41-k): our own, PROVISIONAL, about size / 8 with a minimum of 2
  // (iOS 14 / 20 / 35 -> 2 / 2.5 / 4, macOS 16 / 24 / 32 -> 2 / 3 / 4).
  { name: 'progress-ring-stroke-small', ios: 2, macos: 2, ref: 'S41-k, PROVISIONAL about size / 8, min 2' },
  { name: 'progress-ring-stroke-medium', ios: 2.5, macos: 3, ref: 'S41-k, PROVISIONAL about size / 8, min 2' },
  { name: 'progress-ring-stroke-large', ios: 4, macos: 4, ref: 'S41-k, PROVISIONAL about size / 8, min 2' },
  // Pull distance that starts a refresh (S41-n): our own, PROVISIONAL. UIRefreshControl has no public number.
  { name: 'refresh-threshold', ios: 64, macos: 64, ref: 'S41-n, PROVISIONAL, no Apple number' },
  // Skeleton (S41-q, S41-r). Text bar: PROVISIONAL, about 2/3 of the body line box (iOS 22, macOS 16), so lines show a gap;
  // it follows the text settings. The line box is the body line height, `--glass-font-body-line-height`. The bar radius is
  // half the bar height, rounded. The default circle (and rect) size is PROVISIONAL, near the medium avatar. The fill is
  // `--glass-color-fill-secondary` (Apple secondary system fill, S41-v).
  { name: 'skeleton-text-height', ios: 14, macos: 10, scales: true, ref: 'S41 spec 7, PROVISIONAL, about 2/3 of the body line height' },
  { name: 'skeleton-text-radius', ios: 7, macos: 5, scales: true, ref: 'S41 spec 7, PROVISIONAL, half the bar height' },
  { name: 'skeleton-circle', ios: 40, macos: 32, ref: 'S41 spec 7, PROVISIONAL, near avatar-medium' },

  // Badge (S05-c). The kit has one badge, 24 high with 16 text and 7 side padding; the other heights are the
  // owner's sizes (S05-c). Text, padding and dot are PROVISIONAL (the kit ratio, rounded); the dot is half the height.
  // The badge has its own `size` attribute, so these are not control aliases.
  // All of them follow the text settings (Q15, G4b-a: `textSizing` and `textScale`), because a badge is text in a capsule.
  { name: 'badge-height-small', ios: 16, macos: 14, scales: true, ref: 'S05-c' },
  { name: 'badge-height-medium', ios: 20, macos: 16, scales: true, ref: 'S05-c' },
  { name: 'badge-height-large', ios: 24, macos: 20, scales: true, ref: 'S05-c / kit 24' },
  { name: 'badge-text-small', ios: 11, macos: 10, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-text-medium', ios: 13, macos: 11, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-text-large', ios: 16, macos: 13, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-padding-small', ios: 5, macos: 4, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-padding-medium', ios: 6, macos: 5, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-padding-large', ios: 7, macos: 6, scales: true, ref: 'PROVISIONAL, kit ratio' },
  { name: 'badge-dot-small', ios: 8, macos: 7, scales: true, ref: 'PROVISIONAL, half the height' },
  { name: 'badge-dot-medium', ios: 10, macos: 8, scales: true, ref: 'PROVISIONAL, half the height' },
  { name: 'badge-dot-large', ios: 12, macos: 10, scales: true, ref: 'PROVISIONAL, half the height' },
  // Avatar circle (S03-d): the owner's picks, not in the kit.
  { name: 'avatar-small', ios: 30, macos: 20, ref: 'S03-d' },
  { name: 'avatar-medium', ios: 42, macos: 28, ref: 'S03-d' },
  { name: 'avatar-large', ios: 60, macos: 40, ref: 'S03-d' },

  // Checkbox box and radio circle (S07-a: iOS has no Apple checkbox or radio, so it uses the macOS look at iOS sizes).
  // UNVERIFIED: macOS 16 is the upper end of "about 14 to 16 pt" (doc 05 section 2.1, no Apple number); iOS 22 is the
  // third-party size (Framework7 `--f7-checkbox-size` / `--f7-radio-size`, doc 05 section 2.1), not Apple's.
  { name: 'checkbox-box', ios: 22, macos: 16, ref: 'UNVERIFIED, doc 05 2.1: macOS about 14-16, iOS 22 oss' },
  { name: 'radio-circle', ios: 22, macos: 16, ref: 'UNVERIFIED, doc 05 2.1: macOS about 16, iOS 22 oss' },
  // Radio dot: PROVISIONAL, about 3/8 of the circle (the macOS dot reads as a bit over a third of it), rounded.
  { name: 'radio-dot', ios: 8, macos: 6, ref: 'PROVISIONAL, 3/8 of the circle' },
  // Gap between the box or circle and its trailing label (S07-g). PROVISIONAL: no Apple number; macOS 6, iOS
  // scaled by the circle ratio (22 / 16), rounded.
  { name: 'toggle-label-gap', ios: 8, macos: 6, ref: 'PROVISIONAL, no Apple number' },

  // Chip (S07-b, extra component, P18: Apple has no chip). All PROVISIONAL: a capsule a little lower than the medium
  // control (34 / 24), so it reads as a tag. Text follows the text settings like the badge. The corner radius is the
  // existing `--glass-radius-capsule`.
  { name: 'chip-height', ios: 32, macos: 22, scales: true, ref: 'PROVISIONAL, just under control-height-medium' },
  { name: 'chip-padding', ios: 12, macos: 8, scales: true, ref: 'PROVISIONAL' },
  { name: 'chip-gap', ios: 6, macos: 4, scales: true, ref: 'PROVISIONAL' },
  // The remove button's visible circle. The hit target on touch is `--glass-size-hit-target`.
  { name: 'chip-remove-size', ios: 20, macos: 14, scales: true, ref: 'PROVISIONAL' },

  // Tab bar (S34). The HIG and the kit print no metrics for the iOS 26 floating tab bar (hig/06 section 2.2), and macOS has
  // no tab bar (A4), so every value is PROVISIONAL. iOS: a floating capsule about as high as a third-party iOS 26 bar
  // (Framework7 64, hig/06); macOS: the same shape with macOS control sizes. The minimised bar is a circle as wide as the
  // bar is high. The accessory is a little lower than the bar.
  { name: 'tab-bar-height', ios: 62, macos: 48, ref: 'S34 PROVISIONAL, no Apple number' },
  { name: 'tab-accessory-height', ios: 52, macos: 40, ref: 'S34 PROVISIONAL, no Apple number' },

  // Segmented control (S24). Height by control size. iOS: medium 32 is the kit "Small" (D10:95, the standard one), large 50
  // (D10:96); small 28 is PROVISIONAL (the iOS small control height). macOS: medium 24 (D10:330); small 20 and large 32
  // are PROVISIONAL (the AppKit control heights, like `control-height-*`). It is a minimum: the control grows with the text.
  { name: 'segmented-height-small', ios: 28, macos: 20, ref: 'PROVISIONAL, control-height-small' },
  { name: 'segmented-height-medium', ios: 32, macos: 24, ref: 'D10:95 / D10:330' },
  { name: 'segmented-height-large', ios: 50, macos: 32, ref: 'D10:96 / macOS PROVISIONAL, control-height-large' },
  // Label text: iOS 13.333 / lh 18 (D10:101, D10:652), macOS 13 / lh 16 (the macOS button label). Follows the text settings.
  { name: 'segmented-text', ios: 13.333, macos: 13, scales: true, ref: 'D10:101 / macOS PROVISIONAL, button label' },
  { name: 'segmented-line-height', ios: 18, macos: 16, scales: true, ref: 'D10:101 / macOS PROVISIONAL, button label' },
  // The separator between two unselected segments on macOS (D10:332): 1 wide (`--glass-width-separator`) and 14 high.
  { name: 'segmented-separator-height', ios: 14, macos: 14, ref: 'D10:332' },

  // Rating (S24). The star icon. PROVISIONAL: Apple's rating indicator has no number; the star is the size of the
  // iOS 24 / macOS 16 symbol steps.
  { name: 'rating-star', ios: 24, macos: 16, ref: 'S24 PROVISIONAL, no Apple number' },

  // Wheel pickers (S27). PROVISIONAL: the kit has no wheel (D10:148, D10:712). The iOS row is 32 and the wheel about 216 high
  // (hig/05 2.4, unverified): the height is not a token, it follows from the row and the angle between two rows. macOS has no wheel
  // picker, so it keeps the shape with a macOS row. Both follow the text settings, so a row always fits its text. The width is the
  // widest the picker gets (320 is the old iPhone width UIPickerView is built for).
  { name: 'wheel-row-height', ios: 32, macos: 24, scales: true, ref: 'hig/05 2.4 unverified / S27 PROVISIONAL' },
  { name: 'wheel-picker-width', ios: 320, macos: 260, scales: true, ref: 'S27 PROVISIONAL, no Apple number' },
  // Colour well (S30). All PROVISIONAL: the kit pages were not measured and the HIG prints no number. iOS: a circle with a
  // rainbow ring, "about 28 to 44" (hig/05 2.5); macOS: a bordered rectangle, "about 44x23", here the 24 of the control height.
  // `pad` is the space from the outer edge to the colour (iOS: the ring and a gap), `ring` the width of the rainbow ring.
  { name: 'color-well-width-small', ios: 24, macos: 38, ref: 'S30 PROVISIONAL' },
  { name: 'color-well-width-medium', ios: 28, macos: 44, ref: 'S30 PROVISIONAL, hig/05 2.5 unverified' },
  { name: 'color-well-width-large', ios: 36, macos: 56, ref: 'S30 PROVISIONAL' },
  { name: 'color-well-height-small', ios: 24, macos: 20, ref: 'S30 PROVISIONAL, macOS control-height-small' },
  { name: 'color-well-height-medium', ios: 28, macos: 24, ref: 'S30 PROVISIONAL, macOS control-height-medium' },
  { name: 'color-well-height-large', ios: 36, macos: 32, ref: 'S30 PROVISIONAL, macOS control-height-large' },
  { name: 'color-well-pad', ios: 5, macos: 3, ref: 'S30 PROVISIONAL' },
  { name: 'color-well-ring', ios: 3, macos: 0, ref: 'S30 PROVISIONAL, no ring on macOS' },

  // Colour picker (S30). All PROVISIONAL, no Apple number. The width fits a popover with its padding (`width-popover`).
  { name: 'color-picker-width', ios: 340, macos: 300, ref: 'S30 PROVISIONAL, macOS: room for the three view names' },
  { name: 'color-picker-thumb', ios: 28, macos: 20, ref: 'S30 PROVISIONAL, the spectrum thumb' },
  { name: 'color-picker-track', ios: 28, macos: 20, ref: 'S30 PROVISIONAL, the colour slider track' },
  { name: 'color-picker-knob', ios: 24, macos: 16, ref: 'S30 PROVISIONAL, the round colour slider thumb' },
  { name: 'color-picker-field', ios: 76, macos: 56, ref: 'S30 PROVISIONAL, a number of three digits' },
  { name: 'color-picker-checker', ios: 12, macos: 8, ref: 'S30 PROVISIONAL, the square pair behind a see-through colour' },

  // Image well (S30). A square box by control size, PROVISIONAL (AppKit gives no number); an app sizes the host with CSS.
  { name: 'image-well-small', ios: 72, macos: 48, ref: 'S30 PROVISIONAL' },
  { name: 'image-well-medium', ios: 96, macos: 64, ref: 'S30 PROVISIONAL' },
  { name: 'image-well-large', ios: 144, macos: 96, ref: 'S30 PROVISIONAL' },
  { name: 'image-well-clear', ios: 24, macos: 16, ref: 'S30 PROVISIONAL, the round clear button' },

  // Widget (S46-b). iOS: Apple's HIG Widgets page, "Specifications", iOS table, row 393x852 pt (iPhone 15/16, the
  // iPhone class the iOS tokens assume; accessory sizes from the same row). Extra large exists only on iPad: iPad table,
  // 820x1180 pt, Canvas row. macOS: the page lists no macOS sizes, so the macOS values stay PROVISIONAL.
  { name: 'widget-small-width', ios: 158, macos: 170, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-small-height', ios: 158, macos: 170, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-medium-width', ios: 338, macos: 364, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-medium-height', ios: 158, macos: 170, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-large-width', ios: 338, macos: 364, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-large-height', ios: 354, macos: 382, ref: 'iOS: ' + WIDGETS_HIG + ' iOS 393x852; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-extra-large-width', ios: 715.5, macos: 750, ref: 'iOS: ' + WIDGETS_HIG + ' iPad 820x1180 canvas; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-extra-large-height', ios: 342, macos: 382, ref: 'iOS: ' + WIDGETS_HIG + ' iPad 820x1180 canvas; macOS S46 PROVISIONAL, no Apple number' },
  { name: 'widget-accessory-circular-size', ios: 72, macos: 72, ref: WIDGETS_HIG + ' iOS 393x852 (same on macOS: S46 PROVISIONAL, no Mac number)' },
  { name: 'widget-accessory-rectangular-width', ios: 160, macos: 160, ref: WIDGETS_HIG + ' iOS 393x852 (same on macOS: S46 PROVISIONAL, no Mac number)' },
  { name: 'widget-accessory-rectangular-height', ios: 72, macos: 72, ref: WIDGETS_HIG + ' iOS 393x852 (same on macOS: S46 PROVISIONAL, no Mac number)' },
  { name: 'widget-accessory-inline-width', ios: 234, macos: 234, ref: WIDGETS_HIG + ' iOS 393x852 (same on macOS: S46 PROVISIONAL, no Mac number)' },
  { name: 'widget-accessory-inline-height', ios: 26, macos: 26, ref: WIDGETS_HIG + ' iOS 393x852 (same on macOS: S46 PROVISIONAL, no Mac number)' },

  // App icon (S46-f). Apple's App icons page gives only the 1024x1024 layout size (no point sizes, no corner radius), so
  // every side here stays PROVISIONAL: 60 is the iOS Home Screen icon and 64 macOS medium (Apple asset catalog sizes,
  // not on the HIG page); small and large are our own.
  { name: 'app-icon-small', ios: 40, macos: 40, ref: 'S46 PROVISIONAL, no Apple number (' + APP_ICONS_HIG + ' gives 1024 px only)' },
  { name: 'app-icon-medium', ios: 60, macos: 64, ref: 'S46 PROVISIONAL, Apple asset catalog size, not on ' + APP_ICONS_HIG },
  { name: 'app-icon-large', ios: 76, macos: 76, ref: 'S46 PROVISIONAL, Apple iPad icon size, not on ' + APP_ICONS_HIG },

  // Shortcut tile (S46-k): width and height of the Spotlight App Shortcuts tile. Our own values, no Apple number.
  { name: 'shortcut-tile-width', ios: 160, macos: 150, ref: 'S46 PROVISIONAL, no Apple number' },
  { name: 'shortcut-tile-height', ios: 100, macos: 88, ref: 'S46 PROVISIONAL, no Apple number' },

  // Toolbars (S32). The row of the top bar is as high as its items: 44 on iOS (D10:159), 36 (XL items) on macOS (D10:368), so the
  // bar is row + `toolbar-block-end` = 54 / 44 (`bar-height`). The row of the bottom bar is 48 on iPhone (84 - 4 - 32, D10:166) and
  // 44 on iPad (58 - 4 - 10, D10:167, a regular size class); macOS has the item row of the toolbar (S32 PROVISIONAL).
  // The window toolbar (macOS look on both platforms): unified 52 (the kit's default toolbar style header, D10:372), XL items 36;
  // compact 38 with Medium items 24 (S32 PROVISIONAL: the kit's compact header is 52 too, hig/10 D10:372); expanded: a title row
  // 31 (D10:366) over a toolbar row 44 (D10:367).
  { name: 'toolbar-item-height', ios: 44, macos: 36, ref: 'D10:159 / D10:368 XL' },
  { name: 'bottom-bar-row', ios: 48, macos: 36, ref: 'D10:166 / macOS S32 PROVISIONAL' },
  { name: 'bottom-bar-row-regular', ios: 44, macos: 36, ref: 'D10:167 iPad / macOS S32 PROVISIONAL' },
  { name: 'window-toolbar-height', ios: 52, macos: 52, ref: 'D10:372 default toolbar style' },
  { name: 'window-toolbar-height-compact', ios: 38, macos: 38, ref: 'S32 PROVISIONAL, no Apple number' },
  { name: 'window-toolbar-item-height', ios: 36, macos: 36, ref: 'D10:368 XL' },
  { name: 'window-toolbar-item-height-compact', ios: 24, macos: 24, ref: 'D10:368 Medium' },
  { name: 'window-toolbar-title-height', ios: 31, macos: 31, ref: 'D10:366' },
  { name: 'window-toolbar-row-height', ios: 44, macos: 44, ref: 'D10:367' },

  // Sheet (S11). Grabber capsule 60x4 (kit; the 36x5 of hig/06 is unverified and not used). The widest a bottom sheet
  // gets in a wide window is 640 (the compact size class breakpoint, Q12); macOS is the same bottom sheet (Q13).
  { name: 'sheet-grabber-width', ios: 60, macos: 60, ref: 'S11 / kit hig/10' },
  { name: 'sheet-grabber-height', ios: 4, macos: 4, ref: 'S11 / kit hig/10' },
  { name: 'sheet-max-inline-size', ios: 640, macos: 640, ref: 'S11 Q12 / size class 640' },
  // Page sheet and form sheet (S20), the centred card in a regular width. The form sheet is 540 by 620 (UIKit formSheet default
  // size). The page sheet is 704 wide (PROVISIONAL, no verified Apple number) and fills the height. Both macOS values equal iOS.
  { name: 'form-sheet-inline-size', ios: 540, macos: 540, ref: 'S20 UIKit formSheet default 540x620' },
  { name: 'form-sheet-block-size', ios: 620, macos: 620, ref: 'S20 UIKit formSheet default 540x620' },
  { name: 'page-sheet-inline-size', ios: 704, macos: 704, ref: 'S20 PROVISIONAL, no verified Apple number' },

  // Action sheet (S21). The kit card is the alert's: 300 wide, padding 14, radius 34, actions 48 high, 8 apart (D10:216), so it uses the
  // alert tokens. Only the bottom stack has a width of its own: the window less the margins, at most this. PROVISIONAL, not in the kit.
  { name: 'action-sheet-max-inline-size', ios: 400, macos: 400, ref: 'S21 PROVISIONAL, no Apple number' },
  // Activity view (S21). The kit page "Activity Views" was not measured (hig/10 section 7), so every value is PROVISIONAL.
  { name: 'activity-popover-width', ios: 320, macos: 280, ref: 'S21 PROVISIONAL, no Apple number' },
  { name: 'activity-tile', ios: 60, macos: 44, ref: 'S21 PROVISIONAL, no Apple number' },
  { name: 'activity-item-width', ios: 76, macos: 64, ref: 'S21 PROVISIONAL, no Apple number' },
  { name: 'activity-row-height', ios: 48, macos: 28, ref: 'S21 PROVISIONAL, no Apple number' },
  { name: 'activity-preview', ios: 40, macos: 32, ref: 'S21 PROVISIONAL, no Apple number' },
  // Panel (S22). The title bar is the kit's window title bar (31, D10:366); iOS has no panel and takes the hit target. The default width, the
  // smallest size and the resize areas (the strip along an edge and the square in a corner, for the pointer) are PROVISIONAL: Apple gives no number.
  { name: 'panel-title-bar', ios: 44, macos: 31, ref: 'S22 PROVISIONAL, not in the kit / D10:366' },
  { name: 'panel-width', ios: 300, macos: 260, ref: 'S22 PROVISIONAL, no Apple number' },
  { name: 'panel-min-width', ios: 180, macos: 140, ref: 'S22 PROVISIONAL, no Apple number' },
  { name: 'panel-min-height', ios: 100, macos: 80, ref: 'S22 PROVISIONAL, no Apple number' },
  { name: 'panel-resize-edge', ios: 6, macos: 6, ref: 'S22 PROVISIONAL, no Apple number' },
  { name: 'panel-resize-corner', ios: 20, macos: 16, ref: 'S22 PROVISIONAL, no Apple number' },

  // Split view (S36-d). All PROVISIONAL: Apple gives no web numbers. Width, minimum and maximum of a split pane and of the
  // inspector, in px. The divider line is 1 (HIG: thin divider); its grab area is 8 on a fine pointer (a coarse pointer uses
  // `--glass-size-hit-target`).
  { name: 'split-pane-width', ios: 320, macos: 320, ref: 'S36-d, PROVISIONAL' },
  { name: 'split-pane-min-width', ios: 200, macos: 200, ref: 'S36-d, PROVISIONAL' },
  { name: 'split-pane-max-width', ios: 480, macos: 480, ref: 'S36-d, PROVISIONAL' },
  { name: 'inspector-width', ios: 320, macos: 320, ref: 'S36-d, PROVISIONAL' },
  { name: 'inspector-min-width', ios: 240, macos: 240, ref: 'S36-d, PROVISIONAL' },
  { name: 'inspector-max-width', ios: 420, macos: 420, ref: 'S36-d, PROVISIONAL' },
  { name: 'split-divider-width', ios: 1, macos: 1, ref: 'S36-d / HIG thin divider 1pt' },
  { name: 'split-divider-hit', ios: 8, macos: 8, ref: 'S36-d, PROVISIONAL' },

  // Sidebar (S37). Width: kit iOS 320 (1.14), macOS 240 (2.9). Minimum and maximum are our own values, PROVISIONAL. Row height by
  // control size: iOS has one size in the kit (44, capsule), so the three steps are equal; macOS Small 24, Medium 32, Large 36 with
  // the radius 5, 5, 8 (kit 2.9). A row grows with the text; these are the minimums.
  { name: 'sidebar-width', ios: 320, macos: 240, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-min', ios: 240, macos: 180, ref: 'S37, PROVISIONAL' },
  { name: 'sidebar-max', ios: 420, macos: 360, ref: 'S37, PROVISIONAL' },
  { name: 'sidebar-row-height-small', ios: 44, macos: 24, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-row-height-medium', ios: 44, macos: 32, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-row-height-large', ios: 44, macos: 36, ref: 'S37, kit 1.14 / 2.9' },
  { name: 'sidebar-row-radius-small', ios: 1000, macos: 5, ref: 'S37, kit 1.14 (r 100) / 2.9' },
  { name: 'sidebar-row-radius-medium', ios: 1000, macos: 5, ref: 'S37, kit 1.14 (r 100) / 2.9' },
  { name: 'sidebar-row-radius-large', ios: 1000, macos: 8, ref: 'S37, kit 1.14 (r 100) / 2.9' },

  // Swipe actions (S14). The least width of one action: the kit has no swipe action, so both are our own values, PROVISIONAL
  // (iOS Mail actions are about 74 wide). An action grows with its label; the height is the height of the row.
  { name: 'swipe-action-min-width', ios: 74, macos: 64, ref: 'S14, PROVISIONAL, no Apple number' },
  // Table and outline view (S16). The kit has no table, so every value is PROVISIONAL. Row height by control size: macOS 20, 24,
  // 28 (AppKit small, regular and large table rows); iOS keeps the 44 of a list row for all three. The header row is 28 on macOS
  // and 32 on iOS. A column cannot be dragged narrower than 40. The outline indent per level is the 15 of the HIG outline view
  // (docs/hig/10 L413) on macOS and the 20 of the sidebar tree (S37-c) on iOS. A row grows with its text; these are the minimums.
  { name: 'table-row-height-small', ios: 44, macos: 20, ref: 'S16, PROVISIONAL, AppKit small row' },
  { name: 'table-row-height-medium', ios: 44, macos: 24, ref: 'S16, PROVISIONAL, AppKit regular row' },
  { name: 'table-row-height-large', ios: 44, macos: 28, ref: 'S16, PROVISIONAL, AppKit large row' },
  { name: 'table-header-height', ios: 32, macos: 28, ref: 'S16, PROVISIONAL' },
  { name: 'table-column-min', ios: 40, macos: 40, ref: 'S16, PROVISIONAL' },
  { name: 'outline-indent', ios: 20, macos: 15, ref: 'D10:413 outline view / iOS S37-c, PROVISIONAL' },
  // The box of the outline disclosure chevron. The chevron fills a quarter of the box in width and half in height, so a 20 box draws a
  // chevron 5 wide and 10 tall, about the AppKit outline disclosure chevron; iOS 24 for the 44 row. The box may be wider than the indent.
  { name: 'outline-disclosure', ios: 24, macos: 20, ref: 'S16, PROVISIONAL, about the AppKit outline disclosure chevron' },
  // Column view (S17). The kit has no column view, so the width of a column and its limits are our own values, PROVISIONAL.
  { name: 'column-view-width', ios: 240, macos: 200, ref: 'S17, PROVISIONAL' },
  { name: 'column-view-min', ios: 120, macos: 100, ref: 'S17, PROVISIONAL' },
  { name: 'column-view-max', ios: 480, macos: 480, ref: 'S17, PROVISIONAL' },

  // Digit entry (S26). The HIG page (tvOS only) has no numbers, so every value is PROVISIONAL: one cell by control size, its digit and
  // the dot of a secure digit. They follow the text settings, because a cell is a box round one digit. iOS medium is as wide as a
  // hit target (44) and as high as a text field (52); macOS sits one step above its text field, so the digits read as a code.
  { name: 'digit-entry-width-small', ios: 36, macos: 24, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-width-medium', ios: 44, macos: 30, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-width-large', ios: 52, macos: 38, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-height-small', ios: 44, macos: 28, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-height-medium', ios: 52, macos: 36, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-height-large', ios: 62, macos: 46, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-text-small', ios: 20, macos: 15, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-text-medium', ios: 24, macos: 18, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-text-large', ios: 30, macos: 24, scales: true, ref: 'S26 PROVISIONAL, no Apple number' },
  { name: 'digit-entry-dot-small', ios: 10, macos: 8, scales: true, ref: 'S26 PROVISIONAL, half the digit' },
  { name: 'digit-entry-dot-medium', ios: 12, macos: 9, scales: true, ref: 'S26 PROVISIONAL, half the digit' },
  { name: 'digit-entry-dot-large', ios: 15, macos: 12, scales: true, ref: 'S26 PROVISIONAL, half the digit' },
  // Keyboard accessory (S26): the least height of the bar, a little lower than the tab accessory. It grows with its content.
  { name: 'keyboard-accessory-height', ios: 48, macos: 36, ref: 'S26 PROVISIONAL, no Apple number' },
  // Command palette (S31), Spotlight style. Spotlight is not in the kit, so every value is PROVISIONAL: the widest it gets, the height
  // of the search row and of one command, and the height at which the commands start to scroll.
  { name: 'command-palette-width', ios: 640, macos: 640, ref: 'S31 PROVISIONAL, no Apple number' },
  { name: 'command-palette-field-height', ios: 56, macos: 52, ref: 'S31 PROVISIONAL, no Apple number' },
  { name: 'command-palette-row-height', ios: 48, macos: 36, ref: 'S31 PROVISIONAL, no Apple number' },
  { name: 'command-palette-list-height', ios: 420, macos: 380, ref: 'S31 PROVISIONAL, no Apple number' },
]);

/** A token with a full name and a CSS value that is the same on every platform. */
export interface SharedValue {
  /** The full custom property name. */
  readonly name: string;
  readonly value: string;
  readonly ref: string;
}

/**
 * Sheet tokens that are no plain px length (S11): a fraction, and values that refer to other tokens, so they follow
 * the platform and the safe area.
 */
export const SHEET_VALUES: readonly SharedValue[] = Object.freeze([
  // 459 of 874 in the kit: the medium detent is this fraction of the available height.
  { name: '--glass-size-sheet-detent-medium', value: '0.5252', ref: 'kit 459/874' },
  // The kit's 62 is the iPhone safe area top. Without a safe area (desktop, most mobile browsers) a 10px gap remains (Q11).
  { name: '--glass-space-sheet-large-top', value: 'max(var(--glass-space-safe-area-top, 0px), 10px)', ref: 'S11 Q11' },
  { name: '--glass-radius-sheet-grabber', value: 'var(--glass-radius-capsule)', ref: 'kit r100' },
]);

/**
 * Swipe action values that are no plain px length (S14).
 * `--glass-size-swipe-full-threshold`: a full swipe commits when the row is pulled past this fraction of its width. Own value (0.6),
 * PROVISIONAL, no Apple number.
 */
export const SWIPE_VALUES: readonly SharedValue[] = Object.freeze([
  { name: '--glass-size-swipe-full-threshold', value: '0.6', ref: 'S14, PROVISIONAL, no Apple number' },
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
  // Stroke of the outline disclosure chevron, in glyph units (the glyph is drawn in a 24 unit box): semibold, 1.7 px at the macOS 20 box.
  { name: 'outline-disclosure-stroke', ios: 2, macos: 2, ref: 'S16, PROVISIONAL, semibold like the AppKit outline disclosure chevron' },
]);

/** A value that differs by platform, as a CSS string (a length, a shadow, a weight). */
export interface PlatformValue {
  /** The full name without `--glass-`, for example `popover-arrow-width`. */
  readonly name: string;
  /** CSS value on iOS. */
  readonly ios: string;
  /** CSS value on macOS. */
  readonly macos: string;
  /** Where the values come from (doc line references). */
  readonly ref: string;
}

/** 11 and 13 text points as lengths that follow the text settings (`text-sizing`, `text-scale`), like the font sizes. */
const TEXT_11 = 'calc(11 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_13 = 'calc(13 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_12 = 'calc(12 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_15 = 'calc(15 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_15_5 = 'calc(15.514 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_16 = 'calc(16 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_17 = 'calc(17 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_18 = 'calc(18 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';
const TEXT_20 = 'calc(20 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))';

/**
 * Popover, tooltip and tip metrics (S09), named in full (`--glass-<name>`).
 *
 * Popover arrow: width is the kit (iOS 56, D10:218; macOS 39, D10:407). The iOS height 13 is the kit. The macOS
 * visible height 10.5 is derived, NOT from the kit: the kit "Cartouche" node is 30.5 high and overlaps the body corner
 * radius 20, so 30.5 - 20 = 10.5. Shadows: iOS `0 10px 100px` (D10:217); macOS two shadows (D10:406), where the
 * kit's 8 px / spread 6 is approximated by a 15 px blur without spread, because a CSS `drop-shadow()` has no spread.
 *
 * Tooltip: the kit has the macOS help tag only (D10:412), iOS reuses it. Height 18, padding 3/6/2/6, font 11 / 510
 * / line height 13, blur 20, shadow `0 2px 8px 0.2 + 0 0 2px 0.4`. NOT from the kit (placeholders): the radius 5 and the
 * maximum width 280.
 *
 * Popover width: NOT from the kit, placeholder (iOS 375, macOS 400). Tip padding, gap and icon size: NOT from the
 * kit (TipKit is not in it), placeholders.
 */
export const OVERLAY_METRICS: readonly PlatformValue[] = Object.freeze([
  { name: 'popover-arrow-width', ios: '56px', macos: '39px', ref: 'D10:218 / D10:407' },
  { name: 'popover-arrow-height', ios: '13px', macos: '10.5px', ref: 'D10:218 / macOS derived 30.5 - 20, not from the kit' },
  {
    name: 'shadow-popover',
    ios: '0 10px 100px rgb(0 0 0 / 0.3)',
    macos: '0 8px 15px rgb(0 0 0 / 0.18), 0 2px 4px rgb(0 0 0 / 0.15)',
    ref: 'D10:217 / D10:406 (spread approximated)',
  },
  { name: 'width-popover', ios: '375px', macos: '400px', ref: 'PROVISIONAL, not in the kit' },
  { name: 'tooltip-min-height', ios: '18px', macos: '18px', ref: 'iOS not in kit, macOS value / D10:412' },
  { name: 'tooltip-padding', ios: '3px 6px 2px', macos: '3px 6px 2px', ref: 'iOS not in kit, macOS value / D10:412 (3, 6, 2, 6)' },
  { name: 'tooltip-font-size', ios: TEXT_11, macos: TEXT_11, ref: 'iOS not in kit, macOS value / D10:412' },
  { name: 'tooltip-line-height', ios: TEXT_13, macos: TEXT_13, ref: 'iOS not in kit, macOS value / D10:412' },
  { name: 'tooltip-font-weight', ios: '510', macos: '510', ref: 'iOS not in kit, macOS value / D10:412' },
  { name: 'tooltip-radius', ios: '5px', macos: '5px', ref: 'PROVISIONAL, not in the kit' },
  { name: 'tooltip-max-width', ios: '280px', macos: '280px', ref: 'PROVISIONAL, not in the kit' },
  { name: 'tooltip-blur', ios: '20px', macos: '20px', ref: 'iOS not in kit, macOS value / D10:412' },
  {
    name: 'shadow-tooltip',
    ios: '0 2px 8px rgb(0 0 0 / 0.2), 0 0 2px rgb(0 0 0 / 0.4)',
    macos: '0 2px 8px rgb(0 0 0 / 0.2), 0 0 2px rgb(0 0 0 / 0.4)',
    ref: 'iOS not in kit, macOS value / D10:412',
  },
  // Menu (S10). Shadow: the macOS kit has `0 8px 48px` at 0.25 (light) and 0.45 (dark) (D10:405); the iOS kit has none for the menu, so the
  // macOS value is reused (the rule where the kit has no iOS value). Text: item 17 / 400 lh 20 on iOS (D10:228), 13 / 510 lh 15.514 on
  // macOS (D10:402); the section title 13 / 510 lh 15 on iOS (D10:230), 13 / 700 on macOS (D10:402); the shortcut 15 / 510 lh 20 on iOS (D10:228,
  // a hidden layer); the tile label 12 / 510 lh 18 (D10:231). The macOS shortcut and title line heights, the iOS tile glyph and the macOS
  // subtitle are not in the kit: they reuse the item values.
  {
    name: 'shadow-menu',
    ios: '0 8px 48px light-dark(rgb(0 0 0 / 0.25), rgb(0 0 0 / 0.45))',
    macos: '0 8px 48px light-dark(rgb(0 0 0 / 0.25), rgb(0 0 0 / 0.45))',
    ref: 'iOS not in kit, macOS value / D10:405',
  },
  { name: 'menu-item-font-size', ios: TEXT_17, macos: TEXT_13, ref: 'D10:228 / D10:402' },
  { name: 'menu-item-line-height', ios: TEXT_20, macos: TEXT_15_5, ref: 'D10:228 / D10:402' },
  { name: 'menu-item-font-weight', ios: '400', macos: '510', ref: 'D10:228 / D10:402' },
  { name: 'menu-shortcut-font-size', ios: TEXT_15, macos: TEXT_13, ref: 'D10:228 (hidden layer) / D10:402' },
  { name: 'menu-shortcut-font-weight', ios: '510', macos: '510', ref: 'D10:228 (hidden layer) / D10:402' },
  { name: 'menu-title-font-size', ios: TEXT_13, macos: TEXT_13, ref: 'D10:230 / D10:402' },
  { name: 'menu-title-line-height', ios: TEXT_15, macos: TEXT_15_5, ref: 'D10:230 / D10:402' },
  { name: 'menu-title-font-weight', ios: '510', macos: '700', ref: 'D10:230 / D10:402' },
  { name: 'menu-tile-label-font-size', ios: TEXT_12, macos: TEXT_12, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-tile-label-line-height', ios: TEXT_18, macos: TEXT_18, ref: 'D10:231 (iOS only layout)' },
  { name: 'menu-tile-label-font-weight', ios: '510', macos: '510', ref: 'D10:231 (iOS only layout)' },
  // Menu buttons (S19): the iOS pop-up text is 18 / 590 (hig/10:120). The macOS text and the pull-down text are the menu item text, PROVISIONAL.
  { name: 'menu-button-font-size', ios: TEXT_18, macos: TEXT_13, ref: 'hig/10:120 / macOS PROVISIONAL, the menu item text' },
  { name: 'menu-button-font-weight', ios: '590', macos: '510', ref: 'hig/10:120 / macOS PROVISIONAL, the menu item text' },
  // Segmented control (S24): label weights (selected 590, not selected 510, kit iOS D10:101 / D10:652; macOS reuses them,
  // PROVISIONAL), letter spacing (iOS kit -0.08, macOS 0) and the thumb shadow (iOS kit x0 y2 blur20 #000 / 0.06, D10:100;
  // macOS reuses it, PROVISIONAL).
  { name: 'font-segmented-weight', ios: '510', macos: '510', ref: 'D10:101 / macOS PROVISIONAL' },
  { name: 'font-segmented-weight-selected', ios: '590', macos: '590', ref: 'D10:101 / macOS PROVISIONAL' },
  { name: 'font-segmented-tracking', ios: '-0.08px', macos: '0px', ref: 'D10:101 / macOS PROVISIONAL' },
  { name: 'shadow-segmented-thumb', ios: '0 2px 20px rgb(0 0 0 / 0.06)', macos: '0 2px 20px rgb(0 0 0 / 0.06)', ref: 'D10:100 / macOS PROVISIONAL' },
  // Sidebar row text (S37): iOS is the body style, macOS is 13 / 510 with the line height 16 (kit 2.9, nodes 4377:59606).
  { name: 'sidebar-row-font-size', ios: 'var(--glass-font-body-size)', macos: TEXT_13, ref: 'S37, kit 1.14 body / 2.9' },
  { name: 'sidebar-row-line-height', ios: 'var(--glass-font-body-line-height)', macos: TEXT_16, ref: 'S37, kit 1.14 body / 2.9' },
  { name: 'sidebar-row-font-weight', ios: 'var(--glass-font-body-weight)', macos: '510', ref: 'S37, kit 1.14 body / 2.9' },
  // Alert (S12). The box, its width and radius are `space-alert`, `size-alert-width` and `radius-alert`. iOS: the card has padding 14 (D10:209), the
  // text block adds 8 / 8 / 24 / 8 (top, sides, bottom) and its two lines are 10 apart, the buttons are 48 high, 8 apart (D10:211, D10:212). macOS: padding
  // 20 on top and 16 elsewhere (D10:408), the icon, the text and the buttons are 14 apart, the icon is 64 (D10:409), the buttons are 28 high, 6 apart (D10:411).
  // The macOS gap between the two text lines is not in the kit: 4 is PROVISIONAL. The margin to the window edge is PROVISIONAL (not in the kit).
  { name: 'alert-padding-top', ios: '14px', macos: '20px', ref: 'D10:209 / D10:408' },
  { name: 'alert-gap', ios: '0px', macos: '14px', ref: 'iOS: the text block carries its own padding (D10:211) / D10:408' },
  { name: 'alert-text-padding-top', ios: '8px', macos: '0px', ref: 'D10:211 / macOS: the card padding is the whole inset' },
  { name: 'alert-text-padding-inline', ios: '8px', macos: '0px', ref: 'D10:211 / macOS: the card padding is the whole inset' },
  { name: 'alert-text-padding-bottom', ios: '24px', macos: '0px', ref: 'D10:211 / macOS: the card padding is the whole inset' },
  { name: 'alert-text-gap', ios: '10px', macos: '4px', ref: 'D10:211 / macOS PROVISIONAL, not in the kit' },
  { name: 'alert-button-gap', ios: '8px', macos: '6px', ref: 'D10:212 / D10:411' },
  { name: 'alert-button-height', ios: '48px', macos: '28px', ref: 'D10:212 / D10:411' },
  { name: 'alert-icon-size', ios: '64px', macos: '64px', ref: 'macOS D10:409 (iOS alerts show no icon)' },
  { name: 'alert-margin', ios: '16px', macos: '20px', ref: 'PROVISIONAL, not in the kit' },
  // The alert appears larger than it ends and settles to its size (a scale, no length). Not in the kit: PROVISIONAL.
  { name: 'alert-from-scale', ios: '1.08', macos: '1.08', ref: 'PROVISIONAL, not in the kit' },
  // The message is the body style on iOS (17 / 400 lh 22, ls -0.43, D10:211) and the subheadline on macOS (11 / 400 lh 14, D10:410). The heading is the headline style.
  { name: 'alert-message-font-size', ios: 'var(--glass-font-body-size)', macos: 'var(--glass-font-subheadline-size)', ref: 'D10:211 / D10:410' },
  { name: 'alert-message-line-height', ios: 'var(--glass-font-body-line-height)', macos: 'var(--glass-font-subheadline-line-height)', ref: 'D10:211 / D10:410' },
  { name: 'alert-message-font-weight', ios: 'var(--glass-font-body-weight)', macos: 'var(--glass-font-subheadline-weight)', ref: 'D10:211 / D10:410' },
  { name: 'alert-message-tracking', ios: 'var(--glass-font-body-tracking)', macos: 'var(--glass-font-subheadline-tracking)', ref: 'D10:211 / D10:410' },
  { name: 'tip-padding', ios: '16px', macos: '12px', ref: 'PROVISIONAL, TipKit is not in the kit' },
  { name: 'tip-gap', ios: '12px', macos: '8px', ref: 'PROVISIONAL, TipKit is not in the kit' },
  { name: 'tip-icon-size', ios: '34px', macos: '24px', ref: 'PROVISIONAL, TipKit is not in the kit' },
  { name: 'tip-close-size', ios: '28px', macos: '20px', ref: 'PROVISIONAL, TipKit is not in the kit' },
  // Collection item lifted for a reorder (S15): the scale (a number) and the shadow. Apple gives no numbers (UIKit lifts a cell
  // with a system default); the shadow reuses the form of the sheet shadow, smaller.
  { name: 'collection-lift-scale', ios: '1.05', macos: '1.03', ref: 'S15 PROVISIONAL, no Apple number' },
  { name: 'shadow-collection-lift', ios: '0 8px 24px rgb(0 0 0 / 0.25)', macos: '0 6px 18px rgb(0 0 0 / 0.25)', ref: 'S15 PROVISIONAL, no Apple number' },
  // Panel (S22). The kit's utility panel shadow (D10:360) with the hairline of its window shadow (D10:361). The inactive one is the utility
  // panel shadow at the ratio of the inactive window shadow (D10:362), PROVISIONAL. The kit has no iOS panel: the macOS values are reused.
  {
    name: 'shadow-panel',
    ios: '0 5px 20px rgb(0 0 0 / 0.3), 0 0 1px rgb(0 0 0 / 0.8)',
    macos: '0 5px 20px rgb(0 0 0 / 0.3), 0 0 1px rgb(0 0 0 / 0.8)',
    ref: 'iOS not in kit, macOS value / D10:360, D10:361',
  },
  {
    name: 'shadow-panel-inactive',
    ios: '0 2px 8px rgb(0 0 0 / 0.2), 0 0 1px rgb(0 0 0 / 0.8)',
    macos: '0 2px 8px rgb(0 0 0 / 0.2), 0 0 1px rgb(0 0 0 / 0.8)',
    ref: 'S22 PROVISIONAL, scaled like D10:362',
  },
  // The panel appears from a little smaller (a scale, no length). Not in the kit: PROVISIONAL.
  { name: 'panel-from-scale', ios: '0.96', macos: '0.96', ref: 'S22 PROVISIONAL, not in the kit' },
  // App icon (S46-f): the corner radius is this fraction of the side (a number, not a length). Apple's icon corner ratio.
  { name: 'app-icon-radius-ratio', ios: '0.2237', macos: '0.2237', ref: 'S46 PROVISIONAL, the community figure for the icon mask; Apple publishes no ratio (' + APP_ICONS_HIG + ')' },
]);

/**
 * Aliases that follow the control size (`small`, `medium`, `large`). The alias
 * `--glass-<base>` is `var(--glass-<base>-<step>)`. Each base names a group (`size` or `space`).
 */
export const CONTROL_ALIASES: readonly string[] = Object.freeze([
  'size-control-height',
  'space-control-inline',
  'space-control-block',
  'space-button-inline',
  'space-button-gap',
  'size-switch-track-width',
  'size-switch-track-height',
  'size-switch-knob-width',
  'size-switch-knob-height',
  'size-switch-knob-pressed-width',
  'size-switch-knob-pressed-height',
  'size-segmented-height',
  'size-color-well-width',
  'size-color-well-height',
  'size-image-well',
  'size-spinner',
  'size-sidebar-row-height',
  'size-sidebar-row-radius',
  'size-table-row-height',
  'size-progress-bar-thickness',
  'size-progress-ring-stroke',
  'size-digit-entry-width',
  'size-digit-entry-height',
  'size-digit-entry-text',
  'size-digit-entry-dot',
  'font-button-label-size',
  'font-button-label-line-height',
  'font-button-label-weight',
  'font-button-label-tracking',
]);

/** One button label text style: which text style it uses per platform, and an optional weight. */
export interface ButtonLabelStyle {
  /** The control size step. */
  readonly step: (typeof CONTROL_SIZE_STEPS)[number];
  /** Text style name (in {@link TEXT_STYLES}) per platform. */
  readonly ios: string;
  readonly macos: string;
  /** Weight that replaces the text style's own, per platform. */
  readonly macosWeight?: number;
  readonly ref: string;
}

/**
 * Button label text style per control size (`--glass-font-button-label-<part>-<step>`, part = size, line-height, weight, tracking).
 * iOS: subheadline for small and medium, body for large (D10:39-40), weight 400.
 * macOS: SF Pro 13 / 510, lh 16 (D10:290) is `body` with weight 510 (the kit weight; no weight token
 * has 510). PROVISIONAL (not in the kit): macOS small uses `subheadline` (11/14) and large `body`.
 */
export const BUTTON_LABEL_STYLES: readonly ButtonLabelStyle[] = Object.freeze([
  { step: 'small', ios: 'subheadline', macos: 'subheadline', macosWeight: 510, ref: 'D10:40 / macOS PROVISIONAL' },
  { step: 'medium', ios: 'subheadline', macos: 'body', macosWeight: 510, ref: 'D10:40 / D10:290' },
  { step: 'large', ios: 'body', macos: 'body', macosWeight: 510, ref: 'D10:39 / macOS PROVISIONAL' },
]);

/** A unitless number that is the same everywhere. */
export interface FixedNumber {
  readonly name: string;
  readonly value: number;
  readonly ref: string;
}

/**
 * Spinner tick geometry as ratios of the spinner box (`--glass-size-spinner-tick-*-ratio`).
 * Kit: tick rect 2.667x6.667 in a 20 box (D10:130), so the ratios are 0.13335 and 0.33335.
 * A component multiplies them by `--glass-size-spinner`.
 */
export const SPINNER_TICK_RATIOS: readonly FixedNumber[] = Object.freeze([
  { name: 'size-spinner-tick-width-ratio', value: 0.13335, ref: 'D10:130 2.667 / 20' },
  { name: 'size-spinner-tick-length-ratio', value: 0.33335, ref: 'D10:130 6.667 / 20' },
]);

/** Opacities (`--glass-opacity-*`), platform independent. */
export const OPACITIES: readonly FixedNumber[] = Object.freeze([
  { name: 'opacity-disabled', value: 0.5, ref: 'D10:62 / D10:52 disabled node opacity 0.5' },
  // Pressed dim of a text link (S06-j). Apple's strength (0.5), its own token so it can change alone. No kit node.
  { name: 'opacity-pressed', value: 0.5, ref: 'S06-j, Apple Link press, no kit node' },
]);

/**
 * Weight of the value text of a text field (`--glass-font-field-weight`): 510 on both platforms (kit D10:113 iOS, D10:340
 * macOS). No text style weight is 510, so it is a token of its own, like the macOS button label weight.
 */
export const FIELD_WEIGHTS: readonly FixedNumber[] = Object.freeze([
  { name: 'font-field-weight', value: 510, ref: 'D10:113 / D10:340' },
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
