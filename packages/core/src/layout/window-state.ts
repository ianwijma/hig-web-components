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

/**
 * Current window state. Reads the browser, and tracks `focus`, `blur` and `visibilitychange` while someone is subscribed.
 *
 * Known limit: while focus is inside an iframe, `active` stays `true` when the user switches to another
 * app, if the iframe is cross-origin (its `blur` cannot be seen) and the page does not become hidden
 * (no `visibilitychange`). A same-origin iframe is watched and does not have this limit.
 */
export function getWindowState(): GlassWindowState {
  return {
    active: active ?? document.hasFocus(),
    visible: document.visibilityState === 'visible',
    fullscreen: readFullscreen(),
  };
}

/** The iframe that holds focus, looking through shadow roots (`activeElement` chain). */
function findFocusedFrame(): HTMLIFrameElement | undefined {
  let el: Element | null = document.activeElement;
  while (el) {
    if (el instanceof HTMLIFrameElement) return el;
    el = el.shadowRoot?.activeElement ?? null;
  }
  return undefined;
}

// One controller per watch. Aborting it removes every listener without touching the frame window,
// which may have become cross-origin (a call on it would throw a SecurityError).
let frameWatch: AbortController | undefined;

function unwatchFrames(): void {
  frameWatch?.abort();
  frameWatch = undefined;
}

/** Watches the window of a focused same-origin iframe, nothing for a cross-origin frame (its window is not readable). */
function watchFocusedFrame(): void {
  unwatchFrames();
  const frame = findFocusedFrame();
  if (!frame) return;
  try {
    const win = frame.contentWindow;
    // Reading `document` throws for a cross-origin frame (a null there is a detached frame).
    if (!win || !win.document) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Both stay attached while focus is in this frame: blur means maybe inactive, focus means active again.
    win.addEventListener('blur', onFrameEvent, { signal });
    win.addEventListener('focus', onFrameEvent, { signal });
    // A navigation drops the listeners of the old inner window: watch again after `load`.
    frame.addEventListener('load', onFrameLoad, { signal });
    frameWatch = controller;
  } catch {
    // Cross-origin: no blur can be seen. This is the documented known limit.
  }
}

/** The window of a watched iframe lost or got focus: ask the document again (the app may have been switched). */
function onFrameEvent(event: Event): void {
  refresh(event, true);
}

/** A watched iframe finished loading: watch its new window if it still holds focus and is same-origin. */
function onFrameLoad(): void {
  watchFocusedFrame();
}

function onEvent(event: Event): void {
  // Focus events of inner elements do not bubble, but ignore anything not aimed at the window.
  if ((event.type === 'focus' || event.type === 'blur') && event.target !== window) return;
  refresh(event);
}

function refresh(event: Event, fromFrame = false): void {
  if (event.type === 'focus' || event.type === 'blur' || event.type === 'visibilitychange') {
    // Focus moving into an iframe fires a window `blur`, but the page still has focus: ask the document.
    active = document.hasFocus();
    // Then the top window gets no event when the user leaves the app, so watch the focused iframe.
    // Frame events keep the watch, so the frame's `focus` is seen when the user comes back.
    if (!fromFrame) {
      if (active && event.type !== 'focus') watchFocusedFrame();
      else unwatchFrames();
    } else if (active && event.type === 'blur') {
      // Focus moved from the watched frame to another frame: watch that one instead.
      watchFocusedFrame();
    }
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
  unwatchFrames();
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
 *
 * When focus moves into an iframe, `active` stays `true` (the page still has focus). A same-origin
 * iframe is then watched for its own `blur` and `focus`, so leaving and returning to the app is seen;
 * the listeners use one `AbortSignal`, are re-attached on the iframe `load` (a navigation drops them)
 * and are removed on unsubscribe.
 *
 * Known limit: if the focused iframe is cross-origin (or navigates cross-origin) and the user switches
 * to another app without the page becoming hidden (no `visibilitychange`), no event reaches the page
 * and `active` stays `true`. This cannot be detected with native events.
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
