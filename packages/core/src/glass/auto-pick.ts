// The auto-pick helper (D: G11-a..d). A separate chunk: core loads it with a dynamic import only when `autoPick` is on
// (see auto-pick-loader.ts). Nothing here runs at module load; `startAutoPick` builds all state.
import { getPreferences } from '../a11y/preferences';
import { DEFAULT_WEBGL_MAX_SURFACES } from '../config/settings';
import { devWarn } from '../config/dev';
import { getConfig } from '../config/store';
import {
  BENCH_FRAMES,
  BENCH_PASS_MS,
  BENCH_STALL_MS,
  BENCH_WARMUP_FRAMES,
  FrameWatchdog,
  WATCHDOG_WINDOW_MS,
  computeCoverage,
  listCandidates,
  methodAtOrBelow,
  p90,
  readCache,
  stepDown,
  writeCache,
  type Coverage,
  type PickStorage,
} from './auto-pick-logic';
import { findBackdrop } from './backdrop';
import { requestRedraw } from './redraw';
import { RENDERER_LADDER, getRenderer, isAvailable, setAutoPicker } from './registry';
import type { GlassRendererName } from './renderer';

/** What the helper decided. Internal: only tests read it. */
export interface AutoPickResult {
  readonly method: GlassRendererName;
  readonly source: 'bench' | 'cache';
  /** Auto surfaces in view that WebGL could draw. */
  readonly covered: number;
  /** Auto surfaces in view. */
  readonly total: number;
  /** p90 frame time (ms) of the winning method. Only after a bench. */
  readonly p90?: number;
}

/** The scroll-like events that open the watchdog's activity window. */
const ACTIVITY_EVENTS = ['scroll', 'wheel', 'pointermove', 'pointerdown', 'touchmove', 'keydown', 'resize'] as const;
/** The viewport margin that counts as in view, like the WebGL renderer's 25%. */
const IN_VIEW_MARGIN = 0.25;

type Phase = 'idle' | 'scheduled' | 'waiting' | 'benching' | 'watching';

let activeResult: AutoPickResult | null = null;

/** Test only (not exported from `index.ts`): the current decision, or `null` when none is made or the helper is stopped. */
export function getAutoPickResult(): AutoPickResult | null {
  return activeResult;
}

function libraryVersion(): string {
  return typeof __GLASS_VERSION__ === 'string' ? __GLASS_VERSION__ : 'dev';
}

function storage(): PickStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function usable(name: GlassRendererName): boolean {
  const renderer = getRenderer(name);
  return !!renderer && isAvailable(renderer);
}

function isInView(host: Element): boolean {
  const rect = host.getBoundingClientRect();
  const width = globalThis.innerWidth;
  const height = globalThis.innerHeight;
  const marginX = width * IN_VIEW_MARGIN;
  const marginY = height * IN_VIEW_MARGIN;
  return rect.right >= -marginX && rect.left <= width + marginX && rect.bottom >= -marginY && rect.top <= height + marginY;
}

/** True when a real backdrop is declared for the host (the same sources the WebGL renderer can draw). */
function hasDeclaredBackdrop(host: Element): boolean {
  const entry = findBackdrop(host);
  return !!entry && ((!!entry.source && !entry.unavailable) || !!entry.html);
}

/**
 * Starts the helper: the picker answers `auto` surfaces, the bench decides, the watchdog steps down.
 * Returns a function that stops everything: auto surfaces go back to css.
 */
export function startAutoPick(): () => void {
  const hosts = new Set<Element>();
  const controller = new AbortController();
  const watchdog = new FrameWatchdog(onSlow);
  let stopped = false;
  let phase: Phase = 'idle';
  let pick: GlassRendererName = 'css';
  let result: AutoPickResult | null = null;
  let scheduleHandle: number | undefined;
  let benchHandle: number | undefined;
  let watchHandle: number | undefined;
  let windowEnd = 0;
  let bench: { list: GlassRendererName[]; index: number; last: number | undefined; seen: number; samples: number[]; coverage: Coverage } | undefined;

  const visible = (): boolean => document.visibilityState === 'visible';

  function publish(): void {
    if (!stopped) setAutoPicker(picker);
  }

  function setResult(next: AutoPickResult | null): void {
    result = next;
    activeResult = next;
  }

  /** Drops hosts that left the page, then measures coverage of the rest. */
  function measure(): Coverage {
    for (const host of hosts) if (!host.isConnected) hosts.delete(host);
    const surfaces = [...hosts].map((host) => ({ inView: isInView(host), declared: hasDeclaredBackdrop(host) }));
    let otherWebgl = 0;
    for (const host of document.querySelectorAll('[renderer="webgl"]')) if (!hosts.has(host) && isInView(host)) otherWebgl++;
    return computeCoverage(surfaces, otherWebgl, getConfig().webglMaxSurfaces ?? DEFAULT_WEBGL_MAX_SURFACES);
  }

  const picker = (host: Element): GlassRendererName => {
    const { reducedTransparency, moreContrast } = getPreferences(host);
    // Reduce Transparency and Increase Contrast decide before auto-pick does (hig/09 ladder step 2).
    if (reducedTransparency || moreContrast) {
      hosts.delete(host);
      return 'css';
    }
    if (!hosts.has(host)) {
      hosts.add(host);
      onNewHost();
    }
    return pick;
  };

  function onNewHost(): void {
    if (phase === 'idle' || phase === 'waiting') schedule();
    else if (phase === 'watching' && pick === 'webgl' && !measure().ok) {
      // Coverage lost: WebGL cannot draw every auto surface any more. A page fact, so no cache write, and never back up.
      stepTo(stepDown(RENDERER_LADDER, 'webgl', usable));
      // The surfaces that are already on WebGL re-resolve outside the call that is choosing for the new one.
      queueMicrotask(publish);
    }
  }

  function stepTo(method: GlassRendererName): void {
    pick = method;
    if (result) setResult({ ...result, method });
  }

  /** Begins in the next frame, so a batch of surfaces that connect together is all tracked. */
  function schedule(): void {
    if (stopped || scheduleHandle !== undefined) return;
    phase = 'scheduled';
    scheduleHandle = requestAnimationFrame(() => {
      scheduleHandle = undefined;
      begin();
    });
  }

  function begin(): void {
    const coverage = measure();
    if (hosts.size === 0) {
      phase = 'idle';
      return;
    }
    const cached = readCache(storage(), libraryVersion(), navigator.userAgent, RENDERER_LADDER);
    if (cached) {
      // A cached WebGL on a page that cannot cover it, or a method that is gone, steps down for this page. No rewrite.
      const method = methodAtOrBelow(RENDERER_LADDER, cached, (name) => usable(name) && (name !== 'webgl' || coverage.ok));
      pick = method;
      setResult({ method, source: 'cache', covered: coverage.covered, total: coverage.total });
      publish();
      phase = 'watching';
      return;
    }
    // Wait for a visible page and for a surface in view; the visibility and activity listeners call `schedule` again.
    if (!visible() || coverage.total === 0) {
      phase = 'waiting';
      return;
    }
    const list = listCandidates(RENDERER_LADDER, (name) => usable(name) && (name !== 'webgl' || coverage.ok));
    phase = 'benching';
    bench = { list, index: 0, last: undefined, seen: 0, samples: [], coverage };
    startCandidate();
  }

  function startCandidate(): void {
    const current = bench;
    if (!current) return;
    const candidate = current.list[current.index];
    if (!candidate) {
      complete('css', undefined);
      return;
    }
    current.last = undefined;
    current.seen = 0;
    current.samples = [];
    pick = candidate;
    publish();
    benchHandle = requestAnimationFrame(benchFrame);
  }

  function benchFrame(time: number): void {
    benchHandle = undefined;
    const current = bench;
    if (stopped || phase !== 'benching' || !current) return;
    if (!visible()) return abortBench();
    const last = current.last;
    current.last = time;
    if (last !== undefined) {
      const delta = time - last;
      if (delta > BENCH_STALL_MS) return abortBench();
      if (current.seen < BENCH_WARMUP_FRAMES) current.seen++;
      else current.samples.push(delta);
      if (current.samples.length >= BENCH_FRAMES) {
        const measured = p90(current.samples);
        if (measured <= BENCH_PASS_MS) return complete(current.list[current.index]!, measured);
        current.index++;
        return startCandidate();
      }
    }
    // A still page would measure nothing: every auto surface draws again, so the frame pays the real cost.
    for (const host of hosts) requestRedraw(host);
    benchHandle = requestAnimationFrame(benchFrame);
  }

  /** A hidden page or a stalled frame: the numbers mean nothing. Back to css, no cache, try again when the page is visible. */
  function abortBench(): void {
    if (benchHandle !== undefined) cancelAnimationFrame(benchHandle);
    benchHandle = undefined;
    bench = undefined;
    phase = 'waiting';
    stepTo('css');
    publish();
  }

  function complete(method: GlassRendererName, measured: number | undefined): void {
    const coverage = bench?.coverage ?? { covered: 0, total: 0, ok: true };
    bench = undefined;
    pick = method;
    setResult({ method, source: 'bench', covered: coverage.covered, total: coverage.total, ...(measured === undefined ? {} : { p90: measured }) });
    // The cache holds what this device can do. When WebGL was left out for a page reason (not registered here, or this
    // page's coverage fails), a lower result says nothing about the device: other pages must still try WebGL.
    const webgl = getRenderer('webgl');
    const pageLimited = method !== 'webgl' && (!webgl || (isAvailable(webgl) && !coverage.ok));
    if (visible() && !pageLimited) writeCache(storage(), libraryVersion(), navigator.userAgent, method);
    publish();
    phase = 'watching';
  }

  /** The watchdog saw slow frames for long enough: one method down, and the lower method is what the next load starts from. */
  function onSlow(): void {
    if (stopped || phase !== 'watching' || pick === 'css') return;
    const from = pick;
    const next = stepDown(RENDERER_LADDER, from, usable);
    devWarn(`The auto-pick watchdog stepped down from "${from}" to "${next}": frames were too slow.`);
    stepTo(next);
    writeCache(storage(), libraryVersion(), navigator.userAgent, next);
    publish();
  }

  function onActivity(): void {
    if (phase === 'waiting') {
      if (visible()) schedule();
      return;
    }
    if (phase !== 'watching' || pick === 'css' || !visible()) return;
    windowEnd = performance.now() + WATCHDOG_WINDOW_MS;
    // The own rAF runs only inside the window, so an idle page keeps no frames alive.
    watchHandle ??= requestAnimationFrame(watchFrame);
  }

  function watchFrame(time: number): void {
    watchHandle = undefined;
    if (!watching() || !visible()) return;
    if (time > windowEnd) {
      watchdog.reset();
      return;
    }
    watchdog.frame(time);
    // The watchdog may have stepped down to css, or the helper may have stopped, during that frame.
    if (watching()) watchHandle = requestAnimationFrame(watchFrame);
  }

  /** True while the watchdog has something to watch: the helper runs, the bench is done and the method is not the css floor. */
  function watching(): boolean {
    return !stopped && phase === 'watching' && pick !== 'css';
  }

  function onVisibility(): void {
    if (visible()) {
      if (phase === 'waiting') schedule();
      return;
    }
    watchdog.reset();
    windowEnd = 0;
    if (watchHandle !== undefined) cancelAnimationFrame(watchHandle);
    watchHandle = undefined;
    if (phase === 'benching') abortBench();
  }

  const { signal } = controller;
  document.addEventListener('visibilitychange', onVisibility, { signal });
  for (const type of ACTIVITY_EVENTS) globalThis.addEventListener(type, onActivity, { capture: true, passive: true, signal });
  publish();

  return () => {
    if (stopped) return;
    stopped = true;
    controller.abort();
    for (const handle of [scheduleHandle, benchHandle, watchHandle]) if (handle !== undefined) cancelAnimationFrame(handle);
    scheduleHandle = benchHandle = watchHandle = undefined;
    watchdog.reset();
    hosts.clear();
    bench = undefined;
    activeResult = null;
    setAutoPicker(null);
  };
}
