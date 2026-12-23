/**
 * Small pure helpers of a reorder by drag (S15, the collection): the nearest scroll container, the autoscroll speed near its
 * edges, the slot nearest to the pointer, and the fill of a label template. No state, nothing runs at load (D: Q24).
 */

/** How close to an edge of the scroll container (px) the pointer must be before it scrolls (provisional: HIG gives no number). */
export const AUTOSCROLL_EDGE = 48;

/** The fastest autoscroll, in px per second, at the very edge (provisional). */
export const AUTOSCROLL_MAX_SPEED = 900;

/** A scroll container found for a drag: an element, or the page (`null` element: the viewport). */
export interface ScrollArea {
  /** The element that scrolls, or `null` for the page. */
  readonly element: HTMLElement | null;
  /** Where the visible part is, in viewport px. */
  rect(): { left: number; top: number; right: number; bottom: number };
  /** Scrolls by the given px. */
  scrollBy(dx: number, dy: number): void;
}

/**
 * The nearest scroll container of an element, walking the flat tree (slots and shadow hosts), or the page when none scrolls.
 * A container counts when it can scroll along an axis (`auto` or `scroll`) and has something to scroll.
 */
export function findScrollArea(from: Element): ScrollArea {
  const up = (node: Node): Node | null => (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null;
  for (let node = up(from); node; node = up(node)) {
    if (!(node instanceof HTMLElement)) continue;
    const style = getComputedStyle(node);
    const x = (style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth;
    const y = (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight;
    if (!x && !y) continue;
    return {
      element: node,
      rect: () => {
        const { left, top, right, bottom } = node.getBoundingClientRect();
        return { left, top, right, bottom };
      },
      scrollBy: (dx, dy) => {
        if (x) node.scrollLeft += dx;
        if (y) node.scrollTop += dy;
      },
    };
  }
  const doc = from.ownerDocument;
  const view = doc.defaultView;
  return {
    element: null,
    rect: () => ({ left: 0, top: 0, right: doc.documentElement.clientWidth, bottom: doc.documentElement.clientHeight }),
    scrollBy: (dx, dy) => view?.scrollBy(dx, dy),
  };
}

/**
 * The scroll speed (px per second, signed) for a pointer at `position` between `start` and `end` of a container: 0 away from the
 * edges, growing to {@link AUTOSCROLL_MAX_SPEED} at the edge itself, and beyond it. Negative toward `start`.
 */
export function edgeSpeed(position: number, start: number, end: number): number {
  // A container smaller than two edge zones keeps a middle that does not scroll.
  const edge = Math.min(AUTOSCROLL_EDGE, (end - start) / 2);
  if (edge <= 0) return 0;
  if (position < start + edge) return -AUTOSCROLL_MAX_SPEED * Math.min(1, (start + edge - position) / edge);
  if (position > end - edge) return AUTOSCROLL_MAX_SPEED * Math.min(1, (position - (end - edge)) / edge);
  return 0;
}

/** The index of the box (`left`, `top`, `width`, `height`) whose centre is nearest to the point. -1 without boxes. */
export function nearestSlot(slots: readonly { left: number; top: number; width: number; height: number }[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  slots.forEach((slot, index) => {
    const distance = Math.hypot(slot.left + slot.width / 2 - x, slot.top + slot.height / 2 - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Fills the `{item}`, `{index}` and `{count}` places of a label template. */
export function fillTemplate(template: string, values: { item: string; index: number; count: number }): string {
  return template.replaceAll('{item}', values.item).replaceAll('{index}', String(values.index)).replaceAll('{count}', String(values.count));
}
