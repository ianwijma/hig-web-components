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
 * host) and not rendered (an empty rectangle, unless the whole grid is not rendered). A MutationObserver keeps
 * the one Tab stop when tiles come, go or change those attributes. Only keys from one of the grid's tiles count;
 * keys from a field inside a tile (input, textarea, select, contenteditable) and arrows with Shift are left alone.
 * A lifted tile is measured by its layout size around its centre, so lift scale and tilt do not skip a
 * neighbour. Enter on a button or link stays native. The controller fires no events of its own (D: P6).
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

const OBSERVED = ['aria-disabled', 'disabled', 'hidden', 'inert'];

/** Key events that a controller already handed to its `onAction`, so a nested grid does not fire it twice. */
let handledActions: WeakSet<Event> | undefined;

/** True for an element where the arrow keys and Enter belong to the user's typing. */
function isEditable(element: EventTarget | undefined): boolean {
  if (!(element instanceof HTMLElement)) return false;
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement || element.isContentEditable;
}

/**
 * The rectangle a tile occupies in the layout, in viewport coordinates. While a tile is lifted, its
 * bounding rectangle also holds the scale and tilt, which would make a neighbour look overlapped. Scale and tilt
 * turn around the centre, so the centre is kept and the size is the layout size (which no transform changes).
 *
 * Limit: this assumes a centred transform-origin on the tile and no scaled ancestor. A TV app that scales a
 * 1080p root with `transform: scale()` makes the layout size (unscaled) differ from the centre (scaled), so
 * such an app should lift tiles with a scale on the tile only, or measure in its own scaled space.
 */
function layoutRect(item: HTMLElement): DOMRect {
  const rect = item.getBoundingClientRect();
  if (!item.hasAttribute('data-glass-lifted') || item.offsetWidth === 0 || item.offsetHeight === 0) return rect;
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  return new DOMRect(x - item.offsetWidth / 2, y - item.offsetHeight / 2, item.offsetWidth, item.offsetHeight);
}

/**
 * D-pad focus for a grid of tiles.
 * Create it in the component constructor: `readonly spatial = new SpatialFocusController(this, { items })`.
 * Call `sync()` after the items change.
 */
export class SpatialFocusController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: SpatialFocusControllerOptions;
  #active: HTMLElement | null = null;
  #root: ShadowRoot | null = null;
  #observer: MutationObserver | null = null;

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
    // Tiles that are removed, disabled or hidden outside a render must not leave the grid without a Tab stop.
    this.#observer ??= new MutationObserver(() => this.sync());
    this.#observer.observe(this.#host, { childList: true, subtree: true, attributes: true, attributeFilter: OBSERVED });
    this.sync();
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    this.#host.removeEventListener('keydown', this.#onKeyDown);
    this.#host.shadowRoot?.removeEventListener('focusin', this.#onFocusIn as EventListener);
    this.#host.removeEventListener('focusin', this.#onFocusIn);
    this.#root?.removeEventListener('slotchange', this.#onSlotChange);
    this.#root = null;
    this.#observer?.disconnect();
  }

  /** Lit lifecycle: the items may have changed, so the tabindex is applied again. */
  hostUpdated(): void {
    const root = this.#host.shadowRoot;
    if (root !== this.#root) {
      this.#root?.removeEventListener('slotchange', this.#onSlotChange);
      this.#root = root;
      root?.addEventListener('slotchange', this.#onSlotChange);
      if (root) this.#observer?.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: OBSERVED });
    }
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
    // Slotted items are not rendered until the host has rendered once, so the first sync cannot tell.
    if (!(this.#host as { hasUpdated?: boolean }).hasUpdated) return true;
    const rect = item.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return true;
    // Not rendered counts only when the grid itself is rendered: a grid that starts hidden keeps its Tab stop.
    return typeof this.#host.checkVisibility === 'function' && !this.#host.checkVisibility();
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

  readonly #onSlotChange = (): void => {
    this.sync();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    const action = remoteAction(event);
    if (!action) return;
    // Typing in a field inside a tile is not the remote.
    if (isEditable(event.composedPath()[0])) return;
    // Only keys that come from one of this grid's tiles count.
    const from = this.#itemFromEvent(event);
    if (!from) return;
    if (!DIRECTIONS.includes(action)) {
      // A nested grid handled this key first (events bubble inside out): it is not reported twice.
      handledActions ??= new WeakSet();
      if (handledActions.has(event)) return;
      handledActions.add(event);
      this.#options.onAction?.(action, event);
      return;
    }
    // A direction with a modifier belongs to the page or the browser.
    if (event.shiftKey) return;
    const candidates = this.#options
      .items()
      .filter((item) => item !== from && this.isUsable(item))
      .map((item) => ({ item, rect: layoutRect(item) }));
    const target = pickSpatial(layoutRect(from), candidates, action as SpatialDirection);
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
