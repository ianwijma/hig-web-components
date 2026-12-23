/**
 * Scroll controller: browser scrolling by default, an iOS-style bounce at the edges by config (G16b, D: Q13).
 *
 * The `scrolling` setting (P1, three levels: component attribute, `<glass-config>` area, `configure()`, default
 * `browser`) decides. In `browser` mode the controller changes nothing: native scrolling, no listeners.
 *
 * In `ios` mode the browser still does all the scrolling; the controller never re-implements it. It sets
 * `overscroll-behavior: none` on the scroller (the old inline value comes back when the mode goes back to
 * `browser` or the host disconnects) and adds a rubber band at the edges: when the scroller sits at an edge and
 * the wheel or a finger pushes past it, the `content` element is moved with `rubberBand`, and when the input
 * stops it springs back with the `drag` entry of the host's motion map. Touch hands the finger velocity to the spring.
 * The bounce also runs on the sides (D: Q13), on the axes of the `axis` option. An axis whose computed `overflow` on the
 * scroller is `hidden` or `clip` never bounces.
 *
 * `preventDefault()` (S04): a wheel or touchmove that is already `defaultPrevented` at the scroller (a descendant, or a
 * capture-phase ancestor) does not bounce, because nothing scrolls. An ancestor in the bubble phase runs after the
 * scroller, so one passive bubble-phase `window` listener (added in `ios` mode, removed on detach) checks the event
 * afterwards: if it was prevented, the push is undone in the same task, so nothing paints. Limit: an ancestor that
 * stops the propagation and prevents the default is not seen, because the event never reaches the window.
 *
 * ```ts
 * class GlassThing extends GlassElement {
 *   static motion: MotionMap = { drag: { token: 'spring.bouncy' } };
 *   readonly #motion = new MotionController(this); // private: a public `motion` would shadow the setting
 *   readonly #scroll = new ScrollController(this, { // private: a public `scroll` would shadow `Element.scroll()`
 *     scroller: () => this.renderRoot?.querySelector<HTMLElement>('.scroller'),
 *     content: () => this.renderRoot?.querySelector<HTMLElement>('.content'),
 *     motion: this.#motion,
 *   });
 * }
 * ```
 *
 * Reduce Motion (D: Q12): a wheel bounce is movement that nobody asked for, so it is skipped when the motion mode
 * of the `drag` key is not `full`. A touch bounce follows the finger 1:1 as any drag does, and its release spring has no bounce.
 * The `gestures` setting off (P11) turns the touch bounce off; the wheel bounce is not a gesture and stays.
 *
 * Passive listeners only, no events are dispatched (callbacks, not events). Nothing here runs at load:
 * listeners are added when the host connects in `ios` mode. Importing this file does nothing (D: Q24).
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveSetting } from '../config/resolve';
import { onConfigChange } from '../config/store';
import type { MotionController } from '../motion/motion-controller';
import { RUBBER_BAND_COEFFICIENT, rubberBand } from './rubber-band';
import { VelocityTracker } from './velocity';

/** Pause in ms without wheel input after which the content springs back. */
export const WHEEL_IDLE_MS = 120;
/** Distance in px that still counts as sitting at an edge (fractional scroll positions). */
const EDGE_TOLERANCE = 1;
/** A line of `deltaMode` 1 in px. */
export const WHEEL_LINE_PX = 16;

/** Events that a scroller bounced for: the same event bubbles to an outer scroller, which must not bounce as well. */
let bouncedEvents: WeakSet<Event> | undefined;
const bounced = (): WeakSet<Event> => (bouncedEvents ??= new WeakSet());

type Resolvable = HTMLElement | (() => HTMLElement | null | undefined) | undefined;
type Axis = 'x' | 'y';

/** Options of `ScrollController`. */
export interface ScrollControllerOptions {
  /** The scrolling element. The host by default. A function is re-resolved after each update, for parts rendered later. */
  scroller?: HTMLElement | (() => HTMLElement | null | undefined);
  /** The element that moves for the bounce: the content inside the scroller. Without it there is no bounce. Function form as `scroller`. */
  content?: HTMLElement | (() => HTMLElement | null | undefined);
  /** Axes that bounce. Default `both` (D: Q13, also on the sides). */
  axis?: 'x' | 'y' | 'both';
  /** The component's motion controller. Its motion map needs a `drag` entry: the spring that brings the content back. */
  motion: MotionController;
}

/** The scroll controller. See the file comment. */
export class ScrollController implements ReactiveController {
  /** The host that owns the controller. */
  readonly host: ReactiveControllerHost & HTMLElement;
  readonly #options: ScrollControllerOptions;
  readonly #velocity = new VelocityTracker();
  /** The scroller that carries the listeners, while in `ios` mode. */
  #listening: HTMLElement | undefined;
  #styleOwner: HTMLElement | undefined;
  #styleOriginal = '';
  /** The content that moved, kept so it can be put back after the options resolve to something else. */
  #moved: HTMLElement | undefined;
  /** Unrestricted overscroll per axis in px, in the direction the content moves (positive: down or right). */
  readonly #raw: Record<Axis, number> = { x: 0, y: 0 };
  /** The scroll position per axis where the bounce began: the edge. The scroller is held there while the bounce lasts. */
  readonly #anchor: Partial<Record<Axis, number>> = {};
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** State before the push of the event being handled, to undo it when a later ancestor prevents the event. */
  #pending:
    | {
        event: Event;
        raw: Record<Axis, number>;
        anchor: Partial<Record<Axis, number>>;
        shown: Record<Axis, number>;
        releasing: boolean;
      }
    | undefined;
  #touchId: number | undefined;
  #touchX = 0;
  #touchY = 0;
  #releasing = false;
  #run = 0;
  #unsubscribe: (() => void) | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: ScrollControllerOptions) {
    this.host = host;
    this.#options = options;
    host.addController(this);
  }

  /** The mode: the `scrolling` setting of the host (component, area, global, default `browser`). */
  get mode(): 'browser' | 'ios' {
    return resolveSetting(this.host, 'scrolling');
  }

  /**
   * How far the content is moved by the bounce now, in px, per axis. 0 at rest and in `browser` mode.
   * The sign is the direction the content moves: positive when pulled down or to the right (past the top or the left edge).
   */
  get overscroll(): { x: number; y: number } {
    const content = this.#content();
    if (!content || !this.#moved) return { x: 0, y: 0 };
    return { x: this.#options.motion.current('x', content) ?? 0, y: this.#options.motion.current('y', content) ?? 0 };
  }

  /** Lit lifecycle: starts listening to config changes and applies the mode. */
  hostConnected(): void {
    this.#unsubscribe = onConfigChange(this.#onConfig);
    this.#sync();
  }

  /** Lit lifecycle: removes every listener, puts the styles back and ends a bounce without animation. */
  hostDisconnected(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#detach();
  }

  /** Lit lifecycle: re-reads the `scrolling` setting, because an attribute may have changed. */
  hostUpdate(): void {
    this.#sync();
  }

  /** Lit lifecycle: picks up a scroller that only exists after the first render. */
  hostUpdated(): void {
    this.#sync();
  }

  readonly #onConfig = (): void => {
    this.#sync();
  };

  #resolve(option: Resolvable): HTMLElement | undefined {
    const resolved = typeof option === 'function' ? option() : option;
    return resolved ?? undefined;
  }

  #scroller(): HTMLElement | undefined {
    return this.#resolve(this.#options.scroller) ?? (this.#options.scroller === undefined ? this.host : undefined);
  }

  #content(): HTMLElement | undefined {
    return this.#resolve(this.#options.content);
  }

  #axes(): Axis[] {
    const axis = this.#options.axis ?? 'both';
    return axis === 'both' ? ['x', 'y'] : [axis];
  }

  /** Applies the mode: listeners and `overscroll-behavior` in `ios`, nothing (and everything put back) in `browser`. */
  #sync(): void {
    if (this.mode !== 'ios') {
      this.#detach();
      return;
    }
    const scroller = this.#scroller();
    if (scroller !== this.#listening) {
      this.#detach();
      if (!scroller) return;
      this.#listening = scroller;
      this.#listen(scroller, true);
    }
    this.#applyStyle(scroller);
    // Gestures turned off in the middle of a touch: the finger no longer counts.
    if (this.#touchId !== undefined && !this.#gesturesOn()) this.#endTouch(false);
  }

  #gesturesOn(): boolean {
    return resolveSetting(this.host, 'gestures');
  }

  #applyStyle(scroller: HTMLElement | undefined): void {
    if (!scroller) return;
    if (this.#styleOwner !== scroller) {
      this.#restoreStyle();
      this.#styleOwner = scroller;
      this.#styleOriginal = scroller.style.overscrollBehavior;
    }
    scroller.style.overscrollBehavior = 'none';
  }

  #restoreStyle(): void {
    if (!this.#styleOwner) return;
    this.#styleOwner.style.overscrollBehavior = this.#styleOriginal;
    this.#styleOwner = undefined;
  }

  #listen(scroller: HTMLElement, add: boolean): void {
    const pairs: [string, EventListener][] = [
      ['scroll', this.#onScroll],
      ['wheel', this.#onWheel as EventListener],
      ['touchstart', this.#onTouchStart as EventListener],
      ['touchmove', this.#onTouchMove as EventListener],
      ['touchend', this.#onTouchEnd as EventListener],
      ['touchcancel', this.#onTouchEnd as EventListener],
    ];
    for (const [type, listener] of pairs) {
      if (add) scroller.addEventListener(type, listener, { passive: true });
      else scroller.removeEventListener(type, listener);
    }
    // One passive bubble-phase listener per input type on the window: it sees what later ancestors did to the event.
    for (const type of ['wheel', 'touchmove']) {
      if (add) window.addEventListener(type, this.#onWindowInput, { passive: true });
      else window.removeEventListener(type, this.#onWindowInput);
    }
  }

  /**
   * Snapshot of the state before a push, kept for the push of the event that is being handled. An ancestor that
   * calls `preventDefault()` later in the bubble phase makes the window listener undo the push from it.
   */
  #snapshot(event: Event, content: HTMLElement | undefined): void {
    if (!event.cancelable) return;
    const moved = this.#moved !== undefined && content !== undefined;
    this.#pending = {
      event,
      raw: { x: this.#raw.x, y: this.#raw.y },
      anchor: { ...this.#anchor },
      shown: {
        x: moved ? (this.#options.motion.current('x', content) ?? 0) : 0,
        y: moved ? (this.#options.motion.current('y', content) ?? 0) : 0,
      },
      releasing: this.#releasing,
    };
  }

  /**
   * The event reached the window and an ancestor between the scroller and the window prevented it: the browser will not
   * scroll, so the push is taken back in the same task and nothing paints. Limit: an ancestor that both stops the
   * propagation and prevents the default is not seen here (the event never reaches the window), the bounce stays.
   */
  readonly #onWindowInput = (event: Event): void => {
    const pending = this.#pending;
    if (!pending || pending.event !== event) return;
    this.#pending = undefined;
    if (!event.defaultPrevented) return;
    const content = this.#content();
    for (const axis of ['x', 'y'] as const) {
      this.#raw[axis] = pending.raw[axis];
      const anchor = pending.anchor[axis];
      if (anchor === undefined) delete this.#anchor[axis];
      else this.#anchor[axis] = anchor;
    }
    if (content && this.#moved) this.#options.motion.track({ x: pending.shown.x, y: pending.shown.y }, { target: content });
    if (pending.releasing) {
      // The push had taken over from a spring back that ran: let it run on from where the content stands.
      this.#springBack({});
    } else if (event.type === 'wheel') {
      clearTimeout(this.#timer);
      this.#timer = this.#raw.x !== 0 || this.#raw.y !== 0 ? setTimeout(() => this.#springBack({}), WHEEL_IDLE_MS) : undefined;
    }
  };

  /** Back to native scrolling: no listeners, no styles, no offset. */
  #detach(): void {
    if (this.#listening) this.#listen(this.#listening, false);
    this.#listening = undefined;
    this.#restoreStyle();
    this.#resetBounce();
  }

  /** Puts the content back at once, without animation. */
  #resetBounce(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#touchId = undefined;
    this.#pending = undefined;
    this.#velocity.reset();
    this.#run++;
    this.#releasing = false;
    this.#raw.x = 0;
    this.#raw.y = 0;
    delete this.#anchor.x;
    delete this.#anchor.y;
    const moved = this.#moved;
    this.#moved = undefined;
    if (moved) this.#options.motion.track({ x: 0, y: 0 }, { target: moved });
  }

  /** The scroller sits at the edge on the side the content moves away from: `start` is the top or the left. */
  #atEdge(scroller: HTMLElement, axis: Axis, side: 'start' | 'end'): boolean {
    const style = getComputedStyle(scroller);
    // An axis that is `hidden` or `clip` is not scrolled by the user, so it never bounces.
    const overflow = axis === 'y' ? style.overflowY : style.overflowX;
    if (overflow === 'hidden' || overflow === 'clip') return false;
    if (axis === 'y') {
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= EDGE_TOLERANCE) return false;
      return side === 'start' ? scroller.scrollTop <= EDGE_TOLERANCE : scroller.scrollTop >= max - EDGE_TOLERANCE;
    }
    const max = scroller.scrollWidth - scroller.clientWidth;
    if (max <= EDGE_TOLERANCE) return false;
    // In right-to-left scrollLeft runs from 0 (the right edge) down to -max (the left edge).
    const left = style.direction === 'rtl' ? scroller.scrollLeft + max : scroller.scrollLeft;
    return side === 'start' ? left <= EDGE_TOLERANCE : left >= max - EDGE_TOLERANCE;
  }

  /**
   * An element between the event target and this scroller can still scroll the way the input pushes: it takes the input,
   * so this scroller must not bounce (the event bubbles up to here). `delta` is the direction the content is pushed to.
   */
  #innerScrolls(path: EventTarget[], scroller: HTMLElement, axis: Axis, delta: number): boolean {
    for (const node of path) {
      if (node === scroller) return false;
      if (!(node instanceof HTMLElement)) continue;
      const overflow = axis === 'y' ? getComputedStyle(node).overflowY : getComputedStyle(node).overflowX;
      if (overflow !== 'auto' && overflow !== 'scroll') continue;
      const size = axis === 'y' ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
      if (size <= EDGE_TOLERANCE) continue;
      if (!this.#atEdge(node, axis, delta > 0 ? 'start' : 'end')) return true;
    }
    return false;
  }

  /** The finger distance that gives this displayed offset: the inverse of `rubberBand`. */
  #unband(shown: number, size: number): number {
    if (size <= 0 || shown === 0) return 0;
    const ratio = Math.min(Math.abs(shown) / size, 0.999);
    return Math.sign(shown) * ((size * ratio) / (RUBBER_BAND_COEFFICIENT * (1 - ratio)));
  }

  /** The content stands where a spring left it: take over from there, so a new input does not jump. */
  #takeOver(scroller: HTMLElement, content: HTMLElement): void {
    if (!this.#releasing) return;
    this.#releasing = false;
    this.#run++;
    for (const axis of this.#axes()) {
      // An axis without an anchor was scrolled by another input during the spring back: it is no longer at the edge, so
      // there is nothing to take over and the content on that axis rests at 0.
      if (this.#anchor[axis] === undefined) {
        this.#raw[axis] = 0;
        this.#options.motion.track({ [axis]: 0 }, { target: content });
        continue;
      }
      const shown = this.#options.motion.current(axis, content) ?? 0;
      this.#options.motion.track({ [axis]: shown }, { target: content });
      const size = axis === 'y' ? scroller.clientHeight : scroller.clientWidth;
      this.#raw[axis] = this.#unband(shown, size);
    }
  }

  /**
   * Adds a push of the input to the overscroll. `dx` and `dy` are the directions the content is pushed to.
   * A push that starts away from an edge, or on an axis without overflow, changes nothing.
   * Returns true when the content is overscrolled now.
   */
  #push(scroller: HTMLElement, dx: number, dy: number, event: Event): boolean {
    const content = this.#content();
    if (!content) return false;
    this.#takeOver(scroller, content);
    const path = event.composedPath();
    const values: Partial<Record<Axis, number>> = {};
    for (const axis of this.#axes()) {
      const delta = axis === 'x' ? dx : dy;
      const before = this.#raw[axis];
      let raw = before;
      const size = axis === 'y' ? scroller.clientHeight : scroller.clientWidth;
      if (before !== 0) {
        raw = before + delta;
        if (Math.sign(raw) !== Math.sign(before)) raw = 0; // back at the edge: native scrolling takes over again
      } else if (
        ((delta > 0 && this.#atEdge(scroller, axis, 'start')) || (delta < 0 && this.#atEdge(scroller, axis, 'end'))) &&
        !this.#innerScrolls(path, scroller, axis, delta)
      ) {
        raw = delta;
      }
      // Trackpad momentum keeps adding: a pull of more than the size of the scroller is no further pull.
      raw = Math.max(-size, Math.min(size, raw));
      if (raw === before) continue;
      if (before === 0) this.#anchor[axis] = axis === 'y' ? scroller.scrollTop : scroller.scrollLeft;
      else if (raw === 0) delete this.#anchor[axis];
      this.#raw[axis] = raw;
      values[axis] = rubberBand(raw, size);
    }
    if (Object.keys(values).length > 0) {
      this.#moved = content;
      this.#options.motion.track(values, { target: content });
    }
    return this.#raw.x !== 0 || this.#raw.y !== 0;
  }

  /** Springs the content back to 0 with the given velocity (px/s, per axis). */
  #springBack(velocity: Partial<Record<Axis, number>>): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    const content = this.#moved;
    if (!content) return;
    const to: Partial<Record<Axis, number>> = {};
    const from: Partial<Record<Axis, number>> = {};
    for (const axis of this.#axes()) {
      if (this.#raw[axis] === 0 && (this.#options.motion.current(axis, content) ?? 0) === 0) continue;
      to[axis] = 0;
      from[axis] = velocity[axis] ?? 0;
      this.#raw[axis] = 0;
    }
    if (Object.keys(to).length === 0) return;
    const run = ++this.#run;
    this.#releasing = true;
    void this.#options.motion.release(to, from, { target: content }).then(() => {
      if (run !== this.#run) return;
      this.#releasing = false;
      delete this.#anchor.x;
      delete this.#anchor.y;
    });
  }

  /**
   * While the content is pulled past an edge, the scroller stays at that edge. Without this, wheeling or swiping back
   * out of the bounce would scroll the browser's way as well as shrink the band: the content moves at double speed.
   */
  readonly #onScroll = (): void => {
    const scroller = this.#listening;
    if (!scroller) return;
    const top = this.#anchor.y;
    const left = this.#anchor.x;
    // While the content springs back no wheel or finger is pushing: a scroll that moved away from the anchor now
    // comes from another input (keyboard, scrollbar). It is the user's, so the anchor is let go instead of snapping back.
    if (this.#releasing) {
      if (top !== undefined && scroller.scrollTop !== top) delete this.#anchor.y;
      if (left !== undefined && scroller.scrollLeft !== left) delete this.#anchor.x;
      return;
    }
    if (top !== undefined && scroller.scrollTop !== top) scroller.scrollTop = top;
    if (left !== undefined && scroller.scrollLeft !== left) scroller.scrollLeft = left;
  };

  readonly #onWheel = (event: WheelEvent): void => {
    const scroller = this.#listening;
    if (!scroller || event.ctrlKey) return; // ctrl + wheel is a pinch zoom
    // A descendant or a capture-phase ancestor prevented the event already: nothing scrolls, so nothing bounces.
    if (event.defaultPrevented) return;
    // A bounce that nobody asked for is movement: skipped in Reduce Motion (D: Q12).
    if (this.#options.motion.modeFor('drag') !== 'full') return;
    if (this.#touchId !== undefined) return;
    // A page is the size of the scroller on the axis of the delta.
    const unitX = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? scroller.clientWidth : 1;
    const unitY = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? scroller.clientHeight : 1;
    // An inner iOS scroller bounced for this event already: the outer one stays still.
    const inner = bounced().has(event);
    if (!inner) this.#snapshot(event, this.#content());
    const active = !inner && this.#push(scroller, -event.deltaX * unitX, -event.deltaY * unitY, event);
    if (active) bounced().add(event);
    clearTimeout(this.#timer);
    // Still pulled past the edge from an earlier event: the spring back must stay planned, also when an inner scroller
    // took this event.
    const pulled = active || (inner && (this.#raw.x !== 0 || this.#raw.y !== 0));
    this.#timer = pulled ? setTimeout(() => this.#springBack({}), WHEEL_IDLE_MS) : undefined;
  };

  readonly #onTouchStart = (event: TouchEvent): void => {
    if (!this.#gesturesOn() || this.#touchId !== undefined) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    this.#touchId = touch.identifier;
    this.#touchX = touch.clientX;
    this.#touchY = touch.clientY;
    this.#velocity.reset();
    this.#velocity.add(event.timeStamp, touch.clientX, touch.clientY);
    // A wheel bounce that is still waiting is over: the finger takes the content.
    clearTimeout(this.#timer);
    this.#timer = undefined;
  };

  #findTouch(event: TouchEvent): Touch | undefined {
    for (const touch of Array.from(event.changedTouches)) if (touch.identifier === this.#touchId) return touch;
    return undefined;
  }

  readonly #onTouchMove = (event: TouchEvent): void => {
    const scroller = this.#listening;
    const touch = this.#findTouch(event);
    if (!scroller || !touch) return;
    const dx = touch.clientX - this.#touchX;
    const dy = touch.clientY - this.#touchY;
    this.#touchX = touch.clientX;
    this.#touchY = touch.clientY;
    this.#velocity.add(event.timeStamp, touch.clientX, touch.clientY);
    if (bounced().has(event)) return; // an inner iOS scroller bounced for this event already
    if (event.defaultPrevented) return; // a descendant or a capture-phase ancestor prevented it: nothing scrolls
    this.#snapshot(event, this.#content());
    if (this.#push(scroller, dx, dy, event)) bounced().add(event);
  };

  readonly #onTouchEnd = (event: TouchEvent): void => {
    if (!this.#findTouch(event)) return;
    this.#endTouch(event.type === 'touchend');
  };

  /** The finger is gone. A release hands its velocity to the spring, anything else just lets the content go back. */
  #endTouch(released: boolean): void {
    const velocity = released ? this.#velocity.velocity() : { x: 0, y: 0 };
    this.#touchId = undefined;
    this.#velocity.reset();
    this.#springBack({ x: velocity.x, y: velocity.y });
  }
}
