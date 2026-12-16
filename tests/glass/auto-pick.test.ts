// Pure logic of the auto-pick helper: p90, candidates, cache, coverage and the watchdog. No DOM, fake clock and storage.
import { describe, expect, test } from 'bun:test';
import {
  AUTO_PICK_CACHE_KEY,
  FrameWatchdog,
  computeCoverage,
  methodAtOrBelow,
  p90,
  planPick,
  readOutcomes,
  stepDown,
  writeOutcome,
  type Outcomes,
  type PickStorage,
} from '../../packages/core/src/glass/auto-pick-logic';
import type { GlassRendererName } from '../../packages/core/src/glass/renderer';

const LADDER: readonly GlassRendererName[] = ['webgl', 'svg', 'css'];
const all = (): boolean => true;

function memoryStorage(initial?: string): PickStorage & { value: string | null; writes: number } {
  const store = { value: initial ?? null, writes: 0 };
  return {
    get value() {
      return store.value;
    },
    get writes() {
      return store.writes;
    },
    getItem: () => store.value,
    setItem: (_key, value) => {
      store.value = value;
      store.writes++;
    },
  };
}

describe('p90', () => {
  test('is sorted[floor(0.9 * n)]', () => {
    const values = Array.from({ length: 30 }, (_, index) => 30 - index);
    expect(p90(values)).toBe(28);
    expect(p90([5])).toBe(5);
    expect(p90([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(10);
  });
  test('is Infinity without values', () => {
    expect(p90([])).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('planPick (per-method outcomes)', () => {
  const plan = (outcomes: Outcomes, allowed: (name: GlassRendererName) => boolean = all) => planPick(LADDER, outcomes, allowed);

  test('nothing measured: bench every allowed method in ladder order, css is the fallback', () => {
    expect(plan({})).toEqual({ bench: ['webgl', 'svg'], fallback: 'css' });
  });
  test('a page without WebGL benches svg only', () => {
    expect(plan({}, (name) => name !== 'webgl')).toEqual({ bench: ['svg'], fallback: 'css' });
  });
  test('a cached pass ends the walk: no bench, that method wins', () => {
    expect(plan({ webgl: 'pass' })).toEqual({ bench: [], fallback: 'webgl' });
    expect(plan({ webgl: 'fail', svg: 'pass' })).toEqual({ bench: [], fallback: 'svg' });
    expect(plan({ svg: 'pass' }, (name) => name !== 'webgl')).toEqual({ bench: [], fallback: 'svg' });
  });
  test('an unmeasured method above a pass is benched, the pass is the fallback', () => {
    expect(plan({ svg: 'pass' })).toEqual({ bench: ['webgl'], fallback: 'svg' });
  });
  test('a method cached as fail is skipped, so nothing goes back up', () => {
    expect(plan({ webgl: 'fail' })).toEqual({ bench: ['svg'], fallback: 'css' });
    expect(plan({ webgl: 'fail', svg: 'fail' })).toEqual({ bench: [], fallback: 'css' });
  });
  test('a cached WebGL pass on a page that cannot cover it falls to the next method', () => {
    expect(plan({ webgl: 'pass', svg: 'pass' }, (name) => name !== 'webgl')).toEqual({ bench: [], fallback: 'svg' });
    expect(plan({ webgl: 'pass' }, (name) => name !== 'webgl')).toEqual({ bench: ['svg'], fallback: 'css' });
  });
  test('methods that are not allowed are never benched', () => {
    expect(plan({}, () => false)).toEqual({ bench: [], fallback: 'css' });
  });
});

describe('candidates', () => {
  test('methodAtOrBelow steps down the ladder and ends at css', () => {
    expect(methodAtOrBelow(LADDER, 'webgl', all)).toBe('webgl');
    expect(methodAtOrBelow(LADDER, 'webgl', (name) => name !== 'webgl')).toBe('svg');
    expect(methodAtOrBelow(LADDER, 'svg', () => false)).toBe('css');
  });
  test('stepDown goes exactly one usable method down and never up', () => {
    expect(stepDown(LADDER, 'webgl', all)).toBe('svg');
    expect(stepDown(LADDER, 'svg', all)).toBe('css');
    expect(stepDown(LADDER, 'css', all)).toBe('css');
    expect(stepDown(LADDER, 'webgl', (name) => name !== 'svg')).toBe('css');
  });
});

describe('cache', () => {
  const NOW = 1_800_000_000_000;
  const DAY = 24 * 60 * 60 * 1000;
  const read = (storage: PickStorage | null, now = NOW) => readOutcomes(storage, '1.0.0', 'UA', now);
  const write = (storage: PickStorage | null, method: GlassRendererName, outcome: 'pass' | 'fail', now = NOW) =>
    writeOutcome(storage, '1.0.0', 'UA', method, outcome, now);
  const entry = (outcomes: unknown, extra: Record<string, unknown> = {}) => JSON.stringify({ v: '1.0.0', ua: 'UA', outcomes, ...extra });

  test('round trips, one method at a time, and keeps what is already there', () => {
    const storage = memoryStorage();
    write(storage, 'webgl', 'fail');
    expect(JSON.parse(storage.value!)).toEqual({ v: '1.0.0', ua: 'UA', outcomes: { webgl: { o: 'fail', t: NOW } } });
    write(storage, 'svg', 'pass', NOW + 5);
    expect(JSON.parse(storage.value!).outcomes).toEqual({ webgl: { o: 'fail', t: NOW }, svg: { o: 'pass', t: NOW + 5 } });
    write(storage, 'webgl', 'pass', NOW + 10);
    expect(read(storage, NOW + 10)).toEqual({ webgl: 'pass', svg: 'pass' });
  });
  test('css is never stored', () => {
    const storage = memoryStorage();
    write(storage, 'css', 'pass');
    expect(storage.writes).toBe(0);
  });
  test('a fail 7 days minus 1 ms old still counts: the bench is skipped', () => {
    const storage = memoryStorage();
    write(storage, 'webgl', 'fail');
    const outcomes = read(storage, NOW + 7 * DAY - 1);
    expect(outcomes).toEqual({ webgl: 'fail' });
    expect(planPick(LADDER, outcomes, all).bench).toEqual(['svg']);
  });
  test('a fail 7 days plus 1 ms old is measured again', () => {
    const storage = memoryStorage();
    write(storage, 'webgl', 'fail');
    const outcomes = read(storage, NOW + 7 * DAY + 1);
    expect(outcomes).toEqual({});
    expect(planPick(LADDER, outcomes, all).bench).toEqual(['webgl', 'svg']);
  });
  test('a pass never expires', () => {
    const storage = memoryStorage();
    write(storage, 'svg', 'pass');
    expect(read(storage, NOW + 30 * DAY)).toEqual({ svg: 'pass' });
    expect(read(storage, NOW + 3650 * DAY)).toEqual({ svg: 'pass' });
  });
  test('a time in the future or a junk time counts as not measured for a fail, and never throws', () => {
    expect(read(memoryStorage(entry({ webgl: { o: 'fail', t: NOW + 1 } })))).toEqual({});
    for (const t of ['soon', null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1, {}, []]) {
      expect(read(memoryStorage(entry({ webgl: { o: 'fail', t } })))).toEqual({});
    }
    expect(read(memoryStorage(entry({ webgl: { o: 'fail' } })))).toEqual({});
    // A pass does not care about its time.
    expect(read(memoryStorage(entry({ svg: { o: 'pass', t: 'soon' } })))).toEqual({ svg: 'pass' });
    expect(read(memoryStorage(entry({ svg: { o: 'pass', t: NOW + 1 } })))).toEqual({ svg: 'pass' });
    expect(read(memoryStorage(entry({ svg: { o: 'pass' } })))).toEqual({ svg: 'pass' });
  });
  test('the old plain format: a fail is measured again, a pass is kept', () => {
    expect(read(memoryStorage(entry({ webgl: 'fail', svg: 'pass' })))).toEqual({ svg: 'pass' });
  });
  test('a fail written by the watchdog step down expires too', () => {
    const storage = memoryStorage();
    // The watchdog and the bench share one writer: the same record, the same expiry.
    write(storage, 'svg', 'fail', NOW + 1000);
    expect(read(storage, NOW + 1000 + 7 * DAY - 1)).toEqual({ svg: 'fail' });
    expect(read(storage, NOW + 1000 + 7 * DAY + 1)).toEqual({});
  });
  test('rewriting one method does not change the time of another', () => {
    const storage = memoryStorage();
    write(storage, 'webgl', 'fail', NOW);
    write(storage, 'svg', 'fail', NOW + 3 * DAY);
    write(storage, 'svg', 'fail', NOW + 6 * DAY);
    const stored = JSON.parse(storage.value!).outcomes;
    expect(stored.webgl).toEqual({ o: 'fail', t: NOW });
    expect(stored.svg).toEqual({ o: 'fail', t: NOW + 6 * DAY });
    // WebGL expires on its own clock while svg is still held.
    expect(read(storage, NOW + 7 * DAY + 1)).toEqual({ svg: 'fail' });
  });
  test('writing keeps an old plain pass and drops an old plain fail', () => {
    const storage = memoryStorage(entry({ webgl: 'fail', svg: 'pass' }));
    write(storage, 'webgl', 'pass');
    expect(read(storage)).toEqual({ webgl: 'pass', svg: 'pass' });
  });
  test('uses the key glass-auto-pick', () => {
    expect(AUTO_PICK_CACHE_KEY).toBe('glass-auto-pick');
  });
  test('junk and the old single-method format are empty outcomes', () => {
    for (const junk of ['', 'not json', 'null', '42', '"svg"', '[]', '{}', '{"v":"1.0.0"}', entry('webgl'), entry(null), entry([])]) {
      expect(read(memoryStorage(junk))).toEqual({});
    }
    expect(read(memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'UA', method: 'webgl' })))).toEqual({});
  });
  test('writing over the old format replaces it with the new one', () => {
    const storage = memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'UA', method: 'webgl' }));
    write(storage, 'svg', 'pass');
    expect(JSON.parse(storage.value!)).toEqual({ v: '1.0.0', ua: 'UA', outcomes: { svg: { o: 'pass', t: NOW } } });
  });
  test('a wrong version or user agent is empty, and a write starts over', () => {
    expect(read(memoryStorage(JSON.stringify({ v: '0.9.0', ua: 'UA', outcomes: { svg: 'pass' } })))).toEqual({});
    expect(read(memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'other', outcomes: { svg: 'pass' } })))).toEqual({});
    const storage = memoryStorage(JSON.stringify({ v: '0.9.0', ua: 'UA', outcomes: { webgl: { o: 'fail', t: NOW } } }));
    write(storage, 'svg', 'pass');
    expect(JSON.parse(storage.value!).outcomes).toEqual({ svg: { o: 'pass', t: NOW } });
  });
  test('unknown methods and values are dropped', () => {
    expect(
      read(memoryStorage(entry({ canvas: { o: 'pass', t: NOW }, css: { o: 'pass', t: NOW }, svg: { o: 'maybe', t: NOW }, webgl: { o: 'fail', t: NOW } }))),
    ).toEqual({ webgl: 'fail' });
  });
  test('a missing or throwing storage never throws', () => {
    const throwing: PickStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('full');
      },
    };
    expect(read(null)).toEqual({});
    expect(read(throwing)).toEqual({});
    expect(() => write(throwing, 'svg', 'pass')).not.toThrow();
    expect(() => write(null, 'svg', 'pass')).not.toThrow();
  });
  test('a cached WebGL pass on a page that cannot cover it uses svg and does not write', () => {
    const storage = memoryStorage(entry({ webgl: 'pass', svg: 'pass' }));
    const coverage = computeCoverage([{ inView: true, declared: false }], 0, 16);
    expect(coverage.ok).toBe(false);
    const plan = planPick(LADDER, read(storage), (name) => name !== 'webgl' || coverage.ok);
    expect(plan).toEqual({ bench: [], fallback: 'svg' });
    expect(storage.writes).toBe(0);
  });
});

describe('coverage', () => {
  test('counts covered and total surfaces in view only', () => {
    const result = computeCoverage(
      [
        { inView: true, declared: true },
        { inView: true, declared: false },
        { inView: false, declared: false },
      ],
      0,
      16,
    );
    expect(result).toEqual({ covered: 1, total: 2, ok: false });
  });
  test('is ok when every surface in view has a backdrop', () => {
    expect(computeCoverage([{ inView: true, declared: true }, { inView: false, declared: false }], 0, 16)).toEqual({ covered: 1, total: 1, ok: true });
    expect(computeCoverage([], 0, 16).ok).toBe(true);
  });
  test('the cap counts surfaces already on WebGL', () => {
    const surfaces = [
      { inView: true, declared: true },
      { inView: true, declared: true },
    ];
    expect(computeCoverage(surfaces, 14, 16)).toEqual({ covered: 2, total: 2, ok: true });
    expect(computeCoverage(surfaces, 15, 16)).toEqual({ covered: 1, total: 2, ok: false });
    expect(computeCoverage(surfaces, 20, 16)).toEqual({ covered: 0, total: 2, ok: false });
  });
});

describe('watchdog', () => {
  /** Feeds frames of `interval` ms from `start`; returns the time after the last frame. */
  function feed(watchdog: FrameWatchdog, start: number, interval: number, count: number): number {
    let time = start;
    for (let index = 0; index < count; index++) {
      watchdog.frame(time);
      time += interval;
    }
    return time;
  }

  test('steps down once after 2 s of slow frames', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    // 40 ms frames: 30 samples are needed (1.2 s), then the slow timer runs 2 s.
    let time = feed(watchdog, 0, 40, 31);
    expect(steps).toBe(0);
    time = feed(watchdog, time, 40, 49);
    expect(steps).toBe(0);
    feed(watchdog, time, 40, 3);
    expect(steps).toBe(1);
  });
  test('fast frames never step down', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    feed(watchdog, 0, 16.7, 600);
    expect(steps).toBe(0);
  });
  test('a short spike does not step down', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    let time = feed(watchdog, 0, 16.7, 40);
    time = feed(watchdog, time, 100, 4);
    feed(watchdog, time, 16.7, 400);
    expect(steps).toBe(0);
  });
  test('a recovery before 2 s resets the slow timer', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    // Slow for 1.6 s (the slow timer starts at 1.2 s), then fast long enough to push every slow frame out of the ring.
    let time = feed(watchdog, 0, 40, 40);
    time = feed(watchdog, time, 16.7, 70);
    feed(watchdog, time, 40, 40);
    expect(steps).toBe(0);
  });
  test('idle gaps of 1 s or more are not slow frames', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    let time = 0;
    for (let round = 0; round < 40; round++) {
      time = feed(watchdog, time, 16.7, 5);
      time += 1500;
    }
    expect(steps).toBe(0);
    expect(watchdog.size).toBeLessThanOrEqual(60);
  });
  test('the first frame after a reset only sets the reference', () => {
    const watchdog = new FrameWatchdog(() => {});
    watchdog.frame(0);
    expect(watchdog.size).toBe(0);
    watchdog.frame(16);
    expect(watchdog.size).toBe(1);
    watchdog.reset();
    watchdog.frame(5000);
    expect(watchdog.size).toBe(0);
  });
  test('a reset (hidden page, end of the window) drops the samples and the slow timer', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    let time = feed(watchdog, 0, 40, 60);
    watchdog.reset();
    expect(watchdog.size).toBe(0);
    // Slow again: the 2 s start over, so a step needs the samples and the hold time again.
    time = feed(watchdog, time, 40, 60);
    expect(steps).toBe(0);
    feed(watchdog, time, 40, 30);
    expect(steps).toBe(1);
  });
  test('after a step down it starts from scratch and steps once per 2 s hold at most', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    feed(watchdog, 0, 40, 200);
    // 200 frames of 40 ms = 8 s: the first step needs 1.2 s + 2 s, the next 1.2 s + 2 s again.
    expect(steps).toBe(2);
  });
  test('slow is true while the held frames are slow and false once they recover or after a reset', () => {
    const watchdog = new FrameWatchdog(() => {});
    expect(watchdog.slow).toBe(false);
    // Slow frames, but not yet 30 of them: the caller must keep sampling so a slow scroll that ends can reach the hold time.
    let time = feed(watchdog, 0, 40, 10);
    expect(watchdog.slow).toBe(true);
    // Fast frames push the slow ones out of the ring (p90 recovers once under 10% of the ring is slow).
    time = feed(watchdog, time, 16.7, 70);
    expect(watchdog.slow).toBe(false);
    feed(watchdog, time, 40, 10);
    expect(watchdog.slow).toBe(true);
    watchdog.reset();
    expect(watchdog.slow).toBe(false);
  });
  test('slow stays true until a step down, so sampling goes on after the activity window closed', () => {
    let steps = 0;
    const watchdog = new FrameWatchdog(() => steps++);
    let time = 0;
    watchdog.frame(time);
    // A caller that samples exactly while `slow` says so (no input) still reaches the step down.
    let frames = 0;
    do {
      time += 40;
      watchdog.frame(time);
      frames++;
    } while (steps === 0 && watchdog.slow && frames < 1000);
    expect(steps).toBe(1);
    // After the step down the ring is empty: nothing slow is left, so sampling stops.
    expect(watchdog.slow).toBe(false);
  });
  test('the same frame fed twice is not a sample', () => {
    const watchdog = new FrameWatchdog(() => {});
    watchdog.frame(100);
    watchdog.frame(116);
    watchdog.frame(116);
    expect(watchdog.size).toBe(1);
  });
  test('the caller can never go up: stepDown from css stays css', () => {
    expect(stepDown(LADDER, stepDown(LADDER, 'webgl', all), all)).toBe('css');
    expect(stepDown(LADDER, 'css', all)).toBe('css');
  });
});
