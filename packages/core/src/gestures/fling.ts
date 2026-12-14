/**
 * Fling: hands the finger's velocity to the drag spring of a `MotionController`.
 *
 * It does not touch the spring solver. Reduce Motion needs nothing here: the release of a `drag` entry has
 * no bounce in that mode (D: Q12), so the value never crosses its target.
 * Importing this file does nothing (D: Q24).
 */
import type { MotionChannelName, MotionController } from '../motion/motion-controller';
import { project } from './thresholds';

/** Options that decide where a fling comes to rest. */
export interface FlingTargetOptions {
  /** Points the fling snaps to. The one nearest to the projected rest position wins. */
  snapPoints?: readonly number[];
  /** Lower limit, used when there are no snap points. */
  min?: number;
  /** Upper limit, used when there are no snap points. */
  max?: number;
  /** Deceleration per ms, see `project`. */
  rate?: number;
}

/**
 * Where a fling should end: the projected rest position, then the nearest snap point if there are any,
 * else clamped to `[min, max]` where given.
 *
 * @param position - Position in px at release.
 * @param velocity - Release velocity in px/s.
 * @param options - Snap points, limits and deceleration rate.
 */
export function flingTarget(position: number, velocity: number, options: FlingTargetOptions = {}): number {
  const projected = project(position, velocity, options.rate);
  const points = options.snapPoints;
  if (points && points.length > 0) {
    let best = points[0]!;
    for (const point of points) if (Math.abs(point - projected) < Math.abs(best - projected)) best = point;
    return best;
  }
  const { min = -Infinity, max = Infinity } = options;
  return Math.max(min, Math.min(max, projected));
}

/** Options of `fling`. */
export interface FlingOptions extends FlingTargetOptions {
  /** The motion channel that is released, for example `x`. */
  channel: MotionChannelName;
  /** Release velocity in px/s. */
  velocity: number;
  /** Rest position. When set it is used as is, and snap points and limits are ignored. */
  to?: number;
  /** The animated element. The host of the controller by default. */
  target?: HTMLElement;
}

/**
 * Springs a channel to its rest position with the velocity of the finger (`MotionController.release`).
 *
 * @param motion - The controller of the component. Its map needs a `drag` entry.
 * @param options - Channel, velocity and either `to` or the inputs of `flingTarget`.
 * @returns The rest position and a promise that resolves like `release`: `true` at rest, `false` when interrupted.
 */
export function fling(motion: MotionController, options: FlingOptions): { to: number; done: Promise<boolean> } {
  const { channel, velocity, target } = options;
  const position = motion.current(channel, target) ?? 0;
  const to = options.to ?? flingTarget(position, velocity, options);
  const done = motion.release({ [channel]: to }, { [channel]: velocity }, { target });
  return { to, done };
}
