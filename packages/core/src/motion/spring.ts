/**
 * Spring solver (D: Q10). A closed-form damped harmonic oscillator, no library.
 *
 * Pure functions and one small class. Nothing here touches the DOM or runs at load time (D: Q24).
 * A spring is described either by Apple's `{ duration, bounce }` or by physical
 * `{ stiffness, damping, mass }` (D: Q11); every function accepts both.
 * Conversion and settle definition: docs/hig/02-motion.md section 2.1.
 */

/** Spring written the way people think of it: pace and bounce. `bounce` 0 = critical, above 0 overshoots, below 0 is overdamped. */
export interface SpringDurationBounce {
  /** Perceptual duration in seconds. This is not the settle time. */
  readonly duration: number;
  /** Bounce from -1 to 1, both excluded: 0 is critical damping, above 0 overshoots, below 0 creeps. Other values throw. */
  readonly bounce: number;
}

/** Spring written as physics. Units: seconds and unit distance. */
export interface SpringPhysical {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

/** A spring token is one form or the other. */
export type SpringToken = SpringDurationBounce | SpringPhysical;

/** Position and velocity of a spring at one moment. Velocity is units per second. */
export interface SpringState {
  readonly value: number;
  readonly velocity: number;
}

/** Longest settle time returned, in seconds. A spring that is still moving after this long is cut off. */
export const MAX_SETTLE_SECONDS = 10;

/** Settle tolerance of Apple's `settlingDuration`, relative to the distance travelled. */
export const SETTLE_EPSILON = 0.001;

/** Largest step `Spring.advance` integrates at once. A long frame is not allowed to jump. */
export const MAX_STEP_SECONDS = 1 / 30;

/**
 * Smallest move distance the rest thresholds are measured against (1 px, or one whole unit of scale or opacity).
 * Without it a release at the target with a velocity would be held to a near-zero threshold and ring for twice as long.
 */
export const REST_DISTANCE_FLOOR = 1;

/** Type guard: the physical form. */
export function isPhysical(token: SpringToken): token is SpringPhysical {
  return 'stiffness' in token;
}

function invalid(token: SpringToken, why: string): never {
  throw new Error(`Invalid spring token ${JSON.stringify(token)}: ${why}.`);
}

/** Throws a clear error for values that would give NaN or nonsense. */
function validate(token: SpringToken): void {
  const values = Object.values(token) as number[];
  if (!values.every((v) => typeof v === 'number' && Number.isFinite(v))) invalid(token, 'every value must be a finite number');
  if (isPhysical(token)) {
    if (token.stiffness <= 0) invalid(token, 'stiffness must be greater than 0');
    if (token.mass <= 0) invalid(token, 'mass must be greater than 0');
    if (token.damping <= 0) invalid(token, 'damping must be greater than 0 (an undamped spring never rests)');
    return;
  }
  if (token.duration <= 0) invalid(token, 'duration must be greater than 0');
  if (token.bounce <= -1 || token.bounce >= 1) invalid(token, 'bounce must be greater than -1 and less than 1');
}

/** The physical form of a token (mass 1 for duration + bounce). Throws on values that make no spring. */
export function toPhysical(token: SpringToken): SpringPhysical {
  validate(token);
  if (isPhysical(token)) return token;
  const { duration, bounce } = token;
  const stiffness = (2 * Math.PI / duration) ** 2;
  const damping =
    bounce >= 0 ? (4 * Math.PI * (1 - bounce)) / duration : (4 * Math.PI) / (duration * (1 + bounce));
  return { stiffness, damping, mass: 1 };
}

/** Damping ratio: below 1 it overshoots, 1 is critical, above 1 it creeps. */
export function dampingRatio(token: SpringToken): number {
  const { stiffness, damping, mass } = toPhysical(token);
  return damping / (2 * Math.sqrt(stiffness * mass));
}

/** The same token with its bounce limited to 0 (no overshoot). Used by Reduce Motion (D: Q12). */
export function withoutBounce(token: SpringToken): SpringToken {
  if (!isPhysical(token)) return token.bounce > 0 ? { duration: token.duration, bounce: 0 } : token;
  if (dampingRatio(token) >= 1) return token;
  // Raise the damping to critical, keep stiffness and mass.
  return { stiffness: token.stiffness, damping: 2 * Math.sqrt(token.stiffness * token.mass), mass: token.mass };
}

const CRITICAL_BAND = 1e-9;

/**
 * Where the spring is `t` seconds after it left `from` with velocity `v0`, aiming at `to`.
 * Exact for under-, critically and over-damped springs, so any `t` is as good as any other.
 */
export function springValue(token: SpringToken, t: number, from: number, to: number, v0 = 0): SpringState {
  const { stiffness, damping, mass } = toPhysical(token);
  const x0 = from - to;
  if (t <= 0) return { value: from, velocity: v0 };
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  let x: number;
  let v: number;
  if (Math.abs(zeta - 1) < CRITICAL_BAND) {
    const k = v0 + w0 * x0;
    const decay = Math.exp(-w0 * t);
    x = decay * (x0 + k * t);
    v = decay * (k - w0 * (x0 + k * t));
  } else if (zeta < 1) {
    const a = zeta * w0;
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const b = (v0 + a * x0) / wd;
    const decay = Math.exp(-a * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    x = decay * (x0 * cos + b * sin);
    v = decay * (-a * (x0 * cos + b * sin) + wd * (b * cos - x0 * sin));
  } else {
    const root = w0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * w0 + root;
    const r2 = -zeta * w0 - root;
    const c2 = (v0 - r1 * x0) / (r2 - r1);
    const c1 = x0 - c2;
    const e1 = Math.exp(r1 * t);
    const e2 = Math.exp(r2 * t);
    x = c1 * e1 + c2 * e2;
    v = c1 * r1 * e1 + c2 * r2 * e2;
  }
  return { value: to + x, velocity: v };
}

/**
 * Seconds until the spring stays within `eps` of its target, for a unit move (0 to 1) with
 * initial velocity `v0`. Apple's definition (target 1, velocity 0, eps 0.001) by default.
 * Capped at `MAX_SETTLE_SECONDS`.
 */
export function settleTime(token: SpringToken, eps = SETTLE_EPSILON, v0 = 0): number {
  const step = 0.001;
  let last = 0;
  for (let t = 0; t <= MAX_SETTLE_SECONDS; t += step) {
    if (Math.abs(springValue(token, t, 0, 1, v0).value - 1) > eps) last = t;
  }
  if (last >= MAX_SETTLE_SECONDS - step) return MAX_SETTLE_SECONDS;
  // Refine inside the last step.
  let lo = last;
  let hi = last + step;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (Math.abs(springValue(token, mid, 0, 1, v0).value - 1) > eps) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** A number with at most 4 decimals and no trailing zeros. */
function fixed4(n: number): string {
  return String(Number(n.toFixed(4)));
}

/**
 * The spring as a CSS `linear()` easing: `samples` points across the settle time, 4 decimals,
 * first point 0 and last point 1. Play it over `settleTime(token)` seconds.
 */
export function linearEasing(token: SpringToken, samples = 40): string {
  const total = settleTime(token);
  const points: string[] = [];
  for (let i = 0; i < samples; i++) {
    if (i === 0) points.push('0');
    else if (i === samples - 1) points.push('1');
    else points.push(fixed4(springValue(token, (total * i) / (samples - 1), 0, 1).value));
  }
  return `linear(${points.join(', ')})`;
}

/**
 * One animated number: a value that chases a target. Interruptible: `retarget` keeps the
 * current value and velocity, so the motion never jumps (D: doc 02 rule 2).
 */
export class Spring {
  /** Current position. */
  value: number;
  /** Current velocity in units per second. */
  velocity = 0;
  /** Position the spring moves toward. */
  target: number;
  /** The spring in physical form. */
  physical: SpringPhysical;
  /** When true the value never crosses the target: the step that would cross it lands on it and stops. Reduce Motion (D: Q12). */
  clamp = false;
  /** Distance of the current move (at least `REST_DISTANCE_FLOOR`), the unit the rest thresholds are relative to. */
  #scale = REST_DISTANCE_FLOOR;

  /**
   * A non-finite `target` is ignored (the spring stays where it is) and a non-finite `value` starts at the target,
   * so a bad input can never keep the spring from resting.
   */
  constructor(value: number, token: SpringToken, target = value) {
    this.physical = toPhysical(token);
    this.target = Number.isFinite(target) ? target : Number.isFinite(value) ? value : 0;
    this.value = Number.isFinite(value) ? value : this.target;
    this.#scale = Math.max(Math.abs(this.target - this.value), REST_DISTANCE_FLOOR);
  }

  /** True when the spring is close enough to its target and slow enough to stop. */
  get atRest(): boolean {
    return (
      Math.abs(this.velocity) < 0.01 * this.#scale && Math.abs(this.value - this.target) < SETTLE_EPSILON * this.#scale
    );
  }

  /**
   * Aims at a new target from the current value and velocity. `token` and `velocity` are optional.
   * A non-finite `to` is ignored (the spring aims at where it is) and a non-finite `velocity` counts as 0.
   */
  retarget(to: number, token?: SpringToken, velocity?: number): void {
    if (token) this.physical = toPhysical(token);
    if (velocity !== undefined) this.velocity = Number.isFinite(velocity) ? velocity : 0;
    this.target = Number.isFinite(to) ? to : this.value;
    this.#scale = Math.max(Math.abs(this.target - this.value), REST_DISTANCE_FLOOR);
  }

  /** Jumps to `value` and stops there. */
  set(value: number): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.#scale = REST_DISTANCE_FLOOR;
  }

  /**
   * Moves the spring forward. Returns true while it is still moving; snaps to the target at rest.
   * A non-finite step is ignored (it counts as 0 seconds); a non-finite value or velocity is repaired first.
   */
  advance(dtSeconds: number): boolean {
    if (!Number.isFinite(this.velocity)) this.velocity = 0;
    if (!Number.isFinite(this.target)) this.target = Number.isFinite(this.value) ? this.value : 0;
    if (!Number.isFinite(this.value)) this.value = this.target;
    if (this.atRest) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    const dt = Number.isFinite(dtSeconds) ? Math.min(Math.max(dtSeconds, 0), MAX_STEP_SECONDS) : 0;
    const before = this.value - this.target;
    const next = springValue(this.physical, dt, this.value, this.target, this.velocity);
    this.value = next.value;
    this.velocity = next.velocity;
    const crossed = this.clamp && before !== 0 && Math.sign(before) !== Math.sign(this.value - this.target);
    if (crossed || this.atRest) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    return true;
  }
}
