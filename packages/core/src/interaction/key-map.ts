/**
 * Shared key maps for roving focus, listbox and typeahead (G12b).
 *
 * One module names which key does what, so every engine agrees. The functions are pure: they map the key
 * and nothing else. The caller decides what to do with modifier keys. Nothing here runs at load (D: Q24):
 * the platform is read on first use.
 */

/** Which arrow keys move focus: up and down, left and right, or all four. */
export type GlassOrientation = 'horizontal' | 'vertical' | 'both';

/** Where a navigation key moves focus. */
export type GlassNavigationAction = 'previous' | 'next' | 'first' | 'last' | 'pageUp' | 'pageDown';

/**
 * The navigation key table. `vertical` and `horizontal` list the orientations in which the key works.
 * `rtl` flips the horizontal arrows: ArrowLeft is next and ArrowRight is previous.
 */
export const NAVIGATION_KEYS = {
  ArrowUp: { action: 'previous', orientations: ['vertical', 'both'] },
  ArrowDown: { action: 'next', orientations: ['vertical', 'both'] },
  ArrowLeft: { action: 'previous', rtlAction: 'next', orientations: ['horizontal', 'both'] },
  ArrowRight: { action: 'next', rtlAction: 'previous', orientations: ['horizontal', 'both'] },
  Home: { action: 'first', orientations: ['horizontal', 'vertical', 'both'] },
  End: { action: 'last', orientations: ['horizontal', 'vertical', 'both'] },
  PageUp: { action: 'pageUp', orientations: ['horizontal', 'vertical', 'both'] },
  PageDown: { action: 'pageDown', orientations: ['horizontal', 'vertical', 'both'] },
} as const satisfies Record<
  string,
  { action: GlassNavigationAction; rtlAction?: GlassNavigationAction; orientations: readonly GlassOrientation[] }
>;

/** Keys that select the focused item of a listbox. */
export const SELECT_KEYS: readonly string[] = [' ', 'Enter'];

/**
 * Maps a key event to a navigation action, or undefined when the key does not navigate in this orientation.
 * Looks only at `event.key`: modifier keys are the caller's business.
 */
export function navigationAction(
  event: KeyboardEvent,
  orientation: GlassOrientation,
  direction: 'ltr' | 'rtl',
): GlassNavigationAction | undefined {
  const entry = (NAVIGATION_KEYS as Record<string, (typeof NAVIGATION_KEYS)[keyof typeof NAVIGATION_KEYS] | undefined>)[event.key];
  if (!entry || !(entry.orientations as readonly GlassOrientation[]).includes(orientation)) return undefined;
  if (direction === 'rtl' && 'rtlAction' in entry) return entry.rtlAction;
  return entry.action;
}

let apple: boolean | undefined;

/** True on macOS and iOS. Read lazily, not at import. */
export function isApplePlatform(): boolean {
  if (apple === undefined) {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const platform = nav.userAgentData?.platform ?? nav.platform ?? '';
    apple = /mac|iphone|ipad|ipod/i.test(platform);
  }
  return apple;
}

/** True when the primary modifier is held: Command on Apple platforms, Control elsewhere. */
export function hasPrimaryModifier(event: KeyboardEvent | MouseEvent): boolean {
  return isApplePlatform() ? event.metaKey : event.ctrlKey;
}

/** True while an input method (IME) is composing text. Such a key belongs to the IME and never navigates or searches. */
export function isComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

/** True for the select-all shortcut: the primary modifier and the letter A. */
export function isSelectAll(event: KeyboardEvent): boolean {
  return hasPrimaryModifier(event) && event.key.toLowerCase() === 'a';
}

/** True for a key that starts or continues a typeahead search: one printable character, no Ctrl, Meta or Alt. */
export function isTypeaheadKey(event: KeyboardEvent): boolean {
  if (isComposing(event) || event.ctrlKey || event.metaKey || event.altKey) return false;
  // Spread counts code points, so one astral character is one key.
  return [...event.key].length === 1;
}
