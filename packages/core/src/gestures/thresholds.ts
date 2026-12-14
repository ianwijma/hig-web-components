/**
 * Thresholds: when does a drag start, and when does a release commit (docs/hig/02-motion.md 2.4).
 *
 * All numbers are tunable defaults. None of them is verified against a real device.
 * Importing this file does nothing (D: Q24).
 */

/** Distance in px before a drag starts. The HIG talks of about 10 pt. Unverified, tunable. */
export const DEFAULT_SLOP = 10;

/** Release velocity in px/s that commits a gesture even over a short distance. Unverified, tunable. */
export const DEFAULT_COMMIT_VELOCITY = 300;

/** How fast a flick slows down, per ms. The value of a scroll view on iOS. */
export const DECELERATION_RATE = 0.998;

/**
 * Where a flick comes to rest: the position plus the distance it would still travel while slowing down.
 *
 * @param position - Position in px.
 * @param velocity - Velocity in px/s.
 * @param rate - Deceleration per ms.
 */
export function project(position: number, velocity: number, rate: number = DECELERATION_RATE): number {
  return position + ((velocity / 1000) * rate) / (1 - rate);
}

/**
 * Whether a release commits. True when the distance is far enough, or the release is fast enough in the
 * direction of the distance. A velocity against the distance never commits. Pass signed values.
 *
 * @param distance - Signed distance moved, px.
 * @param velocity - Signed release velocity, px/s.
 * @param options - `distance` is the distance that commits on its own. `velocity` defaults to `DEFAULT_COMMIT_VELOCITY`.
 */
export function passesThreshold(
  distance: number,
  velocity: number,
  options: { distance: number; velocity?: number },
): boolean {
  if (Math.abs(distance) >= options.distance) return true;
  const sameDirection = distance === 0 || Math.sign(velocity) === Math.sign(distance);
  return sameDirection && Math.abs(velocity) >= (options.velocity ?? DEFAULT_COMMIT_VELOCITY);
}
