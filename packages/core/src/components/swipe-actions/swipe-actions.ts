import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { findRowOwner, type GlassRowBase } from '../../bases/row-base';
import { resolveSetting } from '../../config/resolve';
import { devWarn } from '../../config/dev';
import { DragTracker, type DragState } from '../../gestures/drag-tracker';
import { flingTarget } from '../../gestures/fling';
import { rubberBand } from '../../gestures/rubber-band';
import { WHEEL_IDLE_MS, WHEEL_LINE_PX } from '../../gestures/scroll';
import { project } from '../../gestures/thresholds';
import { VelocityTracker } from '../../gestures/velocity';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassButton } from '../button/button';
import { swipeActionsStyles } from './swipe-actions.styles';

/** The side of the row an action is on: `leading` is the inline start, `trailing` the inline end. */
export type GlassSwipeEdge = 'leading' | 'trailing';

/** Which side is revealed: none, or the leading or the trailing actions. */
export type GlassSwipeOpen = '' | GlassSwipeEdge;

/** Where a full swipe runs the outermost action: on both sides, on one, or nowhere. */
export type GlassSwipeFull = 'both' | 'leading' | 'trailing' | 'none';

/** What `glass-swipe-action` reports: the action that was chosen, its side, and whether a full swipe chose it. */
export interface GlassSwipeActionDetail {
  action: HTMLElement;
  edge: GlassSwipeEdge;
  fullSwipe: boolean;
}

/** What `glass-swipe-toggle` reports: the side that is open now (`''` is closed) and the one before. */
export interface GlassSwipeToggleDetail {
  open: GlassSwipeOpen;
  previous: GlassSwipeOpen;
}

/** The motion channel of the offset of the row in logical px: positive reveals the leading side, negative the trailing side. */
const OFFSET = '--glass-swipe-offset';

/** The fraction of the row width that arms a full swipe, when the token cannot be read (its value, S14). */
const FALLBACK_THRESHOLD = 0.6;

/** The size in px of the area in which a drag towards a side without actions stretches. */
const EMPTY_SIDE_BAND = 120;

/** The size in px a side with actions stretches over when a full swipe is off. */
const STRETCH_MAX = 160;

/** The opacity the revealed actions fade in from under Reduce Motion (the row jumps to rest; Q12). */
const FADE_FROM = 0.4;

/** The travel in px a wheel stream must add up to before it is called horizontal or vertical (the slop of `DragTracker`). */
const WHEEL_SLOP = 10;

/** Wheel events further apart than this in ms are a finger that paused, not the momentum of a flick (events come every 8 to 16 ms). */
const MOMENTUM_GAP_MS = 32;

/** Momentum: a delta this fraction of the peak, after at least `MOMENTUM_EVENTS` shrinking ones, means the finger has lifted. */
const MOMENTUM_DECAY = 0.85;
const MOMENTUM_EVENTS = 2;

/** A wheel delta of at least this many px, repeated unchanged (or the first of a stream), is a mouse notch, not a trackpad. */
const DISCRETE_STEP_PX = 50;

/** A wheel that starts on one of these is theirs: text to edit (the horizontal scrollers are checked by `wheelScrolls`). */
const WHEEL_OWN = 'input, textarea, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"]';

/** What the rows of one list (or document) share about a wheel stream: the verdict of a stream that was declined, and who holds a stream. */
interface WheelScope {
  declined: boolean;
  holder: object | null;
  timer: ReturnType<typeof setTimeout> | undefined;
}

let wheelScopes: WeakMap<object, WheelScope> | undefined;

/** The shared memory of the wheel streams of a row owner: created on first use, so importing this file does nothing (Q24). */
function wheelScope(key: object): WheelScope {
  wheelScopes ??= new WeakMap();
  let scope = wheelScopes.get(key);
  if (!scope) {
    scope = { declined: false, holder: null, timer: undefined };
    wheelScopes.set(key, scope);
  }
  return scope;
}

/** Keeps the verdict of a stream until `WHEEL_IDLE_MS` after its last event. */
function touchWheelScope(scope: WheelScope): void {
  clearTimeout(scope.timer);
  scope.timer = setTimeout(() => {
    scope.declined = false;
    scope.holder = null;
  }, WHEEL_IDLE_MS);
}

/** True when the wheel event is one that moves along the inline axis, whatever the vertical part. */
function isHorizontal(dx: number, dy: number): boolean {
  return dx !== 0 && Math.abs(dx) >= Math.abs(dy);
}

/** True when the wheel goes over something in the row that is its own: a field, or a horizontal scroller that can still move that way. */
function wheelScrolls(path: readonly EventTarget[], row: Element, dx: number): boolean {
  for (const node of path) {
    if (node === row) return false;
    if (!(node instanceof HTMLElement)) continue;
    if (node.matches(WHEEL_OWN)) return true;
    if (dx === 0 || node.scrollWidth <= node.clientWidth) continue;
    const style = getComputedStyle(node);
    if (style.overflowX !== 'scroll' && style.overflowX !== 'auto') continue;
    const max = node.scrollWidth - node.clientWidth;
    const rtl = style.direction === 'rtl';
    // `scrollLeft` is 0 at the start and negative towards the end in right-to-left text.
    if (dx > 0 ? node.scrollLeft < (rtl ? 0 : max) - 1 : node.scrollLeft > (rtl ? -max : 0) + 1) return true;
  }
  return false;
}

/** A press that starts on one of these is theirs: a field to type in, or a control that is dragged itself. */
const OWN_DRAG = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="switch"], [role="spinbutton"], [role="textbox"], [role="searchbox"], [role="combobox"]';
const OWN_DRAG_ROLES: readonly string[] = ['slider', 'switch', 'spinbutton', 'textbox', 'searchbox', 'combobox'];

/** What the swipe actions need of the row they sit in (the row base, S13 and S14). */
type SwipeRow = GlassRowBase;

/** True when the press started on something that handles its own drag or typing, on the way from the target to the row. */
function startsOnOwnDrag(path: readonly EventTarget[], row: Element): boolean {
  for (const node of path) {
    if (node === row) return false;
    if (!(node instanceof Element)) continue;
    if (node.matches(OWN_DRAG)) return true;
    // The role of a glass element is on its `ElementInternals`, unless the author gave one.
    const role = (node as unknown as { internals?: ElementInternals }).internals?.role;
    if (node.localName.startsWith('glass-') && role != null && OWN_DRAG_ROLES.includes(role)) return true;
  }
  return false;
}

/**
 * Swipe actions (C3-04): the buttons a swipe of a list row reveals, like the SwiftUI `.swipeActions` modifier. Put one
 * `glass-swipe-actions` in the `swipe-actions` slot of a `glass-list-row`. Its children are the actions: `glass-button` (or a
 * native `<button>`) with `slot="leading"` for the inline-start side and `slot="trailing"` for the inline-end side. The first
 * action of a side is the outermost, next to the edge of the row, like SwiftUI.
 *
 * ```html
 * <glass-list-row>
 *   Inbox message
 *   <glass-swipe-actions slot="swipe-actions">
 *     <glass-button slot="leading">Unread</glass-button>
 *     <glass-button slot="trailing" button-role="destructive">Delete</glass-button>
 *     <glass-button slot="trailing">Flag</glass-button>
 *   </glass-swipe-actions>
 * </glass-list-row>
 * ```
 *
 * Pointer: the row follows the pointer 1:1 along the inline axis (touch, pen or mouse; vertical scrolling keeps working).
 * Up to the width of the actions it is 1:1. Past it, a side that allows a full swipe stays 1:1 up to the width of the row;
 * other sides stretch with resistance (a rubber band), and a side without actions stretches a little and comes back. In
 * right-to-left text the sides are mirrored: `leading` is on the right. On release the row rests where the position and the
 * velocity say: closed, open (the width of the actions), or, with a full swipe, out. The rest is a spring (`spring.snappy`).
 * Reduce Motion (Q12): the drag still follows the pointer 1:1, but the settle has no travel and no bounce: the row jumps to its
 * rest position and the actions it reveals fade in. `motion="none"` jumps without the fade. The `gestures` setting turns the pointer swipe
 * off; the keyboard and `show()` still work. A disabled row has no swipe. A press that starts on a field or a slider inside
 * the row is theirs and does not swipe.
 *
 * Full swipe (`full-swipe`, default `both`, like Apple's `allowsFullSwipe`): past `--glass-size-swipe-full-threshold` of the
 * row width (0.6, our own value), or released with a fast fling past the open width, the outermost action fills the revealed
 * width (custom state `full-swipe`). On release the element calls `click()` on that action, so it is a native click like any
 * other, and the row slides out. The app removes the row in its click handler (for example with `row.exit()`). A row that is
 * still in the page after the slide settles closes again. An action that is disabled makes that side a normal swipe.
 *
 * Open: `open` (`leading` or `trailing`, reflected) tells which side is revealed. Set it, or call `show(edge)` and `close()`
 * (they return a promise that resolves when the row has settled). Only one row of a list is open: opening one closes the
 * others of the same list. A press outside the row, a scroll of an ancestor, the focus leaving the row or a tap on the content
 * of the open row closes it (that tap does not activate the row). Activating an action, by pointer or keyboard, fires its
 * native click and then closes the row.
 *
 * Keyboard (P11): with focus on the row (or on something in its content that does not use the arrow keys itself), ArrowRight
 * and ArrowLeft do what the same swipe would: ArrowLeft in left-to-right text reveals the trailing actions, ArrowRight the
 * leading ones (mirrored in right-to-left text), and focus moves to the outermost action. The opposite key closes the row. The
 * list uses only the vertical arrows, so these keys are free. Inside the actions Tab, Shift+Tab and the arrow keys move between
 * them, Enter and Space activate, Escape closes the row and returns focus to it, and focus leaving the row closes it. When a
 * row closes while focus is in one of its actions (a scroll, `close()`, another row opening), focus moves to the row first. A
 * static row (no Tab stop of its own, a row of a list without selection, enabled and without a disclosure) that has actions gets
 * `tabindex="0"` so the keyboard can reach it; the element takes it away again when the row is disabled, the list becomes
 * selectable or a disclosure is added, and only when it added it. The element that takes focus (the row, or the button of an
 * action row) gets `aria-keyshortcuts` with the keys that open a side that exists (ArrowRight and ArrowLeft, mirrored in
 * right-to-left text).
 *
 * Assistive technology: the closed actions stay in the accessibility tree, so a touch screen reader can reach them. They are
 * only out of the Tab order (`tabindex="-1"` on the actions, given back when the side opens) and behind the opaque row. Moving
 * focus to a closed action, as a screen reader does, reveals its side. Both sides are a `group` named by `label`. Exception: in
 * a selectable list the row is an `option`, whose name comes from its content and which holds no controls (APG), so there the
 * closed sides stay `inert` and only the revealed side is a named group; the keyboard path is the way in.
 *
 * Trackpad (macOS): a two-finger horizontal swipe is a stream of `wheel` events with `deltaX`. It swipes the row like the
 * pointer (1:1, then the rest by position and velocity, full swipe included) when its events add up to 10 px and the horizontal
 * part is the bigger one (|deltaX| > |deltaY|), and there is something to do (a side with actions in that direction, or an open
 * row to close). Only the events of such a stream are `preventDefault()`ed; a vertical stream is declined for the whole list
 * (no other row takes it when the cursor crosses rows) until 120 ms of quiet, and rows without actions, `ctrl` + wheel (pinch),
 * and a wheel over a field or a horizontal scroller in the row that can still move that way are left alone. macOS goes on
 * sending wheel events after the fingers lift (momentum): when the deltas shrink from their peak, the row is released there with
 * the velocity of the finger, only the travel of the finger can make a full swipe, and the rest of the stream is swallowed
 * (also while a full swipe runs) until 120 ms of quiet. Without momentum a stream ends after a pause of `WHEEL_IDLE_MS` and
 * the release uses the velocity of its last deltas. Lines and pages are converted to px. A shift + mouse wheel is also `deltaX`
 * and works the same. The `gestures` setting turns it off with the pointer swipe; right-to-left text mirrors it; Reduce Motion
 * rests like the pointer swipe (a jump and a fade, no spring).
 *
 * Events: the action is a native `click` on its button, and a full swipe calls `click()` on it. After that click the element
 * fires `glass-swipe-action` (owner exception to P6, 2026-12-23), once per chosen action, by tap, key or full swipe. It is not
 * cancelable: the click has happened. `glass-swipe-toggle` fires once when `open` changes (also through `show()`, `close()`, a
 * key or a swipe), never during a drag. `toggle` is not used: the native `ToggleEvent` has no place for the side.
 *
 * @fires glass-swipe-action - Owner exception to P6 (2026-12-23): the native click says that a button was pressed but not which side it is on or that a full swipe did it. Fires after the click of the chosen action. Detail: { action, edge, fullSwipe }.
 * @fires glass-swipe-toggle - No native event reports which side of a row is open: toggle (ToggleEvent) only knows open and closed, and is for popovers and details. Fires once when open changes, not during a drag. Detail: { open, previous }.
 *
 * @example
 * // swipe.addEventListener('click', (event) => { if (event.target.matches('[slot=trailing]')) row.exit(); });
 *
 * @tagname glass-swipe-actions
 *
 * @slot leading - Actions revealed on the inline-start side. The first one is next to the edge.
 * @slot trailing - Actions revealed on the inline-end side. The first one is next to the edge.
 *
 * @csspart leading - The group of the leading actions.
 * @csspart trailing - The group of the trailing actions.
 *
 * @cssstate dragging - A pointer is dragging the row.
 * @cssstate full-swipe - The row is pulled past the full swipe threshold: the outermost action fills the revealed width.
 * @cssstate platform-ios - The resolved platform is iOS (the one of the row).
 * @cssstate platform-macos - The resolved platform is macOS (the one of the row).
 *
 * @attr {boolean} gestures - `off` turns the pointer swipe off (setting). The keyboard still works.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-drag - Motion override of the settle after a drag (setting).
 */
export class GlassSwipeActions extends GlassElement {
  static tagName = 'glass-swipe-actions';

  /** @internal The elements the actions are made of. `define()` registers them first (G26-e). */
  static dependencies = [GlassButton];

  static override styles = [swipeActionsStyles];

  /** Nothing in the shadow tree takes focus; the actions are light DOM children with their own focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /**
   * `drag` is the settle after a pointer release, with the velocity of the finger. `state` is the settle after `show()`,
   * `close()`, a key or a change of `open`. The offset is movement: under Reduce Motion it never travels (a jump), and the actions
   * it reveals fade in (`state`, on the opacity of this element).
   */
  static motion: MotionMap = {
    drag: { token: 'spring.snappy', movement: [OFFSET] },
    state: { token: 'spring.snappy', interruptible: true, movement: [OFFSET] },
  };

  /** Which side is revealed: `''` (closed), `leading` or `trailing`. */
  @property({ reflect: true, converter: { fromAttribute: (value: string | null) => value ?? '', toAttribute: (value: string) => value || null } })
  accessor open: GlassSwipeOpen = '';

  /** Which sides run a full swipe: `both` (default), `leading`, `trailing` or `none`. */
  @property({ attribute: 'full-swipe' })
  accessor fullSwipe: GlassSwipeFull = 'both';

  /** The accessible name of the group of revealed actions. */
  @property()
  accessor label = 'Actions';

  readonly #motion = new MotionController(this);

  #row: SwipeRow | null = null;
  #boundRow: SwipeRow | null = null;
  #ready = false;
  #hasLeading = false;
  #hasTrailing = false;
  /** The offset now, in logical px: positive reveals the leading side. */
  #pos = 0;
  /** The offset when the drag began. */
  #base = 0;
  /** -1 in right-to-left text, else 1. Read when an interaction starts. */
  #sign = 1;
  #widthLeading = 0;
  #widthTrailing = 0;
  #rowWidth = 0;
  #dragging = false;
  #committing = false;
  #pumping = false;
  #watching = false;
  #warned = false;
  #tabindexAdded = false;
  #waiting = false;
  /** The element that carries our `aria-keyshortcuts`, and the value we wrote. */
  #shortcutOn: Element | null = null;
  #shortcutValue = '';
  /** The actions that got `tabindex="-1"` from us while their side is closed. */
  readonly #tabindexMinus = new WeakSet<Element>();
  #rowObserver: MutationObserver | undefined;
  /** The velocity of a release, for the settle that the change of `open` starts. */
  #expect: { velocity: number } | null = null;
  #settled: Promise<void> = Promise.resolve();
  #observer: ResizeObserver | undefined;

  /** The platform in use: the one of the row (which takes its list's). */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return this.#row?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /**
   * Reveals the actions of a side. Resolves when the row has settled. Nothing happens when the side has no actions.
   *
   * @param edge - `leading` or `trailing`.
   */
  async show(edge: GlassSwipeEdge): Promise<void> {
    if (this.#actions(edge).length === 0) return;
    this.open = edge;
    await this.updateComplete;
    await this.#settled;
  }

  /** Closes the row. Resolves when the row has settled. */
  async close(): Promise<void> {
    this.open = '';
    await this.updateComplete;
    await this.#settled;
  }

  override connectedCallback(): void {
    this.#bindRow();
    super.connectedCallback();
    this.#observer = new ResizeObserver(() => this.#remeasure());
    if (this.hasUpdated) {
      // Put back in the page (moved): the row starts at rest, so it is drawn open again if it was open.
      this.#observeSides();
      // The tab stop and the shortcuts were taken away when it left the page.
      this.requestUpdate();
      queueMicrotask(() => (this.isConnected ? this.#jumpToOpen() : undefined));
    }
  }

  #observeSides(): void {
    for (const side of this.renderRoot.querySelectorAll('.side')) this.#observer?.observe(side);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#watch(false);
    this.#unbindRow();
    this.#ready = false;
    this.#dragging = false;
    this.#committing = false;
    this.#pumping = false;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('open') && this.open !== '' && this.open !== 'leading' && this.open !== 'trailing') {
      devWarn(`<glass-swipe-actions> ignores open="${this.open}": use "leading", "trailing" or nothing.`);
      this.open = '';
    }
    // A side that closes must not keep the focus: it would be dropped to the body when the side goes inert (or stay on a
    // button that is behind the row). Done before the render, so before anything is inert.
    if (changed.has('open')) {
      const edge = this.#focusedEdge();
      if (edge !== null && edge !== this.open) this.#focusRow();
    }
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#observeSides();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#bindRow();
    this.#ensureFocusable();
    this.#syncActionTabindex();
    this.#syncShortcuts();
    if (changed.has('open')) {
      const previous = (changed.get('open') as GlassSwipeOpen | undefined) ?? '';
      if (this.#ready && previous !== this.open) {
        this.dispatchEvent(new CustomEvent<GlassSwipeToggleDetail>('glass-swipe-toggle', { detail: { open: this.open, previous }, bubbles: true, composed: true }));
      }
      this.#watch(this.open !== '');
      if (this.open !== '') this.#closeOthers();
      if (!this.#dragging && !this.#committing) {
        const expect = this.#expect;
        this.#expect = null;
        if (this.#ready) this.#settleToOpen(expect?.velocity);
        else this.#jumpToOpen();
      }
    }
    this.#ready = true;
  }

  protected override render(): TemplateResult {
    // The closed sides stay in the accessibility tree, so a touch screen reader can reach them: they are behind the opaque row and
    // out of the Tab order (`#syncActionTabindex`), and focusing one reveals its side. In a selectable list the row is an option:
    // its name comes from its content and it holds no controls, so there the closed sides are `inert`, and only the revealed side
    // is a named group (an inert group would still lend its name to the option).
    const option = this.#isOption();
    const side = (edge: GlassSwipeEdge): { inert: boolean; role: string | typeof nothing; label: string | typeof nothing } => {
      const inert = option && this.open !== edge;
      return { inert, role: inert ? nothing : 'group', label: inert ? nothing : this.label };
    };
    const leading = side('leading');
    const trailing = side('trailing');
    return html`<div class="side leading" part="leading" role=${leading.role} aria-label=${leading.label} ?hidden=${!this.#hasLeading} ?inert=${leading.inert}><div class="actions"><slot name="leading" @slotchange=${this.#onSlot}></slot></div></div><div class="side trailing" part="trailing" role=${trailing.role} aria-label=${trailing.label} ?hidden=${!this.#hasTrailing} ?inert=${trailing.inert}><div class="actions"><slot name="trailing" @slotchange=${this.#onSlot}></slot></div></div>`;
  }

  /** True when the row is an option of a selectable list. */
  #isOption(): boolean {
    const row = this.#row;
    return row !== null && findRowOwner(row)?.rowsSelectable === true;
  }

  // --- The row. ---

  #bindRow(): void {
    const parent = this.parentElement as (HTMLElement & Partial<GlassRowBase>) | null;
    const row = parent && typeof parent._setSwipeOffset === 'function' && parent._supportsSwipeActions === true ? (parent as SwipeRow) : null;
    this.#row = row;
    if (!row && parent && parent.localName.includes('-') && !customElements.get(parent.localName)) {
      // The row is not defined yet: bind it when it is (the drag tracker looks for the row on the next update).
      if (!this.#waiting) {
        this.#waiting = true;
        void customElements.whenDefined(parent.localName).then(() => {
          this.#waiting = false;
          if (!this.isConnected) return;
          this.#bindRow();
          this.requestUpdate();
        });
      }
    } else if (!row && !this.#warned) {
      this.#warned = true;
      devWarn('<glass-swipe-actions> belongs in the swipe-actions slot of a glass-list-row. It does nothing elsewhere.');
    }
    if (row === this.#boundRow) return;
    this.#unbindRow();
    this.#boundRow = row;
    row?.addEventListener('keydown', this.#onRowKey);
    row?.addEventListener('focusout', this.#onFocusOut);
    row?.addEventListener('focusin', this.#onRowFocusIn);
    row?.addEventListener('wheel', this.#onWheel, { passive: false });
    // The tab stop and the shortcuts depend on the row: disabled, a disclosure, the tabindex the list sets, the direction.
    this.#rowObserver ??= new MutationObserver(() => this.#rowChanged());
    if (row) {
      this.#rowObserver.observe(row, { attributes: true, attributeFilter: ['disabled', 'accessory', 'tabindex', 'dir'] });
      // The button of an action row exists once the row has rendered.
      void row.updateComplete.then(() => (this.isConnected && this.#row === row ? this.#syncShortcuts() : undefined));
    }
    if (this.open !== '') this.#watch(true);
  }

  #unbindRow(): void {
    const row = this.#boundRow;
    this.#rowObserver?.disconnect();
    if (!row) return;
    row.removeEventListener('keydown', this.#onRowKey);
    row.removeEventListener('focusout', this.#onFocusOut);
    row.removeEventListener('focusin', this.#onRowFocusIn);
    row.removeEventListener('wheel', this.#onWheel);
    if (this.#wheel) clearTimeout(this.#wheel.timer);
    this.#wheel = null;
    clearTimeout(this.#swallow);
    this.#swallow = undefined;
    this.#watch(false);
    row._setSwipeOffset?.(null);
    if (this.#tabindexAdded && row.getAttribute('tabindex') === '0') row.removeAttribute('tabindex');
    this.#tabindexAdded = false;
    this.#removeShortcuts();
    this.#boundRow = null;
  }

  /** Something about the row changed that the tab stop, the shortcuts or the inert sides depend on. */
  #rowChanged(): void {
    const row = this.#row;
    if (!row || !this.isConnected) return;
    this.#ensureFocusable();
    // The button of an action row is in the shadow tree of the row: wait for it.
    void row.updateComplete.then(() => (this.isConnected && this.#row === row ? this.#syncShortcuts() : undefined));
    // The list became selectable (or stopped being): the row is an option or not, and the sides are inert or not.
    this.requestUpdate();
  }

  /**
   * A static row has no Tab stop (S13-h), so the keyboard could not reach its actions. It gets `tabindex="0"`, unless the list
   * roves the focus of its rows, the row already has a Tab stop (an attribute, or the button of a disclosure row) or it is disabled.
   * It is re-checked when the row changes. Only a `tabindex` that we added is taken away again. A list that became selectable owns
   * the attribute from then on (it writes the roving value), so it is left alone.
   */
  #ensureFocusable(): void {
    const row = this.#row;
    if (!row) return;
    const has = this.#hasLeading || this.#hasTrailing;
    if (findRowOwner(row)?.rowsSelectable === true) {
      this.#tabindexAdded = false;
      return;
    }
    const free = !row.disabled && row.accessory !== 'disclosure';
    if (has && free && !row.hasAttribute('tabindex')) {
      row.setAttribute('tabindex', '0');
      this.#tabindexAdded = true;
    } else if (this.#tabindexAdded && (!has || !free)) {
      if (row.getAttribute('tabindex') === '0') row.removeAttribute('tabindex');
      this.#tabindexAdded = false;
    }
  }

  /** The element that takes the focus of the row: the row, or the native button of an action row. */
  #focusTarget(): HTMLElement | null {
    const row = this.#row;
    if (!row) return null;
    if (row.hasAttribute('tabindex')) return row;
    return row.shadowRoot?.querySelector<HTMLElement>('.action') ?? null;
  }

  /** `aria-keyshortcuts` on the focus target: the keys that open a side that exists (what a left or right swipe does, RTL-aware). */
  #syncShortcuts(): void {
    const row = this.#row;
    const target = this.#focusTarget();
    let value = '';
    if (row && target && !row.disabled && (this.#hasLeading || this.#hasTrailing)) {
      const rtl = getComputedStyle(row).direction === 'rtl';
      const keys: string[] = [];
      // In left-to-right text ArrowRight opens the leading side and ArrowLeft the trailing one; right-to-left mirrors it.
      if (this.#hasLeading) keys.push(rtl ? 'ArrowLeft' : 'ArrowRight');
      if (this.#hasTrailing) keys.push(rtl ? 'ArrowRight' : 'ArrowLeft');
      value = keys.sort().join(' ');
    }
    if (this.#shortcutOn && (this.#shortcutOn !== target || value === '')) this.#removeShortcuts();
    if (!target || value === '') return;
    const current = target.getAttribute('aria-keyshortcuts');
    // An `aria-keyshortcuts` of the app stays.
    if (current !== null && !(this.#shortcutOn === target && current === this.#shortcutValue)) return;
    if (current !== value) target.setAttribute('aria-keyshortcuts', value);
    this.#shortcutOn = target;
    this.#shortcutValue = value;
  }

  #removeShortcuts(): void {
    const target = this.#shortcutOn;
    if (target && target.getAttribute('aria-keyshortcuts') === this.#shortcutValue) target.removeAttribute('aria-keyshortcuts');
    this.#shortcutOn = null;
    this.#shortcutValue = '';
  }

  /** Closed actions are out of the Tab order (`tabindex="-1"`, only where the app set none); the revealed side gets it back. */
  #syncActionTabindex(): void {
    for (const edge of ['leading', 'trailing'] as const) {
      const closed = this.open !== edge;
      for (const action of this.#actions(edge)) {
        if (closed) {
          if (action.hasAttribute('tabindex')) continue;
          action.setAttribute('tabindex', '-1');
          this.#tabindexMinus.add(action);
        } else if (this.#tabindexMinus.has(action)) {
          if (action.getAttribute('tabindex') === '-1') action.removeAttribute('tabindex');
          this.#tabindexMinus.delete(action);
        }
      }
    }
  }

  /** The side of the action that holds the focus (or the element in it), or `null` when the focus is not in an action. */
  #focusedEdge(): GlassSwipeEdge | null {
    const root = this.getRootNode() as Document | ShadowRoot;
    const active = root.activeElement;
    return active ? this.#edgeOf(active) : null;
  }

  /** The side an element is in: it is an action or inside one. */
  #edgeOf(node: Element): GlassSwipeEdge | null {
    for (let current: Element | null = node; current; current = current.parentElement) {
      if (current.parentElement === this) {
        const slot = current.getAttribute('slot');
        return slot === 'leading' || slot === 'trailing' ? slot : null;
      }
    }
    return null;
  }

  #actions(edge: GlassSwipeEdge): HTMLElement[] {
    return Array.from(this.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.getAttribute('slot') === edge);
  }

  readonly #onSlot = (): void => {
    this.#hasLeading = this.#actions('leading').length > 0;
    this.#hasTrailing = this.#actions('trailing').length > 0;
    this.requestUpdate();
    void this.updateComplete.then(() => this.#remeasure());
  };

  // --- Measuring and drawing. ---

  /** Reads the widths of the sides and of the row, and the direction. Call it before an interaction. */
  #measure(): void {
    const row = this.#row;
    const leading = this.renderRoot.querySelector<HTMLElement>('.leading');
    const trailing = this.renderRoot.querySelector<HTMLElement>('.trailing');
    // The widths are the natural ones: the stretch of a long swipe is taken off for the moment.
    const stretch = [this.style.getPropertyValue('--_reveal-leading'), this.style.getPropertyValue('--_reveal-trailing')];
    this.style.removeProperty('--_reveal-leading');
    this.style.removeProperty('--_reveal-trailing');
    this.#widthLeading = this.#actions('leading').length > 0 && leading ? leading.getBoundingClientRect().width : 0;
    this.#widthTrailing = this.#actions('trailing').length > 0 && trailing ? trailing.getBoundingClientRect().width : 0;
    if (stretch[0]) this.style.setProperty('--_reveal-leading', stretch[0]);
    if (stretch[1]) this.style.setProperty('--_reveal-trailing', stretch[1]);
    this.#rowWidth = row?.getBoundingClientRect().width ?? 0;
    this.#sign = row && getComputedStyle(row).direction === 'rtl' ? -1 : 1;
  }

  /** The actions changed size while the row rests: it keeps showing them whole. */
  #remeasure(): void {
    if (this.#dragging || this.#committing || this.#motion.isRunning() || !this.isConnected) return;
    this.#measure();
    const target = this.#restOffset(this.open);
    if (Math.abs(target - this.#pos) > 0.5) this.#jump(target);
  }

  /** Where the row rests for an `open` value, in logical px. */
  #restOffset(open: GlassSwipeOpen): number {
    if (open === 'leading') return this.#widthLeading;
    if (open === 'trailing') return -this.#widthTrailing;
    return 0;
  }

  /** Draws the row at a logical offset. */
  #setPos(position: number): void {
    this.#pos = position;
    this.#row?._setSwipeOffset(position * this.#sign);
    // glass-allow-value: the width that the swipe has revealed so far, measured from the pointer, not a design value
    this.style.setProperty('--_reveal-leading', `${Math.max(position, 0)}px`);
    // glass-allow-value: the width that the swipe has revealed so far, measured from the pointer, not a design value
    this.style.setProperty('--_reveal-trailing', `${Math.max(-position, 0)}px`);
    this.setCustomState('full-swipe', this.#armed(position) !== null);
  }

  /** The side whose full swipe is armed at this offset, or `null`. */
  #armed(position: number): GlassSwipeEdge | null {
    const limit = this.#threshold() * this.#rowWidth;
    if (this.#rowWidth <= 0) return null;
    if (position > 0 && position >= limit && this.#fullAllowed('leading')) return 'leading';
    if (position < 0 && -position >= limit && this.#fullAllowed('trailing')) return 'trailing';
    return null;
  }

  #threshold(): number {
    const value = parseFloat(getComputedStyle(this).getPropertyValue('--glass-size-swipe-full-threshold'));
    return Number.isFinite(value) && value > 0 && value <= 1 ? value : FALLBACK_THRESHOLD;
  }

  /** True when a full swipe may run on this side: `full-swipe` allows it, there is an action and it is not disabled. */
  #fullAllowed(edge: GlassSwipeEdge): boolean {
    if (this.fullSwipe !== 'both' && this.fullSwipe !== edge) return false;
    const outer = this.#actions(edge)[0] as (HTMLElement & { disabled?: boolean }) | undefined;
    return outer !== undefined && outer.disabled !== true && !outer.hasAttribute('disabled');
  }

  /** The offset a pointer position gives: 1:1 inside the range, a rubber band past it. */
  #constrain(raw: number): number {
    const row = this.#rowWidth;
    const lead = this.#widthLeading > 0 ? (this.#fullAllowed('leading') ? row : this.#widthLeading) : 0;
    const trail = this.#widthTrailing > 0 ? (this.#fullAllowed('trailing') ? row : this.#widthTrailing) : 0;
    if (raw > lead) return lead + rubberBand(raw - lead, this.#widthLeading > 0 ? Math.min(row, lead === row ? row : STRETCH_MAX) : Math.min(row, EMPTY_SIDE_BAND));
    if (raw < -trail) return -trail - rubberBand(-trail - raw, this.#widthTrailing > 0 ? Math.min(row, trail === row ? row : STRETCH_MAX) : Math.min(row, EMPTY_SIDE_BAND));
    return raw;
  }

  // --- Settling. ---

  /** Moves the row to an offset without animation. */
  #jump(position: number): void {
    this.#motion.track({ [OFFSET]: position });
    this.#setPos(position);
  }

  #jumpToOpen(): void {
    this.#measure();
    this.#jump(this.#restOffset(this.open));
  }

  #settleToOpen(velocity?: number): void {
    this.#measure();
    const target = this.#restOffset(this.open);
    if (Math.abs(target - this.#currentPos()) < 0.5 && !this.#motion.isRunning()) {
      this.#jump(target);
      return;
    }
    this.#settled = this.#animate(target, velocity);
  }

  #currentPos(): number {
    return this.#motion.current(OFFSET) ?? this.#pos;
  }

  /** Springs the row to an offset. A velocity (px/s, logical) is the release of a drag, else it is a plain settle. */
  #animate(target: number, velocity?: number): Promise<void> {
    // Reduce Motion (Q12): no travel and no bounce. The row jumps to rest and the actions it reveals fade in.
    if (this.#motion.modeFor(velocity === undefined ? 'state' : 'drag') === 'reduced') return this.#fadeTo(target);
    const done =
      velocity === undefined
        ? this.#motion.run('state', { [OFFSET]: target })
        : this.#motion.release({ [OFFSET]: target }, { [OFFSET]: velocity });
    this.#setPos(this.#currentPos());
    this.#pump();
    return done.then(() => {
      if (this.isConnected) this.#setPos(this.#currentPos());
    });
  }

  /** Reduce Motion: the row jumps to the rest offset; what that reveals fades in on the `state` key (the actions of this element). */
  #fadeTo(target: number): Promise<void> {
    const from = this.#currentPos();
    this.#jump(target);
    // Closing reveals nothing: the actions are behind the row again.
    if (target === 0 || Math.abs(target - from) < 0.5) return Promise.resolve();
    return this.#motion.run('state', { opacity: 1 }, { from: { opacity: FADE_FROM } }).then(() => undefined);
  }

  /** Copies the animated offset to the row on every frame while the motion runs. */
  #pump(): void {
    if (this.#pumping) return;
    this.#pumping = true;
    const tick = (): void => {
      if (!this.isConnected) {
        this.#pumping = false;
        return;
      }
      this.#setPos(this.#currentPos());
      if (this.#motion.isRunning()) requestAnimationFrame(tick);
      else this.#pumping = false;
    };
    requestAnimationFrame(tick);
  }

  // --- The pointer. ---

  #shouldStart(event: PointerEvent): boolean {
    const row = this.#row;
    if (!row || row.disabled || this.#committing) return false;
    if (!this.#hasLeading && !this.#hasTrailing) return false;
    const path = event.composedPath();
    // A press on a revealed action is a press on a button. Fields and sliders in the row keep their own drag.
    if (path.includes(this)) return false;
    return !startsOnOwnDrag(path, row);
  }

  #onDragStart(_state: DragState): void {
    this.#dragging = true;
    this.setCustomState('dragging', true);
    this.#measure();
    // A settle that is still running hands over where it is.
    this.#base = this.#currentPos();
  }

  #onDragMove(state: DragState): void {
    if (!this.#dragging) return;
    const position = this.#constrain(this.#base + state.dx * this.#sign);
    this.#motion.track({ [OFFSET]: position });
    this.#setPos(position);
  }

  #onDragEnd(state: DragState): void {
    this.#release(state.vx * this.#sign);
  }

  /**
   * The end of a pointer drag or of a wheel stream: the row rests where the position and the velocity (logical px/s) say.
   * `fling` false (the release of momentum): only the travel of the finger can arm a full swipe, not the speed.
   */
  #release(velocity: number, fling = true): void {
    if (!this.#dragging) return;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    const position = this.#pos;
    const projected = project(position, velocity);
    const limit = this.#threshold() * this.#rowWidth;
    // A full swipe: pulled past the threshold, or past the open width and flung far enough.
    for (const edge of ['leading', 'trailing'] as const) {
      const direction = edge === 'leading' ? 1 : -1;
      const open = edge === 'leading' ? this.#widthLeading : this.#widthTrailing;
      if (!this.#fullAllowed(edge) || this.#rowWidth <= 0) continue;
      if (position * direction >= limit || (fling && position * direction > open && projected * direction >= limit)) {
        this.#commit(edge, velocity);
        return;
      }
    }
    const points: number[] = [0];
    if (this.#widthLeading > 0) points.push(this.#widthLeading);
    if (this.#widthTrailing > 0) points.push(-this.#widthTrailing);
    const target = flingTarget(position, velocity, { snapPoints: points });
    const open: GlassSwipeOpen = target > 0 ? 'leading' : target < 0 ? 'trailing' : '';
    if (open === this.open) {
      this.#settled = this.#animate(target, velocity);
    } else {
      this.#expect = { velocity };
      this.open = open;
    }
  }

  #onDragCancel(): void {
    if (!this.#dragging) return;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    this.#settleToOpen(0);
  }

  /** A full swipe: the outermost action is clicked and the row slides out. A row that is still there afterwards closes again. */
  #commit(edge: GlassSwipeEdge, velocity: number): void {
    const outer = this.#actions(edge)[0];
    const row = this.#row;
    if (!outer || !row) return;
    this.#committing = true;
    this.open = edge;
    const target = (edge === 'leading' ? 1 : -1) * this.#rowWidth;
    const done = this.#animate(target, velocity);
    this.#settled = done;
    // A native click, like the one of a tap on the action, then `glass-swipe-action`. The app's handler may remove the row
    // (`row.exit()`). It waits one task: the drag tracker swallows the click that follows the release of a drag until then, and
    // that would be this one. `#committing` stays set until the click is done, in every motion mode (with `motion="none"` the
    // slide is over at once): the click listener of this element does not fire a second event, and the row does not close first.
    const clicked = new Promise<void>((resolve) => {
      setTimeout(() => {
        if (outer.isConnected) {
          outer.click();
          this.#fireAction(outer, edge, true);
        }
        resolve();
      }, 0);
    });
    void Promise.all([done, clicked]).then(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))).then(() => {
      this.#committing = false;
      if (!this.isConnected || !row.isConnected || this.#isLeaving(row)) return;
      void this.close();
    });
  }

  /** True while the row is exiting (`row.exit()` fades and shrinks it): it must not slide back. */
  #isLeaving(row: Element): boolean {
    try {
      return row.matches(':state(revealing)');
    } catch {
      return false;
    }
  }

  // --- Closing. ---

  /** While open: a press outside, a scroll of an ancestor and a tap on the row close it. */
  #watch(on: boolean): void {
    if (on === this.#watching) return;
    this.#watching = on;
    const row = this.#boundRow ?? this.#row;
    if (on) {
      document.addEventListener('pointerdown', this.#onDocumentDown, true);
      document.addEventListener('scroll', this.#onScroll, true);
      row?.addEventListener('click', this.#onRowClick as EventListener, true);
    } else {
      document.removeEventListener('pointerdown', this.#onDocumentDown, true);
      document.removeEventListener('scroll', this.#onScroll, true);
      row?.removeEventListener('click', this.#onRowClick as EventListener, true);
    }
  }

  readonly #onDocumentDown = (event: PointerEvent): void => {
    const row = this.#row;
    if (!row || this.#committing || event.composedPath().includes(row)) return;
    void this.close();
  };

  readonly #onScroll = (event: Event): void => {
    const row = this.#row;
    if (!row || this.#dragging || this.#committing) return;
    const target = event.target;
    if (target === document || (target instanceof Node && target.contains(row))) void this.close();
  };

  /** A tap on the content of the open row closes it and does not activate the row. */
  readonly #onRowClick = (event: MouseEvent): void => {
    if (this.open === '' || this.#committing || event.composedPath().includes(this)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void this.close();
  };

  /** Closes the other open swipe actions of the same list. */
  #closeOthers(): void {
    const row = this.#row;
    if (!row) return;
    const scope = findRowOwner(row) ?? row.parentElement;
    if (!scope) return;
    for (const other of scope.querySelectorAll<GlassSwipeActions>(this.localName)) {
      if (other !== this && other.open !== '') void other.close();
    }
  }

  // --- Events. ---

  /** `glass-swipe-action`: an action was chosen. Fired after the native click of the action. Not cancelable (the click is done). */
  #fireAction(action: HTMLElement, edge: GlassSwipeEdge, fullSwipe: boolean): void {
    this.dispatchEvent(new CustomEvent<GlassSwipeActionDetail>('glass-swipe-action', { detail: { action, edge, fullSwipe }, bubbles: true, composed: true }));
  }

  // --- The trackpad. ---

  /**
   * The wheel stream now: what its events added up to (px, physical), the logical travel of the finger, its velocity, and what
   * the momentum check follows. It is `claimed` once it is a swipe of this row; before that it only counts.
   */
  #wheel: {
    claimed: boolean;
    sx: number;
    sy: number;
    base: number;
    raw: number;
    timer: ReturnType<typeof setTimeout> | undefined;
    velocity: VelocityTracker;
    /** The biggest delta of the last rise, the velocity measured there, the size and time of the last delta, the shrinking ones since the peak. */
    peak: number;
    peakVelocity: number;
    prev: number;
    time: number;
    decaying: number;
    /** The last position (logical px) that the finger itself drove: momentum events after the peak never count. */
    finger: number;
    /** The size of the last delta, and whether the stream is a discrete wheel (lines, pages, big equal notches): it can reveal, never full swipe. */
    lastDx: number;
    discrete: boolean;
  } | null = null;

  /** Set while the rest of a swipe is swallowed (momentum after the finger lifted, a full swipe): until `WHEEL_IDLE_MS` of quiet. */
  #swallow: ReturnType<typeof setTimeout> | undefined;

  /**
   * A two-finger trackpad swipe is a stream of `wheel` events with `deltaX`. The stream counts its events first: when it adds
   * up to `WHEEL_SLOP` px and its horizontal part is the bigger one, and there is something to do (a side with actions that
   * way, or an open row to close), it is ours; the events before that are the travel it starts with. A vertical stream is
   * declined, for the whole list until `WHEEL_IDLE_MS` of quiet, so no other row takes it when the cursor crosses rows, and a
   * declined event is never `preventDefault()`ed. A wheel over a field or a horizontal scroller that can still move that way is
   * theirs, as a press is. Once ours every event is `preventDefault()`ed and moves the row 1:1 like the pointer.
   *
   * macOS keeps the wheel running after the fingers lift (momentum): the deltas shrink from their peak. That is the lift: the
   * row is released there with the velocity of the finger (measured at the peak), only its travel can make a full swipe, and the
   * rest of the stream is swallowed until quiet. The same happens after a full swipe, so leftover momentum never drags the row
   * open again. Without momentum the stream ends after a pause and the row rests with the velocity of the last deltas. A
   * shift + mouse wheel is also `deltaX`, and is treated the same.
   */
  readonly #onWheel = (event: WheelEvent): void => {
    const row = this.#row;
    if (!row || event.ctrlKey || event.defaultPrevented || row.disabled) return;
    if (!this.#hasLeading && !this.#hasTrailing) return;
    if (!resolveSetting(this, 'gestures')) return;
    const unitX = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? row.getBoundingClientRect().width : 1;
    const unitY = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? row.getBoundingClientRect().height : 1;
    const dx = event.deltaX * unitX;
    const dy = event.deltaY * unitY;
    const scope = wheelScope(findRowOwner(row) ?? row.ownerDocument);
    // The rest of a swipe that is over (momentum, a full swipe that is running): swallowed until quiet.
    if (this.#swallow !== undefined || this.#committing) {
      if (isHorizontal(dx, dy)) {
        event.preventDefault();
        this.#startSwallow();
        touchWheelScope(scope);
      }
      return;
    }
    let stream = this.#wheel;
    if (!stream && this.#dragging) return;
    if (scope.declined) {
      touchWheelScope(scope);
      return;
    }
    if (scope.holder !== null && scope.holder !== this) {
      // Another row of the list holds this swipe: the cursor has moved over this one. It is not ours, and nothing else scrolls.
      if (isHorizontal(dx, dy)) event.preventDefault();
      touchWheelScope(scope);
      return;
    }
    if (!stream) {
      this.#measure();
      stream = this.#wheel = { claimed: false, sx: 0, sy: 0, base: 0, raw: 0, timer: undefined, velocity: new VelocityTracker(), peak: 0, peakVelocity: 0, prev: 0, time: event.timeStamp, decaying: 0, finger: this.#pos, lastDx: 0, discrete: false };
    }
    // A mouse wheel: lines and pages, or pixel notches (big steps, equal one after the other, never a trackpad).
    if (dx !== 0 && !stream.discrete) {
      if (event.deltaMode !== 0 || (Math.abs(dx) >= DISCRETE_STEP_PX && (stream.lastDx === 0 || dx === stream.lastDx))) stream.discrete = true;
    }
    if (dx !== 0) stream.lastDx = dx;
    stream.sx += dx;
    stream.sy += dy;
    // The pointer moves opposite to the content: a positive deltaX is a swipe to the left.
    stream.raw = -stream.sx * this.#sign;
    stream.velocity.add(event.timeStamp, stream.raw, 0);
    if (!stream.claimed) {
      const decline = (): void => {
        scope.declined = true;
        touchWheelScope(scope);
        clearTimeout(stream!.timer);
        this.#wheel = null;
      };
      if (wheelScrolls(event.composedPath(), row, dx)) return decline();
      if (Math.max(Math.abs(stream.sx), Math.abs(stream.sy)) < WHEEL_SLOP) {
        this.#wheelTimer();
        return;
      }
      if (Math.abs(stream.sx) <= Math.abs(stream.sy)) return decline();
      const side: GlassSwipeEdge = stream.raw > 0 ? 'leading' : 'trailing';
      if (this.open === '' && (side === 'leading' ? this.#widthLeading : this.#widthTrailing) === 0) return decline();
      stream.claimed = true;
      scope.holder = this;
      this.#onDragStart({} as DragState);
      stream.base = this.#base;
      stream.time = event.timeStamp;
      stream.peak = stream.prev = Math.abs(dx);
      stream.peakVelocity = stream.velocity.velocity().x;
    } else if (dx === 0) {
      // A vertical event inside a stream that we hold: it neither moves the row nor scrolls.
      event.preventDefault();
      touchWheelScope(scope);
      this.#wheelTimer();
      return;
    } else {
      // Momentum: the deltas shrink from their peak, one after the other, with no pause between them.
      const size = Math.abs(dx);
      if (event.timeStamp - stream.time > MOMENTUM_GAP_MS || size > stream.prev) {
        stream.peak = size;
        stream.peakVelocity = stream.velocity.velocity().x;
        stream.decaying = 0;
      } else if (size < stream.prev) {
        stream.decaying += 1;
      }
      stream.prev = size;
      stream.time = event.timeStamp;
      if (stream.decaying >= MOMENTUM_EVENTS && size < stream.peak * MOMENTUM_DECAY) {
        event.preventDefault();
        clearTimeout(stream.timer);
        this.#wheel = null;
        this.#startSwallow();
        touchWheelScope(scope);
        // The row goes back to where the finger left it: the momentum travel since then is not the user's.
        this.#motion.track({ [OFFSET]: stream.finger });
        this.#setPos(stream.finger);
        this.#release(stream.peakVelocity, false);
        return;
      }
    }
    event.preventDefault();
    let position = this.#constrain(stream.base + stream.raw);
    // A discrete wheel only reveals: it never reaches the open width by more than the actions.
    if (stream.discrete) position = Math.min(this.#widthLeading, Math.max(-this.#widthTrailing, position));
    if (stream.decaying === 0) stream.finger = position;
    this.#motion.track({ [OFFSET]: position });
    this.#setPos(position);
    touchWheelScope(scope);
    this.#wheelTimer();
  };

  /** Swallows the horizontal wheel events of this row until `WHEEL_IDLE_MS` have passed without one. */
  #startSwallow(): void {
    clearTimeout(this.#swallow);
    this.#swallow = setTimeout(() => {
      this.#swallow = undefined;
    }, WHEEL_IDLE_MS);
  }

  #wheelTimer(): void {
    const stream = this.#wheel;
    if (!stream) return;
    clearTimeout(stream.timer);
    stream.timer = setTimeout(() => this.#endWheel(), WHEEL_IDLE_MS);
  }

  #endWheel(): void {
    const stream = this.#wheel;
    if (!stream) return;
    clearTimeout(stream.timer);
    this.#wheel = null;
    // A stream that never became a swipe (too short to tell) ends without a trace.
    // Position only: a wheel stream never flings into a full swipe (a mouse has no finger speed to read).
    if (stream.claimed) this.#release(stream.velocity.velocity().x, false);
  }

  // --- The keyboard. ---

  readonly #onRowKey = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing) return;
    const row = this.#row;
    if (!row || row.disabled) return;
    const path = event.composedPath();
    if (path.includes(this)) {
      this.#onActionKey(event);
      return;
    }
    if (event.key === 'Escape') {
      if (this.open === '') return;
      event.preventDefault();
      void this.close();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (startsOnOwnDrag(path, row)) return;
    // The edge the same swipe reveals: a swipe to the right reveals the leading side in left-to-right text.
    this.#measure();
    const towardsRight = event.key === 'ArrowRight';
    const edge: GlassSwipeEdge = towardsRight === (this.#sign === 1) ? 'leading' : 'trailing';
    if (this.open !== '' && this.open !== edge) {
      event.preventDefault();
      void this.close();
      return;
    }
    if (this.#actions(edge).length === 0) return;
    event.preventDefault();
    void this.#openByKey(edge);
  };

  async #openByKey(edge: GlassSwipeEdge): Promise<void> {
    this.open = edge;
    // The side is inert until it has rendered as open.
    await this.updateComplete;
    this.#actions(edge)[0]?.focus({ preventScroll: true });
  }

  /** A key inside the actions: the arrows move between them, Escape closes and gives the focus back. */
  #onActionKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#focusRow();
      void this.close();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const edge = this.open;
    if (edge === '') return;
    const actions = this.#actions(edge).filter((action) => !action.hasAttribute('disabled'));
    const current = actions.findIndex((action) => action === event.target || action.contains(event.target as Node));
    if (current < 0) return;
    // In order on the screen, from the left.
    const visual = actions.slice().sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const index = visual.indexOf(actions[current]!);
    const next = visual[index + (event.key === 'ArrowRight' ? 1 : -1)];
    event.preventDefault();
    next?.focus({ preventScroll: true });
  }

  /** Focus came to the row: the shortcuts are right for the direction as it is now (an ancestor may have changed it). */
  readonly #onRowFocusIn = (): void => this.#syncShortcuts();

  /** Focus left the row: it closes. A focus that goes nowhere (a removed element, the window) leaves it open. */
  readonly #onFocusOut = (event: FocusEvent): void => {
    const row = this.#row;
    const to = event.relatedTarget;
    if (this.open === '' || !row || this.#committing || !(to instanceof Node) || row.contains(to)) return;
    void this.close();
  };

  /** Gives the focus back to the row: the row itself, or the button of a row that is an action. */
  #focusRow(): void {
    const row = this.#row;
    if (!row) return;
    if (row.hasAttribute('tabindex')) row.focus({ preventScroll: true });
    else row.shadowRoot?.querySelector<HTMLElement>('.action')?.focus({ preventScroll: true });
  }

  constructor() {
    super();
    // The drag listens on the row, not on this element: the row is the thing that moves under the finger. It registers itself with the host.
    new DragTracker(this, {
      target: () => this.#row,
      axis: 'x',
      shouldStart: (event) => this.#shouldStart(event),
      onStart: (state) => this.#onDragStart(state),
      onMove: (state) => this.#onDragMove(state),
      onEnd: (state) => this.#onDragEnd(state),
      onCancel: () => this.#onDragCancel(),
    });
    // Focus on a closed action (a screen reader moves it there, a touch screen reader has no other way) reveals its side.
    this.addEventListener('focusin', (event) => {
      if (!(event.target instanceof Element) || this.#dragging || this.#committing || !this.#row || this.#row.disabled) return;
      const edge = this.#edgeOf(event.target);
      if (edge !== null && this.open !== edge) this.open = edge;
    });
    // Activating an action fires its click first (the button's own listeners), then the row closes.
    this.addEventListener('click', (event) => {
      if (this.#committing) return;
      const action = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.parentElement === this);
      if (!action) return;
      const edge = this.#edgeOf(action);
      if (edge !== null) this.#fireAction(action, edge, false);
      if (this.open === '') return;
      if (this.contains(document.activeElement)) this.#focusRow();
      void this.close();
    });
  }
}
