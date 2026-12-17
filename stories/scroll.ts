/**
 * Story helpers that put a `glass-scroll-view` into a scroll state for a screenshot: scrolled to a position, or held
 * in the rubber band. Used by the scroll view stories; the screenshot tests wait for the story's returned promise.
 */

/** A frame, for waiting until the browser has painted the last change. */
const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Waits `ms` milliseconds. */
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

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
 * synthetic wheel event for the push, then empty wheel events every 100 ms so the bounce does not settle back.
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
  send(dx, dy);
  setInterval(() => send(0, 0), 100);
  await frame();
  await frame();
  await wait(50);
}
