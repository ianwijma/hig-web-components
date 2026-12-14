/**
 * Keyboard alternatives for gestures (D: P11). Every gesture a component offers needs one.
 *
 * Pure helpers: they turn a keydown into a step or a direction, they add no listeners.
 * They work whatever the `gestures` setting is: that setting only turns off pointer gestures.
 *
 * Keys map to physical directions: ArrowLeft is always `left`. The component decides what a direction
 * means, including in right-to-left layouts. Importing this file does nothing (D: Q24).
 */
import type { SwipeDirection } from './swipe';

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>;

const DIRECTIONS: Record<string, SwipeDirection> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** The direction of an arrow key that the axis allows, `null` for other keys or with Ctrl, Meta or Alt held. */
function directionOf(event: KeyEventLike, axis: 'x' | 'y' | 'both'): SwipeDirection | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const direction = DIRECTIONS[event.key];
  if (!direction) return null;
  const horizontal = direction === 'left' || direction === 'right';
  if (axis === 'x' && !horizontal) return null;
  if (axis === 'y' && horizontal) return null;
  return direction;
}

/**
 * The offset an arrow key moves a draggable by: `step` px, `largeStep` px with Shift.
 * ArrowRight is +x and ArrowDown is +y. Returns `null` for other keys, a key the axis does not allow,
 * or when Ctrl, Meta or Alt is held. Call `preventDefault` when it returns an offset.
 *
 * @param event - The keydown event.
 * @param options - `axis` (default `both`), `step` (default 10 px), `largeStep` (default 50 px).
 */
export function dragKeyDelta(
  event: KeyEventLike,
  options: { axis?: 'x' | 'y' | 'both'; step?: number; largeStep?: number } = {},
): { x: number; y: number } | null {
  const { axis = 'both', step = 10, largeStep = 50 } = options;
  const direction = directionOf(event, axis);
  if (!direction) return null;
  const size = event.shiftKey ? largeStep : step;
  switch (direction) {
    case 'left':
      return { x: -size, y: 0 };
    case 'right':
      return { x: size, y: 0 };
    case 'up':
      return { x: 0, y: -size };
    default:
      return { x: 0, y: size };
  }
}

/**
 * The swipe an arrow key stands for: ArrowLeft is `left`, ArrowRight `right`, ArrowUp `up`, ArrowDown `down`.
 * Returns `null` for other keys, a key the axis does not allow, or when Ctrl, Meta or Alt is held. Call `preventDefault` when it returns a direction.
 *
 * @param event - The keydown event.
 * @param options - `axis` (default `both`).
 */
export function swipeKeyDirection(
  event: KeyEventLike,
  options: { axis?: 'x' | 'y' | 'both' } = {},
): SwipeDirection | null {
  return directionOf(event, options.axis ?? 'both');
}
