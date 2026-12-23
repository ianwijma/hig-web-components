/**
 * Drag tracker: turns pointer input into a drag with offsets and a release velocity (G16a).
 *
 * A component creates one in its constructor and reacts in callbacks (D: P6, no custom events):
 *
 * ```ts
 * class GlassThing extends GlassElement {
 *   static motion: MotionMap = { drag: { token: 'spring.bouncy' } };
 *   readonly #motion = new MotionController(this); // private: a public `motion` would shadow the setting
 *   readonly drag = new DragTracker(this, {
 *     axis: 'x',
 *     onMove: (state) => this.#motion.track({ x: state.dx }),
 *     onEnd: (state) => fling(this.#motion, { channel: 'x', velocity: state.vx }),
 *   });
 * }
 * ```
 *
 * The offsets are measured from the pointerdown point, not from where the slop was passed, so the element
 * follows the finger 1:1 (it jumps by the slop when the drag starts). The `gestures` setting (P11, three
 * levels, default on) turns the pointer gesture off: nothing is tracked and touch-action is left alone.
 * Every gesture needs a keyboard alternative, see `dragKeyDelta` and `swipeKeyDirection`.
 *
 * touch-action: the browser takes over touches it may scroll. While gestures are on, the tracker sets
 * `touch-action` on its target to `pan-y` (axis `x`), `pan-x` (axis `y`) or `none` (axis `both`), and puts
 * the old value back when gestures are off or the host disconnects. Pass `touchAction: false` to manage it yourself.
 *
 * Native drag and selection: while a pointer is pending or dragging the tracker prevents `dragstart` on its target
 * (an image or link would start a native drag and cancel the pointer). Once the drag starts it also prevents text
 * selection (`selectstart`, plus `user-select: none` on the target, restored at the end). A target swapped by a
 * re-render during a drag ends the drag through `onCancel`.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveSetting } from '../config/resolve';
import { onConfigChange } from '../config/store';
import { DEFAULT_SLOP } from './thresholds';
import { VelocityTracker } from './velocity';

/** What a drag callback receives. */
export interface DragState {
  /** Horizontal offset from the pointerdown point in px. 0 when the drag runs on the y axis only. */
  dx: number;
  /** Vertical offset from the pointerdown point in px. 0 when the drag runs on the x axis only. */
  dy: number;
  /** Horizontal velocity in px/s over the last 100 ms. 0 when the drag runs on the y axis only. */
  vx: number;
  /** Vertical velocity in px/s over the last 100 ms. 0 when the drag runs on the x axis only. */
  vy: number;
  /** The axis the drag runs on. With `lockAxis` it is the axis that won. */
  axis: 'x' | 'y' | 'both';
  /** `mouse`, `touch` or `pen`. */
  pointerType: string;
  /** The latest pointer move, down or up event. On a cancel it is the last move. */
  event: PointerEvent;
}

/** Options of `DragTracker`. */
export interface DragTrackerOptions {
  /** The element that listens. The host by default. A function is resolved on connect and after each update, for parts in the shadow root. */
  target?: HTMLElement | (() => HTMLElement | null | undefined);
  /** Axis of the drag. Default `both`. */
  axis?: 'x' | 'y' | 'both';
  /** With axis `both`: lock to the dominant axis once the slop is passed. Default false. */
  lockAxis?: boolean;
  /** Distance in px before a drag starts. Default `DEFAULT_SLOP`. */
  slop?: number;
  /** Let the tracker set `touch-action` on the target. Default true. */
  touchAction?: boolean;
  /**
   * Asked at pointerdown. Return false and the press is not tracked at all: no capture, no selection guard, no
   * click guard, so a nested slider or a text selection in the target keeps working. Default: every press is tracked.
   */
  shouldStart?(event: PointerEvent): boolean;
  /**
   * Asked once the slop is passed, when the direction is known. Return false and the press is dropped like a move
   * across the axis: no capture, no selection guard, no callbacks, so a text selection in that direction keeps
   * working. Default: every press past the slop starts a drag.
   */
  shouldBegin?(state: DragState): boolean;
  /** The drag started (slop passed). Followed by `onMove` for the same position. */
  onStart?(state: DragState): void;
  /** The pointer moved. */
  onMove?(state: DragState): void;
  /** The pointer was released. `vx` and `vy` are the release velocity. */
  onEnd?(state: DragState): void;
  /** The drag was interrupted (pointercancel, lost capture, `cancel()`, or the setting turned off). */
  onCancel?(state: DragState): void;
}

type Target = HTMLElement | (() => HTMLElement | null | undefined) | undefined;

/** The drag tracker. See the file comment. */
export class DragTracker implements ReactiveController {
  /** The host that owns the tracker. */
  readonly host: ReactiveControllerHost & HTMLElement;
  readonly #options: DragTrackerOptions;
  readonly #velocity = new VelocityTracker();
  #listening: HTMLElement | undefined;
  #captured: HTMLElement | undefined;
  #pointerId: number | undefined;
  #pending = false;
  #dragging = false;
  #selectionGuarded = false;
  #selectOwner: HTMLElement | undefined;
  #selectOriginal = '';
  #startX = 0;
  #startY = 0;
  #axis: 'x' | 'y' | 'both' = 'both';
  #last: PointerEvent | undefined;
  #unsubscribe: (() => void) | undefined;
  #touchOwner: HTMLElement | undefined;
  #touchOriginal = '';
  #clickGuard: { target: HTMLElement; listener: (event: Event) => void; timer: ReturnType<typeof setTimeout> } | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: DragTrackerOptions = {}) {
    this.host = host;
    this.#options = options;
    host.addController(this);
  }

  /** True from the moment the slop is passed until the pointer is released or the drag is cancelled. */
  get dragging(): boolean {
    return this.#dragging;
  }

  /** Whether pointer gestures are on: the `gestures` setting of the host (component, area, global, default on). */
  get enabled(): boolean {
    return resolveSetting(this.host, 'gestures');
  }

  /** Lit lifecycle: starts listening on the target and to config changes. */
  hostConnected(): void {
    this.#unsubscribe = onConfigChange(this.#onConfig);
    this.#attach();
  }

  /** Lit lifecycle: stops listening and puts touch-action back. A drag in progress ends without callbacks. */
  hostDisconnected(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#reset();
    this.#removeClickGuard();
    this.#detach();
  }

  /** Stops for good: like a disconnect, and the host lets go of the tracker. For a tracker that is made and dropped while the host lives. */
  dispose(): void {
    this.hostDisconnected();
    this.host.removeController(this);
  }

  /** Lit lifecycle: re-reads the `gestures` setting, because an attribute may have changed. */
  hostUpdate(): void {
    this.#sync();
  }

  /** Lit lifecycle: picks up a target that only exists after the first render. */
  hostUpdated(): void {
    this.#attach();
  }

  /** Ends the drag in progress through `onCancel`. A pointer that has not passed the slop is just forgotten. */
  cancel(): void {
    if (this.#dragging) this.#finish('cancel');
    else this.#reset();
  }

  readonly #onConfig = (): void => {
    this.#sync();
  };

  #resolveTarget(): HTMLElement | undefined {
    const target: Target = this.#options.target;
    const resolved = typeof target === 'function' ? target() : (target ?? this.host);
    return resolved ?? undefined;
  }

  /** Listens on the current target, moving the listener when the target changed. */
  #attach(): void {
    const target = this.#resolveTarget();
    if (target === this.#listening) {
      this.#sync();
      return;
    }
    // A drag that is live ends through onCancel, so the component's motion channel does not stay in track mode.
    if (this.#dragging) this.#finish('cancel');
    this.#reset();
    this.#detach();
    if (!target) return;
    this.#listening = target;
    target.addEventListener('pointerdown', this.#onDown);
    this.#sync();
  }

  #detach(): void {
    this.#restoreTouchAction();
    this.#listening?.removeEventListener('pointerdown', this.#onDown);
    this.#listening = undefined;
  }

  /** Applies the setting: touch-action on or off, and a drag in progress ends when gestures turn off. */
  #sync(): void {
    if (!this.enabled) {
      this.cancel();
      this.#restoreTouchAction();
      return;
    }
    this.#applyTouchAction();
  }

  #touchActionValue(): string {
    const axis = this.#options.axis ?? 'both';
    return axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none';
  }

  #applyTouchAction(): void {
    const target = this.#listening;
    if (!target || this.#options.touchAction === false) return;
    if (this.#touchOwner !== target) {
      this.#restoreTouchAction();
      this.#touchOwner = target;
      this.#touchOriginal = target.style.touchAction;
    }
    target.style.touchAction = this.#touchActionValue();
  }

  #restoreTouchAction(): void {
    if (!this.#touchOwner) return;
    this.#touchOwner.style.touchAction = this.#touchOriginal;
    this.#touchOwner = undefined;
  }

  /**
   * Adds or removes the listeners of a pointer in progress. They sit on the document: a mouse that moves
   * fast leaves a small target before the slop is passed (there is no capture yet), and its moves must still count.
   * Once the drag starts the pointer is captured, so the same events arrive from the target and bubble up.
   */
  #listen(add: boolean): void {
    const target = this.#listening?.ownerDocument;
    if (!target) return;
    const pairs: [keyof DocumentEventMap, (event: PointerEvent) => void][] = [
      ['pointermove', this.#onMove],
      ['pointerup', this.#onUp],
      ['pointercancel', this.#onCancel],
    ];
    for (const [type, listener] of pairs) {
      if (add) target.addEventListener(type, listener as EventListener);
      else target.removeEventListener(type, listener as EventListener);
    }
    // A native drag of an image or a link would cancel the pointer at about 4 px, before the slop.
    if (add) target.addEventListener('dragstart', this.#onDragStart, true);
    else target.removeEventListener('dragstart', this.#onDragStart, true);
    if (!add) this.#guardSelection(false);
  }

  readonly #onDragStart = (event: Event): void => {
    const target = this.#listening;
    if (target && event.composedPath().includes(target)) event.preventDefault();
  };

  readonly #onSelectStart = (event: Event): void => {
    event.preventDefault();
  };

  /** From the start of the drag until reset: no new text selection, and one the pointer already made is dropped. */
  #guardSelection(add: boolean): void {
    const doc = this.#listening?.ownerDocument;
    if (!doc) return;
    if (add === this.#selectionGuarded) return;
    this.#selectionGuarded = add;
    if (add) {
      doc.addEventListener('selectstart', this.#onSelectStart, true);
      // A selection that began before the slop keeps growing with the pointer, unless the target cannot be selected.
      const target = this.#listening!;
      // Read before user-select turns off. `isCollapsed` alone is not enough: a range inside a shadow root reads as collapsed.
      const selection = doc.getSelection();
      if (selection && (!selection.isCollapsed || selection.toString() !== '')) selection.removeAllRanges();
      this.#selectOwner = target;
      this.#selectOriginal = target.style.userSelect;
      target.style.userSelect = 'none';
    } else {
      doc.removeEventListener('selectstart', this.#onSelectStart, true);
      if (this.#selectOwner) this.#selectOwner.style.userSelect = this.#selectOriginal;
      this.#selectOwner = undefined;
    }
  }

  /** Forgets the pointer and removes its listeners. No callbacks. */
  #reset(): void {
    // First: the capture released below fires its own lostpointercapture, which must not reach a callback.
    this.#captured?.removeEventListener('lostpointercapture', this.#onLost);
    this.#captured = undefined;
    if (this.#pointerId !== undefined) {
      this.#listen(false);
      try {
        if (this.#dragging) this.#listening?.releasePointerCapture(this.#pointerId);
      } catch {
        // The pointer is already gone.
      }
    }
    this.#pointerId = undefined;
    this.#pending = false;
    this.#dragging = false;
    this.#last = undefined;
    this.#velocity.reset();
  }

  #sample(event: PointerEvent): void {
    const coalesced = event.type === 'pointermove' ? event.getCoalescedEvents?.() : undefined;
    if (coalesced && coalesced.length > 0) {
      for (const part of coalesced) this.#velocity.add(part.timeStamp, part.clientX, part.clientY);
    } else {
      this.#velocity.add(event.timeStamp, event.clientX, event.clientY);
    }
  }

  #state(event: PointerEvent): DragState {
    const velocity = this.#velocity.velocity();
    const axis = this.#axis;
    return {
      dx: axis === 'y' ? 0 : event.clientX - this.#startX,
      dy: axis === 'x' ? 0 : event.clientY - this.#startY,
      vx: axis === 'y' ? 0 : velocity.x,
      vy: axis === 'x' ? 0 : velocity.y,
      axis,
      pointerType: event.pointerType,
      event,
    };
  }

  readonly #onDown = (event: PointerEvent): void => {
    if (this.#dragging || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || !this.enabled) return;
    if (this.#options.shouldStart && !this.#options.shouldStart(event)) return;
    // A pointer still pending whose end was never seen (it left the target before the slop): start over.
    this.#reset();
    this.#pointerId = event.pointerId;
    this.#pending = true;
    this.#startX = event.clientX;
    this.#startY = event.clientY;
    this.#axis = this.#options.axis ?? 'both';
    this.#velocity.add(event.timeStamp, event.clientX, event.clientY);
    this.#listen(true);
  };

  readonly #onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    this.#sample(event);
    this.#last = event;
    if (this.#pending) {
      this.#maybeStart(event);
      return;
    }
    this.#options.onMove?.(this.#state(event));
  };

  /** Decides whether a pending pointer passed the slop, gave up (moved across the axis), or keeps waiting. */
  #maybeStart(event: PointerEvent): void {
    const slop = this.#options.slop ?? DEFAULT_SLOP;
    const axis = this.#options.axis ?? 'both';
    const adx = Math.abs(event.clientX - this.#startX);
    const ady = Math.abs(event.clientY - this.#startY);
    let started: boolean;
    if (axis === 'x') {
      if (adx >= slop && adx >= ady) started = true;
      else if (ady >= slop) return this.#reset();
      else started = false;
    } else if (axis === 'y') {
      if (ady >= slop && ady >= adx) started = true;
      else if (adx >= slop) return this.#reset();
      else started = false;
    } else {
      started = Math.hypot(adx, ady) >= slop;
      if (started && this.#options.lockAxis) this.#axis = adx >= ady ? 'x' : 'y';
    }
    if (!started) return;
    if (this.#options.shouldBegin && !this.#options.shouldBegin(this.#state(event))) return this.#reset();
    this.#pending = false;
    this.#dragging = true;
    this.#guardSelection(true);
    try {
      this.#listening?.setPointerCapture(event.pointerId);
      // After the call: on touch the pressed child had the implicit capture and loses it now, which is not a lost drag.
      this.#captured = this.#listening;
      this.#captured?.addEventListener('lostpointercapture', this.#onLost);
    } catch {
      // Synthetic events have no active pointer to capture.
    }
    const state = this.#state(event);
    this.#options.onStart?.(state);
    this.#options.onMove?.(state);
  }

  readonly #onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    if (!this.#dragging) {
      this.#reset(); // a tap: it clicks normally
      return;
    }
    this.#sample(event);
    this.#last = event;
    this.#finish('end');
  };

  readonly #onCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    if (!this.#dragging) {
      this.#reset();
      return;
    }
    // The coordinates of a cancel event are not reliable: the state uses the last move.
    this.#finish('cancel');
  };

  /** The capture of the tracker's own target was lost. A child that bubbles the same event is not the target. */
  readonly #onLost = (event: Event): void => {
    // At a host listener `event.target` is retargeted to the host: the real target is first in the path.
    if (event.composedPath()[0] !== this.#captured) return;
    this.#onCancel(event as PointerEvent);
  };

  /** Ends the drag. The state is taken first and the tracker is reset before the callback runs. */
  #finish(kind: 'end' | 'cancel'): void {
    const event = this.#last;
    if (!event) return this.#reset();
    const state = this.#state(event);
    this.#reset();
    if (kind === 'end') {
      this.#guardClick();
      this.#options.onEnd?.(state);
    } else {
      this.#options.onCancel?.(state);
    }
  }

  /** The click that follows the release of a drag is swallowed, once. */
  #guardClick(): void {
    const target = this.#listening;
    if (!target) return;
    this.#removeClickGuard();
    const listener = (click: Event): void => {
      click.preventDefault();
      click.stopImmediatePropagation();
      this.#removeClickGuard();
    };
    target.addEventListener('click', listener, true);
    this.#clickGuard = { target, listener, timer: setTimeout(() => this.#removeClickGuard(), 0) };
  }

  #removeClickGuard(): void {
    const guard = this.#clickGuard;
    if (!guard) return;
    this.#clickGuard = undefined;
    clearTimeout(guard.timer);
    guard.target.removeEventListener('click', guard.listener, true);
  }
}
