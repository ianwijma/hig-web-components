// Pure parts of the auto-pick helper (D: G11-a..d). No DOM, no clock, no storage of its own: everything is passed in,
// so unit tests drive it with fakes. Reached only through the dynamic import of `auto-pick.ts`.
import type { GlassRendererName } from './renderer';

/** localStorage key of the cached method. */
export const AUTO_PICK_CACHE_KEY = 'glass-auto-pick';
/** Frames thrown away at the start of each candidate (shader compile, first upload). */
export const BENCH_WARMUP_FRAMES = 5;
/** Frames measured per candidate. */
export const BENCH_FRAMES = 30;
/** A candidate passes when the p90 of its frame times is at most this (ms). */
export const BENCH_PASS_MS = 20;
/** A measured frame on a visible page that takes longer than this (ms) is a stall: one retry per page load, then the method is too slow. */
export const BENCH_STALL_MS = 1000;
/** The watchdog counts a frame as slow when the p90 of the last frames is above this (ms). */
export const WATCHDOG_SLOW_MS = 28;
/** The p90 must stay above `WATCHDOG_SLOW_MS` this long (ms) before the watchdog steps down. */
export const WATCHDOG_HOLD_MS = 2000;
/** The watchdog samples frames this long (ms) after the last sign of activity. */
export const WATCHDOG_WINDOW_MS = 2500;
/** Frame times the watchdog keeps. */
export const WATCHDOG_RING = 60;
/** Frame times needed before the watchdog judges. */
export const WATCHDOG_MIN_SAMPLES = 30;
/** A frame time at or above this (ms) is an idle gap, not a slow frame. */
export const WATCHDOG_IDLE_MS = 1000;

/** True for a method that can draw now. `css` is always usable. */
export type MethodCheck = (name: GlassRendererName) => boolean;

/** 90th percentile: `sorted[floor(0.9 * n)]`. `Infinity` for no values. */
export function p90(values: readonly number[]): number {
  if (values.length === 0) return Number.POSITIVE_INFINITY;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(0.9 * sorted.length))]!;
}

/** The first usable method at or below `from` on the ladder. The result is `css` at the latest. */
export function methodAtOrBelow(ladder: readonly GlassRendererName[], from: GlassRendererName, usable: MethodCheck): GlassRendererName {
  const start = ladder.indexOf(from);
  for (const name of ladder.slice(start === -1 ? ladder.length : start)) {
    if (name === 'css' || usable(name)) return name;
  }
  return 'css';
}

/** The next usable method below `current`. Never goes up. */
export function stepDown(ladder: readonly GlassRendererName[], current: GlassRendererName, usable: MethodCheck): GlassRendererName {
  const below = ladder[ladder.indexOf(current) + 1];
  return below && ladder.includes(current) ? methodAtOrBelow(ladder, below, usable) : 'css';
}

/** The part of `localStorage` the helper uses. */
export interface PickStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** What one bench said about a method on this device. A method that was not measured has no entry. */
export type Outcome = 'pass' | 'fail';
/** Outcomes by method. `css` is the floor and is never measured. */
export type Outcomes = Partial<Record<'webgl' | 'svg', Outcome>>;

const MEASURED: readonly string[] = ['webgl', 'svg'];

/** A cached `fail` is measured again after this long (D: G11-g). A `pass` never expires. */
export const FAIL_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

/** One stored outcome with the time (ms epoch) it was measured. */
interface StoredOutcome {
  readonly o: Outcome;
  readonly t: number;
}
type StoredOutcomes = Partial<Record<'webgl' | 'svg', StoredOutcome>>;

/**
 * The stored entries that make sense. `{ o, t }` is the format. An old plain `'pass'` is kept as a pass (it never expires, so
 * its time does not matter; `now` is stored). An old plain `'fail'`, or a `fail` with a missing, junk, non-finite or negative
 * time, is dropped: it counts as not measured and is measured again. Unknown methods and values are dropped.
 */
function readStored(storage: PickStorage | null, version: string, userAgent: string, now: number): StoredOutcomes {
  if (!storage) return {};
  try {
    const raw = storage.getItem(AUTO_PICK_CACHE_KEY);
    if (typeof raw !== 'string') return {};
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return {};
    const { v, ua, outcomes } = data as Record<string, unknown>;
    if (v !== version || ua !== userAgent) return {};
    if (typeof outcomes !== 'object' || outcomes === null) return {};
    const result: StoredOutcomes = {};
    for (const [name, value] of Object.entries(outcomes)) {
      if (!MEASURED.includes(name)) continue;
      const method = name as 'webgl' | 'svg';
      if (value === 'pass') {
        result[method] = { o: 'pass', t: now };
      } else if (typeof value === 'object' && value !== null) {
        const { o, t } = value as Record<string, unknown>;
        if (o === 'pass') result[method] = { o, t: typeof t === 'number' && Number.isFinite(t) ? t : now };
        else if (o === 'fail' && typeof t === 'number' && Number.isFinite(t) && t >= 0) result[method] = { o, t };
      }
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * The cached outcomes at time `now` (ms epoch, passed in so tests control the clock). Junk, an old format (a single `method`),
 * a wrong version or user agent, or a throwing or missing storage give no outcomes (nothing measured yet). A `fail` older than
 * `FAIL_EXPIRY_MS`, or dated in the future, is left out, so it is measured again. A `pass` never expires.
 * Call it once when the helper loads, not while the page runs, so a fail never flips during a visit.
 */
export function readOutcomes(storage: PickStorage | null, version: string, userAgent: string, now: number): Outcomes {
  const result: Outcomes = {};
  for (const [name, stored] of Object.entries(readStored(storage, version, userAgent, now))) {
    if (stored.o === 'fail' && (stored.t > now || now - stored.t > FAIL_EXPIRY_MS)) continue;
    result[name as 'webgl' | 'svg'] = stored.o;
  }
  return result;
}

/**
 * Stores one measured outcome with its time next to the ones already cached (their times stay as they were). `css` is never
 * stored. Never throws.
 */
export function writeOutcome(
  storage: PickStorage | null,
  version: string,
  userAgent: string,
  method: GlassRendererName,
  outcome: Outcome,
  now: number,
): void {
  if (!storage || !MEASURED.includes(method)) return;
  try {
    const outcomes = { ...readStored(storage, version, userAgent, now), [method]: { o: outcome, t: now } };
    storage.setItem(AUTO_PICK_CACHE_KEY, JSON.stringify({ v: version, ua: userAgent, outcomes }));
  } catch {
    // A full or blocked storage is a miss on the next load.
  }
}

/** What a load does, decided from the cached outcomes. */
export interface PickPlan {
  /** Methods to measure now, best first. Each is allowed and has no outcome yet. */
  readonly bench: GlassRendererName[];
  /** The method to use when every method in `bench` fails: the first allowed method with a cached pass, else `css`. */
  readonly fallback: GlassRendererName;
}

/**
 * Per-method decision. Walks the ladder best first (`css` is the floor and is skipped): a method that is not `allowed`
 * (not registered or available, or WebGL without coverage) is left out; one cached as `fail` is skipped; the first one cached
 * as `pass` ends the walk; one with no outcome must be measured. So a pass below an unmeasured method is only the fallback.
 */
export function planPick(ladder: readonly GlassRendererName[], outcomes: Outcomes, allowed: MethodCheck): PickPlan {
  const bench: GlassRendererName[] = [];
  for (const name of ladder) {
    if (name === 'css' || !allowed(name)) continue;
    const outcome = outcomes[name as 'webgl' | 'svg'];
    if (outcome === 'fail') continue;
    if (outcome === 'pass') return { bench, fallback: name };
    bench.push(name);
  }
  return { bench, fallback: 'css' };
}

/** What coverage needs to know about one auto surface. */
export interface CoverageSurface {
  /** In the viewport or its 25% margin. */
  readonly inView: boolean;
  /** A real declared backdrop applies to it. */
  readonly declared: boolean;
}

/** How many auto surfaces in view WebGL could draw. `ok` = all of them (D: G11-d). */
export interface Coverage {
  readonly covered: number;
  readonly total: number;
  readonly ok: boolean;
}

/**
 * All or nothing (D: G11-d): WebGL is only tried when it can draw every auto surface in view. A surface needs a declared
 * backdrop, and the WebGL surfaces in view (these plus `otherWebgl` set by hand) must fit the cap.
 */
export function computeCoverage(surfaces: readonly CoverageSurface[], otherWebgl: number, max: number): Coverage {
  const inView = surfaces.filter((surface) => surface.inView);
  const declared = inView.filter((surface) => surface.declared).length;
  const covered = Math.min(declared, Math.max(0, max - otherWebgl));
  return { covered, total: inView.length, ok: covered === inView.length };
}

/**
 * Samples frame times and calls `onSlow` once when the p90 of the last frames stays above `WATCHDOG_SLOW_MS` for
 * `WATCHDOG_HOLD_MS`. Feed it rAF timestamps with `frame`; `reset` forgets everything (hidden page, end of an activity window).
 * It only reports; the caller steps down, and nothing ever steps up.
 */
export class FrameWatchdog {
  readonly #onSlow: () => void;
  #ring: number[] = [];
  #last: number | undefined;
  #slowSince: number | undefined;

  constructor(onSlow: () => void) {
    this.#onSlow = onSlow;
  }

  /** One animation frame at `time` (ms). The first frame after a reset only sets the reference. */
  frame(time: number): void {
    const last = this.#last;
    this.#last = time;
    if (last === undefined) return;
    const delta = time - last;
    // An idle gap is not a slow frame, and the same frame fed twice is not a frame.
    if (delta >= WATCHDOG_IDLE_MS || delta <= 0) return;
    this.#ring.push(delta);
    if (this.#ring.length > WATCHDOG_RING) this.#ring.shift();
    if (this.#ring.length < WATCHDOG_MIN_SAMPLES) return;
    if (p90(this.#ring) <= WATCHDOG_SLOW_MS) {
      this.#slowSince = undefined;
      return;
    }
    this.#slowSince ??= time;
    if (time - this.#slowSince >= WATCHDOG_HOLD_MS) {
      this.reset();
      this.#onSlow();
    }
  }

  /** Forgets the samples, the reference frame and the slow timer. */
  reset(): void {
    this.#ring = [];
    this.#last = undefined;
    this.#slowSince = undefined;
  }

  /**
   * True while the held frames are slow (p90 above `WATCHDOG_SLOW_MS`). The caller keeps sampling while this is true, even after
   * its activity window closed, so a slow scroll that ends can still reach the hold time. It turns false when the frames recover
   * (or after a reset or a step down), so an idle page stops sampling.
   */
  get slow(): boolean {
    return this.#ring.length > 0 && p90(this.#ring) > WATCHDOG_SLOW_MS;
  }

  /** Test only: how many frame times are held. */
  get size(): number {
    return this.#ring.length;
  }
}
