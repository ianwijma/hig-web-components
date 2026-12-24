/**
 * Menu trigger (S46-o, S46-p, S19): the code that binds a menu to the element that opens it. It was private to
 * `glass-quick-actions` and is shared now, so the context menu and the edit menu open the same way.
 *
 * What it does:
 * - Finds the bound element by the id from `htmlFor` in the root of the host (`getRootNode()`), and again when elements are
 *   added or an `id` changes in that root (a `MutationObserver`, only while connected). A trigger that is rendered later, or
 *   replaced under the same id, is bound, and the old one loses its listeners (S46-o).
 * - Protection (opt-in, default on): while bound the element gets inline `-webkit-touch-callout: none` and `user-select: none`
 *   (the iOS long press callout and text selection). The earlier inline values come back on unbind.
 * - Open paths, each opt-in (a boolean, or a function read at each event, so a setting can change live):
 *   - `contextMenu`: the `contextmenu` event (right click, Control-click, the long press of Android and desktop touch). Skipped
 *     when already `defaultPrevented`; `preventDefault()` only when the host is open after the callback, so the browser menu stays
 *     otherwise. The `contextmenu` that follows our own long press is cancelled and opens nothing again. The same for the keys.
 *   - `longPress`: a held primary pointer (`attachLongPress`, with the resolved `longPressDuration` and `longPressMovement`).
 *   - `keyboard`: the ContextMenu key and Shift+F10 on the trigger, not inside an editable field (the WAI-ARIA convention).
 * - Pointer capture through the release (S46-p): a press that opens an `auto` popover ends with a `pointerup` outside it,
 *   which the browser takes for a click outside and light dismisses the menu with. The helper captures the pointer on the host
 *   when the host is open after the callback, so the release lands on the host. `capturePointer: false` turns it off.
 * - Delegation (`targets`): a CSS selector. The element that was hit (`closest(targets)`, inside the bound element) becomes the
 *   trigger, so one menu serves many rows. An event that hits no match opens nothing and the browser menu stays.
 *
 * It opens nothing itself: the callback gets `{ trigger, reason, x, y }` and calls `showPopover({ source: trigger })` or
 * whatever the host needs. The `x` and `y` are viewport (client) coordinates: the pointer, or the centre of the trigger for the
 * keyboard. It has no events of its own and runs nothing at load (D: Q24).
 *
 * @example
 * // const trigger = new MenuTrigger(this, {
 * //   htmlFor: () => this.htmlFor,
 * //   canOpen: () => this.hasItems(),
 * //   onOpen: ({ trigger }) => this.showPopover({ source: trigger }),
 * // });
 * // connectedCallback: trigger.connect();  disconnectedCallback: trigger.disconnect();  `for` changed: trigger.bind();
 */
import { resolveSetting } from '../config/resolve';
import { attachLongPress } from './long-press';

/** How the menu was asked for. */
export type MenuTriggerReason = 'pointer' | 'long-press' | 'keyboard';

/** What the `onOpen` callback receives. */
export interface MenuTriggerOpen {
  /** The element the menu belongs to: the bound element, or with `targets` the matching descendant that was hit. */
  readonly trigger: HTMLElement;
  readonly reason: MenuTriggerReason;
  /** Viewport (client) x of the press, or of the centre of the trigger for the keyboard. */
  readonly x: number;
  /** Viewport (client) y of the press, or of the centre of the trigger for the keyboard. */
  readonly y: number;
}

/** A flag that is a fixed value, or a function read each time it matters. */
type Flag = boolean | (() => boolean);

/** Options of {@link MenuTrigger}. */
export interface MenuTriggerOptions {
  /** The id of the bound element (the `for` attribute), looked up in the root of the host. Read at each bind. */
  htmlFor: () => string;
  /** Called when a menu is asked for and `canOpen` allowed it. The host opens itself. */
  onOpen: (open: MenuTriggerOpen) => void;
  /**
   * Whether the menu can open now. A false answer opens nothing and leaves the event alone (the browser menu stays). `event` is
   * the `contextmenu`, `keydown` or `pointerdown` event and `path` its composed path, so a host can refuse an editable target.
   * Read the path from `path`: a long press asks after the `pointerdown` is over, when `composedPath()` of it is empty.
   */
  canOpen?: (trigger: HTMLElement, reason: MenuTriggerReason, event: Event, path: readonly EventTarget[]) => boolean;
  /** CSS selector of descendants of the bound element that are the trigger (delegation). Unset: the bound element is the trigger. */
  targets?: string | (() => string | undefined);
  /** The `contextmenu` event opens the menu. Default true. */
  contextMenu?: Flag;
  /** A long press opens the menu (the timing is the `longPressDuration` and `longPressMovement` settings of the host). Default true. */
  longPress?: Flag;
  /** The ContextMenu key and Shift+F10 open the menu. Default true. */
  keyboard?: Flag;
  /** Touch callout and text selection are switched off on the bound element while bound. Default true. Call {@link MenuTrigger.refresh} after a function answer changes. */
  protect?: Flag;
  /** Capture the pointer on the host when a press opened it (S46-p). Default true. */
  capturePointer?: boolean;
}

/** The inline properties that stop the iOS long press callout and text selection on the trigger (restored on unbind). */
const PROTECTION = [
  ['-webkit-touch-callout', 'none'],
  ['user-select', 'none'],
  ['-webkit-user-select', 'none'],
] as const;

/** A key from these is the field's own, the browser menu key included. */
const EDITABLE = 'input, textarea, select, [contenteditable]';

const read = (flag: Flag | undefined): boolean => (typeof flag === 'function' ? flag() : (flag ?? true));

/**
 * The element an event hit, as seen from the tree of the bound element: a hit inside a shadow root of a descendant is
 * retargeted to that descendant, so `closest()` and `contains()` work on it.
 */
function eventElement(event: Event): Element | null {
  return event.target instanceof Element ? event.target : null;
}

/**
 * The trigger that owns a press for its long press: with nested bound elements the innermost one, whose listener runs first.
 */
let claims: WeakMap<Event, MenuTrigger> | undefined;

/** What a press hit, read while its `pointerdown` was being dispatched. */
interface Press {
  readonly event: Event;
  readonly hit: Element | null;
  readonly path: readonly EventTarget[];
}

/**
 * Binds a menu host to its trigger element and tells it when to open. See the file comment. The host is the menu: it supplies the
 * root to search, the settings to resolve and the element that captures the pointer.
 */
export class MenuTrigger {
  readonly #host: HTMLElement;
  readonly #options: MenuTriggerOptions;
  #bound: HTMLElement | null = null;
  #detachLongPress: (() => void) | undefined;
  /** The inline values of the bound element before it was protected, restored on unbind. */
  #saved: [string, string, string][] = [];
  #protected = false;
  /** Our long press opened the menu and no new press came since. */
  #longPressed = false;
  /** The last press on the bound element, for the long press. */
  #press: Press | null = null;
  /** Watches the root for a trigger that is added or replaced later. Only while connected. */
  readonly #rootObserver = new MutationObserver(() => this.bind());

  constructor(host: HTMLElement, options: MenuTriggerOptions) {
    this.#host = host;
    this.#options = options;
  }

  /** The bound element (the one `for` names), or `null` while `for` names none. With `targets` it is the delegation root. */
  get element(): HTMLElement | null {
    return this.#bound;
  }

  /** Binds now and watches the root of the host for a trigger that comes later. Call it when the host connects. */
  connect(): void {
    this.#host.addEventListener('pointerdown', this.#onPointerDown);
    this.bind();
    this.#rootObserver.observe(this.#host.getRootNode(), { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
  }

  /** Unbinds and stops watching. Call it when the host disconnects. */
  disconnect(): void {
    this.#host.removeEventListener('pointerdown', this.#onPointerDown);
    this.#rootObserver.disconnect();
    this.#unbind();
  }

  /** Looks the element up and listens on it. An element that did not change keeps its listeners. Call it when `for` changes. */
  bind(): void {
    const root = this.#host.getRootNode() as Document | ShadowRoot;
    const id = this.#options.htmlFor();
    const found = id && 'getElementById' in root ? root.getElementById(id) : null;
    if (found === this.#bound) return;
    this.#unbind();
    if (!found) return;
    this.#bound = found;
    this.refresh();
    this.#detachLongPress = attachLongPress(found, {
      delay: () => resolveSetting(this.#host, 'longPressDuration'),
      tolerance: () => resolveSetting(this.#host, 'longPressMovement'),
      disabled: () => !read(this.#options.longPress),
      onLongPress: (event) => this.#onLongPress(found, event),
    });
    found.addEventListener('pointerdown', this.#onPointerDown);
    found.addEventListener('contextmenu', this.#onContextMenu);
    found.addEventListener('keydown', this.#onKeyDown);
  }

  /** Applies or takes off the protection after the `protect` answer changed. */
  refresh(): void {
    const bound = this.#bound;
    if (!bound) return;
    const wanted = read(this.#options.protect);
    if (wanted === this.#protected) return;
    this.#protected = wanted;
    if (wanted) {
      this.#saved = PROTECTION.map(([name]) => [name, bound.style.getPropertyValue(name), bound.style.getPropertyPriority(name)]);
      for (const [name, value] of PROTECTION) bound.style.setProperty(name, value);
    } else {
      this.#restore(bound);
    }
  }

  #restore(bound: HTMLElement): void {
    for (const [name, value, priority] of this.#saved) {
      if (value) bound.style.setProperty(name, value, priority);
      else bound.style.removeProperty(name);
    }
    this.#saved = [];
  }

  #unbind(): void {
    const bound = this.#bound;
    this.#detachLongPress?.();
    this.#detachLongPress = undefined;
    bound?.removeEventListener('pointerdown', this.#onPointerDown);
    bound?.removeEventListener('contextmenu', this.#onContextMenu);
    bound?.removeEventListener('keydown', this.#onKeyDown);
    this.#press = null;
    if (bound && this.#protected) this.#restore(bound);
    this.#protected = false;
    this.#bound = null;
  }

  /** The trigger for an event that hit `from`: the bound element, or with `targets` the matching element inside it. */
  #resolve(from: Element | null): HTMLElement | null {
    const bound = this.#bound;
    if (!bound) return null;
    const targets = typeof this.#options.targets === 'function' ? this.#options.targets() : this.#options.targets;
    if (!targets) return bound;
    const hit = from?.closest<HTMLElement>(targets) ?? null;
    return hit && bound.contains(hit) ? hit : null;
  }

  /** Asks `canOpen`. */
  #allowed(trigger: HTMLElement, reason: MenuTriggerReason, event: Event, path: readonly EventTarget[]): boolean {
    return this.#options.canOpen?.(trigger, reason, event, path) ?? true;
  }

  /**
   * A press that opened the menu ends with a `pointerup` outside the menu, which the browser takes for a click outside and
   * light dismisses the menu with (the press began before the menu was open). The host captures the pointer, so the release
   * lands on the host itself and is not outside (S46-p). The click that follows has no common target with the trigger.
   */
  #keepOpenThroughRelease(pointerId: number): void {
    if (this.#options.capturePointer === false || !this.#host.matches(':popover-open')) return;
    try {
      this.#host.setPointerCapture(pointerId);
    } catch {
      // The pointer is already gone (a finger lifted): there is no release to come.
    }
  }

  #onLongPress(bound: HTMLElement, event: PointerEvent): void {
    // The element may have left the page while the finger was down, or the binding changed.
    if (!bound.isConnected || bound !== this.#bound || !read(this.#options.longPress)) return;
    const press = this.#press;
    // Not ours: a bound element inside this one holds the claim. A released claim is free for the outer one.
    if (press?.event !== event || (claims?.get(event) ?? this) !== this) return;
    const trigger = this.#resolve(press.hit);
    // Open already: the browser's `contextmenu` of this same press came first and opened it.
    if (this.#host.matches(':popover-open')) return;
    if (trigger && this.#allowed(trigger, 'long-press', event, press.path)) {
      this.#options.onOpen({ trigger, reason: 'long-press', x: event.clientX, y: event.clientY });
      this.#longPressed = this.#host.matches(':popover-open');
      this.#keepOpenThroughRelease(event.pointerId);
    }
    // Stayed closed (no enabled item): the press goes to a bound element around this one, as a right click does.
    if (!this.#host.matches(':popover-open')) claims?.delete(event);
  }

  readonly #onContextMenu = (event: Event): void => this.contextMenu(event, eventElement(event));

  /**
   * A `contextmenu` event that hit `from`. The bound element's own listener calls it; a host calls it for an event that reached
   * the host instead (its backdrop) but belongs to an element under it. The browser menu is cancelled only when the menu opened.
   */
  contextMenu(event: Event, from: Element | null): void {
    if (event.defaultPrevented || !read(this.#options.contextMenu)) return;
    // The browser's own `contextmenu` for the press our long press already answered.
    if (this.#longPressed && this.#host.matches(':popover-open')) {
      event.preventDefault();
      return;
    }
    const trigger = this.#resolve(from);
    if (!trigger) return;
    if (!this.#allowed(trigger, 'pointer', event, event.composedPath())) return;
    const mouse = event as MouseEvent;
    this.#options.onOpen({ trigger, reason: 'pointer', x: mouse.clientX, y: mouse.clientY });
    if (!this.#host.matches(':popover-open')) return;
    event.preventDefault();
    // A right click opens on the press: its release must not dismiss the menu either. A key has no pointer.
    if (event instanceof PointerEvent) this.#keepOpenThroughRelease(event.pointerId);
  }

  /** A new press: a `contextmenu` after it is no longer the follow-up of a long press. */
  readonly #onPointerDown = (event: Event): void => {
    this.#longPressed = false;
    // The listener on the host is only for the line above.
    if (event.currentTarget !== this.#bound || !read(this.#options.longPress)) return;
    const press: Press = { event, hit: eventElement(event), path: event.composedPath() };
    this.#press = press;
    const trigger = this.#resolve(press.hit);
    claims ??= new WeakMap();
    if (trigger && !claims.has(event) && this.#allowed(trigger, 'long-press', event, press.path)) claims.set(event, this);
  };

  readonly #onKeyDown = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.defaultPrevented || key.isComposing || !read(this.#options.keyboard)) return;
    const contextKey = key.key === 'ContextMenu';
    const shiftF10 = key.key === 'F10' && key.shiftKey && !key.ctrlKey && !key.altKey && !key.metaKey;
    if (!contextKey && !shiftF10) return;
    const target = eventElement(key);
    const trigger = this.#resolve(target);
    if (!trigger) return;
    // The trigger itself, or an element inside it that is not a field: a key from a field is that field's.
    if (target !== trigger && !(target instanceof Element && trigger.contains(target) && !target.matches(EDITABLE))) return;
    if (!this.#allowed(trigger, 'keyboard', key, key.composedPath())) return;
    const rect = trigger.getBoundingClientRect();
    this.#options.onOpen({ trigger, reason: 'keyboard', x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    if (this.#host.matches(':popover-open')) key.preventDefault();
  };
}
