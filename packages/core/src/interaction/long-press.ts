/**
 * Long press: tells a host that a pointer was held on a target (S46, C7-12). A small reusable helper, so the quick
 * actions, the dock (S52) and the context menus decide a long press the same way.
 *
 * The rules, in one place (the defaults are Apple's `UILongPressGestureRecognizer` values, S46-i; a host reads them from the
 * `longPressDuration` and `longPressMovement` settings):
 * - A primary pointer (mouse main button, a finger, a pen) held for {@link LONG_PRESS_DELAY_MS} without moving more than
 *   {@link LONG_PRESS_MOVE_TOLERANCE_PX} calls `onLongPress` once.
 * - Releasing, a cancelled pointer, a pointer that leaves the target, a scroll, moving too far or a second pointer ends the wait.
 * - After a long press that fired, the click that the release brings is swallowed (capture phase, `preventDefault` and
 *   `stopImmediatePropagation`), so a link or button under the finger is not activated. The flag ends with the click, the next
 *   press or the next key.
 * - It has no events of its own and no timer outside a press. Nothing runs at load (D: Q24).
 */

/** Time a pointer is held before it counts as a long press: Apple's `minimumPressDuration`, 0.5 s (S46-i). */
export const LONG_PRESS_DELAY_MS = 500;

/** How far the pointer may move during the hold, in px: Apple's `allowableMovement`, 10 pt (S46-i). */
export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

/** Options of {@link attachLongPress}. */
export interface LongPressOptions {
  /** Called once when a press has been held long enough. `event` is the `pointerdown` that started it. */
  onLongPress: (event: PointerEvent) => void;
  /** True while long press is off (a disabled host). Checked when the pointer goes down. */
  disabled?: () => boolean;
  /** Hold time in ms, or a function that returns it (read when each press starts). Default {@link LONG_PRESS_DELAY_MS}. */
  delay?: number | (() => number);
  /** Movement tolerance in px, or a function that returns it (read when each press starts). Default {@link LONG_PRESS_MOVE_TOLERANCE_PX}. */
  tolerance?: number | (() => number);
}

/**
 * Listens on `target` for a long press. Returns a function that removes every listener and stops a press that is waiting.
 * `target` is usually the trigger element; a host calls this when it connects and the returned function when it disconnects.
 */
export function attachLongPress(target: EventTarget, options: LongPressOptions): () => void {
  const read = (value: number | (() => number) | undefined, fallback: number): number =>
    (typeof value === 'function' ? value() : value) ?? fallback;
  let tolerance = LONG_PRESS_MOVE_TOLERANCE_PX;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pointerId = -1;
  let startX = 0;
  let startY = 0;
  /** The long press fired: the next click is the release of it. */
  let swallow = false;

  const cancel = (): void => {
    clearTimeout(timer);
    timer = undefined;
    pointerId = -1;
    globalThis.removeEventListener?.('scroll', onScroll, true);
  };

  /** A scroll anywhere moves the content under a held pointer: the press is no longer on what it started on. */
  const onScroll = (): void => cancel();

  const onPointerDown = (raw: Event): void => {
    const event = raw as PointerEvent;
    swallow = false;
    // A second finger, or a press while one is waiting, ends the wait.
    if (timer !== undefined) {
      cancel();
      return;
    }
    if (event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0) || options.disabled?.()) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    tolerance = read(options.tolerance, LONG_PRESS_MOVE_TOLERANCE_PX);
    globalThis.addEventListener?.('scroll', onScroll, true);
    timer = setTimeout(() => {
      cancel();
      swallow = true;
      options.onLongPress(event);
    }, read(options.delay, LONG_PRESS_DELAY_MS));
  };

  const onPointerMove = (raw: Event): void => {
    const event = raw as PointerEvent;
    if (timer === undefined || event.pointerId !== pointerId) return;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > tolerance) cancel();
  };

  const onPointerEnd = (raw: Event): void => {
    if ((raw as PointerEvent).pointerId === pointerId) cancel();
  };

  const onClick = (event: Event): void => {
    if (!swallow) return;
    swallow = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onKeyDown = (): void => {
    swallow = false;
  };

  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerup', onPointerEnd);
  target.addEventListener('pointercancel', onPointerEnd);
  // A mouse that leaves the target gets no more `pointermove` and no `pointerup` here (a touch is captured by its target).
  target.addEventListener('pointerleave', onPointerEnd);
  // The click is judged in the capture phase, before the trigger's own listeners.
  target.addEventListener('click', onClick, true);
  target.addEventListener('keydown', onKeyDown);

  return () => {
    cancel();
    swallow = false;
    target.removeEventListener('pointerdown', onPointerDown);
    target.removeEventListener('pointermove', onPointerMove);
    target.removeEventListener('pointerup', onPointerEnd);
    target.removeEventListener('pointercancel', onPointerEnd);
    target.removeEventListener('pointerleave', onPointerEnd);
    target.removeEventListener('click', onClick, true);
    target.removeEventListener('keydown', onKeyDown);
  };
}
