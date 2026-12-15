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
/** A frame that takes longer than this (ms) aborts the bench. */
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

/** The methods the bench tries, best first. `css` is the floor and is never benched. */
export function listCandidates(ladder: readonly GlassRendererName[], usable: MethodCheck): GlassRendererName[] {
  return ladder.filter((name) => name !== 'css' && usable(name));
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

/** The cached method, or `null` (miss). Junk, a wrong version or user agent, an unknown method or a throwing storage are a miss. */
export function readCache(
  storage: PickStorage | null,
  version: string,
  userAgent: string,
  ladder: readonly GlassRendererName[],
): GlassRendererName | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTO_PICK_CACHE_KEY);
    if (typeof raw !== 'string') return null;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const { v, ua, method } = data as Record<string, unknown>;
    if (v !== version || ua !== userAgent) return null;
    return typeof method === 'string' && (ladder as readonly string[]).includes(method) ? (method as GlassRendererName) : null;
  } catch {
    return null;
  }
}

/** Stores the method. Never throws. */
export function writeCache(storage: PickStorage | null, version: string, userAgent: string, method: GlassRendererName): void {
  try {
    storage?.setItem(AUTO_PICK_CACHE_KEY, JSON.stringify({ v: version, ua: userAgent, method }));
  } catch {
    // A full or blocked storage is a miss on the next load.
  }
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
    // An idle gap is not a slow frame.
    if (delta >= WATCHDOG_IDLE_MS || delta < 0) return;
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

  /** Test only: how many frame times are held. */
  get size(): number {
    return this.#ring.length;
  }
}
