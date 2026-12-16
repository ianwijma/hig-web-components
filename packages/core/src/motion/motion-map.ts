/**
 * The motion map every component declares (registry A3). Types and names only: nothing here runs at load.
 *
 * A component lists its animations once, as `static motion`, and the motion controller
 * picks the driver and applies Reduce Motion and the per-key settings.
 *
 * @example
 * class GlassSwitch extends GlassElement {
 *   static motion: MotionMap = {
 *     press: { token: 'spring.snappy', interruptible: true },
 *     state: { token: 'spring.bouncy' },
 *     drag: { token: 'spring.bouncy' },
 *   };
 * }
 */
import type { GlassSettingName } from '../config/settings';
import type { LoopTokenName, MotionTokenName } from '../tokens/motion';

/** What an animation is for. */
export type MotionKey = 'enter' | 'exit' | 'press' | 'state' | 'drag' | 'scroll' | 'morph' | 'loop';

/** Every key, in the order of registry A3. */
export const MOTION_KEYS: readonly MotionKey[] = Object.freeze([
  'enter',
  'exit',
  'press',
  'state',
  'drag',
  'scroll',
  'morph',
  'loop',
] as const);

/** One row of the map. */
export interface MotionEntry {
  /** The motion token this animation uses, for example `spring.snappy`. The `loop` key uses a loop token (`loop.spinner`), the other keys a spring token. */
  readonly token: MotionTokenName | LoopTokenName;
  /** True when the user can interrupt it. A JS spring then drives it, so velocity carries over. `drag` is always a JS spring. */
  readonly interruptible?: boolean;
  /**
   * Custom channels (`--name`) of this key that are movement, like `x`, `y` and `scale`: a size, a position, a progress along an axis.
   * Reduce Motion makes them jump, a drag release has no overshoot, and a loop on them stays at its start value.
   * Channels not listed are fades.
   */
  readonly movement?: readonly `--${string}`[];
}

/** The motion map of a component. Keys it does not use are left out. */
export type MotionMap = Partial<Record<MotionKey, MotionEntry>>;

/** The G3 setting that overrides the token of each key (`motion-enter` ... `motion-loop`). */
export const MOTION_KEY_SETTINGS: Readonly<Record<MotionKey, GlassSettingName>> = Object.freeze({
  enter: 'motionEnter',
  exit: 'motionExit',
  press: 'motionPress',
  state: 'motionState',
  drag: 'motionDrag',
  scroll: 'motionScroll',
  morph: 'motionMorph',
  loop: 'motionLoop',
});
