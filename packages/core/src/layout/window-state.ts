/** State of the window a component lives in. */
export interface GlassWindowState {
  /** The window has focus. */
  active: boolean;
  /** The page is visible (not a hidden tab or a minimised window). */
  visible: boolean;
  /** The page or an element is fullscreen, or the display mode is fullscreen. */
  fullscreen: boolean;
}

type Listener = (state: GlassWindowState, event: Event) => void;

const FULLSCREEN_QUERY = '(display-mode: fullscreen)';

// An array, not a Set: `new` is not allowed at load time.
let listeners: Listener[] = [];
let active: boolean | undefined;
let displayMode: MediaQueryList | undefined;
let last: GlassWindowState | undefined;

function readFullscreen(): boolean {
  return document.fullscreenElement != null || (globalThis.matchMedia?.(FULLSCREEN_QUERY).matches ?? false);
}

/** Current window state. Reads the browser, and tracks `focus` and `blur` while someone is subscribed. */
export function getWindowState(): GlassWindowState {
  return {
    active: active ?? document.hasFocus(),
    visible: document.visibilityState === 'visible',
    fullscreen: readFullscreen(),
  };
}

function onEvent(event: Event): void {
  if (event.type === 'focus' || event.type === 'blur') {
    // Focus events of inner elements do not bubble, but ignore anything not aimed at the window.
    if (event.target !== window) return;
    // Focus moving into an iframe fires a window `blur`, but the page still has focus: ask the document.
    active = document.hasFocus();
  }
  const next = getWindowState();
  if (last && last.active === next.active && last.visible === next.visible && last.fullscreen === next.fullscreen) return;
  last = next;
  for (const listener of [...listeners]) listener(next, event);
  // (a copy is walked, so a listener may unsubscribe while it is called)
}

function attach(): void {
  active = document.hasFocus();
  last = getWindowState();
  window.addEventListener('focus', onEvent);
  window.addEventListener('blur', onEvent);
  document.addEventListener('visibilitychange', onEvent);
  document.addEventListener('fullscreenchange', onEvent);
  displayMode = globalThis.matchMedia?.(FULLSCREEN_QUERY);
  displayMode?.addEventListener('change', onEvent);
}

function detach(): void {
  window.removeEventListener('focus', onEvent);
  window.removeEventListener('blur', onEvent);
  document.removeEventListener('visibilitychange', onEvent);
  document.removeEventListener('fullscreenchange', onEvent);
  displayMode?.removeEventListener('change', onEvent);
  displayMode = undefined;
  active = undefined;
  last = undefined;
}

/**
 * Calls `cb` when the window becomes active or inactive, visible or hidden, fullscreen or not.
 * Returns the function that unsubscribes. It uses native events only: window `focus` and
 * `blur`, `visibilitychange`, `fullscreenchange` and the `display-mode: fullscreen` media query.
 * The listeners are shared and attached on the first subscriber, removed with the last one.
 */
export function onWindowStateChange(cb: Listener): () => void {
  if (listeners.length === 0) attach();
  // Wrap, so subscribing the same function twice gives two independent subscriptions.
  const entry: Listener = (state, event) => cb(state, event);
  listeners.push(entry);
  return () => {
    const before = listeners.length;
    listeners = listeners.filter((l) => l !== entry);
    if (before !== listeners.length && listeners.length === 0) detach();
  };
}
