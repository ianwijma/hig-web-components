/**
 * Story helpers that put a `glass-scroll-view` into a scroll state for a screenshot: scrolled to a position, or held
 * in the rubber band. Used by the scroll view stories; the screenshot tests wait for the story's returned promise.
 */

/** A frame, for waiting until the browser has painted the last change. */
const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Waits `ms` milliseconds. */
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** How often the hold of `holdOverscroll` sends its empty wheel event, in ms. */
const HOLD_REFRESH_MS = 30;

/** The running hold of each view. */
const holds = new WeakMap<HTMLElement, ReturnType<typeof setInterval>>();

/** Positions for `scrollToState`, in px from the start edge of each axis (leading side, also in right-to-left text). */
export interface ScrollPosition {
  /** Distance from the top. */
  top?: number;
  /** Distance from the leading inline edge. */
  inline?: number;
}

/**
 * Scrolls `view` to `position` and waits until the edge bands have caught up (`scrollend` or a short fallback, then
 * two frames). Use it for the "scrolled in the middle" and "scrolled to the end" rows.
 *
 * @param view - The `glass-scroll-view` element.
 * @param position - Where to scroll to. A missing axis stays where it is.
 */
export async function scrollToState(view: HTMLElement, position: ScrollPosition): Promise<void> {
  await (view as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete;
  const rtl = getComputedStyle(view).direction === 'rtl';
  const done = new Promise<void>((resolve) => {
    view.addEventListener('scrollend', () => resolve(), { once: true });
    // An engine that sends no `scrollend` for a script scroll, or a scroll that does not move, ends here.
    setTimeout(resolve, 400);
  });
  if (position.top !== undefined) view.scrollTop = position.top;
  if (position.inline !== undefined) view.scrollLeft = rtl ? -position.inline : position.inline;
  await done;
  await frame();
  await frame();
}

/**
 * Pulls `view` into the rubber band (overscroll) by `dx`/`dy` px and keeps it there for a screenshot. It sends a
 * synthetic wheel event for the push, then empty wheel events every 30 ms so the bounce does not settle back. The view
 * needs `scrolling="ios"`, or there is no bounce. The refresh stops when the view leaves the page or is held again.
 *
 * @param view - The `glass-scroll-view` element.
 * @param dx - Horizontal push. Negative pulls past the leading edge.
 * @param dy - Vertical push. Negative pulls past the top edge.
 */
export async function holdOverscroll(view: HTMLElement, dx: number, dy: number): Promise<void> {
  await (view as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete;
  const send = (deltaX: number, deltaY: number): void => {
    view.dispatchEvent(new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true, composed: true }));
  };
  // One hold per view: a second call replaces the first, and the timer stops when the story is gone.
  clearInterval(holds.get(view));
  send(dx, dy);
  // The bounce springs back 120 ms after the last wheel event, so the refresh must be well inside that, also on a busy machine.
  const timer = setInterval(() => {
    if (view.isConnected) send(0, 0);
    else clearInterval(timer);
  }, HOLD_REFRESH_MS);
  holds.set(view, timer);
  await frame();
  await frame();
  await wait(50);
}
