/**
 * Popover layer on the native `popover` attribute with CSS anchor positioning (G15a, D: P6, G17-1).
 *
 * The platform does the work: the top layer, light dismiss and Esc (`popover="auto"`), focus (the invoker keeps
 * focus, Tab goes into the popover, hiding returns focus to the invoker, `autofocus` inside is honoured) and the
 * invoker (`<button commandfor="id" command="toggle-popover">`). This file adds three things: it always sets
 * `position-anchor`, it tells the style which placement and presentation applies, and it reports the presentation
 * (`popover`, or `sheet` in compact width). It listens to native events only (`beforetoggle`, `toggle`, `command`)
 * and dispatches nothing.
 *
 * Point anchor (S19): `show({ at: { x, y } })` or `show({ at: rect, source })` opens at a viewport point or a rectangle (a
 * pointer press, a text selection) instead of an element: fixed `left` and `top` with `position-area: none`, flipped on each
 * axis that overflows the window, kept `--glass-space-menu-window-margin` inside it, inline-start of the point in right-to-left
 * text, no arrow, scale origin at the point. See {@link PopoverShowOptions}.
 *
 * Known limit: anchor names are tree-scoped. The anchor and the popover must be in the same tree scope (both in
 * the document, or both in the same shadow root). An anchor in another scope is not found by `position-anchor`,
 * and the popover is centred as if it had no anchor.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { css } from 'lit';
import { resolveSetting } from '../config/resolve';
import { SIZE_CLASS_BREAKPOINT_HORIZONTAL, SIZE_CLASS_PROPERTY_HORIZONTAL } from '../layout/size-class';

/**
 * The `popover` mode. `auto` has light dismiss and Esc, `manual` has neither. `hint` (a tooltip) has light dismiss and
 * Esc and does not close an open `auto` popover; where the browser has no `hint` the host gets `manual` instead.
 */
export type GlassPopoverMode = 'auto' | 'manual' | 'hint';

/**
 * Side of the anchor where the popover opens. `start` and `end` are inline sides, so they follow the writing
 * direction (RTL flips them). The browser flips a placement that does not fit.
 */
export type GlassPopoverPlacement = 'top' | 'bottom' | 'start' | 'end';

/** How the layer is shown: a `popover` next to its anchor, or a `sheet` at the bottom in compact width. */
export type GlassPopoverPresentation = 'popover' | 'sheet';

/** A point in the viewport (client coordinates, like `PointerEvent.clientX` and `clientY`). */
export interface PopoverPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Where a popover opens when it has no element anchor (S19): a viewport {@link PopoverPoint} (a pointer press) or a `DOMRect`
 * (the rectangle of a text selection, a caret). Coordinates are viewport (client) coordinates.
 */
export type PopoverPointAnchor = PopoverPoint | DOMRectReadOnly;

/** Options of `show()` and `toggle()` of {@link PopoverController} for an open that has no element anchor. */
export interface PopoverShowOptions {
  /**
   * Opens at a viewport point or rectangle (see {@link PopoverPointAnchor}). Wins over every element anchor. Only the popover
   * presentation uses it: a sheet ignores it. Without a `source` the popover has no invoker (focus returns to the element that
   * had it).
   *
   * Placement: the popover opens below the point (or the rectangle) with its inline-start edge on it, so it extends to the
   * right in left-to-right text and to the left in right-to-left text. The placement `top` opens above instead. A side that does
   * not fit in the window flips to the other side of the point on that axis (each axis on its own), and the box is then kept
   * `--glass-space-menu-window-margin` (8 px, PROVISIONAL) inside the window. There is no arrow. The open motion grows from the
   * point (`transform-origin`).
   */
  at?: PopoverPointAnchor;
  /** The element that opened it (the invoker): the native `source` of the open call, so focus returns to it and a parent popover stays open. */
  source?: HTMLElement;
}

/** Options of {@link PopoverController}. */
export interface PopoverControllerOptions {
  /** Popover mode, set on the host when it connects and has no `popover` attribute of its own. Default `auto`. `hint` becomes `manual` where the browser does not support it. */
  mode?: GlassPopoverMode;
  /** Write the mode even when the host has a `popover` attribute of its own (server markup that wrote a plain `popover`). Default false. */
  forceMode?: boolean;
  /**
   * Side of the anchor. Default `bottom`. Written to `data-glass-placement` on the host when it connects and on every
   * `beforetoggle`, so a function sees a value that was set in the same task as `showPopover()`.
   */
  placement?: GlassPopoverPlacement | (() => GlassPopoverPlacement);
  /** False: the presentation is always `popover`, never a sheet (a tooltip or a tip). Default true. */
  sheet?: boolean;
  /** Explicit anchor. Wins over the anchor given to `show()` or `setAnchor()` and over the invoker. */
  anchor?: () => Element | null;
}

/** The native `command` event. The TypeScript DOM lib does not have it yet. */
interface CommandEventLike extends Event {
  readonly command: string;
  readonly source: Element | null;
}

/** The native `toggle` and `beforetoggle` events. `source` is newer than the DOM lib. */
interface ToggleEventLike extends Event {
  readonly newState: string;
  readonly source?: Element | null;
}

/** `showPopover()` and `togglePopover()` with the `source` option. The TypeScript DOM lib does not have it yet. */
interface OpenCalls {
  showPopover(options?: { source?: HTMLElement }): void;
  togglePopover(options?: { source?: HTMLElement }): boolean;
}

/** Attribute that carries the placement to the style. */
const PLACEMENT_ATTRIBUTE = 'data-glass-placement';

/** Attribute that is set while the popover has an anchor, so the style positions it against it. */
const ANCHORED_ATTRIBUTE = 'data-glass-anchored';

/** Attribute that carries the presentation (`popover` or `sheet`) to the style. It is set on each open. */
const PRESENTATION_ATTRIBUTE = 'data-glass-presentation';

/** Attribute that carries the resolved `motion` setting (`auto`, `full`, `reduced` or `none`) to the style. It is set on each open. */
const MOTION_ATTRIBUTE = 'data-glass-motion';

/** Attribute that is set on a second toggle before the next frame, so that toggle has no transition (Chromium crash). */
const INSTANT_ATTRIBUTE = 'data-glass-instant';

/** Attribute that is set while the popover is open at a point or a rectangle (no element anchor, no arrow). */
const POINT_ATTRIBUTE = 'data-glass-point';

/** The window margin of a point popover when the token cannot be read, in px (PROVISIONAL). */
const FALLBACK_WINDOW_MARGIN = 8;

/** A rectangle in viewport coordinates, the same for a point and a `DOMRect`. */
interface ViewportRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Counter of the anchor names. A module-level `let` runs nothing at load. */
let anchorCount = 0;

/**
 * Popover behaviour for a custom element. Create it in the component constructor:
 * `readonly layer = new PopoverController(this, { placement: 'bottom' })` (not `popover`: that is the native IDL
 * attribute of every element), and add {@link popoverStyles}
 * to the component styles.
 *
 * On open it finds the anchor (the `anchor` option, then the element given to `show()` or `setAnchor()`, then the
 * invoker of the native `command` event), gives it a unique `anchor-name` and sets `position-anchor` on the host.
 * On close the name is taken off the anchor again. Without an anchor the popover is centred.
 */
export class PopoverController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: PopoverControllerOptions;
  readonly #name = `--glass-popover-anchor-${++anchorCount}`;
  /** Anchor from `setAnchor()`. Stays until it is set to something else. */
  #set: Element | null = null;
  /** Anchor from `show(anchor)` or `toggle(anchor)`. Used once. */
  #once: Element | null = null;
  /** Button of the last `command` event. Used once. */
  #invoker: Element | null = null;
  /** `options.source` of the `showPopover()` or `togglePopover()` call that is running, for a browser without `ToggleEvent.source`. */
  #callSource: Element | null = null;
  /** Point or rectangle of the open call that is running (`show({ at })`). Used once, by `beforetoggle`. */
  #point: ViewportRect | null = null;
  /** The rectangle to place the popover at, set by `beforetoggle` of a point open and taken by the call after it ran. */
  #placing: ViewportRect | null = null;
  /** Our wrappers of `showPopover` and `togglePopover` on the host, to take off only those. */
  readonly #wrappers = new Map<string, { wrapper: unknown; own: unknown }>();
  /** Keeps a forced mode when something else writes the `popover` attribute (a framework patching its prop on hydration). */
  #modeObserver: MutationObserver | undefined;
  /** The `command` event that set `#invoker`. Its `defaultPrevented` tells at open time whether it was cancelled. */
  #command: Event | null = null;
  /** Anchor that carries the name now. */
  #active: Element | null = null;
  /** The invoker of the open point or rectangle popover: it has no element anchor, but it has a source. */
  #pointSource: Element | null = null;
  /** `requestAnimationFrame` id while a toggle in this frame is not rendered yet, else 0. */
  #frame = 0;
  /** `requestAnimationFrame` id until the first frame after connecting is rendered, else 0. */
  #settle = 0;

  constructor(host: ReactiveControllerHost & HTMLElement, options: PopoverControllerOptions = {}) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** Lit lifecycle: sets the `popover` attribute and the placement, and starts listening on the host. */
  hostConnected(): void {
    const host = this.#host;
    // No transition until a frame with the popover attribute and the styles is rendered. A host that was drawn before
    // (connected before its upgrade, or before it had `popover`) would otherwise play the closing motion of a popover
    // that never opened: its content fades and shrinks out of view on load (display allow-discrete keeps it drawn).
    host.setAttribute(INSTANT_ATTRIBUTE, '');
    if (this.#settle !== 0) cancelAnimationFrame(this.#settle);
    // Two frames: the attribute must still be there when the first frame is styled (after its animation frame callbacks).
    this.#settle = requestAnimationFrame(() => {
      this.#settle = requestAnimationFrame(() => {
        this.#settle = 0;
        if (this.#frame === 0) host.removeAttribute(INSTANT_ATTRIBUTE);
      });
    });
    if (this.#options.forceMode || !host.hasAttribute('popover')) host.setAttribute('popover', resolveMode(this.#options.mode ?? 'auto'));
    this.updatePlacement();
    host.addEventListener('command', this.#onCommand);
    host.addEventListener('beforetoggle', this.#onBeforeToggle);
    host.addEventListener('toggle', this.#onToggle);
    this.#captureSource('showPopover');
    this.#captureSource('togglePopover');
    this.#keepMode();
  }

  /**
   * With `forceMode` the mode is the element's own: where the browser has no `hint`, `manual`. A framework that
   * hydrated server markup (`popover="hint"`) writes its prop back after the upgrade, which would undo it (and
   * `opened()` of the hover intent would not find `manual`): write the resolved mode again when the attribute changes.
   */
  #keepMode(): void {
    this.#modeObserver?.disconnect();
    this.#modeObserver = undefined;
    if (!this.#options.forceMode || typeof MutationObserver === 'undefined') return;
    const mode = resolveMode(this.#options.mode ?? 'auto');
    // Only the fallback needs it: where `hint` works, an app (a story that wants several tooltips open at once) may write another mode.
    if (mode === (this.#options.mode ?? 'auto')) return;
    const host = this.#host;
    this.#modeObserver = new MutationObserver(() => {
      if (host.getAttribute('popover') !== mode) host.setAttribute('popover', mode);
    });
    this.#modeObserver.observe(host, { attributes: true, attributeFilter: ['popover'] });
  }

  /**
   * Wraps `showPopover()` or `togglePopover()` of the host (an own property, taken off again on disconnect) to note
   * `options.source` while the call runs. `ToggleEvent.source` is missing in Chrome 135 to 139 and Safari 26.2 to
   * 26.4 (browser floor, D: Q21), so a script call `popover.showPopover({ source: control })` would find no anchor
   * from the event there. The event wins when it has a `source`.
   */
  #captureSource(name: 'showPopover' | 'togglePopover'): void {
    const host = this.#host as unknown as Record<string, (options?: { source?: HTMLElement }) => unknown>;
    // Looked up through the prototype chain at connect time, so a subclass override (the tooltip) is what is wrapped.
    const original = host[name]!;
    const wrapper = (options?: { source?: HTMLElement }) => {
      const outer = this.#callSource;
      this.#callSource = options?.source ?? null;
      try {
        return original.call(host, options);
      } finally {
        this.#callSource = outer;
      }
    };
    // An own `showPopover` the app set before we connected is what we wrapped: put it back on release.
    this.#wrappers.set(name, { wrapper, own: Object.prototype.hasOwnProperty.call(host, name) ? original : undefined });
    host[name] = wrapper;
  }

  /** Takes the wrapper off again, unless the app put an own `showPopover` or `togglePopover` (an override, a spy) on the host since. */
  #releaseSource(name: 'showPopover' | 'togglePopover'): void {
    const host = this.#host as unknown as Record<string, unknown>;
    const ours = this.#wrappers.get(name);
    if (ours && host[name] === ours.wrapper) {
      if (ours.own) host[name] = ours.own;
      else delete host[name];
    }
    this.#wrappers.delete(name);
  }

  /** Lit lifecycle: removes the listeners and takes the anchor name off the anchor. */
  hostDisconnected(): void {
    const host = this.#host;
    host.removeEventListener('command', this.#onCommand);
    host.removeEventListener('beforetoggle', this.#onBeforeToggle);
    host.removeEventListener('toggle', this.#onToggle);
    this.#releaseSource('showPopover');
    this.#releaseSource('togglePopover');
    this.#modeObserver?.disconnect();
    this.#modeObserver = undefined;
    this.#callSource = null;
    this.#point = null;
    this.#placing = null;
    this.#release();
    this.#once = null;
    this.#invoker = null;
    this.#pointSource = null;
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    if (this.#settle !== 0) cancelAnimationFrame(this.#settle);
    this.#settle = 0;
    host.removeAttribute(INSTANT_ATTRIBUTE);
  }

  /** Writes the placement option to `data-glass-placement` on the host. The base calls it when `placement` changes. */
  updatePlacement(): void {
    const placement = this.#options.placement;
    this.#host.setAttribute(PLACEMENT_ATTRIBUTE, (typeof placement === 'function' ? placement() : placement) ?? 'bottom');
  }

  /** Whether the popover is open (`:popover-open`). */
  get open(): boolean {
    return this.#host.matches(':popover-open');
  }

  /** The anchor that is used now (while open) or would be used on the next open. `null` when there is none. */
  get anchor(): Element | null {
    return this.#active ?? this.#resolve();
  }

  /** The `source` of the point or rectangle open that is open or under way, else `null`. It is no anchor: nothing is placed by it. */
  get pointSource(): Element | null {
    return this.#pointSource;
  }

  /**
   * `sheet` or `popover` (D: G17-1). The `sheetBy` setting (D: G15a-a; component, area, global, default `window`)
   * decides which width counts: `window` is a sheet when the window is narrower than
   * `SIZE_CLASS_BREAKPOINT_HORIZONTAL`, `container` is a sheet when the horizontal size class of the host is
   * `compact`. Read from the window and the computed style, so it is right while the popover is closed too.
   */
  get presentation(): GlassPopoverPresentation {
    if (this.#options.sheet === false) return 'popover';
    if (resolveSetting(this.#host, 'sheetBy') === 'window') {
      return window.innerWidth < SIZE_CLASS_BREAKPOINT_HORIZONTAL ? 'sheet' : 'popover';
    }
    // A host that has no size class property (it does not carry `sizeClassStyles`) is a `popover`, not a sheet.
    const horizontal = getComputedStyle(this.#host).getPropertyValue(SIZE_CLASS_PROPERTY_HORIZONTAL).trim();
    return horizontal === 'compact' ? 'sheet' : 'popover';
  }

  /** Sets the anchor for every open from now on, until it is set again. `null` goes back to the invoker. */
  setAnchor(anchor: Element | null): void {
    this.#set = anchor;
  }

  /**
   * Opens the popover. The argument is used for this open only: an element anchor, or {@link PopoverShowOptions} to open at a
   * viewport point or rectangle (`show({ at: { x, y } })`, `show({ at: selectionRect, source })`).
   */
  show(anchor?: Element | PopoverShowOptions): void {
    const { element, options } = splitShowArgument(anchor);
    this.#opening(element, options, (call) => (this.#host as unknown as OpenCalls).showPopover(call));
  }

  /** Closes the popover. Focus returns to the invoker (native). */
  hide(): void {
    this.#host.hidePopover();
  }

  /** Opens a closed popover and closes an open one. The argument is used for this open only, as for {@link PopoverController.show}. */
  toggle(anchor?: Element | PopoverShowOptions): void {
    const { element, options } = splitShowArgument(anchor);
    this.#opening(element, options, (call) => (this.#host as unknown as OpenCalls).togglePopover(call));
  }

  /**
   * Runs an open or toggle call. `beforetoggle` runs inside it and uses the one-off anchor. Whatever the outcome (the
   * popover was already open, `beforetoggle` was cancelled, the call threw), the anchor does not stay for a later open.
   *
   * The anchor is also passed as the `source` of the call, as a button with `commandfor` does. The browser then
   * treats it as the invoker: when it sits inside another open popover (a submenu that is not nested in the DOM of
   * its parent), that popover stays open. A `source` must be an `HTMLElement`, so for an SVG anchor its nearest
   * `HTMLElement` ancestor is passed (across shadow roots). The popover still anchors to the SVG element: the
   * anchor from the call, `setAnchor()` or the `anchor` option wins over the `source` in `beforetoggle`.
   */
  #opening(anchor: Element | undefined, at: PopoverShowOptions, run: (options: { source?: HTMLElement }) => void): void {
    const wasOpen = this.open;
    // A script call has no invoker: one left by a `command` event that did not open must not become the anchor.
    this.#invoker = null;
    this.#once = anchor && !wasOpen ? anchor : null;
    this.#point = at.at && !wasOpen ? toViewportRect(at.at) : null;
    // A point open has no element anchor: its `source` is the one the caller gave (the invoker, for focus return).
    const source = wasOpen ? null : this.#point ? (at.source ?? null) : htmlSource(this.#resolve(), this.#host);
    try {
      run(source ? { source } : {});
      // The popover is displayed now (the call is synchronous) and has not painted: measure and place it before the first frame.
      const placing = this.#placing;
      if (placing && this.open) this.#placeAtPoint(placing);
    } finally {
      this.#once = null;
      this.#point = null;
      this.#placing = null;
      // A cancelled open leaves the name on the anchor: take it off. A close in `toggle` keeps it until `toggle` fires.
      if (!wasOpen && !this.open) this.#release();
    }
  }

  /**
   * Called by `beforetoggle` of each open. A point open puts the box at the window corner (`left` and `top` 0) for measuring, and
   * the call that opened places it after (`#placeAtPoint`). Any other open drops the position a point open left behind.
   */
  #preparePoint(point: ViewportRect | null): void {
    const host = this.#host;
    this.#placing = point;
    if (point) {
      host.setAttribute(POINT_ATTRIBUTE, '');
      host.style.setProperty('left', '0px');
      host.style.setProperty('top', '0px');
    } else if (host.hasAttribute(POINT_ATTRIBUTE)) {
      host.removeAttribute(POINT_ATTRIBUTE);
      host.style.removeProperty('left');
      host.style.removeProperty('top');
      host.style.removeProperty('transform-origin');
    }
  }

  /**
   * Places the open popover at a point or rectangle (S19). The box is measured at the window corner, where it has all the
   * room, so its width does not depend on the point. Per axis: below / after the point (inline-start edge on it), and when that
   * overflows the window, on the other side of the point. The result is clamped to the window margin token. The scale origin
   * of the open motion is the point.
   */
  #placeAtPoint(at: ViewportRect): void {
    const host = this.#host;
    const style = getComputedStyle(host);
    const margin = readLength(style.getPropertyValue('--glass-space-menu-window-margin'), FALLBACK_WINDOW_MARGIN);
    const rtl = style.direction === 'rtl';
    const above = host.getAttribute(PLACEMENT_ATTRIBUTE) === 'top';
    // Layout size: a scale in progress (the open motion starts small) does not change `offsetWidth`.
    const width = host.offsetWidth;
    const height = host.offsetHeight;
    const { width: viewportWidth, height: viewportHeight } = viewportSize();

    // Inline axis. The edge of the anchor that the box lines up with is kept for the scale origin.
    let edgeX = rtl ? at.right : at.left;
    let left = rtl ? edgeX - width : edgeX;
    if (rtl ? left < margin : left + width > viewportWidth - margin) {
      edgeX = rtl ? at.left : at.right;
      left = rtl ? edgeX : edgeX - width;
    }
    // Block axis.
    let edgeY = above ? at.top : at.bottom;
    let top = above ? edgeY - height : edgeY;
    if (above ? top < margin : top + height > viewportHeight - margin) {
      edgeY = above ? at.bottom : at.top;
      top = above ? edgeY : edgeY - height;
    }
    left = clamp(left, margin, viewportWidth - margin - width);
    top = clamp(top, margin, viewportHeight - margin - height);

    host.style.setProperty('left', `${left}px`);
    host.style.setProperty('top', `${top}px`);
    host.style.setProperty('transform-origin', `${edgeX - left}px ${edgeY - top}px`);
  }

  readonly #onCommand = (event: Event): void => {
    const command = event as CommandEventLike;
    // The command event fires before the popover opens, so the next `beforetoggle` finds the button here. Only the
    // native commands that open a closed popover count: a custom `--command`, `hide-popover`, or a command for a
    // popover that is open does not open anything, and would leave a stale invoker behind.
    const opens = (command.command === 'toggle-popover' || command.command === 'show-popover') && !this.open;
    this.#invoker = opens ? command.source : null;
    this.#command = opens ? command : null;
  };

  readonly #onBeforeToggle = (event: Event): void => {
    const toggle = event as ToggleEventLike;
    this.#instantIfUnpainted();
    if (toggle.newState !== 'open') return;
    // Read again: `el.placement = 'top'; el.showPopover()` in one task has not rendered the new value yet.
    this.updatePlacement();
    // The `command` event is over by now, so `defaultPrevented` is final, whatever the order of the listeners was.
    // A cancelled one did not ask for this open (a direct `showPopover()` call follows it): its button is stale.
    if (this.#command?.defaultPrevented) this.#invoker = null;
    this.#invoker = toggle.source ?? this.#callSource ?? this.#invoker;
    // A point or rectangle (`show({ at })`) wins over every element anchor and gives no arrow.
    const point = this.#point;
    const anchor = point ? null : this.#resolve();
    this.#pointSource = point ? this.#invoker : null;
    // Both are for this open only: a cancelled open (another `beforetoggle` listener) must not leave them behind.
    this.#once = null;
    this.#invoker = null;
    this.#command = null;
    this.#point = null;
    this.#release();
    if (anchor) this.#claim(anchor);
    this.#host.style.setProperty('position-anchor', this.#name);
    this.#host.toggleAttribute(ANCHORED_ATTRIBUTE, anchor !== null);
    // Read from the computed size class at each open, so it is right on the first frame, also after the host
    // was hidden while the size class changed (the `size-class-*` states of GlassElement lag behind then).
    const presentation = this.presentation;
    this.#host.setAttribute(PRESENTATION_ATTRIBUTE, presentation);
    this.#preparePoint(point !== null && presentation === 'popover' ? point : null);
    // The resolved `motion` setting (component, area, global, default; D: P1) reaches CSS the same way.
    this.#host.setAttribute(MOTION_ATTRIBUTE, resolveSetting(this.#host, 'motion'));
  };

  /**
   * Chromium 160 workaround. A popover host with `transition: display ... allow-discrete` that is anchor positioned
   * (`position-area`, an `anchor()` inset, `position-try-fallbacks`, or `position-anchor` with a size container
   * query such as the size class rules) crashes the renderer when two `auto` popovers take turns before a frame is
   * rendered: `p.showPopover(); q.showPopover(); p.showPopover()` in one task (each one closes the other). So a
   * second toggle before the next frame goes without transitions (`data-glass-instant`). Nothing is lost: a state
   * that was never rendered has no motion to show. The first toggle in a frame keeps its open or close motion.
   * Do not remove this while the crash repro in tests/overlay/popover-browser.test.ts still crashes without it.
   */
  #instantIfUnpainted(): void {
    // A real toggle ends the load-time quiet period: the first toggle keeps its motion (the closing motion on load is
    // about a popover that never toggled).
    if (this.#settle !== 0) {
      cancelAnimationFrame(this.#settle);
      this.#settle = 0;
      if (this.#frame === 0) this.#host.removeAttribute(INSTANT_ATTRIBUTE);
    }
    if (this.#frame !== 0) {
      this.#host.setAttribute(INSTANT_ATTRIBUTE, '');
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      if (this.#settle === 0) this.#host.removeAttribute(INSTANT_ATTRIBUTE);
    });
  }

  readonly #onToggle = (event: Event): void => {
    if ((event as ToggleEventLike).newState !== 'closed') return;
    this.#release();
    this.#once = null;
    this.#invoker = null;
    this.#pointSource = null;
  };

  #resolve(): Element | null {
    const anchor = this.#options.anchor?.() ?? this.#once ?? this.#set ?? this.#invoker;
    return anchor === this.#host ? null : anchor;
  }

  /** Adds the name to the `anchor-name` list of the anchor, keeping the names it already has. */
  #claim(anchor: Element): void {
    const style = (anchor as HTMLElement).style;
    this.#active = anchor;
    const current = getComputedStyle(anchor).getPropertyValue('anchor-name').trim();
    // The inline value replaces the stylesheet value, so the names from the stylesheet are copied into it. Note
    // which ones, so the last popover on this anchor can drop them again. While another popover holds the anchor,
    // the computed list is already the inline list and nothing new is copied.
    const inline = splitNames(style.getPropertyValue('anchor-name'));
    if (!inline.some(isPopoverName)) {
      copiedNames().set(anchor, new Set(splitNames(current).filter((name) => !inline.includes(name))));
    }
    style.setProperty('anchor-name', current === '' || current === 'none' ? this.#name : `${current}, ${this.#name}`);
  }

  /**
   * Takes this controller's own name off the anchor. Other names stay, also those another popover added in the
   * meantime, so popovers that share an anchor can close in any order.
   */
  #release(): void {
    const anchor = this.#active;
    if (!anchor) return;
    this.#active = null;
    const style = (anchor as HTMLElement).style;
    let rest = splitNames(style.getPropertyValue('anchor-name')).filter((name) => name !== this.#name);
    // When no popover has its name on the anchor any more, the names copied from the stylesheet go too.
    if (!rest.some(isPopoverName)) {
      const copied = copiedNames().get(anchor);
      if (copied) rest = rest.filter((name) => !copied.has(name));
      copiedNames().delete(anchor);
    }
    if (rest.length === 0) style.removeProperty('anchor-name');
    else style.setProperty('anchor-name', rest.join(', '));
  }
}

/** Whether the browser knows `popover="hint"`. Probed once, on first use (D: Q24). */
let hintSupported: boolean | undefined;

/** The mode to write: `hint` where the browser has it, else `manual`. The other modes are unchanged. */
function resolveMode(mode: GlassPopoverMode): GlassPopoverMode {
  if (mode !== 'hint') return mode;
  if (hintSupported === undefined) {
    const probe = document.createElement('div');
    probe.popover = 'hint';
    hintSupported = probe.popover === 'hint';
  }
  return hintSupported ? 'hint' : 'manual';
}

/** Names that {@link PopoverController} copied from a stylesheet into the inline `anchor-name` of an anchor. */
let copiedNamesMap: WeakMap<Element, Set<string>> | undefined;

/** The map of {@link copiedNamesMap}, made on first use (D: Q24: nothing runs at load). */
function copiedNames(): WeakMap<Element, Set<string>> {
  return (copiedNamesMap ??= new WeakMap());
}

/**
 * The `source` for an open call: the anchor when it is an `HTMLElement`, else its nearest `HTMLElement` ancestor,
 * going from a shadow root to its host. `null` when there is none, or when that is the popover itself.
 */
function htmlSource(anchor: Element | null, host: HTMLElement): HTMLElement | null {
  let node: Node | null = anchor;
  while (node && !(node instanceof HTMLElement)) {
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }
  return node === host ? null : node;
}

/** Reads the argument of `show()` and `toggle()`: an element anchor, or the options of an open at a point. */
function splitShowArgument(argument: Element | PopoverShowOptions | undefined): { element: Element | undefined; options: PopoverShowOptions } {
  if (argument === undefined) return { element: undefined, options: {} };
  if (argument instanceof Element) return { element: argument, options: {} };
  return { element: undefined, options: argument };
}

/**
 * The size of the viewport without scrollbars. In a quirks mode page (no doctype) the root element is only as high as its
 * content (Firefox), and the body reports the viewport.
 */
export function viewportSize(): { width: number; height: number } {
  const element = document.compatMode === 'BackCompat' ? document.body : document.documentElement;
  return { width: element.clientWidth, height: element.clientHeight };
}

/** A point is a rectangle with no size. A `DOMRect` keeps its edges (also when its width or height is negative). */
function toViewportRect(at: PopoverPointAnchor): ViewportRect {
  if ('width' in at) {
    return {
      left: Math.min(at.left, at.right),
      right: Math.max(at.left, at.right),
      top: Math.min(at.top, at.bottom),
      bottom: Math.max(at.top, at.bottom),
    };
  }
  return { left: at.x, right: at.x, top: at.y, bottom: at.y };
}

/** A length in px from a custom property value, or the fallback when it is not one. */
function readLength(value: string, fallback: number): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** `value` kept between `min` and `max`. A box larger than the room (`max < min`) lines up with `min`. */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** The names of an `anchor-name` list. */
function splitNames(list: string): string[] {
  return list
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '' && name !== 'none');
}

/** Whether a name is the anchor name of a popover controller. */
function isPopoverName(name: string): boolean {
  return name.startsWith('--glass-popover-anchor-');
}

/**
 * Styles of a popover layer host. Add them to the component `static styles`.
 *
 * - Popover (window at least `SIZE_CLASS_BREAKPOINT_HORIZONTAL` wide, or with `sheetBy` `container` the horizontal
 *   size class `regular`): placed next to the anchor with `position-area` (`top`,
 *   `bottom`) or an `anchor()` inset on the physical side picked with `:dir()` (`start`, `end`), centred on the anchor
 *   in the other axis, the browser flips it when it does not fit, a small gap from the tokens.
 * - Sheet (narrow window, or with `sheetBy` `container` the size class `compact`): full width at the bottom, rounded at the top, no anchor placement. `position-anchor` stays set.
 *   The presentation is read from the size class when the popover opens (`data-glass-presentation` on the host),
 *   not from the `size-class-*` custom states: those do not update in Firefox for a host that was hidden while the
 *   size class changed. A size class change while the popover is open applies at the next open.
 * - Motion: a scale and fade from the anchor side for the popover, a slide up for the sheet, with the G7
 *   easing tokens. Reduce Motion (D: Q12) removes the movement and keeps the fade. `motion="none"` has no
 *   transition. The controller writes the resolved `motion` setting (G3: component, area, global) to
 *   `data-glass-motion` on each open; `auto` follows `prefers-reduced-motion`. A second toggle before
 *   the next frame has no transition (`data-glass-instant`, a Chromium crash workaround, see the controller), and
 *   neither has the first rendered frame after connecting (a closed popover never plays a closing motion on load).
 *
 * The layer has no surface of its own: the material belongs to the component that uses it.
 */
export const popoverStyles = css`
  :host {
    --glass-popover-from-scale: 0.9;
    --glass-popover-from-translate: 0 0;
    box-sizing: border-box;
    opacity: 0;
    scale: var(--glass-popover-from-scale);
    translate: var(--glass-popover-from-translate);
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      scale var(--glass-motion-snappy-duration) var(--glass-motion-snappy-easing),
      translate var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing),
      overlay var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete,
      display var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete;
  }
  :host(:popover-open) {
    opacity: 1;
    scale: 1;
    translate: 0 0;
  }
  @starting-style {
    :host(:popover-open) {
      opacity: 0;
      scale: var(--glass-popover-from-scale);
      translate: var(--glass-popover-from-translate);
    }
  }

  /* Popover presentation. Without an anchor the native centring (inset 0, margin auto) stays. */
  :host([data-glass-presentation='popover'][data-glass-anchored]) {
    margin: var(--glass-space-bar-gap);
    border-radius: var(--glass-radius-popover);
  }
  :host([data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='bottom']) {
    /* The whole row, centred on the anchor with 'anchor-center': a 'center' cell is only as wide as the anchor, and a
       popover wider than that would overflow every fallback, so none would be chosen and it would never flip. */
    position-area: block-end span-all;
    justify-self: anchor-center;
    position-try-fallbacks: flip-block;
    transform-origin: 50% 0;
  }
  :host([data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='top']) {
    position-area: block-start span-all;
    justify-self: anchor-center;
    position-try-fallbacks: flip-block;
    transform-origin: 50% 100%;
  }
  /* Firefox misplaces a box centred on its anchor ('anchor-center') or placed with 'position-area' when the popover is
     right-to-left: it lands far off the anchor, even off screen. The same physical inset that the start and end rules use
     works, so a right-to-left top or bottom popover has its right edge on the right edge of the anchor (the start edge
     there) in Firefox, not centred. A translate of half the width would centre it, but Firefox then places an anchored
     child (a submenu) by the box without the translate. The host margin is taken off, as it moves the box inward.
     flip-block swaps the 'top' inset for 'bottom' like it swaps the position area, and flip-inline swaps 'right' for 'left'
     (the popover then extends to the right of the anchor, so a wide one near the left edge of the page stays on screen).
     With an arrow the box is moved on, so the arrow tip is on the anchor centre: the base keeps the arrow at least the
     popover radius plus half the arrow width from the corner, so that is where it sits at the right edge, and the box
     reaches that far past the centre. The margin of an arrow popover also holds the arrow height. */
  @supports (-moz-appearance: none) {
    :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='bottom']),
    :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='top']) {
      position-area: none;
      inset: auto;
      justify-self: auto;
      position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
      /* glass-allow-value: Firefox needs the physical side here, see above */
      right: calc(anchor(right) - var(--glass-space-bar-gap));
    }
    :host(:state(arrow)[data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='bottom']),
    :host(:state(arrow)[data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='top']) {
      /* glass-allow-value: Firefox needs the physical side here, see above */
      right: calc(
        anchor(center) - var(--glass-radius-popover) - var(--glass-popover-arrow-width) / 2 - var(--glass-space-bar-gap) -
          var(--_glass-arrow-height, var(--glass-popover-arrow-height))
      );
    }
    :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='bottom']) {
      top: anchor(bottom);
    }
    :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='top']) {
      bottom: anchor(top);
    }
  }
  :host([data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='start']),
  :host([data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='end']) {
    align-self: anchor-center;
    position-try-fallbacks: flip-inline;
  }
  /* The side is physical (left or right), picked from the direction of the popover with :dir(), and set with an
     anchor() inset, not position-area. The logical 'inline-start' of position-area follows the viewport direction,
     not dir="rtl" on an ancestor, because the popover is in the top layer, and Firefox places the box on the wrong
     side inside a physical position-area when the popover is RTL. 'inset: auto' drops the native centring inset, so
     'anchor-center' centres on the anchor in the block axis, and flip-inline swaps left and right. */
  :host([data-glass-presentation='popover']:dir(ltr)[data-glass-anchored][data-glass-placement='start']),
  :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='end']) {
    position-area: none;
    inset: auto;
    /* glass-allow-value: the side is already picked from :dir() above, so it must be physical */
    right: anchor(left);
    transform-origin: 100% 50%;
  }
  :host([data-glass-presentation='popover']:dir(ltr)[data-glass-anchored][data-glass-placement='end']),
  :host([data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='start']) {
    position-area: none;
    inset: auto;
    /* glass-allow-value: the side is already picked from :dir() above, so it must be physical */
    left: anchor(right);
    transform-origin: 0 50%;
  }

  /* Open at a point or rectangle (show({ at })): the controller writes 'left', 'top' and 'transform-origin' inline, after measuring
     the box. No margin (the point is the edge), no anchor placement, no arrow. */
  :host([data-glass-presentation='popover'][data-glass-point]) {
    position: fixed;
    position-area: none;
    inset: auto;
    margin: 0;
    border-radius: var(--glass-radius-popover);
  }

  /* Sheet presentation: ignores the anchor placement. */
  :host([data-glass-presentation='sheet']) {
    --glass-popover-from-scale: 1;
    --glass-popover-from-translate: 0 100%;
    position-area: none;
    inset: auto 0 0 0;
    inline-size: 100%;
    max-inline-size: none;
    margin: 0;
    border-radius: var(--glass-radius-sheet) var(--glass-radius-sheet) 0 0;
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      translate var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing),
      overlay var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing) allow-discrete,
      display var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing) allow-discrete;
  }

  /* Reduce Motion (D: Q12): the movement goes, the fade stays. */
  :host([data-glass-motion='reduced']),
  :host([data-glass-motion='reduced'][data-glass-presentation='sheet']) {
    --glass-popover-from-scale: 1;
    --glass-popover-from-translate: 0 0;
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      overlay var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete,
      display var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete;
  }
  @media (prefers-reduced-motion: reduce) {
    :host(:not([data-glass-motion])),
    :host(:not([data-glass-motion])[data-glass-presentation='sheet']),
    :host([data-glass-motion='auto']),
    :host([data-glass-motion='auto'][data-glass-presentation='sheet']) {
      --glass-popover-from-scale: 1;
      --glass-popover-from-translate: 0 0;
      transition:
        opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
        overlay var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete,
        display var(--glass-motion-fade-duration) var(--glass-motion-fade-easing) allow-discrete;
    }
  }
  :host([data-glass-motion='none']),
  :host([data-glass-motion='none'][data-glass-presentation='sheet']) {
    --glass-popover-from-scale: 1;
    --glass-popover-from-translate: 0 0;
    transition: none;
  }

  /* A second toggle before the next frame has no transition: works around a Chromium renderer crash (see
     PopoverController). Two attributes and last in the sheet, so it wins over every motion rule above. */
  :host([data-glass-instant]),
  :host([data-glass-instant][data-glass-presentation]) {
    transition: none;
  }
`;
