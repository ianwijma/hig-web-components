/**
 * Roving focus controller: one item of a group is in the Tab order, the arrow keys move between items (G12b).
 *
 * Roving tabindex: the active item has `tabindex="0"`, every other item `-1`, and real DOM focus moves to
 * the item. Items may live in the shadow root of the host or be slotted light DOM children. The controller
 * fires no events of its own (D: P6).
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveDirection } from '../locale/resolve';
import { navigationAction, type GlassNavigationAction, type GlassOrientation } from './key-map';

/** Options of {@link RovingFocusController}. */
export interface RovingFocusControllerOptions {
  /** The current items, in order. Called fresh each time. */
  items: () => HTMLElement[];
  /** Which arrow keys move focus. Vertical by default. A getter lets a property decide. */
  orientation?: GlassOrientation | (() => GlassOrientation);
  /** Whether moving past the last item goes to the first and the other way round. False by default. */
  wrap?: boolean | (() => boolean);
  /** True for an item that cannot be focused by keys. Default: the `disabled` attribute or `aria-disabled="true"`. */
  isDisabled?: (item: HTMLElement) => boolean;
  /** Called each time the active item changes. */
  onActiveChange?: (item: HTMLElement | null) => void;
  /** Called at the end of every `sync()`. A listbox uses it to keep its own item state in step. */
  onSync?: () => void;
  /** When false, the controller does not handle keys itself and the owner calls `move()`. True by default. */
  handleKeys?: boolean;
}

/** The default disabled check of an item. */
export function isItemDisabled(item: HTMLElement): boolean {
  return item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true';
}

/**
 * Roving tabindex for a group of items.
 * Create it in the component constructor: `readonly roving = new RovingFocusController(this, { items })`.
 */
export class RovingFocusController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: RovingFocusControllerOptions;
  #active: HTMLElement | null = null;
  #root: ShadowRoot | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: RovingFocusControllerOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** The item that is in the Tab order, or null when there is none. */
  get active(): HTMLElement | null {
    return this.#active;
  }

  /** The current orientation. */
  get orientation(): GlassOrientation {
    const value = this.#options.orientation;
    return (typeof value === 'function' ? value() : value) ?? 'vertical';
  }

  /** True when moving past an end wraps around. */
  get wrap(): boolean {
    const value = this.#options.wrap;
    return (typeof value === 'function' ? value() : value) ?? false;
  }

  /** True when the item cannot be focused by keys. */
  isDisabled(item: HTMLElement): boolean {
    return (this.#options.isDisabled ?? isItemDisabled)(item);
  }

  /** The items that keys can reach. */
  get enabledItems(): HTMLElement[] {
    return this.#options.items().filter((item) => !this.isDisabled(item));
  }

  /** The item an event came from, found through the composed path. */
  itemFromEvent(event: Event): HTMLElement | null {
    const items = this.#options.items();
    for (const target of event.composedPath()) {
      if (target === this.#host) break;
      if (target instanceof HTMLElement && items.includes(target)) return target;
    }
    return null;
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    const host = this.#host;
    if (this.#options.handleKeys !== false) host.addEventListener('keydown', this.#onKeyDown);
    host.addEventListener('focusin', this.#onFocusIn);
    host.addEventListener('pointerdown', this.#onPointerDown);
    this.sync();
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    const host = this.#host;
    host.removeEventListener('keydown', this.#onKeyDown);
    host.removeEventListener('focusin', this.#onFocusIn);
    host.removeEventListener('pointerdown', this.#onPointerDown);
    this.#root?.removeEventListener('slotchange', this.#onSlotChange);
    this.#root = null;
  }

  /** Lit lifecycle: the items may have changed, so the tabindex is applied again. */
  hostUpdated(): void {
    const root = this.#host.shadowRoot;
    if (root !== this.#root) {
      this.#root?.removeEventListener('slotchange', this.#onSlotChange);
      this.#root = root;
      root?.addEventListener('slotchange', this.#onSlotChange);
    }
    this.sync();
  }

  /**
   * Applies the roving tabindex. When the active item is gone or disabled, the first enabled item becomes active.
   * Call it after the items changed.
   */
  sync(): void {
    const items = this.#options.items();
    let next = this.#active;
    if (!next || !items.includes(next) || this.isDisabled(next)) next = items.find((item) => !this.isDisabled(item)) ?? null;
    this.#apply(next, items);
    this.#options.onSync?.();
  }

  /** Makes an item the active one. With `focus: true` it also gets DOM focus. */
  setActive(item: HTMLElement | null, { focus = false }: { focus?: boolean } = {}): void {
    if (item && this.isDisabled(item)) return;
    this.#apply(item, this.#options.items());
    if (focus) item?.focus();
  }

  /** Moves to the first, last, previous or next enabled item, focuses it and returns it. */
  move(action: GlassNavigationAction): HTMLElement | null {
    const enabled = this.enabledItems;
    if (enabled.length === 0) return null;
    const index = this.#active ? enabled.indexOf(this.#active) : -1;
    let target: number;
    if (action === 'first') target = 0;
    else if (action === 'last') target = enabled.length - 1;
    else if (action === 'next') target = index < 0 ? 0 : index + 1 >= enabled.length ? (this.wrap ? 0 : index) : index + 1;
    else target = index < 0 ? enabled.length - 1 : index === 0 ? (this.wrap ? enabled.length - 1 : 0) : index - 1;
    const item = enabled[target]!;
    this.setActive(item, { focus: true });
    return item;
  }

  #apply(next: HTMLElement | null, items: HTMLElement[]): void {
    for (const item of items) item.tabIndex = item === next ? 0 : -1;
    if (next === this.#active) return;
    this.#active = next;
    this.#options.onActiveChange?.(next);
  }

  readonly #onSlotChange = (): void => {
    this.sync();
  };

  readonly #onFocusIn = (event: FocusEvent): void => {
    const item = this.itemFromEvent(event);
    if (item && !this.isDisabled(item)) this.setActive(item);
  };

  /** A disabled item must not take pointer focus: the focus and the active item stay where they were. */
  readonly #onPointerDown = (event: PointerEvent): void => {
    const item = this.itemFromEvent(event);
    if (item && this.isDisabled(item)) event.preventDefault();
  };

  readonly #onKeyDown =(event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const action = navigationAction(event, this.orientation, resolveDirection(this.#host));
    if (!action || !this.itemFromEvent(event)) return;
    event.preventDefault();
    this.move(action);
  };
}
