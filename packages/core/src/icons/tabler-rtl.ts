/**
 * Tabler icons that mirror in right-to-left text (decision G5-4, hig/01 RTL rules).
 *
 * The list holds icons that show reading direction or forward and back motion: back, next
 * and previous arrows, left and right chevrons, indent, alignment, list and
 * text-line icons, undo and redo curves. Names are Tabler names without the `-filled`
 * suffix, so one entry covers the outline and the filled icon.
 *
 * Left out on purpose: glyphs (icons with digits or letters, such as `rewind-forward-10`),
 * icons that name a fixed text direction (`text-direction-ltr`, `text-direction-rtl`),
 * universal marks (check, plus, search), real objects (home, camera),
 * logos and brand icons, clocks and refresh arrows (a clock turns the same way in every
 * language), media play controls (the play triangle keeps its direction in RTL), and up or
 * down arrows. An app mirrors another icon with `flip-rtl` on that icon.
 */
export const TABLER_RTL_NAMES: readonly string[] = Object.freeze([
  // Back and forward arrows
  'arrow-left',
  'arrow-right',
  'arrow-back',
  'arrow-forward',
  'arrow-back-up',
  'arrow-forward-up',
  'arrow-narrow-left',
  'arrow-narrow-right',
  'arrow-big-left',
  'arrow-big-right',
  'arrow-bar-left',
  'arrow-bar-right',
  'arrow-badge-left',
  'arrow-badge-right',
  'arrow-left-bar',
  'arrow-right-bar',
  'arrow-left-circle',
  'arrow-right-circle',
  'arrow-left-square',
  'arrow-right-square',
  'arrow-move-left',
  'arrow-move-right',
  'arrow-curve-left',
  'arrow-curve-right',
  'arrow-up-left',
  'arrow-up-right',
  'arrow-down-left',
  'arrow-down-right',
  'arrows-left',
  'arrows-right',
  // Chevrons and carets
  'chevron-left',
  'chevron-right',
  'chevrons-left',
  'chevrons-right',
  'caret-left',
  'caret-right',
  // Undo and redo
  'corner-up-left',
  'corner-up-right',
  'corner-down-left',
  'corner-down-right',
  'arrow-back-up-double',
  'arrow-forward-up-double',
  // Previous and next media and navigation
  'player-skip-back',
  'player-skip-forward',
  'player-track-prev',
  'player-track-next',
  // Indent and alignment
  'indent-increase',
  'indent-decrease',
  'align-left',
  'align-right',
  'align-box-left-middle',
  'align-box-right-middle',
  'layout-align-left',
  'layout-align-right',
  'layout-sidebar',
  'layout-sidebar-right',
  // List and text lines
  'list',
  'list-details',
  'list-numbers',
  'list-check',
  'blockquote',
  'text-wrap',
  'article',
  'notes',
  // Sign in, sign out, reply, send
  'login',
  'logout',
  'arrow-bar-to-left',
  'arrow-bar-to-right',
  'corner-left-up',
  'corner-right-up',
  'send',
]);

let rtlSet: ReadonlySet<string> | undefined;

/**
 * The names in {@link TABLER_RTL_NAMES} as a set. Built on first use, not on import, because
 * `new` at load time breaks the side-effect-free import rule (docs/conventions.md section 1).
 */
export function getTablerRtl(): ReadonlySet<string> {
  rtlSet ??= new Set(TABLER_RTL_NAMES);
  return rtlSet;
}
