import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { onConfigChange } from '../../config/store';
import { GlassElement } from '../../glass-element';
import { DragTracker, type DragState } from '../../gestures/drag-tracker';
import { ScrollHandoff } from '../../gestures/scroll-handoff';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSpinner } from '../spinner/spinner';
import { refreshControlStyles } from './refresh-control.styles';

/** Number of spokes the spinner has: the ticks fill one by one over the pull. */
const SPOKES = 8;

/** The threshold when the token cannot be read (the token value, S41-n). */
const FALLBACK_THRESHOLD = 64;

/** The `touch-action` of the scroller: at its top a downward pull is ours, elsewhere it scrolls as usual. */
const TOUCH_SCROLLED = 'pan-x pan-y';
/** Whether the browser knows `pan-down`; read once, on first use (never at import time, so SSR is safe). */
let panDownSupported: boolean | undefined;
/**
 * Firefox and WebKit have no `pan-down`: the declaration is dropped. There the scroller keeps `pan-x pan-y` at the top as
 * well; the touch pull still works because the non-passive `touchmove` listener of `ScrollHandoff` cancels the downward
 * move at scroll top, so the browser never starts its own pan.
 */
const touchAtTop = (): string => {
  panDownSupported ??=
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('touch-action', 'pan-x pan-down');
  return panDownSupported ? 'pan-x pan-down' : TOUCH_SCROLLED;
};

/** What a mouse press must not start a pull from: a field the user types or selects in. */
const EDITABLE = 'input, textarea, select';

/** Key of the one method the control uses to end `waitUntil` and take the promises. Not exported: the app cannot call it. */
const CLOSE = Symbol('close');

/**
 * The event of `glass-refresh`: the user asked for fresh data. The app loads it and tells the control when it is done,
 * either by passing the work to {@link GlassRefreshEvent.waitUntil} or by setting `refreshing` to `false` itself.
 */
export class GlassRefreshEvent extends CustomEvent<null> {
  #promises: Promise<unknown>[] = [];
  #open = true;

  constructor() {
    super('glass-refresh', { bubbles: true, composed: true, cancelable: false, detail: null });
  }

  /**
   * Keeps the control refreshing until the promise settles. Call it in the listener (synchronously) as often as needed: the
   * control stops refreshing when every promise passed has settled, fulfilled or rejected. A call after the listeners
   * have run is ignored. A promise that settles after the control was removed, or after `refreshing` was cleared, does nothing.
   *
   * @param promise - The work that loads the data.
   */
  waitUntil(promise: PromiseLike<unknown>): void {
    if (!this.#open) {
      devWarn('GlassRefreshEvent.waitUntil() was called after the event was dispatched, so it is ignored. Call it in the listener.');
      return;
    }
    this.#promises.push(Promise.resolve(promise));
  }

  /** @internal Ends `waitUntil` and hands over the promises it collected. */
  [CLOSE](): Promise<unknown>[] {
    this.#open = false;
    return this.#promises;
  }
}

/**
 * Pull to refresh (C6-03): a wrapper around a `glass-scroll-view`. Pull the content down while the view is at its top and
 * the indicator shows; let go past the threshold and `glass-refresh` fires and the control is `refreshing`. The scroll view
 * itself does not change.
 *
 * ```html
 * <glass-refresh-control>
 *   <glass-scroll-view aria-label="Messages" style="block-size: 400px">...</glass-scroll-view>
 * </glass-refresh-control>
 * ```
 *
 * The scroller is the first slotted `glass-scroll-view`, or else the first slotted element. The pull starts only when
 * the scroller is at its top and the finger or pointer moves down. The content follows the pointer 1:1. While it is
 * pulled the spokes of the indicator (an inner `glass-spinner`) fill in one by one; let go below the threshold
 * (`--glass-size-refresh-threshold`, 64 px, our own choice) and the content springs back. Let go past it and the content
 * rests at the indicator, the spinner spins and the event fires, once. Every pointer pulls, a mouse too.
 *
 * Ending: set `refreshing` to `false`, or pass the work to `event.waitUntil(promise)`. Several promises are fine, and a
 * rejected one ends the refresh as well. Setting `refreshing` to `true` from code shows the spinner and fires no event.
 * While refreshing the host is `aria-busy`; the indicator is hidden from assistive technology.
 *
 * Touch: at the top the scroller gets `touch-action: pan-x pan-down` (otherwise `pan-x pan-y`) and `overscroll-behavior-y:
 * contain` while the control is attached, so the browser leaves a downward pull to the control and scrolling works as
 * usual. Firefox and WebKit have no `pan-down`; there the non-passive `touchmove` listener of `ScrollHandoff` cancels
 * the downward move at scroll top, so the browser never starts its pan. The old values come back when the control is
 * removed or its gestures are off. A press that starts inside a nested scroller that is scrolled down scrolls that
 * scroller.
 *
 * Mouse: a pull starts only at the top, past the usual 10 px, mostly vertical, not from an `input`, `textarea`,
 * `select` or editable element, and not while the page has a text selection. Once a mouse pull has started it keeps text
 * from being selected. A drag that does not qualify, such as one that moves upward, is left to the browser.
 *
 * Keyboard: the control has no keyboard alternative of its own and is not focusable (the scroll view keeps its keyboard
 * scrolling). The app must offer its own way to refresh (S41-g, every gesture needs one), for example a toolbar button
 * that sets `refreshing` and loads the data.
 *
 * `disabled` and `gestures="off"` turn the pull off; `refreshing` set from code still shows the spinner. Under Reduce
 * Motion and with `motion="none"` the drag still follows the pointer and the release jumps (no animation).
 *
 * While refreshing the control reserves room at its bottom for the indicator (one threshold), so all of the content stays
 * reachable. If the control is moved in the DOM (removed and added again) while a `waitUntil` promise is pending, the
 * refresh still ends when the promise settles.
 *
 * @example
 * // const control = document.querySelector('glass-refresh-control');
 * // control.addEventListener('glass-refresh', (event) => event.waitUntil(reload()));
 *
 * @tagname glass-refresh-control
 *
 * @slot - A `glass-scroll-view` (or another scrolling element). It moves down while the user pulls.
 *
 * @csspart pull - The wrapper that moves down with the pull. It holds the indicator and the content.
 * @csspart indicator - The box above the content that holds the spinner.
 * @csspart content - The wrapper around the slot.
 *
 * @cssstate pulling - A pointer is pulling the content down.
 * @cssstate refreshing - The control is refreshing.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @fires {GlassRefreshEvent} glass-refresh - No native event says "the user asked for fresh data": `scroll` and `scrollend` report a position, and there is no `pull` event. Fires once when the user lets go past the threshold, as a {@link GlassRefreshEvent} with `waitUntil(promise)`. It bubbles, is composed and cannot be cancelled. Setting `refreshing` from code fires nothing.
 *
 * @attr {boolean} refreshing - The control is refreshing: the spinner shows and the content rests at it. Set it to `false` when the data is loaded.
 * @attr {boolean} disabled - Turns the pull off. A `refreshing` set from code still shows.
 * @attr {boolean} gestures - `off` turns the pull off (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: the content jumps back (no animation). The drag still follows the pointer.
 * @attr {string} motion-drag - Motion override of the spring back and of the move to rest (setting).
 * @attr {string} motion-enter - Motion override of the indicator fading in (setting).
 * @attr {string} motion-exit - Motion override of the indicator fading out (setting).
 *
 * @cssprop {<length>} [--glass-size-refresh-threshold=64px] - Pull distance that starts a refresh, and the height of the indicator.
 */
export class GlassRefreshControl extends GlassElement {
  static tagName = 'glass-refresh-control';

  /** @internal The elements the template uses. `define(GlassRefreshControl)` registers them first (G26-e). */
  static dependencies = [GlassSpinner];

  static override styles = [refreshControlStyles];

  /**
   * `drag` moves the content: the spring back and the move to rest (a release: Reduce Motion and `none` jump). `enter` and
   * `exit` fade the indicator. The spinner loop (`loop`) belongs to the inner `glass-spinner`, which reads the same `motion` settings.
   */
  static motion: MotionMap = {
    drag: { token: 'spring.smooth' },
    enter: { token: 'fade' },
    exit: { token: 'fade' },
    loop: { token: 'loop.spinner' },
  };

  readonly #motion = new MotionController(this);

  /** The control is refreshing (S41-h). Set it to `false` when the data is loaded. Setting it to `true` fires no event. */
  @property({ type: Boolean, reflect: true })
  accessor refreshing = false;

  /** Turns the pull off. A `refreshing` set from code still shows. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** Private: a public `gestures` member would shadow the setting of that name. */
  readonly #drag = new DragTracker(this, {
    // The touch-action belongs to the scroller, not to the host (see `#applyScroller`).
    touchAction: false,
    axis: 'y',
    shouldStart: (event) => this.#canPull(event),
    // Known once the slop is passed: an upward drag, or a scroller that left the top, is not a pull and keeps the selection.
    shouldBegin: (state) => state.dy > 0 && this.#atTop(),
    onStart: (state) => this.#onDragStart(state),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#onDragCancel(),
  });

  /** Tells a pull from the scroll of the content: a touch in a nested scroller that is scrolled down scrolls it. */
  readonly #handoff = new ScrollHandoff(this, {
    enabled: () => this.#pullAllowed,
    canDrag: (event) => this.#canPull(event),
  });

  #pulling = false;
  #stopConfig: (() => void) | undefined;
  /** The scroller that has our `touch-action` and listener, and what it had before. */
  #scroller: HTMLElement | undefined;
  #touchOriginal = '';
  #overscrollOriginal = '';
  /** Where the content is, or is heading for, in px. `undefined` until it was placed. */
  #targetY: number | undefined;
  /** Identifies the user's refresh whose `waitUntil` promises may still end it. Cleared when `refreshing` ends. */
  #active: object | undefined;
  /** The refresh whose promises settled while the control was out of the document: it ends when the control is back. */
  #settledAway: object | undefined;
  /** The threshold read once per gesture (not on every pointer move). */
  #gestureThreshold = FALLBACK_THRESHOLD;

  /** The pull works: gestures on, not disabled, not refreshing. */
  get #pullAllowed(): boolean {
    return !this.disabled && !this.refreshing && resolveSetting(this, 'gestures');
  }

  get #pullElement(): HTMLElement | null {
    return this.hasUpdated ? this.renderRoot.querySelector<HTMLElement>('.pull') : null;
  }

  get #indicator(): HTMLElement | null {
    return this.hasUpdated ? this.renderRoot.querySelector<HTMLElement>('.indicator') : null;
  }

  get #spinner(): GlassSpinner | null {
    return this.hasUpdated ? this.renderRoot.querySelector<GlassSpinner>('glass-spinner') : null;
  }

  /** The pull distance that starts a refresh, and the room the content leaves for the indicator at rest. */
  get #threshold(): number {
    const read = parseFloat(getComputedStyle(this).getPropertyValue('--glass-size-refresh-threshold'));
    return Number.isFinite(read) && read > 0 ? read : FALLBACK_THRESHOLD;
  }

  protected override render(): TemplateResult {
    return html`<div class="pull" part="pull">
      <div class="indicator" part="indicator" aria-hidden="true"><glass-spinner aria-hidden="true"></glass-spinner></div>
      <div class="content" part="content"><slot @slotchange=${this.#onSlotChange}></slot></div>
    </div>`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#stopConfig = onConfigChange(this.#onConfig);
    // The promises settled while the control was moved or removed: the refresh ends now that it is back.
    if (this.#settledAway !== undefined && this.#settledAway === this.#active) {
      this.#active = undefined;
      this.refreshing = false;
    }
    this.#settledAway = undefined;
    // A reconnected control places its content again from `refreshing`.
    if (this.hasUpdated) {
      this.#targetY = undefined;
      this.requestUpdate();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopConfig?.();
    this.#stopConfig = undefined;
    // The tracker ended without a callback that reaches us: forget the pull. A pending `waitUntil` keeps its refresh: a control
    // that is only moved in the DOM still ends it; one that stays out does nothing when the promise settles.
    this.#pulling = false;
    this.setCustomState('pulling', false);
    this.#releaseScroller();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('refreshing', this.refreshing);
    this.internals.ariaBusy = this.refreshing ? 'true' : null;
    // Switched off in the middle of a pull: it ends and the content goes back.
    if (this.disabled || !resolveSetting(this, 'gestures')) this.#drag.cancel();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncScroller();
    if (this.#targetY === undefined) {
      this.#placeFirst();
    } else if (changed.has('refreshing')) {
      if (!this.refreshing) this.#active = undefined;
      if (!this.#pulling) this.#syncRefreshing();
    }
  }

  readonly #onConfig = (): void => {
    this.#applyScroller();
  };

  readonly #onSlotChange = (): void => {
    this.#syncScroller();
  };

  // Scroller ----------------------------------------------------------------------------------------------------------

  /** The first slotted `glass-scroll-view`, or else the first slotted element. */
  #findScroller(): HTMLElement | undefined {
    const slot = this.hasUpdated ? this.renderRoot.querySelector('slot') : null;
    const elements = slot?.assignedElements({ flatten: true }) ?? [];
    return (elements.find((element) => element.matches('glass-scroll-view')) ?? elements[0]) as HTMLElement | undefined;
  }

  /** Follows the scroller: a new one gets the `touch-action` and the listener, the old one gets its own values back. */
  #syncScroller(): void {
    if (!this.isConnected) return;
    const next = this.#findScroller();
    if (next !== this.#scroller) {
      this.#releaseScroller();
      if (next) {
        this.#scroller = next;
        this.#touchOriginal = next.style.touchAction;
        this.#overscrollOriginal = next.style.overscrollBehaviorY;
        next.addEventListener('scroll', this.#onScroll, { passive: true });
      }
    }
    this.#applyScroller();
  }

  #releaseScroller(): void {
    const scroller = this.#scroller;
    if (!scroller) return;
    scroller.removeEventListener('scroll', this.#onScroll);
    scroller.style.touchAction = this.#touchOriginal;
    scroller.style.overscrollBehaviorY = this.#overscrollOriginal;
    this.#scroller = undefined;
  }

  /** Pan rules while the pull is on: at the top a downward pull is ours. With gestures off or disabled the scroller is left as it was. */
  #applyScroller(): void {
    const scroller = this.#scroller;
    if (!scroller) return;
    if (this.disabled || !resolveSetting(this, 'gestures')) {
      scroller.style.touchAction = this.#touchOriginal;
      scroller.style.overscrollBehaviorY = this.#overscrollOriginal;
      return;
    }
    const touchAction = this.#atTop() ? touchAtTop() : TOUCH_SCROLLED;
    if (scroller.style.touchAction !== touchAction) scroller.style.touchAction = touchAction;
    if (scroller.style.overscrollBehaviorY !== 'contain') scroller.style.overscrollBehaviorY = 'contain';
  }

  readonly #onScroll = (): void => {
    this.#applyScroller();
  };

  /** True when there is nothing above to scroll to (a pulled-past-the-top Safari reads negative). */
  #atTop(): boolean {
    return (this.#scroller?.scrollTop ?? 0) <= 0;
  }

  // Pull --------------------------------------------------------------------------------------------------------------

  /** Whether a press may start a pull (the tracker's `shouldStart` and the handoff's `canDrag`). */
  #canPull(event: PointerEvent): boolean {
    if (!this.#pullAllowed || !this.#atTop()) return false;
    // A mouse selects text by dragging: it pulls only where that would not be a selection.
    if (event.pointerType === 'mouse') return !this.#fromEditable(event) && !this.#hasSelection();
    return true;
  }

  #fromEditable(event: PointerEvent): boolean {
    for (const node of event.composedPath()) {
      if (node === this) break;
      if (node instanceof HTMLElement && (node.matches(EDITABLE) || node.isContentEditable)) return true;
    }
    return false;
  }

  /** A selection the user already made. A range inside a shadow root reads as collapsed, so the text is checked too. */
  #hasSelection(): boolean {
    const selection = this.ownerDocument.getSelection();
    return !!selection && (!selection.isCollapsed || selection.toString() !== '');
  }

  #onDragStart(state: DragState): void {
    // Not a pull: it moves up, the scroller is not at its top, or a touch in a scroller that scrolls is the scroller's.
    if (state.dy <= 0 || !this.#atTop() || this.#handoff.decide(state.event) === 'scroll') {
      this.#drag.cancel();
      return;
    }
    this.#pulling = true;
    this.setCustomState('pulling', true);
    this.#gestureThreshold = this.#threshold;
    const spinner = this.#spinner;
    if (spinner) spinner.ticks = 0;
  }

  #onDragMove(state: DragState): void {
    // A start that was refused still sends the first move.
    if (!this.#pulling) return;
    const pull = this.#pullElement;
    const indicator = this.#indicator;
    if (!pull || !indicator) return;
    const threshold = this.#gestureThreshold;
    // 1:1 with the pointer, also under Reduce Motion.
    const y = Math.max(0, state.dy);
    this.#targetY = y;
    this.#motion.track({ y }, { target: pull });
    this.#motion.track({ opacity: Math.min(1, y / threshold) }, { target: indicator });
    const spinner = this.#spinner;
    if (spinner) spinner.ticks = Math.min(SPOKES, (y / threshold) * SPOKES);
    // A mouse pull keeps the page from selecting text (the tracker also blocks `selectstart`).
    if (state.pointerType === 'mouse' && state.event.cancelable) state.event.preventDefault();
  }

  #onDragEnd(state: DragState): void {
    if (!this.#pulling) return;
    this.#pulling = false;
    this.setCustomState('pulling', false);
    const passed = state.dy >= this.#gestureThreshold;
    if (!passed || this.disabled || this.refreshing) {
      this.#settle(this.refreshing ? this.#threshold : 0);
      return;
    }
    // Past the threshold: refreshing starts, then the event, so a listener sees `refreshing` and may end it at once.
    const token = {};
    this.#active = token;
    this.refreshing = true;
    const event = new GlassRefreshEvent();
    this.dispatchEvent(event);
    const promises = event[CLOSE]();
    if (promises.length > 0) {
      // `allSettled` never rejects: a rejected promise ends the refresh like a fulfilled one.
      void Promise.allSettled(promises).then(() => {
        // `refreshing` was cleared by the app (or started again): nothing to do.
        if (this.#active !== token) return;
        // Out of the document right now (maybe only moved): note it, `connectedCallback` ends the refresh if it comes back.
        if (!this.isConnected) {
          this.#settledAway = token;
          return;
        }
        this.#active = undefined;
        this.refreshing = false;
      });
    }
    this.#settle(this.refreshing ? this.#threshold : 0);
  }

  #onDragCancel(): void {
    if (!this.#pulling) return;
    this.#pulling = false;
    this.setCustomState('pulling', false);
    this.#settle(this.refreshing ? this.#threshold : 0);
  }

  // Resting place -----------------------------------------------------------------------------------------------------

  /** First render: the content is where `refreshing` puts it, without animation. */
  #placeFirst(): void {
    const pull = this.#pullElement;
    const indicator = this.#indicator;
    if (!pull || !indicator) return;
    const y = this.refreshing ? this.#threshold : 0;
    this.#targetY = y;
    this.#motion.track({ y }, { target: pull });
    this.#motion.track({ opacity: this.refreshing ? 1 : 0 }, { target: indicator });
    const spinner = this.#spinner;
    if (spinner) spinner.ticks = this.refreshing ? null : 0;
  }

  /** `refreshing` changed (from code or by the end of a promise): the content goes to rest or back to the top. */
  #syncRefreshing(): void {
    const spinner = this.#spinner;
    if (this.refreshing && spinner) spinner.ticks = null;
    this.#settle(this.refreshing ? this.#threshold : 0);
  }

  /**
   * Moves the content to `y` (0 or the rest at the indicator) and fades the indicator with it. A spring (`drag`) when
   * the motion is full; Reduce Motion settles it without overshoot and `none` jumps.
   */
  #settle(y: number): void {
    const pull = this.#pullElement;
    const indicator = this.#indicator;
    if (!pull || !indicator) return;
    const spinner = this.#spinner;
    if (this.refreshing && spinner) spinner.ticks = null;
    const moved = y !== this.#targetY;
    this.#targetY = y;
    // Already there, or already on the way (the end of a pull and the update that follows it both ask).
    if (!moved) {
      this.#idle();
      return;
    }
    // The indicator is there at rest and gone at the top.
    void this.#motion.run(y > 0 ? 'enter' : 'exit', { opacity: y > 0 ? 1 : 0 }, { target: indicator });
    // Reduce Motion and `none`: the content jumps (the drag followed the pointer, the release does not animate).
    if (this.#motion.modeFor('drag') !== 'full') {
      this.#motion.track({ y }, { target: pull });
      this.#idle();
      return;
    }
    void this.#motion.release({ y }, undefined, { target: pull }).then((finished) => {
      if (finished && this.#targetY === y) this.#idle();
    });
  }

  /** Nothing is pulled or refreshing and the content is at the top: the spinner stops (an empty one runs no loop). */
  #idle(): void {
    const spinner = this.#spinner;
    if (spinner && !this.refreshing && !this.#pulling && this.#targetY === 0) spinner.ticks = 0;
  }
}
