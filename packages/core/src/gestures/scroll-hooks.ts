/**
 * Scroll-linked hooks: edge effect and minimise on scroll, on native `scroll` and `scrollend` events (G16b, D: P6).
 *
 * These helpers only report state. A component animates the change with its motion map (the `scroll` key), which is
 * where Reduce Motion applies (D: Q12): the helpers have no motion of their own. Listeners are passive, no events
 * are dispatched (callbacks, not events), and every observer returns a cleanup function.
 * Importing this file does nothing (D: Q24).
 */

/** Distance in px that still counts as sitting at an edge (fractional scroll positions). */
const EDGE_TOLERANCE = 1;
/** Default travel in px before the minimised state flips. */
const DEFAULT_MINIMISE_THRESHOLD = 20;

/** Which edges of a scroller have content hidden past them. `start` and `end` are the logical inline edges. */
export interface ScrollEdges {
  /** Content is hidden above the visible area. */
  top: boolean;
  /** Content is hidden below the visible area. */
  bottom: boolean;
  /** Content is hidden past the inline-start edge (the left in left-to-right, the right in right-to-left). */
  start: boolean;
  /** Content is hidden past the inline-end edge. */
  end: boolean;
}

/**
 * Reads which edges of a scroller hide content, with 1 px tolerance. `true` means there is more to scroll to on that side.
 * Right-to-left is handled through the computed `direction` (scrollLeft runs from 0 down to a negative number there).
 * Horizontal writing modes only.
 *
 * @param scroller - The scrolling element.
 */
export function scrollEdges(scroller: Element): ScrollEdges {
  const maxY = scroller.scrollHeight - scroller.clientHeight;
  const maxX = scroller.scrollWidth - scroller.clientWidth;
  // The direction only matters once there is a horizontal offset: no style read on a plain vertical list.
  const rtl = scroller.scrollLeft !== 0 && getComputedStyle(scroller).direction === 'rtl';
  // Distance scrolled from the inline-start edge, always 0 or more.
  const fromStart = rtl ? -scroller.scrollLeft : scroller.scrollLeft;
  return {
    top: scroller.scrollTop > EDGE_TOLERANCE,
    bottom: scroller.scrollTop < maxY - EDGE_TOLERANCE,
    start: fromStart > EDGE_TOLERANCE,
    end: fromStart < maxX - EDGE_TOLERANCE,
  };
}

function sameEdges(a: ScrollEdges, b: ScrollEdges): boolean {
  return a.top === b.top && a.bottom === b.bottom && a.start === b.start && a.end === b.end;
}

/**
 * Reports the edges of a scroller: once at the start, then when a value changes on `scroll`, on `scrollend`
 * (a safety net for the final position) and when the scroller is resized.
 *
 * Use it for an edge effect, for example a fade or a separator that shows only while content is hidden behind an edge.
 *
 * @param scroller - The scrolling element.
 * @param callback - Receives the edges.
 * @param watch - Extra elements whose size changes are checked too, for example a wrapper in the shadow tree that holds
 *   the content: text that grows in place, or a child with `display: contents`, has no box that is watched otherwise.
 * @returns A cleanup function that removes the listeners.
 */
export function observeScrollEdges(
  scroller: Element,
  callback: (edges: ScrollEdges) => void,
  watch: readonly Element[] = [],
): () => void {
  let last = scrollEdges(scroller);
  callback(last);
  const check = (): void => {
    const next = scrollEdges(scroller);
    if (sameEdges(next, last)) return;
    last = next;
    callback(next);
  };
  scroller.addEventListener('scroll', check, { passive: true });
  scroller.addEventListener('scrollend', check, { passive: true });
  // The scroller and its content: a list that loads more rows grows the content, not the scroller.
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : undefined;
  const observed = new Set<Element>();
  const watchElement = (element: Element): void => {
    if (observed.has(element)) return;
    observed.add(element);
    resize?.observe(element);
  };
  const watchContent = (): void => {
    const present = new Set<Element>(watch);
    const add = (element: Element): void => {
      present.add(element);
      watchElement(element);
    };
    for (const element of watch) add(element);
    for (const child of Array.from(scroller.children)) {
      // A slot has no box of its own: its assigned nodes are the content.
      if (child instanceof HTMLSlotElement) for (const node of child.assignedElements({ flatten: true })) add(node);
      else add(child);
    }
    // Elements that are gone are released, so a list whose rows are replaced does not leak observers.
    for (const element of observed) {
      if (present.has(element)) continue;
      observed.delete(element);
      resize?.unobserve(element);
    }
  };
  const rewatch = (): void => {
    watchContent();
    check();
  };
  resize?.observe(scroller);
  watchContent();
  const mutations = typeof MutationObserver === 'function' ? new MutationObserver(rewatch) : undefined;
  mutations?.observe(scroller, { childList: true });
  scroller.addEventListener('slotchange', rewatch);
  return () => {
    scroller.removeEventListener('scroll', check);
    scroller.removeEventListener('scrollend', check);
    scroller.removeEventListener('slotchange', rewatch);
    resize?.disconnect();
    mutations?.disconnect();
    observed.clear();
  };
}

/** Options of `observeScrollMinimise`. */
export interface ScrollMinimiseOptions {
  /** Travel in px in one direction before the state flips. Default 20. */
  threshold?: number;
  /** The axis that is read. Default `y`. */
  axis?: 'x' | 'y';
  /** The state the observer starts in, for a caller that restarts it while the content is already minimised. Default `false`. */
  initial?: boolean;
}

/**
 * The reducer behind `observeScrollMinimise`. `travel` is the movement in the current direction (positive forward,
 * negative backward); it restarts when the direction changes. Forward travel of `threshold` or more minimises,
 * backward travel of `threshold` or more restores, and an offset at or below 0 always restores.
 *
 * @param state - The state so far.
 * @param offset - The scroll offset now, in px.
 * @param previousOffset - The scroll offset at the previous call.
 * @param threshold - Travel in px that flips the state.
 */
export function nextMinimised(
  state: { minimised: boolean; travel: number },
  offset: number,
  previousOffset: number,
  threshold: number,
): { minimised: boolean; travel: number } {
  const delta = offset - previousOffset;
  if (delta === 0) return state;
  const travel = Math.sign(delta) === Math.sign(state.travel) ? state.travel + delta : delta;
  if (offset <= 0) return { minimised: false, travel };
  if (travel >= threshold) return { minimised: true, travel };
  if (travel <= -threshold) return { minimised: false, travel };
  return { minimised: state.minimised, travel };
}

/**
 * Reports whether the content should be minimised, for example a collapsing bar: scrolling forward by the threshold
 * minimises, scrolling back by the threshold (or reaching the start) restores. The callback runs only on a change,
 * never at the start (the state starts as `false`). `scrollend` forgets the travel, so each scroll gesture starts fresh.
 *
 * @param scroller - The scrolling element.
 * @param callback - Receives the new state.
 * @param options - Threshold and axis.
 * @returns A cleanup function that removes the listeners.
 */
export function observeScrollMinimise(
  scroller: Element,
  callback: (minimised: boolean) => void,
  options: ScrollMinimiseOptions = {},
): () => void {
  const threshold = options.threshold ?? DEFAULT_MINIMISE_THRESHOLD;
  // Forward travel only: a pull past the start (Safari) reads as a negative offset, which is no travel.
  // In right-to-left `scrollLeft` runs from 0 down to negative, so there the sign flips.
  const read = (): number => {
    if (options.axis !== 'x') return Math.max(0, scroller.scrollTop);
    if (scroller.scrollLeft === 0) return 0; // no style read at rest
    const rtl = getComputedStyle(scroller).direction === 'rtl';
    return rtl ? Math.max(0, -scroller.scrollLeft) : Math.max(0, scroller.scrollLeft);
  };
  let previous = read();
  let state = { minimised: options.initial === true, travel: 0 };
  const onScroll = (): void => {
    const offset = read();
    const next = nextMinimised(state, offset, previous, threshold);
    previous = offset;
    const changed = next.minimised !== state.minimised;
    state = next;
    if (changed) callback(next.minimised);
  };
  const onEnd = (): void => {
    state = { minimised: state.minimised, travel: 0 };
    previous = read();
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  scroller.addEventListener('scrollend', onEnd, { passive: true });
  return () => {
    scroller.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('scrollend', onEnd);
  };
}
