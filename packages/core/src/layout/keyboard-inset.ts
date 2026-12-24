/**
 * On-screen keyboard inset (S11, Q16): how much of the bottom of the layout viewport the keyboard covers.
 *
 * The browser does not say it on the web, except through the visual viewport: when the keyboard opens, the visual
 * viewport shrinks (and moves, on iOS Safari) while the layout viewport stays. So the inset is
 * `innerHeight - visualViewport.height - visualViewport.offsetTop`, never below 0. A sheet lifts its bottom by it.
 * Pinch zoom changes the visual viewport too and is not told apart from a keyboard.
 *
 * `trackKeyboardInset(host)` writes `--glass-env-keyboard-inset` (px) on the host while it runs and updates it on
 * `resize` and `scroll` of the visual viewport. Where `navigator.virtualKeyboard` exists it is NOT switched on: the
 * app owns `overlaysContent`. Nothing runs at import (D: Q24): a caller starts it (a sheet, when it opens) and stops it.
 */

/** The part of `window` that is read: the layout height and the visual viewport. A fake in tests. */
export interface KeyboardInsetView {
  readonly innerHeight: number;
  readonly visualViewport: (EventTarget & { readonly height: number; readonly offsetTop: number }) | null;
}

/** The custom property that is written on the host. */
export const KEYBOARD_INSET_PROPERTY = '--glass-env-keyboard-inset';

/**
 * The height of the keyboard over the layout viewport, in px (0 without a keyboard, and without a visual viewport).
 *
 * @param view - The window. Default `window`.
 */
export function readKeyboardInset(view: KeyboardInsetView = window): number {
  const viewport = view.visualViewport;
  if (!viewport) return 0;
  const inset = view.innerHeight - viewport.height - viewport.offsetTop;
  return Number.isFinite(inset) ? Math.max(0, Math.round(inset)) : 0;
}

/**
 * The least height (px) that counts as an on-screen keyboard (S26). A keyboard is higher on every phone and tablet, also in
 * landscape; browser bars, a horizontal scrollbar and the shortcut strip an iPad shows with a hardware keyboard are lower.
 */
export const MIN_KEYBOARD_HEIGHT = 100;

/** What {@link isKeyboardOpen} reads: the view of the inset, with the zoom and the layout height where the view has them. */
export interface KeyboardOpenView extends KeyboardInsetView {
  readonly visualViewport: (EventTarget & { readonly height: number; readonly offsetTop: number; readonly scale?: number }) | null;
  readonly document?: { readonly documentElement: { readonly clientHeight: number } };
}

/**
 * True while an on-screen keyboard covers a part of the window (S26). {@link readKeyboardInset} cannot tell a keyboard from a
 * pinch zoom, which shrinks the visual viewport too; here the zoom is taken out: the height the visual viewport would have
 * without it is compared with the layout height. The layout height is the larger of `innerHeight` and the height of the
 * document element, because `innerHeight` follows the zoom in some browsers.
 *
 * @param view - The window. Default `window`.
 */
export function isKeyboardOpen(view: KeyboardOpenView = window): boolean {
  const viewport = view.visualViewport;
  if (!viewport) return false;
  const layout = Math.max(view.innerHeight, view.document?.documentElement.clientHeight ?? 0);
  return layout - viewport.height * (viewport.scale ?? 1) >= MIN_KEYBOARD_HEIGHT;
}

/** Options of {@link trackKeyboardInset}. */
export interface KeyboardInsetOptions {
  /** The window to read. Default `window`. */
  view?: KeyboardInsetView;
  /** Called with the inset (px) when it changed, and once at the start. */
  onChange?(inset: number): void;
}

/**
 * Writes the keyboard inset on `host` now and whenever the visual viewport changes, until the returned function is
 * called, which stops listening and removes the property.
 *
 * @param host - The element that gets `--glass-env-keyboard-inset`, in px.
 * @param options - The window (for tests) and a change callback.
 * @returns The function that stops it.
 */
export function trackKeyboardInset(host: HTMLElement, options: KeyboardInsetOptions = {}): () => void {
  const view = options.view ?? window;
  const viewport = view.visualViewport;
  let last: number | undefined;
  const update = (): void => {
    const inset = readKeyboardInset(view);
    if (inset === last) return;
    last = inset;
    host.style.setProperty(KEYBOARD_INSET_PROPERTY, `${inset}px`);
    options.onChange?.(inset);
  };
  update();
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);
  return () => {
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
    host.style.removeProperty(KEYBOARD_INSET_PROPERTY);
  };
}
