/**
 * Spatial focus for TV remotes: the D-pad moves focus to the nearest tile in the pressed direction (G28).
 *
 * {@link pickSpatial} is pure and works on plain rectangles. {@link SpatialFocusController} puts it on a host:
 * it keeps roving tabindex (the grid is one Tab stop), turns the four arrow keys into moves and hands every
 * other remote key (select, back, media) to the owner through `onAction`.
 *
 * Rules: directions are physical (a D-pad is geometric, also in a right-to-left page), there is no wrap, and at
 * an edge the controller does nothing and leaves the key alone, so an outer container or the browser can use it.
 * Items that cannot take focus are skipped: disabled, `hidden`, `inert` (on the item or an ancestor inside the
 * host) and not rendered (an empty rectangle). Enter on a button or link stays native. The controller fires no
 * events of its own (D: P6).
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { isItemDisabled } from './roving-focus';
import { remoteAction, type GlassRemoteAction } from './remote-keys';

/** A direction of the D-pad. */
export type SpatialDirection = 'up' | 'down' | 'left' | 'right';

/** A rectangle in any one coordinate space, for example the viewport. */
export interface SpatialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far a rectangle may reach back past the edge of the start and still count as in front of it, in pixels. */
export const SPATIAL_TOLERANCE = 1;

/** How much one pixel of sideways offset costs compared with one pixel of distance in the pressed direction. */
export const SPATIAL_CROSS_WEIGHT = 2;

/** True when two rectangles are the same box. */
function sameRect(a: SpatialRect, b: SpatialRect): boolean {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}

/** The distance along the pressed direction, edge to edge, and the sideways offset, or undefined when the rectangle is not in that direction. */
function measure(from: SpatialRect, to: SpatialRect, direction: SpatialDirection): { gap: number; cross: number; centre: number } | undefined {
  const horizontal = direction === 'left' || direction === 'right';
  let gap: number;
  switch (direction) {
    case 'right':
      if (to.left < from.right - SPATIAL_TOLERANCE) return undefined;
      gap = to.left - from.right;
      break;
    case 'left':
      if (to.right > from.left + SPATIAL_TOLERANCE) return undefined;
      gap = from.left - to.right;
      break;
    case 'down':
      if (to.top < from.bottom - SPATIAL_TOLERANCE) return undefined;
      gap = to.top - from.bottom;
      break;
    default:
      if (to.bottom > from.top + SPATIAL_TOLERANCE) return undefined;
      gap = from.top - to.bottom;
  }
  // The other axis: 0 when the two projections overlap, else the distance between the centres.
  const [fromStart, fromEnd, toStart, toEnd] = horizontal
    ? [from.top, from.bottom, to.top, to.bottom]
    : [from.left, from.right, to.left, to.right];
  const centre = Math.abs((toStart + toEnd) / 2 - (fromStart + fromEnd) / 2);
  const overlaps = toStart < fromEnd && toEnd > fromStart;
  return { gap: Math.max(0, gap), cross: overlaps ? 0 : centre, centre };
}

/**
 * Picks the candidate that focus should move to, or undefined when none lies in that direction (an edge: no wrap).
 *
 * A candidate counts when it lies in front of `from` (with a 1px tolerance) and is not the same box. The score is
 * the gap along the direction plus twice the sideways distance between the centres, where the sideways distance
 * is 0 when the two overlap on that axis, so the tile right beside the start wins. The lowest score wins; a tie
 * goes to the smaller centre offset, then to the earlier candidate in the list.
 */
export function pickSpatial<T>(
  from: SpatialRect,
  candidates: readonly { item: T; rect: SpatialRect }[],
  direction: SpatialDirection,
): T | undefined {
  let best: { item: T; score: number; centre: number } | undefined;
  for (const candidate of candidates) {
    if (sameRect(from, candidate.rect)) continue;
    const m = measure(from, candidate.rect, direction);
    if (!m) continue;
    const score = m.gap + m.cross * SPATIAL_CROSS_WEIGHT;
    if (!best || score < best.score || (score === best.score && m.centre < best.centre)) {
      best = { item: candidate.item, score, centre: m.centre };
    }
  }
  return best?.item;
}

/** Options of {@link SpatialFocusController}. */
export interface SpatialFocusControllerOptions {
  /** The current items, in document order. Called fresh each time. */
  items: () => HTMLElement[];
  /** Called for every remote key that is not a direction: select, back and the media keys. The controller does not prevent its default. */
  onAction?: (action: GlassRemoteAction, event: KeyboardEvent) => void;
}

const DIRECTIONS: readonly GlassRemoteAction[] = ['up', 'down', 'left', 'right'];

/**
 * D-pad focus for a grid of tiles.
 * Create it in the component constructor: `readonly spatial = new SpatialFocusController(this, { items })`.
 * Call `sync()` after the items change.
 */
export class SpatialFocusController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: SpatialFocusControllerOptions;
  #active: HTMLElement | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: SpatialFocusControllerOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** The item that is in the Tab order, or null when there is none. */
  get active(): HTMLElement | null {
    return this.#active;
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    this.#host.addEventListener('keydown', this.#onKeyDown);
    // Focus that moves between two items inside one shadow root is not sent past it, so the shadow root listens too.
    this.#host.shadowRoot?.addEventListener('focusin', this.#onFocusIn as EventListener);
    this.#host.addEventListener('focusin', this.#onFocusIn);
    this.sync();
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    this.#host.removeEventListener('keydown', this.#onKeyDown);
    this.#host.shadowRoot?.removeEventListener('focusin', this.#onFocusIn as EventListener);
    this.#host.removeEventListener('focusin', this.#onFocusIn);
  }

  /** Lit lifecycle: the items may have changed, so the tabindex is applied again. */
  hostUpdated(): void {
    this.sync();
  }

  /** True when the item can take focus now: not disabled, not `hidden` or `inert`, and rendered. */
  isUsable(item: HTMLElement): boolean {
    if (isItemDisabled(item) || ('disabled' in item && item.disabled === true)) return false;
    let node: Node | null = item;
    while (node && node !== this.#host) {
      if (node instanceof HTMLElement && (node.hidden || node.inert)) return false;
      node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
    }
    const rect = item.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /** Applies roving tabindex: the active item (or the first usable one) gets 0, every other item -1. */
  sync(): void {
    const items = this.#options.items();
    const usable = items.filter((item) => this.isUsable(item));
    if (!this.#active || !usable.includes(this.#active)) this.#active = usable[0] ?? null;
    for (const item of items) item.tabIndex = item === this.#active ? 0 : -1;
  }

  /** The item an event came from, found through the composed path. */
  #itemFromEvent(event: Event): HTMLElement | null {
    const items = this.#options.items();
    for (const target of event.composedPath()) {
      if (target === this.#host) break;
      if (target instanceof HTMLElement && items.includes(target)) return target;
    }
    return null;
  }

  readonly #onFocusIn = (event: FocusEvent): void => {
    const item = this.#itemFromEvent(event);
    if (!item || item === this.#active) return;
    this.#active = item;
    this.sync();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    const action = remoteAction(event);
    if (!action) return;
    if (!DIRECTIONS.includes(action)) {
      this.#options.onAction?.(action, event);
      return;
    }
    const from = this.#itemFromEvent(event);
    if (!from) return;
    const candidates = this.#options
      .items()
      .filter((item) => item !== from && this.isUsable(item))
      .map((item) => ({ item, rect: item.getBoundingClientRect() }));
    const target = pickSpatial(from.getBoundingClientRect(), candidates, action as SpatialDirection);
    // At an edge nothing happens and the key is not consumed: an outer container may use it.
    if (!target) return;
    event.preventDefault();
    this.#active = target;
    this.sync();
    // `focusVisible` is not in every TypeScript lib and browser: where unknown it is ignored.
    target.focus({ focusVisible: true } as FocusOptions);
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
