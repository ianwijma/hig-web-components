/**
 * Roving focus controller: one item of a group is in the Tab order, the arrow keys move between items (G12b).
 *
 * Roving tabindex: the active item has `tabindex="0"`, every other item `-1`, and real DOM focus moves to
 * the item. Items may live in the shadow root of the host or be slotted light DOM children. The controller
 * fires no events of its own (D: P6).
 *
 * Items that cannot take focus are skipped: disabled ones, ones with `hidden` or `inert`, and ones that are not
 * rendered (`checkVisibility()`). The group stays in step with its items through `slotchange` and one
 * MutationObserver (child list, `aria-disabled`, `disabled`, `hidden`, `inert`). A change of `style` or a class
 * that hides an item is not observed: call `sync()` after it. Moves still work then, because they check every
 * item at the time of the key. When the focused item is removed or becomes unusable, focus goes to the nearest
 * usable item. Roving tabindex only. A list whose focus stays on a text input (an editable combo box) uses
 * `SuggestionListController` (`suggestion-list.ts`), which sets `aria-activedescendant` instead.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveDirection } from '../locale/resolve';
import { isComposing, navigationAction, type GlassNavigationAction, type GlassOrientation } from './key-map';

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
  /** When true, PageUp and PageDown move by a page of items. False by default, so a small group leaves them to the page. */
  pageKeys?: boolean;
}

/** The default disabled check of an item. */
export function isItemDisabled(item: HTMLElement): boolean {
  return item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true';
}

/** How many items a page key moves when the visible area cannot be measured. */
export const PAGE_FALLBACK = 10;

const OBSERVED = ['aria-disabled', 'disabled', 'hidden', 'inert'];

/**
 * Roving tabindex for a group of items.
 * Create it in the component constructor: `readonly roving = new RovingFocusController(this, { items })`.
 */
export class RovingFocusController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: RovingFocusControllerOptions;
  #active: HTMLElement | null = null;
  /** Index of the active item the last time it was known, so a move can continue from there when it is gone. */
  #lastIndex = -1;
  /** The item that holds DOM focus, so focus can be handed on when the item goes away. */
  #focused: HTMLElement | null = null;
  #root: ShadowRoot | null = null;
  #observer: MutationObserver | null = null;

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

  /** True when the item cannot take focus: it is disabled, `hidden`, `inert` or not rendered. */
  isDisabled(item: HTMLElement): boolean {
    return (this.#options.isDisabled ?? isItemDisabled)(item) || !this.#canFocus(item);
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
    host.addEventListener('focusout', this.#onFocusOut);
    host.addEventListener('pointerdown', this.#onPointerDown);
    this.#observer ??= new MutationObserver(() => this.sync());
    this.#observer.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: OBSERVED });
    this.sync();
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    const host = this.#host;
    host.removeEventListener('keydown', this.#onKeyDown);
    host.removeEventListener('focusin', this.#onFocusIn);
    host.removeEventListener('focusout', this.#onFocusOut);
    host.removeEventListener('pointerdown', this.#onPointerDown);
    this.#root?.removeEventListener('slotchange', this.#onSlotChange);
    this.#root = null;
    this.#observer?.disconnect();
    this.#focused = null;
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

  /**
   * Applies the roving tabindex. When the active item is gone or cannot take focus, the nearest usable item
   * becomes active, and it gets DOM focus when the old item had it.
   * Call it after the items changed.
   */
  sync(): void {
    const items = this.#options.items();
    let next = this.#active;
    if (!next || !items.includes(next) || this.isDisabled(next)) next = this.#nearest(items);
    const lost = this.#focused && (!items.includes(this.#focused) || this.isDisabled(this.#focused)) ? this.#focused : null;
    this.#apply(next, items);
    if (lost) {
      this.#focused = null;
      const root = this.#host.getRootNode() as Document | ShadowRoot;
      const now = root.activeElement;
      if (next && (!now || now === document.body || lost.matches(':focus'))) next.focus();
    }
    this.#options.onSync?.();
  }

  /** Makes an item the active one. With `focus: true` it also gets DOM focus. */
  setActive(item: HTMLElement | null, { focus = false }: { focus?: boolean } = {}): void {
    if (item && this.isDisabled(item)) return;
    this.#apply(item, this.#options.items());
    if (focus) item?.focus();
  }

  /**
   * Moves to the first, last, previous or next enabled item, or a page up or down, focuses it and returns it.
   * When the active item is gone or unusable the move continues from where it was in the list.
   */
  move(action: GlassNavigationAction): HTMLElement | null {
    const enabled = this.enabledItems;
    if (enabled.length === 0) return null;
    const last = enabled.length - 1;
    const backwards = action === 'previous' || action === 'pageUp';
    let index = this.#active ? enabled.indexOf(this.#active) : -1;
    if (index < 0 && this.#lastIndex >= 0) {
      // Where the lost item stood: the number of usable items before it is the gap it left.
      const items = this.#options.items();
      const gap = enabled.filter((item) => items.indexOf(item) < this.#lastIndex).length;
      index = backwards ? gap : gap - 1;
    }
    let target: number;
    if (action === 'first') target = 0;
    else if (action === 'last') target = last;
    else if (action === 'pageDown') target = index < 0 ? Math.min(this.#pageSize(enabled) - 1, last) : Math.min(index + this.#pageSize(enabled), last);
    else if (action === 'pageUp') target = index < 0 ? last : Math.max(index - this.#pageSize(enabled), 0);
    else if (action === 'next') target = index < 0 ? 0 : index + 1 >= enabled.length ? (this.wrap ? 0 : Math.min(index, last)) : index + 1;
    else target = index < 0 ? last : index === 0 ? (this.wrap ? last : 0) : Math.min(index - 1, last);
    const item = enabled[target]!;
    this.setActive(item, { focus: true });
    return item;
  }

  /** The first usable item at or after the last known position, else the last usable item before it. */
  #nearest(items: HTMLElement[]): HTMLElement | null {
    const enabled = items.filter((item) => !this.isDisabled(item));
    return enabled.find((item) => items.indexOf(item) >= this.#lastIndex) ?? enabled[enabled.length - 1] ?? null;
  }

  /** The number of items that fit in the visible scroll area, at least 1. Without a scroll area: {@link PAGE_FALLBACK}. */
  #pageSize(enabled: HTMLElement[]): number {
    const horizontal = this.orientation === 'horizontal';
    let node: Node | null = this.#active ?? this.#host;
    while (node) {
      if (node instanceof HTMLElement && node !== this.#active) {
        const overflow = getComputedStyle(node)[horizontal ? 'overflowX' : 'overflowY'];
        const scrolls = horizontal ? node.scrollWidth > node.clientWidth : node.scrollHeight > node.clientHeight;
        if (scrolls && overflow !== 'visible' && overflow !== 'hidden') {
          const box = node.getBoundingClientRect();
          const fits = enabled.filter((item) => {
            const rect = item.getBoundingClientRect();
            return horizontal ? rect.left >= box.left - 1 && rect.right <= box.right + 1 : rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
          });
          return Math.max(1, fits.length);
        }
      }
      // The rendered tree: a slotted node continues in its slot, a shadow root continues in its host.
      node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null;
    }
    return PAGE_FALLBACK;
  }

  /** True when the item can take focus as far as `hidden`, `inert` and rendering go. */
  #canFocus(item: HTMLElement): boolean {
    // Only the item and what is inside the host: an `inert` wrapper above the host is not watched and never resyncs.
    for (let node: Node | null = item; node; node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null) {
      if (node instanceof HTMLElement && node.inert) return false;
      if (node === this.#host) break;
    }
    if (item.hidden) return false;
    // Slotted items are not rendered until the host has rendered once, so the first sync cannot tell.
    if (!(this.#host as { hasUpdated?: boolean }).hasUpdated) return true;
    // Not rendered counts only when the group itself is rendered, so a listbox in a closed popover keeps its Tab stop.
    return typeof item.checkVisibility !== 'function' || item.checkVisibility() || !this.#host.checkVisibility();
  }

  #apply(next: HTMLElement | null, items: HTMLElement[]): void {
    for (const item of items) item.tabIndex = item === next ? 0 : -1;
    // An item that holds the active one (a tree item) gets no tabindex: Tab skips all that is inside a shadow host with a negative one.
    // Up from the active item, so a long flat list pays nothing for it.
    for (let node = next?.parentElement; node && node !== this.#host; node = node.parentElement) {
      if (items.includes(node)) node.removeAttribute('tabindex');
    }
    if (next) this.#lastIndex = items.indexOf(next);
    if (next === this.#active) return;
    this.#active = next;
    this.#options.onActiveChange?.(next);
  }

  readonly #onSlotChange = (): void => {
    this.sync();
  };

  readonly #onFocusIn = (event: FocusEvent): void => {
    const item = this.itemFromEvent(event);
    if (!item) return;
    this.#focused = item;
    if (!this.isDisabled(item)) this.setActive(item);
  };

  readonly #onFocusOut = (event: FocusEvent): void => {
    const item = this.#focused;
    if (!item) return;
    // Focus moved to another element: the item no longer holds it. A removed item sends no related target, so wait and look.
    if (event.relatedTarget) this.#focused = null;
    else queueMicrotask(() => (this.#focused === item && item.isConnected && !this.isDisabled(item) ? (this.#focused = null) : undefined));
  };

  /** A disabled item must not take pointer focus: the focus and the active item stay where they were. */
  readonly #onPointerDown = (event: PointerEvent): void => {
    const item = this.itemFromEvent(event);
    if (item && this.isDisabled(item)) event.preventDefault();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isComposing(event)) return;
    const action = navigationAction(event, this.orientation, resolveDirection(this.#host));
    if (!action || !this.itemFromEvent(event)) return;
    if ((action === 'pageUp' || action === 'pageDown') && !this.#options.pageKeys) return;
    event.preventDefault();
    this.move(action);
  };
}
