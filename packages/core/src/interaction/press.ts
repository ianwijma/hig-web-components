/**
 * Press controller: tracks "is this control pressed" for pointer, touch and keyboard (G12a).
 *
 * It only reports the pressed state. Activation stays the native `click` of the control inside the host
 * (Space on keyup, Enter on keydown, pointer on release), so the controller fires no events of its own
 * (D: P6) and never calls `.click()`.
 *
 * Pointer: a primary-button `pointerdown` on the host presses. The gesture is followed on the document
 * (no pointer capture, because capture would retarget `click` away from the native control). Leaving the
 * host bounds un-presses, coming back presses again. Releasing outside swallows the click that the browser
 * may still send (touch pointers are captured implicitly). The controller then stays armed until the next
 * `pointerdown` or `keydown` on the host (or disconnect), because on touch devices that click can arrive in a
 * later task. Only pointer-generated clicks (`detail > 0`) are swallowed: keyboard and programmatic
 * `.click()` (`detail` 0) always count. `pointercancel` (for example a scroll starting) un-presses without a click.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { MotionController } from '../motion/motion-controller';

/** Scale of a pressed control (registry A3). */
export const PRESS_SCALE = 0.96;

/** Options of {@link PressController}. */
export interface PressControllerOptions {
  /** Called with the new state each time it changes. A host uses it to set the custom state `pressed`. */
  onChange?: (pressed: boolean) => void;
  /** Returns true while the control is disabled. A disabled control is never pressed. */
  disabled?: () => boolean;
  /** When given, a change runs the `press` animation of this controller, to `PRESS_SCALE` and back to 1. */
  motion?: MotionController;
  /** Element that gets the press animation. The host by default. */
  motionTarget?: () => HTMLElement | null;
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
  #inside = false;
  #key: string | undefined;
  #swallow = false;

  constructor(host: ReactiveControllerHost & HTMLElement, options: PressControllerOptions = {}) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** True while the control is pressed. */
  get pressed(): boolean {
    return this.#pressed;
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
    this.#swallow = false;
    this.#sync(false);
  }

  get #disabled(): boolean {
    return this.#options.disabled?.() ?? false;
  }

  #sync(animate = true): void {
    const pressed = this.#pointerId !== undefined && this.#inside ? true : this.#key !== undefined;
    if (pressed === this.#pressed) return;
    this.#pressed = pressed;
    this.#options.onChange?.(pressed);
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
    doc.removeEventListener('pointermove', this.#onPointerMove);
    doc.removeEventListener('pointerup', this.#onPointerUp);
    doc.removeEventListener('pointercancel', this.#onPointerCancel);
    this.#pointerId = undefined;
    this.#inside = false;
  }

  #within(event: PointerEvent): boolean {
    const box = this.#host.getBoundingClientRect();
    return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#swallow = false;
    if (!event.isPrimary || event.button !== 0 || this.#disabled || this.#pointerId !== undefined) return;
    this.#pointerId = event.pointerId;
    this.#inside = true;
    const doc = this.#host.ownerDocument;
    doc.addEventListener('pointermove', this.#onPointerMove);
    doc.addEventListener('pointerup', this.#onPointerUp);
    doc.addEventListener('pointercancel', this.#onPointerCancel);
    this.#sync();
  };

  readonly #onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    this.#inside = !this.#disabled && this.#within(event);
    this.#sync();
  };

  readonly #onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    const outside = !this.#within(event);
    this.#endPointer();
    this.#sync();
    if (outside) this.#swallow = true;
  };

  readonly #onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointerId) return;
    this.#endPointer();
    this.#sync();
    // The browser sends no click after a cancel, so nothing needs swallowing.
  };

  readonly #onClick = (event: MouseEvent): void => {
    // Keyboard and programmatic clicks have detail 0 and always count.
    if (!this.#swallow || event.detail === 0) return;
    this.#swallow = false;
    event.stopImmediatePropagation();
    event.preventDefault();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    this.#swallow = false;
    if (event.key !== ' ' && event.key !== 'Enter') return;
    if (event.repeat || this.#disabled || this.#key !== undefined) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    this.#key = event.key;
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
