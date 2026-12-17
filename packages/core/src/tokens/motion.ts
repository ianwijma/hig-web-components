/**
 * Motion token data: the single source of the `--glass-motion-*` custom properties and of the
 * spring parameters the motion controller reads (D: Q11).
 *
 * Plain data only. `scripts/build-tokens.ts` turns it into `motion.generated.ts` and
 * `dist/tokens.css` through `generate.ts`. A spring is `{ duration, bounce }` or
 * `{ stiffness, damping, mass }`. The CSS duration of a token is its settle time, not `duration`.
 *
 * Values are the prototype's (D: Q27). Source comments: `P:n` = prototypes/springs/index.html line n.
 */
import type { SpringToken } from '../motion/spring';

/** One motion token. `id` is what a motion map names, `name` is the CSS variable part. */
export interface MotionTokenDef {
  /** `spring.<preset>` for the presets, `fade` for the Reduce Motion fade. */
  readonly id: MotionTokenName;
  /** Name without the `--glass-motion-` prefix. */
  readonly name: string;
  readonly spring: SpringToken;
}

/** The names a motion map can use. */
export type MotionTokenName = 'spring.smooth' | 'spring.snappy' | 'spring.bouncy' | 'fade';

/** The names of the loop tokens a `loop` entry of a motion map can use. */
export type LoopTokenName = 'loop.spinner';

/**
 * A loop token: an endless, linear animation (not a spring). The controller plays it with the Web Animations API,
 * `iterations: Infinity`, `easing: linear` and `duration: period`.
 */
export interface LoopTokenDef {
  readonly id: LoopTokenName;
  /** Name for CSS and docs, without a prefix. */
  readonly name: string;
  /** Time of one cycle in milliseconds. */
  readonly period: number;
}

/** Every loop token. Periods are provisional until the owner measures the Apple spinner (G24b-o). */
export const LOOP_TOKENS: readonly LoopTokenDef[] = Object.freeze([
  // Provisional: one turn of the eight-tick spinner takes 1000 ms.
  { id: 'loop.spinner', name: 'spinner', period: 1000 },
]);

/** The three presets; Apple's `.smooth`, `.snappy`, `.bouncy` (docs/hig/02-motion.md 2.2). */
export const SPRING_PRESETS = ['smooth', 'snappy', 'bouncy'] as const;

/** A preset name, as the `motion-<key>` settings spell it. */
export type SpringPresetName = (typeof SPRING_PRESETS)[number];

/** Every motion token, in output order. */
export const MOTION_TOKENS: readonly MotionTokenDef[] = Object.freeze([
  { id: 'spring.smooth', name: 'smooth', spring: { duration: 0.5, bounce: 0 } },
  { id: 'spring.snappy', name: 'snappy', spring: { duration: 0.5, bounce: 0.15 } },
  { id: 'spring.bouncy', name: 'bouncy', spring: { duration: 0.5, bounce: 0.3 } },
  // Reduce Motion fade (D: Q12): the prototype's sheet fade is a critical spring with duration 0.3 s (P:671).
  // The CSS duration is its settle time, about 441 ms, not 0.3 s. The 0.2 to 0.3 s cross-dissolve figure
  // in docs/hig/02-motion.md is unverified. No bounce, so the spring itself never overshoots opacity.
  { id: 'fade', name: 'fade', spring: { duration: 0.3, bounce: 0 } },
]);
