// The auto-pick helper (D: G11-a..e). A separate chunk: core loads it with a dynamic import only when `autoPick` is on
// (see auto-pick-loader.ts). Nothing here runs at module load; `startAutoPick` builds all state.
import { getPreferences } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { resolveSetting } from '../config/resolve';
import { DEFAULT_WEBGL_MAX_SURFACES } from '../config/settings';
import { getConfig, onConfigChange } from '../config/store';
import {
  BENCH_FRAMES,
  BENCH_PASS_MS,
  BENCH_STALL_MS,
  BENCH_WARMUP_FRAMES,
  FrameWatchdog,
  WATCHDOG_WINDOW_MS,
  computeCoverage,
  p90,
  planPick,
  readOutcomes,
  stepDown,
  writeOutcome,
  type Coverage,
  type Outcome,
  type Outcomes,
  type PickStorage,
} from './auto-pick-logic';
import { onBackdropChange } from './backdrop';
import { onFrameTick } from './frame-loop';
import { GROUP_JOINED } from './group-link';
import { supportsHtmlInCanvas } from './html-in-canvas';
import { getConnectedSurfaces, onSurfaceConnection, requestRedraw } from './redraw';
import { RENDERER_LADDER, getRenderer, isAvailable, setAutoPicker } from './registry';
import type { GlassRendererName } from './renderer';
import { observeInView } from './in-view';
import { hostCoverable, webglCountsInView, webglParkedOnCss } from './webgl-eligibility';

/** What the helper decided. Internal (D: G11-e): no public event or getter; only tests read it. */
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

/** Input that opens the watchdog's activity window. Scroll and resize also re-check coverage. */
const ACTIVITY_EVENTS = ['scroll', 'wheel', 'pointermove', 'pointerdown', 'touchmove', 'keydown', 'resize'] as const;
/** The watchdog keeps sampling this long (ms) after the glass frame loop last ticked. */
const LOOP_GRACE_MS = 250;

type Phase = 'idle' | 'scheduled' | 'waiting' | 'benching' | 'watching';

let activeResult: AutoPickResult | null = null;
let activeHosts: ReadonlySet<Element> | null = null;

/** Test only (not exported from `index.ts`): the current decision, or `null` when none is made or the helper is stopped. */
export function getAutoPickResult(): AutoPickResult | null {
  return activeResult;
}

/** Test only (not exported from `index.ts`): how many surfaces the helper holds. */
export function getAutoPickHostCount(): number {
  return activeHosts?.size ?? 0;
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

/** In view the way the WebGL renderer counts it: the shared in-view observer and its scope's box. Not reported yet counts as not in view. */
const isInView = (host: Element): boolean => webglCountsInView(host) === true;

/** True when the surface really draws with WebGL now (not css, and the WebGL renderer has not parked it on css). */
function drawsWebgl(host: Element): boolean {
  const surface = host as Element & { activeRenderer?: GlassRendererName | null };
  return surface.activeRenderer === 'webgl' && !webglParkedOnCss(host);
}

interface Bench {
  /** The methods to measure, best first. */
  readonly list: GlassRendererName[];
  /** What to use when none of them passes. */
  readonly fallback: GlassRendererName;
  readonly coverage: Coverage;
  index: number;
  last: number | undefined;
  seen: number;
  samples: number[];
  /** The in-view auto surfaces when the candidate started (dropped on disconnect). */
  watched: Set<Element>;
  /** A watched surface was not really on WebGL during a measured frame of the webgl candidate. */
  tainted: boolean;
}

/**
 * Starts the helper: the picker answers `auto` surfaces, the bench decides, the watchdog steps down.
 * Returns a function that stops everything: auto surfaces go back to css.
 */
export function startAutoPick(): () => void {
  const joined = (surface: Element): boolean => (surface as unknown as Record<symbol, unknown>)[GROUP_JOINED] === true;
  const hosts = new Set<Element>();
  const controller = new AbortController();
  const watchdog = new FrameWatchdog(onSlow);
  let stopped = false;
  let phase: Phase = 'idle';
  /** Why the helper waits: a hidden page resumes on `visibilitychange` only; no surface in view resumes on scroll or resize. */
  let waitReason: 'hidden' | 'view' = 'view';
  let pick: GlassRendererName = 'css';
  let result: AutoPickResult | null = null;
  let scheduleHandle: number | undefined;
  let benchHandle: number | undefined;
  let watchHandle: number | undefined;
  let recheckHandle: number | undefined;
  let windowEnd = 0;
  let loopUntil = 0;
  let bench: Bench | undefined;
  /** The one stall retry of this page load. */
  let retryUsed = false;
  /** WebGL lost its coverage in this page visit: it is never tried again before a reload. */
  let webglDeniedThisVisit = false;
  /** The outcomes of this visit: read at `begin`, plus what was measured since. A fail in here never expires during the visit. */
  let known: Outcomes = {};
  let htmlSupportedCache: boolean | undefined;

  const visible = (): boolean => document.visibilityState === 'visible';
  const htmlSupported = (): boolean => (htmlSupportedCache ??= supportsHtmlInCanvas());

  function publish(): void {
    if (!stopped) setAutoPicker(picker);
  }

  function setResult(next: AutoPickResult | null): void {
    result = next;
    activeResult = next;
  }

  /** Every host whose in-view state the helper reads: the tracked `auto` ones and the connected ones that resolve to `webgl` (the cap). */
  const observed = new Map<Element, () => void>();

  function observe(host: Element): void {
    if (!stopped && !observed.has(host)) observed.set(host, observeInView(host, onInViewReport));
  }

  function unobserve(host: Element): void {
    observed.get(host)?.();
    observed.delete(host);
  }

  /** Watches exactly the hosts that matter now: new ones are observed, ones that stopped being `auto` or `webgl` are let go. */
  function syncObserved(): void {
    const wanted = new Set<Element>(hosts);
    for (const surface of getConnectedSurfaces()) if (!joined(surface) && resolveSetting(surface, 'renderer') === 'webgl') wanted.add(surface);
    for (const host of observed.keys()) if (!wanted.has(host)) unobserve(host);
    for (const host of wanted) observe(host);
  }

  /** A host's in-view state changed or arrived: a helper that waited for it goes on, a watching WebGL checks coverage again. */
  function onInViewReport(): void {
    if (stopped) return;
    if (phase === 'waiting' && waitReason === 'view' && visible()) schedule();
    else scheduleRecheck();
  }

  /** Drops hosts that left the page or whose resolved renderer is not `auto` any more (area, `configure()`, attribute). */
  function pruneHosts(): void {
    // A group member (adopted after it drew its own glass) is drawn by the group: it counts for neither coverage nor the cap.
    for (const host of hosts) if (!host.isConnected || joined(host) || resolveSetting(host, 'renderer') !== 'auto') hosts.delete(host);
    syncObserved();
  }

  /** Prunes the hosts, then measures coverage of the rest. `pending` is true while a relevant host has no in-view report yet. */
  function measure(): Coverage & { readonly pending: boolean } {
    pruneHosts();
    let pending = false;
    const surfaces = [...hosts].map((host) => {
      const view = webglCountsInView(host);
      if (view === undefined) pending = true;
      return { inView: view === true, declared: hostCoverable(host, htmlSupported) };
    });
    // Surfaces set to webgl by hand and in view use slots too: counted from the surfaces themselves, whatever sets them.
    let otherWebgl = 0;
    for (const surface of getConnectedSurfaces()) {
      if (hosts.has(surface) || joined(surface) || resolveSetting(surface, 'renderer') !== 'webgl') continue;
      const view = webglCountsInView(surface);
      if (view === undefined) pending = true;
      else if (view) otherWebgl++;
    }
    return { ...computeCoverage(surfaces, otherWebgl, getConfig().webglMaxSurfaces ?? DEFAULT_WEBGL_MAX_SURFACES), pending };
  }

  const picker = (host: Element): GlassRendererName => {
    const { reducedTransparency, moreContrast } = getPreferences(host);
    // Reduce Transparency and Increase Contrast decide before auto-pick does (hig/09 ladder step 2).
    if (reducedTransparency || moreContrast) {
      hosts.delete(host);
      unobserve(host);
      return 'css';
    }
    // A member that still shows its own glass until its group has drawn is answered, but never tracked.
    if (joined(host)) return pick;
    if (!hosts.has(host)) {
      hosts.add(host);
      observe(host);
      onNewHost();
    }
    return pick;
  };

  function onNewHost(): void {
    if (phase === 'idle' || phase === 'waiting') schedule();
    // The new surface is answered right now, so a watching WebGL checks coverage before it answers.
    else if (phase === 'watching' && pick === 'webgl') recheckCoverage();
    else if (phase === 'benching' && pick === 'webgl') scheduleRecheck();
  }

  function stepTo(method: GlassRendererName): void {
    pick = method;
    if (result) setResult({ ...result, method });
  }

  /** A method that a step down may land on: usable now, not measured as too slow, and WebGL only while it keeps its coverage. */
  function steppable(): (name: GlassRendererName) => boolean {
    // The outcomes held in memory since `begin`, not the storage: a fail expires at load only, so it never flips during a visit (D: G11-g).
    return (name) => usable(name) && (name === 'css' || known[name as 'webgl' | 'svg'] !== 'fail') && (name !== 'webgl' || !webglDeniedThisVisit);
  }

  /** Reads the cache at its load time. A fail held in memory from this visit stays a fail, even when its time has run out since. */
  function loadOutcomes(): Outcomes {
    const loaded = readOutcomes(storage(), libraryVersion(), navigator.userAgent, Date.now());
    for (const name of ['webgl', 'svg'] as const) if (known[name] === 'fail') loaded[name] = 'fail';
    known = loaded;
    return loaded;
  }

  /** Remembers a measured outcome in memory and in the cache, with the time it was measured. */
  function record(method: GlassRendererName, outcome: Outcome): void {
    if (method === 'webgl' || method === 'svg') known[method] = outcome;
    writeOutcome(storage(), libraryVersion(), navigator.userAgent, method, outcome, Date.now());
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

  function wait(reason: 'hidden' | 'view'): void {
    phase = 'waiting';
    waitReason = reason;
  }

  function begin(): void {
    const coverage = measure();
    if (hosts.size === 0) {
      phase = 'idle';
      return;
    }
    // A host the shared observer has not reported yet is not known to be in view or out: wait for its report (it calls `schedule` again).
    // A hidden page resumes on `visibilitychange` only, as everywhere else.
    if (coverage.pending) return wait(visible() ? 'view' : 'hidden');
    const outcomes = loadOutcomes();
    const plan = planPick(RENDERER_LADDER, outcomes, (name) => usable(name) && (name !== 'webgl' || (coverage.ok && !webglDeniedThisVisit)));
    if (plan.bench.length === 0) {
      // Everything that could run is measured: the cache decides. A coverage miss only leaves WebGL out for this page.
      pick = plan.fallback;
      setResult({ method: plan.fallback, source: 'cache', covered: coverage.covered, total: coverage.total });
      publish();
      phase = 'watching';
      return;
    }
    // Wait for a visible page and for a surface in view.
    if (!visible()) return wait('hidden');
    if (coverage.total === 0) return wait('view');
    phase = 'benching';
    bench = { list: plan.bench, fallback: plan.fallback, coverage, index: 0, last: undefined, seen: 0, samples: [], watched: new Set(), tainted: false };
    startCandidate();
  }

  function startCandidate(): void {
    const current = bench;
    if (!current) return;
    const candidate = current.list[current.index];
    if (!candidate) {
      complete(current.fallback, undefined);
      return;
    }
    current.last = undefined;
    current.seen = 0;
    current.samples = [];
    current.tainted = false;
    pick = candidate;
    publish();
    current.watched = new Set([...hosts].filter(isInView));
    benchHandle = requestAnimationFrame(benchFrame);
  }

  function benchFrame(time: number): void {
    benchHandle = undefined;
    const current = bench;
    if (stopped || phase !== 'benching' || !current) return;
    // A hidden page at any point makes the numbers meaningless.
    if (!visible()) return abortBench();
    const last = current.last;
    current.last = time;
    if (last !== undefined) {
      const delta = time - last;
      // A slow warm-up frame (shader compile, first upload) is never a stall: it just continues.
      if (current.seen < BENCH_WARMUP_FRAMES) {
        current.seen++;
      } else {
        if (delta > BENCH_STALL_MS) return onStall();
        current.samples.push(delta);
        if (pick === 'webgl') for (const host of current.watched) if (isInView(host) && !drawsWebgl(host)) current.tainted = true;
        if (current.samples.length >= BENCH_FRAMES) return finishCandidate(p90(current.samples));
      }
    }
    // A still page would measure nothing: every auto surface draws again, so the frame pays the real cost.
    for (const host of hosts) requestRedraw(host);
    benchHandle = requestAnimationFrame(benchFrame);
  }

  /** A measured frame took over a second on a visible page: one retry per page load, then the method is too slow. */
  function onStall(): void {
    const current = bench;
    if (!current) return;
    if (retryUsed) return finishCandidate(Number.POSITIVE_INFINITY);
    retryUsed = true;
    current.last = undefined;
    current.seen = 0;
    current.samples = [];
    current.tainted = false;
    for (const host of hosts) requestRedraw(host);
    benchHandle = requestAnimationFrame(benchFrame);
  }

  /** A candidate has numbers. Passing or failing is cached per method, unless the measurement was not of WebGL really drawing. */
  function finishCandidate(measured: number): void {
    const current = bench;
    if (!current) return;
    const method = current.list[current.index]!;
    if (method === 'webgl' && (current.tainted || webglDeniedThisVisit || !measureCoverageOk() || [...current.watched].some((host) => isInView(host) && !drawsWebgl(host)))) {
      // Some surface was on css while the numbers were taken: they say nothing about WebGL. No cache entry; move on.
      current.index++;
      return startCandidate();
    }
    const passed = measured <= BENCH_PASS_MS;
    if (visible()) record(method, passed ? 'pass' : 'fail');
    if (passed) return complete(method, measured);
    current.index++;
    startCandidate();
  }

  function measureCoverageOk(): boolean {
    return measure().ok;
  }

  /** A hidden page: the numbers mean nothing. Back to css, no cache, tried again on `visibilitychange` to visible. */
  function abortBench(): void {
    if (benchHandle !== undefined) cancelAnimationFrame(benchHandle);
    benchHandle = undefined;
    bench = undefined;
    wait('hidden');
    stepTo('css');
    publish();
  }

  function complete(method: GlassRendererName, measured: number | undefined): void {
    const coverage = bench?.coverage ?? { covered: 0, total: 0, ok: true };
    bench = undefined;
    pick = method;
    setResult({ method, source: 'bench', covered: coverage.covered, total: coverage.total, ...(measured === undefined ? {} : { p90: measured }) });
    publish();
    phase = 'watching';
  }

  /** Coverage re-check (WebGL only): can WebGL still draw every `auto` surface in view? */
  function recheckCoverage(): void {
    if (stopped || pick !== 'webgl' || (phase !== 'benching' && phase !== 'watching')) return;
    if (measure().ok) return;
    // A page fact: no cache write, and WebGL is not tried again in this visit.
    webglDeniedThisVisit = true;
    if (phase === 'benching') {
      // The webgl candidate is inconclusive: no outcome, the next method is measured.
      if (benchHandle !== undefined) cancelAnimationFrame(benchHandle);
      benchHandle = undefined;
      if (bench) bench.index++;
      startCandidate();
      return;
    }
    stepTo(stepDown(RENDERER_LADDER, 'webgl', steppable()));
    // The surfaces that are already on WebGL re-resolve outside the call that may be choosing for a new one.
    queueMicrotask(publish);
  }

  /** At most one coverage re-check per frame, for scroll, resize, new surfaces and config or backdrop changes. */
  function scheduleRecheck(): void {
    if (stopped || recheckHandle !== undefined || pick !== 'webgl' || (phase !== 'benching' && phase !== 'watching')) return;
    recheckHandle = requestAnimationFrame(() => {
      recheckHandle = undefined;
      recheckCoverage();
    });
  }

  /** The watchdog saw slow frames for long enough: one method down. The method it left is cached as too slow. */
  function onSlow(): void {
    if (stopped || phase !== 'watching' || pick === 'css') return;
    const from = pick;
    const next = stepDown(RENDERER_LADDER, from, steppable());
    devWarn(`The auto-pick watchdog stepped down from "${from}" to "${next}": frames were too slow.`);
    stepTo(next);
    record(from, 'fail');
    publish();
  }

  /** True while the watchdog has something to watch: the helper runs, the bench is done and the method is not the css floor. */
  function watching(): boolean {
    return !stopped && phase === 'watching' && pick !== 'css';
  }

  function startSampling(): void {
    // The own rAF runs only while something asks for samples, so an idle page keeps no frames alive.
    watchHandle ??= requestAnimationFrame(watchFrame);
  }

  function onActivity(): void {
    if (!watching() || !visible()) return;
    windowEnd = performance.now() + WATCHDOG_WINDOW_MS;
    startSampling();
  }

  function onScrollOrResize(): void {
    if (phase === 'waiting' && waitReason === 'view' && visible()) schedule();
    else scheduleRecheck();
  }

  function onTick(): void {
    // The glass frame loop is running (surfaces draw every frame, or a live backdrop): no input is needed to sample.
    if (!watching() || !visible()) return;
    loopUntil = performance.now() + LOOP_GRACE_MS;
    startSampling();
  }

  function watchFrame(time: number): void {
    watchHandle = undefined;
    if (!watching() || !visible()) return;
    // Sampling goes on while input is recent, the frame loop runs, or the last frames are slow (until they recover or step down).
    if (time > windowEnd && time > loopUntil && !watchdog.slow) {
      watchdog.reset();
      return;
    }
    watchdog.frame(time);
    // The watchdog may have stepped down to css, or the helper may have stopped, during that frame.
    if (watching()) watchHandle = requestAnimationFrame(watchFrame);
  }

  function onVisibility(): void {
    if (visible()) {
      // Only a visible page resumes an aborted bench: never input or other activity.
      if (phase === 'waiting' && waitReason === 'hidden') schedule();
      return;
    }
    watchdog.reset();
    windowEnd = 0;
    loopUntil = 0;
    if (watchHandle !== undefined) cancelAnimationFrame(watchHandle);
    watchHandle = undefined;
    if (phase === 'benching') abortBench();
  }

  /** A config or backdrop change: forget surfaces that are not `auto` any more, and check coverage again. */
  function onSettingsChange(): void {
    pruneHosts();
    scheduleRecheck();
  }

  function onConnection(host: Element, isConnected: boolean): void {
    if (isConnected) {
      // A surface set to webgl by hand uses a slot: its in-view state is read for the cap.
      if (resolveSetting(host, 'renderer') === 'webgl') observe(host);
      scheduleRecheck();
      return;
    }
    // Whatever the pick: a surface that left the page is not held.
    hosts.delete(host);
    unobserve(host);
    bench?.watched.delete(host);
  }

  const { signal } = controller;
  document.addEventListener('visibilitychange', onVisibility, { signal });
  for (const type of ACTIVITY_EVENTS) globalThis.addEventListener(type, onActivity, { capture: true, passive: true, signal });
  for (const type of ['scroll', 'resize'] as const) globalThis.addEventListener(type, onScrollOrResize, { capture: true, passive: true, signal });
  const unsubscribes = [
    onSurfaceConnection(onConnection),
    onConfigChange(onSettingsChange),
    onBackdropChange(onSettingsChange),
    onFrameTick(onTick),
  ];
  activeHosts = hosts;
  publish();

  return () => {
    if (stopped) return;
    stopped = true;
    controller.abort();
    for (const unsubscribe of unsubscribes) unsubscribe();
    for (const handle of [scheduleHandle, benchHandle, watchHandle, recheckHandle]) if (handle !== undefined) cancelAnimationFrame(handle);
    scheduleHandle = benchHandle = watchHandle = recheckHandle = undefined;
    watchdog.reset();
    hosts.clear();
    for (const stop of observed.values()) stop();
    observed.clear();
    bench = undefined;
    activeResult = null;
    activeHosts = null;
    setAutoPicker(null);
  };
}
