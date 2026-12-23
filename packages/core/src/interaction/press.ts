/**
 * Press controller: tracks "is this control pressed" for pointer, touch and keyboard (G12a).
 *
 * It only reports the pressed state. Activation stays the native `click` of the control inside the host
 * (Space on keyup, Enter on keydown, pointer on release), so the controller fires no events of its own
 * (D: P6) and never calls `.click()`.
 *
 * Pointer: a primary-button `pointerdown` on the host presses. The gesture is followed on the document
 * (no pointer capture, because capture would retarget `click` away from the native control). Leaving the
 * host bounds un-presses, coming back presses again (mouse and pen). A touch that leaves the bounds ends the
 * press for good. Releasing outside swallows the click that the browser may still send (touch pointers are
 * captured implicitly). The swallow lasts until the click, the next `pointerdown` or `keydown` on the host,
 * disconnect, or a short timer, because on touch devices that click can arrive in a later task. Only pointer-generated clicks (`detail > 0`) are swallowed: keyboard and programmatic
 * `.click()` (`detail` 0) always count. `pointercancel` (for example a scroll starting) un-presses without a click.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { MotionController } from '../motion/motion-controller';

/** Scale of a pressed control (registry A3). */
export const PRESS_SCALE = 0.96;

/** How long a release outside keeps swallowing the click. A touch tap click can arrive in a later task. */
const SWALLOW_WINDOW_MS = 500;

/** The keys that press unless `keys` says otherwise. */
const DEFAULT_KEYS: readonly string[] = [' ', 'Enter'];

/** A point in px from the host's top-left corner. */
export interface PressOrigin {
  x: number;
  y: number;
}

/** Options of {@link PressController}. */
export interface PressControllerOptions {
  /**
   * Called with the new state each time it changes. A host uses it to set the custom state `pressed`.
   * The second argument is where the press started, in px from the host's top-left corner (what `glass-surface`
   * takes as `pressOrigin`), or `null` for a keyboard press (the centre). While a press ends it is the same point as at the start.
   */
  onChange?: (pressed: boolean, origin: PressOrigin | null) => void;
  /** Returns true while the control is disabled. A disabled control is never pressed. */
  disabled?: () => boolean;
  /**
   * True for a `pointerdown` that is not a press of this control although it is inside it: one on a nested control of the same kind (a
   * tree item inside a tree item). Default: every pointerdown counts.
   */
  ignore?: (event: PointerEvent) => boolean;
  /** When given, a change runs the `press` animation of this controller, to `PRESS_SCALE` and back to 1. */
  motion?: MotionController;
  /** Element that gets the press animation. The host by default. */
  motionTarget?: () => HTMLElement | null;
  /**
   * `KeyboardEvent.key` values that press. Space and Enter by default, like a native button.
   * A control whose native element ignores Enter (a checkbox) passes `[' ']`.
   */
  keys?: readonly string[];
  /**
   * Whether a release outside the control swallows the click that may still follow (default `true`).
   * A control that must never cancel a click (a link) passes `false`: the press state still ends, the click is left alone.
   */
  swallowClick?: boolean;
}

/**
 * Pressed state for button-like components. Fires no custom events.
 * Create it in the component constructor: `readonly press = new PressController(this, { onChange })`.
 */
export class PressController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: PressControllerOptions;
  #pressed = false;
  #pointerId: number | undefined;
  #origin: PressOrigin | null = null;
  #inside = false;
  #key: string | undefined;
  #swallow = false;
  #swallowTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: PressControllerOptions = {}) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** True while the control is pressed. */
  get pressed(): boolean {
    return this.#pressed;
  }

  /** Where the current pointer press started (px from the host's top-left corner), or `null` (no press, or a keyboard press). */
  get origin(): PressOrigin | null {
    return this.#pressed ? this.#origin : null;
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    const host = this.#host;
    host.addEventListener('pointerdown', this.#onPointerDown);
    host.addEventListener('keydown', this.#onKeyDown);
    host.addEventListener('keyup', this.#onKeyUp);
    host.addEventListener('focusout', this.#onFocusOut);
    host.addEventListener('click', this.#onClick, true);
  }

  /** Lit lifecycle: removes every listener and clears the pressed state. */
  hostDisconnected(): void {
    const host = this.#host;
    host.removeEventListener('pointerdown', this.#onPointerDown);
    host.removeEventListener('keydown', this.#onKeyDown);
    host.removeEventListener('keyup', this.#onKeyUp);
    host.removeEventListener('focusout', this.#onFocusOut);
    host.removeEventListener('click', this.#onClick, true);
    this.#endPointer();
    this.#key = undefined;
    this.#clearSwallow();
    const wasPressed = this.#pressed;
    this.#sync(false);
    // The motion controller's own disconnect jumps a running press to its target. Retarget to rest first,
    // so the scale is back at 1 when the element reconnects (for example a list re-render moved it).
    const motion = this.#options.motion;
    if (wasPressed && motion) {
      const target = this.#options.motionTarget?.();
      void motion.run('press', { scale: 1 }, target ? { target } : {});
      motion.stop();
    }
  }

  /** Lit lifecycle: a control that became disabled (for example in its own click handler) is no longer pressed. */
  hostUpdate(): void {
    if (!this.#disabled) return;
    this.#endPointer();
    this.#key = undefined;
    this.#sync();
  }

  get #disabled(): boolean {
    return this.#options.disabled?.() ?? false;
  }

  #sync(animate = true): void {
    const pressed = this.#pointerId !== undefined && this.#inside ? true : this.#key !== undefined;
    if (pressed === this.#pressed) return;
    this.#pressed = pressed;
    this.#options.onChange?.(pressed, this.#origin);
    this.#host.requestUpdate();
    const motion = this.#options.motion;
    if (animate && motion) {
      const target = this.#options.motionTarget?.();
      void motion.run('press', { scale: pressed ? PRESS_SCALE : 1 }, target ? { target } : {});
    }
  }

  #endPointer(): void {
    if (this.#pointerId === undefined) return;
    const doc = this.#host.ownerDocument;
    doc.removeEventListener('pointermove', this.#onPointerMove, true);
    doc.removeEventListener('pointerup', this.#onPointerUp, true);
    doc.removeEventListener('pointercancel', this.#onPointerCancel, true);
    this.#pointerId = undefined;
    this.#inside = false;
  }

  /**
   * True when the pointer is over the control. That is the host's box, or whatever the browser hit-tests to the host
   * or inside it: a hit area larger than the box (a pseudo-element, a larger inner input) counts too.
   */
  #within(event: PointerEvent): boolean {
    const box = this.#host.getBoundingClientRect();
    if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return true;
    // The topmost element at the point, in the scope of the host (a shadow-internal hit is retargeted to the host).
    const hit = (this.#host.getRootNode() as Document | ShadowRoot).elementFromPoint?.(event.clientX, event.clientY);
    return hit != null && this.#host.contains(hit);
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#clearSwallow();
    if (!event.isPrimary || event.button !== 0 || this.#disabled || this.#pointerId !== undefined || this.#options.ignore?.(event)) return;
    this.#pointerId = event.pointerId;
    this.#inside = true;
    const box = this.#host.getBoundingClientRect();
    this.#origin = { x: event.clientX - box.left, y: event.clientY - box.top };
    const doc = this.#host.ownerDocument;
    // Capture phase: an ancestor that stops propagation of pointerup must not leave the press stuck.
    doc.addEventListener('pointermove', this.#onPointerMove, true);
    doc.addEventListener('pointerup', this.#onPointerUp, true);
    doc.addEventListener('pointercancel', this.#onPointerCancel, true);
    this.#sync();
  };

  readonly #onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    if (event.buttons === 0) {
      // The release was missed (for example outside the window): a move with no button down ends the press.
      this.#endPointer();
      this.#sync();
      return;
    }
    if (this.#disabled) {
      this.#endPointer();
      this.#sync();
      return;
    }
    const inside = this.#within(event);
    if (!inside && event.pointerType === 'touch') {
      // A finger that leaves the control is done: like a cancel, and moving back in does not press again.
      this.#endPointer();
      this.#sync();
      this.#armSwallow();
      return;
    }
    this.#inside = inside;
    this.#sync();
  };

  readonly #onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    const outside = !this.#within(event);
    this.#endPointer();
    this.#sync();
    if (outside) this.#armSwallow();
  };

  #armSwallow(): void {
    this.#clearSwallow();
    if (this.#options.swallowClick === false) return;
    this.#swallow = true;
    this.#swallowTimer = setTimeout(() => {
      this.#swallow = false;
      this.#swallowTimer = undefined;
    }, SWALLOW_WINDOW_MS);
  }

  #clearSwallow(): void {
    this.#swallow = false;
    if (this.#swallowTimer !== undefined) clearTimeout(this.#swallowTimer);
    this.#swallowTimer = undefined;
  }

  readonly #onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    this.#endPointer();
    this.#sync();
    // The browser sends no click after a cancel, so nothing needs swallowing.
  };

  readonly #onClick = (event: MouseEvent): void => {
    // Keyboard and programmatic clicks have detail 0 and always count.
    if (!this.#swallow || event.detail === 0) return;
    this.#clearSwallow();
    event.stopImmediatePropagation();
    event.preventDefault();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    this.#clearSwallow();
    if (!(this.#options.keys ?? DEFAULT_KEYS).includes(event.key)) return;
    if (event.repeat || this.#disabled || this.#key !== undefined) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    this.#key = event.key;
    // A key press has no point (the glow is centred), unless a pointer press is already running.
    if (this.#pointerId === undefined) this.#origin = null;
    this.#sync();
  };

  readonly #onKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== this.#key) return;
    this.#key = undefined;
    this.#sync();
  };

  readonly #onFocusOut = (): void => {
    if (this.#key === undefined) return;
    this.#key = undefined;
    this.#sync();
  };
}
