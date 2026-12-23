/**
 * Base class of the popover family (B5, S09): `glass-popover`, `glass-tooltip`, `glass-popover-tip` and, later, the
 * menu (S10). It is abstract and never registered (conventions: bases).
 *
 * The `popover` attribute lives on the HOST, not on an inner panel: `commandfor` ids and anchor names are tree
 * scoped, and the host is what sits in the author's tree next to the invoker. The inner panel is never a popover.
 * The public API is the native one (`showPopover({ source })`, `hidePopover()`, `togglePopover()`, `:popover-open`,
 * `beforetoggle`, `toggle`) plus `placement`, `closeLabel` and `presentation`. There is no custom `show()` or `hide()`
 * and no public layer: the controller is `#private` (a public member named like a setting would shadow it).
 *
 * A subclass sets the statics it needs and calls {@link GlassPopoverBase.renderPanel} from `render()`:
 *
 * ```ts
 * class GlassThing extends GlassPopoverBase {
 *   static tagName = 'glass-thing';
 *   static override styles = [...popoverBaseStyles, thingStyles];
 *   protected override render() { return this.renderPanel(html`<slot></slot>`); }
 * }
 * ```
 *
 * - S10 menu: `static arrow = false`, its own `role="menu"` content, `setAnchor()` for submenus, `surfaceRadius()` (the `menu`
 *   radius) and `effectivePlacement()` (a submenu opens on the `end` side).
 * - S31 command palette is a `<dialog>` (registry C4-21) and uses `ModalController`. It reuses only
 *   {@link popoverPanelStyles}, which is exported on its own so a class that is not a popover can use it.
 *
 * Arrow (tail): while the popover is open and anchored (not as a sheet), it reads the rectangles of host and anchor and
 * writes the tail only when it changed. There is no permanent frame loop: scroll and resize events, resize and mutation
 * observers and running transitions start a burst of frames that ends when nothing moved for a few frames, so a tip that
 * stays open for minutes costs nothing. The side is physical (the anchor is above the host: `top`), so a browser flip
 * (`flip-block`, `flip-inline`) and a right-to-left `start` or `end` need no direction logic. The offset is the anchor
 * centre along the edge, clamped so the tail clears the corners. When no side is clear (the anchor overlaps the
 * popover) or in forced colours there is no tail. The open scale starts at the tip. The host `margin` always holds the
 * arrow height, so the host box never changes size when the arrow changes side. macOS "edge variants" (the corner
 * next to a clamped arrow gets radius 10) are not drawn in v1.
 *
 * Sheet (`static sheetInCompact`): in compact width the popover is a sheet from the bottom edge, with a grabber, a
 * round close button, or both (the subclass picks with {@link GlassPopoverBase.sheetDismissMode}). Dragging the grabber
 * (or the grab zone at the top of the sheet) down dismisses it, with rubber band, fling and spring from the gesture code
 * (G16a). The `gestures` setting turns the drag off; the grabber stays a button, so Enter and Space close it.
 *
 * Server markup: the library adds `popover` on connect, so write `popover` on the tag in server markup (the
 * user agent then hides it before the element is upgraded). The React and Vue wrappers print it by default (the
 * `@attr [popover=...]` default of the component, `serverAttributes` in the generated wrapper).
 *
 * @csspart panel - The box that moves with a sheet drag. Holds the surface, the body and the sheet buttons.
 * @csspart surface - The glass surface (when `static glass` is true).
 * @csspart body - The padded content box.
 * @csspart grabber - The sheet grabber button.
 * @csspart close - The round sheet close button.
 * @cssstate arrow - The class draws an arrow towards the anchor.
 *
 * @attr {'top' | 'bottom' | 'start' | 'end'} placement - Side of the anchor. `start` and `end` follow the writing direction. Default `bottom`.
 * @attr {string} close-label - Accessible name of the close buttons. Default `Close`.
 */
import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassButton } from '../components/button/button';
import { GlassSurface } from '../components/surface/surface';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import type { GlassLevel } from '../config/settings';
import { resolveSetting } from '../config/resolve';
import type { GlassElementClass } from '../define';
import { GlassElement } from '../glass-element';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { fling } from '../gestures/fling';
import { rubberBandClamp } from '../gestures/rubber-band';
import { passesThreshold } from '../gestures/thresholds';
import type { GlassSurfaceTail } from '../glass/renderer';
import { tablerX } from '../icons/tabler.generated';
import { DEFAULT_CLOSE_LABEL } from '../locale/strings';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';
import { composedRoots, isComposedAncestor } from '../interaction/composed-tree';
import { upgradeProperties } from '../mixins/upgrade-properties';
import {
  PopoverController,
  popoverStyles,
  type GlassPopoverMode,
  type GlassPopoverPlacement,
  type GlassPopoverPresentation,
  type PopoverPoint,
  type PopoverPointAnchor,
} from '../overlay/popover';

export type { GlassPopoverMode, GlassPopoverPlacement, GlassPopoverPresentation, PopoverPoint, PopoverPointAnchor };

/** Which controls dismiss a sheet: the grabber (drag or press), the close button, or both. */
export type GlassSheetDismiss = 'grabber' | 'close' | 'both';

/** The distance a sheet is dragged down before a release dismisses it, as a fraction of its height. A tunable default. */
const DISMISS_FRACTION = 0.4;

/** Frames of tolerance, in px, when the anchor is judged to be fully on one side of the host. */
const SIDE_TOLERANCE = 1;

/** Events that say a transition or animation starts, ends or is cancelled. `transitionrun` comes at the start of a delay, `transitionstart` when the movement starts. */
const MOTION_EVENTS = ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationcancel'];

/** Frames in a row without any movement after which the arrow stops looking until something moves it again. */
const STABLE_FRAMES = 3;

/** Fallbacks when a token cannot be read (a host with no styles yet). The same as the macOS tokens. */
const FALLBACK_ARROW_WIDTH = 39;
const FALLBACK_ARROW_HEIGHT = 10.5;
const FALLBACK_RADIUS = 20;

/** Reads a length custom property of a host in px. */
function readPx(style: CSSStyleDeclaration, name: string, fallback: number): number {
  const value = parseFloat(style.getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

function sameTail(a: GlassSurfaceTail | null, b: GlassSurfaceTail | null): boolean {
  if (a === null || b === null) return a === b;
  return a.side === b.side && a.offset === b.offset && a.width === b.width && a.height === b.height;
}

/** Whether the physical side of the host that the tail sticks out of. */
type TailSide = GlassSurfaceTail['side'];

/**
 * The base class. See the file comment.
 */
export abstract class GlassPopoverBase extends GlassElement {
  /** Native popover mode the host gets. `hint` falls back to `manual` where unsupported. */
  static popoverMode: GlassPopoverMode = 'auto';
  /** Write the mode even when the host already has a `popover` attribute (server markup). A tooltip does. */
  static forcePopoverMode = false;
  /** Whether the host follows `sheet-by` and becomes a sheet in compact width. */
  static sheetInCompact = true;
  /** Whether the anchored popover presentation draws an arrow (tail) towards the anchor. */
  static arrow = true;
  /** Whether the body is a `glass-surface` (false: a plain CSS box, such as the tooltip). */
  static glass = true;
  /** Glass level of the class (step 4 of the settings order, below an own value, an area and `configure()`). Unset: the global default. */
  static defaultGlassLevel?: GlassLevel;

  /** @internal The elements the template uses. A class that draws none of them (the tooltip) sets `[]`. */
  static dependencies: readonly GlassElementClass[] = [GlassSurface, GlassButton, GlassTablerIcon];

  static override styles: CSSResultGroup = [];

  /** The drag release of a sheet. Movement: Reduce Motion makes it jump. */
  static motion: MotionMap = { drag: { token: 'spring.snappy' } };

  /** Side of the anchor: `top`, `bottom`, or the inline sides `start` and `end`. The browser flips a side that does not fit. */
  @property({ reflect: true })
  accessor placement: GlassPopoverPlacement = 'bottom';

  /** Accessible name of the close buttons. `null` (the default) is the English `Close`; localise with this attribute. */
  @property({ attribute: 'close-label' })
  accessor closeLabel: string | null = null;

  /** Private: a public member named like a setting would shadow it for frameworks that set properties. */
  readonly #layer: PopoverController;
  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  readonly #drag: DragTracker;

  /** The tail that is drawn now, or `null`. */
  #tail: GlassSurfaceTail | null = null;
  /** The shadow token the surface was last drawn with. */
  #shadowToken = '';
  /** `requestAnimationFrame` id of a measuring burst, or 0 (nothing scheduled: the usual state of an open popover). */
  #frame = 0;
  /** Whether the open popover follows its anchor (observers and listeners are on). */
  #tracking = false;
  /** Frames in a row in which nothing moved. */
  #stable = 0;
  /** The rectangles of the last look, to tell whether anything moved. */
  #signature = '';
  /** Whether the open popover is a sheet (read at each open, for the surface radius). */
  #sheet = false;
  /** Height of the panel at the start of a drag. */
  #dragHeight = 1;
  /** Token values read when the loop starts. */
  #arrowWidth = FALLBACK_ARROW_WIDTH;
  #arrowHeight = FALLBACK_ARROW_HEIGHT;
  #radius = FALLBACK_RADIUS;

  constructor() {
    super();
    const ctor = this.constructor as typeof GlassPopoverBase;
    this.#layer = new PopoverController(this, {
      mode: ctor.popoverMode,
      forceMode: ctor.forcePopoverMode,
      placement: () => this.effectivePlacement(),
      sheet: ctor.sheetInCompact,
    });
    this.#drag = new DragTracker(this, {
      target: () => this.#grabZone,
      axis: 'y',
      shouldStart: () => this.#layer.open && this.getAttribute('data-glass-presentation') === 'sheet',
      onStart: (state) => this.#onDragStart(state),
      onMove: (state) => this.#onDragMove(state),
      onEnd: (state) => this.#onDragEnd(state),
      onCancel: () => this.#onDragCancel(),
    });
  }

  /** `popover` (next to the anchor) or `sheet` (compact width, from the bottom edge). Read live. */
  get presentation(): GlassPopoverPresentation {
    return this.#layer.presentation;
  }

  /**
   * Opens the popover at a viewport point or rectangle instead of next to an element (S19: a context menu at the pointer, an edit
   * menu at a selection). `at` is `{ x, y }` (client coordinates, like `PointerEvent.clientX`) or a `DOMRect` (a selection range
   * rectangle). The popover opens below the point with its inline-start edge on it (to the left of it in right-to-left text), flips
   * to the other side on each axis where it would leave the window, and stays `--glass-space-menu-window-margin` (8 px,
   * PROVISIONAL) inside it. The `placement` `top` prefers above. There is no arrow, and the open motion grows from the point.
   *
   * `source` is the invoker, as for `showPopover({ source })`: focus returns to it on close and a parent popover stays open.
   * A sheet (compact width, when the class has one) ignores the point. Calling it on an open popover does nothing.
   */
  showPopoverAt(at: PopoverPointAnchor, options: { source?: HTMLElement } = {}): void {
    this.#layer.show({ at, source: options.source });
  }

  /** Sets the anchor for every open from now on, until it is set again (S10 submenus). `null` goes back to the invoker. */
  protected setAnchor(anchor: Element | null): void {
    this.#layer.setAnchor(anchor);
  }

  /**
   * The element the layer anchors to: the anchor of this open (from a `beforetoggle` listener added by a subclass, which runs
   * after the layer's own), else the one the next open would use. It is the invoker the layer resolved: the event's `source`,
   * the `source` of a `showPopover({ source })` call (browsers without `ToggleEvent.source`), or the button of a `command`
   * that opens. `null` for a script call without a source. The menu (S10) names itself by it and returns focus to it.
   */
  protected get layerAnchor(): Element | null {
    // A point open has no element anchor, but its `source` is still the invoker.
    return this.#layer.pointSource ?? this.#layer.anchor;
  }

  /**
   * The side the layer uses at each open. The base says `placement`; the menu (S10) answers `end` for a submenu that has no
   * `placement` of its own. A subclass that overrides it calls {@link GlassPopoverBase.refreshPlacement} when the answer changes.
   */
  protected effectivePlacement(): GlassPopoverPlacement {
    return this.placement;
  }

  /** Writes {@link GlassPopoverBase.effectivePlacement} to the layer again. The layer also reads it at each open. */
  protected refreshPlacement(): void {
    this.#layer.updatePlacement();
  }

  /**
   * The corner radius name of the glass surface for the sheet or popover presentation. The base says `sheet` while it is a
   * sheet and `popover` otherwise; the menu (S10) answers `menu`.
   */
  protected surfaceRadius(sheet: boolean): 'sheet' | 'popover' | 'menu' {
    return sheet ? 'sheet' : 'popover';
  }

  /** The accessible name of the close buttons: `closeLabel`, else the default label. */
  protected closeLabelText(): string {
    return this.closeLabel || DEFAULT_CLOSE_LABEL;
  }

  /** Which controls dismiss a sheet. The base says `close`; `glass-popover` returns its `sheet-dismiss` property. */
  protected sheetDismissMode(): GlassSheetDismiss {
    return 'close';
  }

  get #grabZone(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.grab-zone') ?? null;
  }

  get #panel(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.panel') ?? null;
  }

  override connectedCallback(): void {
    // A property set before the element was upgraded sits on the instance and would hide the accessor.
    upgradeProperties(this, ['placement', 'closeLabel']);
    super.connectedCallback();
    this.setCustomState('arrow', (this.constructor as typeof GlassPopoverBase).arrow);
    this.addEventListener('beforetoggle', this.#onBeforeToggle);
    this.addEventListener('toggle', this.#onToggle);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.removeEventListener('toggle', this.#onToggle);
    this.#stopTracking();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setAttribute('data-glass-sheet-dismiss', this.sheetDismissMode());
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('placement')) this.#layer.updatePlacement();
  }

  /**
   * The glass level for the surface. The surface sits in the shadow root and does not see the class default, so the
   * host resolves it (own value, area, `configure()`, class default, global default) and hands it down.
   */
  #level(): GlassLevel {
    return resolveSetting(this, 'glassLevel');
  }

  /**
   * The panel: the glass surface (with the arrow), the padded body with `content`, and the sheet controls.
   * Call it from `render()`. The body holds whatever the subclass puts in it, usually `<slot></slot>`.
   */
  protected renderPanel(content: TemplateResult): TemplateResult {
    const ctor = this.constructor as typeof GlassPopoverBase;
    const dismiss = ctor.sheetInCompact ? this.sheetDismissMode() : null;
    const grabber = dismiss === 'grabber' || dismiss === 'both';
    const close = dismiss === 'close' || dismiss === 'both';
    return html`<div class="panel" part="panel">
      ${ctor.glass
        ? html`<glass-surface
            class="surface"
            part="surface"
            aria-hidden="true"
            data-tail-side=${this.#tail?.side ?? nothing}
            .radius=${this.surfaceRadius(this.#sheet)}
            .glassLevel=${this.#level()}
            .tail=${this.#tail}
          ></glass-surface>`
        : nothing}
      ${grabber ? this.#renderGrabber() : nothing} ${close ? this.renderClose() : nothing}
      <div class="body" part="body">${content}</div>
    </div>`;
  }

  /** The round close button of a sheet. It is only visible while the popover is a sheet. */
  protected renderClose(): TemplateResult {
    return html`<glass-button
      class="close"
      part="close"
      type="button"
      variant="glass"
      aria-label=${this.closeLabelText()}
      @click=${this.#hide}
    >
      <glass-tabler-icon .icon=${tablerX} aria-hidden="true"></glass-tabler-icon>
    </glass-button>`;
  }

  #renderGrabber(): TemplateResult {
    return html`<div class="grab-zone">
      <button
        class="grabber"
        part="grabber"
        type="button"
        aria-label=${this.closeLabelText()}
        @click=${this.#hide}
      ></button>
    </div>`;
  }

  /** Calls `hidePopover()` itself, so an ancestor that cancels the click cannot keep a sheet open. */
  readonly #hide = (): void => {
    if (this.matches(':popover-open')) this.hidePopover();
  };

  // Open and close: the sheet flag, the arrow loop.

  readonly #onBeforeToggle = (event: Event): void => {
    if ((event as ToggleEvent).newState !== 'open') return;
    // The controller ran first (it listens from `connectedCallback` of its host) and wrote the presentation.
    const sheet = this.getAttribute('data-glass-presentation') === 'sheet';
    if (sheet !== this.#sheet) {
      this.#sheet = sheet;
      this.requestUpdate();
    }
    // A sheet that was dragged away starts from its rest position (reset here, not on close: it is still fading out then).
    const panel = this.#panel;
    if (panel) this.#motion.track({ y: 0 }, { target: panel });
    this.#snapArrowHeight();
  };

  /**
   * The arrow height in whole device pixels, as `--_glass-arrow-height` on the host (the margin, the surface and the
   * tail all use it). The macOS token is 10.5px: a whole number of device pixels on a 2x screen, but on a 1x screen it
   * put the edge of the glass on half a pixel, and Chromium draws such an edge one way or another from frame to frame.
   * Set before the popover shows, so the first frame already has it.
   */
  #snapArrowHeight(): void {
    const token = readPx(getComputedStyle(this), '--glass-popover-arrow-height', FALLBACK_ARROW_HEIGHT);
    const dpr = globalThis.devicePixelRatio || 1;
    this.#arrowHeight = Math.round(token * dpr) / dpr;
    this.style.setProperty('--_glass-arrow-height', `${this.#arrowHeight}px`);
  }

  readonly #onToggle = (event: Event): void => {
    if ((event as ToggleEvent).newState === 'open') void this.#startTracking();
    else this.#stopTracking();
  };

  async #startTracking(): Promise<void> {
    const ctor = this.constructor as typeof GlassPopoverBase;
    if (!ctor.arrow || !ctor.glass) return;
    // Opened in the same task as the element was made: the first render has not happened yet.
    await this.updateComplete;
    if (!this.matches(':popover-open') || this.#tracking) return;
    // A sheet has no arrow, and a popover without an anchor has nothing to point at: nothing to follow, no frames.
    if (this.getAttribute('data-glass-presentation') !== 'popover' || !this.hasAttribute('data-glass-anchored')) return;
    const style = getComputedStyle(this);
    this.#arrowWidth = readPx(style, '--glass-popover-arrow-width', FALLBACK_ARROW_WIDTH);
    this.#radius = readPx(style, '--glass-radius-popover', FALLBACK_RADIUS);
    this.#tracking = true;
    this.#observe();
    this.#measure();
    this.#kick();
  }

  #stopTracking(): void {
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#unobserve();
    this.#roots = [];
    this.#tracking = false;
    this.#signature = '';
    this.#setTail(null);
  }

  /**
   * What makes the arrow move: the window or any scroller scrolls or the window resizes, the host or the anchor change
   * size, an attribute or a child changes in the tree of the host (a layout shift, a placement, a platform token on an
   * ancestor, the anchor removed), a transition or animation runs (an ancestor that moves). Each of them starts a
   * short burst of frames; when nothing moved for a few frames the burst ends and
   * the open popover costs nothing until the next one.
   */
  #observe(): void {
    this.#unobserve();
    const kick = this.#kick;
    const options = { capture: true, passive: true } as const;
    const stops: Array<() => void> = [];
    const listen = (target: EventTarget, types: string[]) => {
      for (const type of types) target.addEventListener(type, kick, options);
      stops.push(() => types.forEach((type) => target.removeEventListener(type, kick, options)));
    };
    // `scroll` and the transition and animation events are not composed: they reach only the roots of their own tree, so
    // a capture listener sits on the window, on the document and on every shadow root above the host and the anchor (a
    // popover inside a scrolling container in a shadow root).
    const anchor0 = this.#layer.anchor;
    this.#roots = composedRoots(this, anchor0);
    listen(window, ['scroll', 'resize']);
    for (const root of this.#roots) listen(root, ['scroll', ...MOTION_EVENTS]);
    if (window.visualViewport) listen(window.visualViewport, ['resize', 'scroll']);
    if (typeof ResizeObserver !== 'undefined') {
      const resize = new ResizeObserver(kick);
      resize.observe(this);
      const anchor = this.#layer.anchor;
      if (anchor) resize.observe(anchor);
      stops.push(() => resize.disconnect());
    }
    if (typeof MutationObserver !== 'undefined') {
      const mutation = new MutationObserver(kick);
      // Every root above them too: a layout shift in an outer tree, and the `platform` or colour scheme attribute on `<html>`
      // that the tail shadow token depends on (a popover in a shadow root is not in the document's tree).
      for (const root of this.#roots) mutation.observe(root, { attributes: true, childList: true, subtree: true });
      // The surface in the shadow root (its shadow token).
      if (this.renderRoot) mutation.observe(this.renderRoot, { attributes: true, attributeFilter: ['style', 'class'], subtree: true });
      stops.push(() => mutation.disconnect());
    }
    this.#unobserve = () => {
      for (const stop of stops) stop();
      this.#unobserve = () => {};
    };
  }

  #unobserve: () => void = () => {};
  /** The roots above the host and the anchor, found when the popover started to follow. */
  #roots: Array<Document | ShadowRoot> = [];

  /** Something that can move the arrow happened: look again on the next frames, until nothing moves for a few of them. */
  readonly #kick = (): void => {
    if (!this.#tracking) return;
    this.#stable = 0;
    if (this.#frame === 0) this.#frame = requestAnimationFrame(this.#track);
  };

  readonly #track = (): void => {
    this.#frame = 0;
    if (!this.#tracking || !this.matches(':popover-open')) return;
    // A transition or animation on the path of the host or the anchor that is still running (also in its delay) keeps the burst going.
    const moved = this.#measure() || this.#pathAnimating();
    this.#stable = moved ? 0 : this.#stable + 1;
    if (this.#stable < STABLE_FRAMES) this.#frame = requestAnimationFrame(this.#track);
  };

  /** Whether a finite animation or transition is running (or waiting for its delay) on the host, the anchor or an element above them. */
  #pathAnimating(): boolean {
    const anchor = this.#layer.anchor;
    for (const root of this.#roots) {
      for (const animation of root.getAnimations()) {
        if (animation.playState !== 'running' && !animation.pending) continue;
        const timing = animation.effect?.getComputedTiming();
        if (!timing || !Number.isFinite(timing.endTime as number)) continue;
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (target && (isComposedAncestor(target, this) || (anchor && isComposedAncestor(target, anchor)))) return true;
      }
    }
    return false;
  }

  /** Reads the rectangles of the host and the anchor and works out the tail. Writes only when it changed. Returns whether anything moved since the last look. */
  #measure(): boolean {
    const before = this.#signature;
    this.#setTail(this.#computeTail());
    const token = this.#followShadowToken();
    return this.#signature !== before || token;
  }

  /**
   * The tail draws its own shadow from `--glass-material-shadow` of the surface. A platform on an ancestor changes that
   * token without any event the surface hears, so a look at the open popover also reads it and asks the surface to
   * draw again. Returns whether it changed.
   */
  #followShadowToken(): boolean {
    const surface = this.renderRoot?.querySelector<HTMLElement & { requestUpdate?: () => void }>('glass-surface');
    if (!surface) return false;
    const token = getComputedStyle(surface).getPropertyValue('--glass-material-shadow');
    if (token === this.#shadowToken) return false;
    this.#shadowToken = token;
    surface.requestUpdate?.();
    return true;
  }

  #computeTail(): GlassSurfaceTail | null {
    const anchor = this.#layer.anchor;
    this.#signature = '';
    // An anchor that left the document (removed while open) has no box, so no arrow points at it.
    if (!anchor || !anchor.isConnected || !this.hasAttribute('data-glass-anchored')) return null;
    if (this.getAttribute('data-glass-presentation') !== 'popover') return null;
    // Forced colours: the clip-path border cannot be guaranteed, so there is no tail.
    if (this.#preferences.value.forcedColors) return null;
    const width = this.offsetWidth;
    const height = this.offsetHeight;
    if (width === 0 || height === 0) return null;
    const host = this.getBoundingClientRect();
    const target = anchor.getBoundingClientRect();
    this.#signature = [host.left, host.top, host.width, host.height, target.left, target.top, target.width, target.height].join(' ');
    // Layout px from screen px: the open scale and any transform on a parent change the rectangle, not the layout size.
    const scaleX = host.width / width || 1;
    const scaleY = host.height / height || 1;
    const below = target.bottom <= host.top + SIDE_TOLERANCE;
    const above = target.top >= host.bottom - SIDE_TOLERANCE;
    const rightOf = target.right <= host.left + SIDE_TOLERANCE;
    const leftOf = target.left >= host.right - SIDE_TOLERANCE;
    const vertical: TailSide | null = below ? 'top' : above ? 'bottom' : null;
    const horizontal: TailSide | null = rightOf ? 'left' : leftOf ? 'right' : null;
    const inline = this.placement === 'start' || this.placement === 'end';
    const side = inline ? (horizontal ?? vertical) : (vertical ?? horizontal);
    if (!side) return null;
    const alongX = side === 'top' || side === 'bottom';
    const size = alongX ? width : height;
    const centre = alongX
      ? ((target.left + target.right) / 2 - host.left) / scaleX
      : ((target.top + target.bottom) / 2 - host.top) / scaleY;
    const min = this.#radius + this.#arrowWidth / 2;
    const max = size - this.#radius - this.#arrowWidth / 2;
    const offset = Math.round(max < min ? size / 2 : Math.min(max, Math.max(min, centre)));
    return { side, offset, width: this.#arrowWidth, height: this.#arrowHeight };
  }

  #setTail(tail: GlassSurfaceTail | null): void {
    if (sameTail(tail, this.#tail)) return;
    this.#tail = tail;
    // The open scale starts at the tip, so the popover grows out of the anchor.
    if (tail) {
      const width = this.offsetWidth;
      const height = this.offsetHeight;
      const x = tail.side === 'left' ? -tail.height : tail.side === 'right' ? width + tail.height : tail.offset;
      const y = tail.side === 'top' ? -tail.height : tail.side === 'bottom' ? height + tail.height : tail.offset;
      this.style.setProperty('transform-origin', `${x}px ${y}px`);
    } else {
      this.style.removeProperty('transform-origin');
    }
    this.requestUpdate();
  }

  // Sheet drag.

  #onDragStart(_state: DragState): void {
    const panel = this.#panel;
    this.#dragHeight = Math.max(1, panel?.offsetHeight ?? 1);
    this.setCustomState('dragging', true);
  }

  #onDragMove(state: DragState): void {
    const panel = this.#panel;
    if (!panel) return;
    // Down follows the finger 1:1, up stretches with resistance.
    const y = rubberBandClamp(state.dy, 0, Infinity, this.#dragHeight);
    this.#motion.track({ y }, { target: panel });
  }

  #onDragEnd(state: DragState): void {
    this.setCustomState('dragging', false);
    const panel = this.#panel;
    if (!panel) return;
    const y = this.#motion.current('y', panel) ?? 0;
    const dismiss = y > 0 && passesThreshold(y, state.vy, { distance: this.#dragHeight * DISMISS_FRACTION });
    if (dismiss) {
      // Down and out, then close. The host's own exit fades what is left.
      void fling(this.#motion, { channel: 'y', velocity: state.vy, to: this.#dragHeight, target: panel }).done.then((finished) => {
        if (finished) this.#hide();
      });
    } else {
      void this.#motion.release({ y: 0 }, { y: state.vy }, { target: panel });
    }
  }

  #onDragCancel(): void {
    this.setCustomState('dragging', false);
    const panel = this.#panel;
    if (panel) void this.#motion.release({ y: 0 }, undefined, { target: panel });
  }
}

/**
 * Styles of the panel: the surface, the arrow strip, the body, the forced colours look. Exported on its own, so a
 * class that is not a popover (the S31 command palette) can use it.
 *
 * Public custom properties of the class that renders the panel: `--glass-popover-padding` (body padding, default
 * `--glass-space-content`) and `--glass-popover-max-inline-size` (default the smaller of `--glass-width-popover` and the
 * window less two gaps).
 */
export const popoverPanelStyles = css`
  :host {
    /* The user agent gives a popover a border, padding, a canvas background and 'overflow: auto'. The surface and the
       arrow reach out of the host box, so none of that can stay. */
    overflow: visible;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    max-inline-size: var(--glass-popover-max-inline-size, min(var(--glass-width-popover), 100vw - 2 * var(--glass-space-bar-gap)));
  }
  .panel {
    position: relative;
    border-radius: var(--glass-radius-popover);
  }
  .surface {
    position: absolute;
    inset: 0;
    pointer-events: none;
    /* The kit shadow of the popover (the surface draws the material shadow from this token). */
    --glass-material-shadow: var(--glass-shadow-popover);
  }
  /* The arrow sticks out of the host box on its side. The host margin already holds its height. Its height is the
     token snapped to whole device pixels (\`--_glass-arrow-height\`, set on open), so no edge of the glass sits on half a pixel. */
  .surface[data-tail-side='top'] {
    inset-block-start: calc(-1 * var(--_glass-arrow-height, var(--glass-popover-arrow-height)));
  }
  .surface[data-tail-side='bottom'] {
    inset-block-end: calc(-1 * var(--_glass-arrow-height, var(--glass-popover-arrow-height)));
  }
  /* The tail side is physical (it is measured from the rectangles), so these are physical too: logical insets would mirror in right-to-left text. */
  .surface[data-tail-side='left'] {
    left: calc(-1 * var(--_glass-arrow-height, var(--glass-popover-arrow-height)));
  }
  .surface[data-tail-side='right'] {
    right: calc(-1 * var(--_glass-arrow-height, var(--glass-popover-arrow-height)));
  }
  .body {
    position: relative;
    padding: var(--glass-popover-padding, var(--glass-space-content));
    border-radius: inherit;
  }
  /* Room for the arrow: the host margin of an anchored popover. The margin never changes with the arrow side, so the box does not change size. */
  :host(:state(arrow)[data-glass-presentation='popover'][data-glass-anchored]) {
    margin: calc(var(--glass-space-bar-gap) + var(--_glass-arrow-height, var(--glass-popover-arrow-height)));
  }
  @media (forced-colors: active) {
    .surface {
      border: 1px solid CanvasText;
      background: Canvas;
    }
  }
`;

/** Styles of the sheet: the scrim, the grabber, the close button and the room they need. Sheet tokens are S11's (`var()` fallbacks). */
export const popoverSheetStyles = css`
  :host([data-glass-presentation='sheet'])::backdrop {
    background: var(--glass-color-scrim, rgb(0 0 0 / 0.2));
  }
  :host([data-glass-presentation='sheet']) {
    --glass-material-shadow: var(--glass-shadow-sheet, 0 15px 75px rgb(0 0 0 / 0.18));
  }
  :host([data-glass-presentation='sheet']) .panel {
    border-radius: var(--glass-radius-sheet) var(--glass-radius-sheet) 0 0;
  }
  /* The bottom corners are off screen: the surface reaches below the host, so a drag up (rubber band) shows no gap. */
  :host([data-glass-presentation='sheet']) .surface {
    inset-block-end: calc(-2 * var(--glass-radius-sheet));
    --glass-material-shadow: var(--glass-shadow-sheet, 0 15px 75px rgb(0 0 0 / 0.18));
  }
  .grab-zone,
  .close {
    display: none;
  }
  :host([data-glass-presentation='sheet']) .grab-zone {
    display: flex;
    justify-content: center;
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    z-index: 1;
    block-size: var(--glass-size-hit-target);
  }
  .grabber {
    position: relative;
    inline-size: calc(var(--glass-size-sheet-grabber-width, 60px) + var(--glass-size-hit-target));
    block-size: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: grab;
    -webkit-tap-highlight-color: transparent;
  }
  .grabber::before {
    content: '';
    position: absolute;
    inset-block-start: var(--glass-space-sheet-grabber-top, 6px);
    inset-inline: 50% auto;
    translate: -50% 0;
    inline-size: var(--glass-size-sheet-grabber-width, 60px);
    block-size: var(--glass-size-sheet-grabber-height, 4px);
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-sheet-grabber, light-dark(#cccccc, #333333));
  }
  .grabber:focus-visible {
    outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
    outline-offset: calc(-1 * var(--glass-width-focus-ring));
    border-radius: var(--glass-radius-small);
  }
  :host(:state(dragging)) .grabber {
    cursor: grabbing;
  }
  :host([data-glass-presentation='sheet']) .close {
    display: inline-flex;
    position: absolute;
    inset-block-start: var(--glass-space-content);
    inset-inline-end: var(--glass-space-content);
    z-index: 1;
    /* A round button: as wide as it is high, no inline padding, full radius. */
    inline-size: var(--glass-size-control-height);
    --glass-space-button-inline: 0px;
    --_radius: var(--glass-radius-capsule);
  }
  /* The close button sits at the top end: the content wraps beside it. The grab zone takes the top of the body. */
  :host([data-glass-presentation='sheet'][data-glass-sheet-dismiss='close']) .body,
  :host([data-glass-presentation='sheet'][data-glass-sheet-dismiss='both']) .body {
    padding-inline-end: calc(2 * var(--glass-space-content) + var(--glass-size-control-height));
  }
  :host([data-glass-presentation='sheet'][data-glass-sheet-dismiss='grabber']) .body,
  :host([data-glass-presentation='sheet'][data-glass-sheet-dismiss='both']) .body {
    padding-block-start: max(var(--glass-space-content), var(--glass-size-hit-target));
  }
  @media (forced-colors: active) {
    .grabber::before {
      background: CanvasText;
    }
  }
`;

/** The styles every popover class needs: the layer (placement, motion, sheet), the panel and the sheet controls. */
export const popoverBaseStyles: readonly CSSResultGroup[] = Object.freeze([popoverStyles, popoverPanelStyles, popoverSheetStyles]);
