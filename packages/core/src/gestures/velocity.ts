/**
 * Velocity tracker: the speed of a finger or pointer from its last moments (docs/hig/02-motion.md 2.4).
 *
 * Feed it timed points, ask for the velocity when the finger lifts. It only looks at the last 100 ms,
 * so a finger that slowed down or stopped before lifting hands over a small velocity.
 * Importing this file does nothing (D: Q24).
 */

/** The window, in ms, that the velocity is measured over. It ends at the newest sample. */
export const VELOCITY_WINDOW_MS = 100;

/** The largest velocity the tracker reports on one axis, in px/s. */
const MAX_VELOCITY = 10000;

interface Sample {
  readonly time: number;
  readonly x: number;
  readonly y: number;
}

/** Least-squares slope of `values` over `times`, per ms. 0 when the times have no span. */
function slope(times: readonly number[], values: readonly number[]): number {
  const n = times.length;
  let sumT = 0;
  let sumV = 0;
  let sumTV = 0;
  let sumTT = 0;
  for (let i = 0; i < n; i++) {
    sumT += times[i]!;
    sumV += values[i]!;
    sumTV += times[i]! * values[i]!;
    sumTT += times[i]! * times[i]!;
  }
  const denominator = n * sumTT - sumT * sumT;
  if (!(denominator > 0)) return 0;
  return (n * sumTV - sumT * sumV) / denominator;
}

function clamp(value: number): number {
  return Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, value));
}

/** Measures the velocity of a moving point from timed samples. */
export class VelocityTracker {
  #samples: Sample[] = [];

  /**
   * Adds a sample. Samples older than the window (measured from the newest one) are dropped.
   *
   * @param time - Time in ms. Any clock works, for example `event.timeStamp`.
   * @param x - Horizontal position in px.
   * @param y - Vertical position in px.
   */
  add(time: number, x: number, y: number): void {
    if (!Number.isFinite(time) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    this.#samples.push({ time, x, y });
    const newest = this.#samples.reduce((latest, sample) => Math.max(latest, sample.time), time);
    this.#samples = this.#samples.filter((sample) => newest - sample.time <= VELOCITY_WINDOW_MS);
  }

  /** Forgets all samples. */
  reset(): void {
    this.#samples = [];
  }

  /** The velocity in px/s per axis, clamped to +/- 10000. 0 with fewer than two samples or no time span. */
  velocity(): { x: number; y: number } {
    const samples = this.#samples;
    if (samples.length < 2) return { x: 0, y: 0 };
    const newest = samples.reduce((latest, sample) => Math.max(latest, sample.time), -Infinity);
    // Times relative to the newest sample keep the sums small.
    const times = samples.map((sample) => sample.time - newest);
    const x = slope(times, samples.map((sample) => sample.x)) * 1000;
    const y = slope(times, samples.map((sample) => sample.y)) * 1000;
    return { x: clamp(x), y: clamp(y) };
  }
}
