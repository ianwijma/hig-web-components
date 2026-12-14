/**
 * Swipe recognition: a quick flick in one direction.
 *
 * Pure function over a finished move. It does not listen to anything. Importing this file does nothing (D: Q24).
 */
import { DEFAULT_COMMIT_VELOCITY } from './thresholds';

/** The direction the finger moved. Physical: `left` is towards the left edge of the screen, also in RTL. */
export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

/**
 * Tells whether a move was a swipe, and which way.
 *
 * The axis with the larger distance wins (restricted by `options.axis`). That axis needs at least
 * `minDistance` px and `minVelocity` px/s, both in the same direction. Otherwise the result is `null`.
 *
 * @param move - Distance (`dx`, `dy`, px) and release velocity (`vx`, `vy`, px/s).
 * @param options - `axis` limits the directions (default `both`), `minDistance` defaults to 30,
 * `minVelocity` to `DEFAULT_COMMIT_VELOCITY`.
 */
export function recogniseSwipe(
  move: { dx: number; dy: number; vx: number; vy: number },
  options: { axis?: 'x' | 'y' | 'both'; minDistance?: number; minVelocity?: number } = {},
): SwipeDirection | null {
  const { axis = 'both', minDistance = 30, minVelocity = DEFAULT_COMMIT_VELOCITY } = options;
  const horizontal = axis === 'x' || (axis === 'both' && Math.abs(move.dx) >= Math.abs(move.dy));
  const distance = horizontal ? move.dx : move.dy;
  const velocity = horizontal ? move.vx : move.vy;
  if (!Number.isFinite(distance) || !Number.isFinite(velocity)) return null;
  if (Math.abs(distance) < minDistance || Math.abs(velocity) < minVelocity) return null;
  if (Math.sign(distance) !== Math.sign(velocity)) return null;
  if (horizontal) return distance < 0 ? 'left' : 'right';
  return distance < 0 ? 'up' : 'down';
}
