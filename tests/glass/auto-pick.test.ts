// Pure logic of the auto-pick helper: p90, candidates, cache, coverage and the watchdog. No DOM, fake clock and storage.
import { describe, expect, test } from 'bun:test';
import {
  AUTO_PICK_CACHE_KEY,
  FrameWatchdog,
  computeCoverage,
  listCandidates,
  methodAtOrBelow,
  p90,
  readCache,
  stepDown,
  writeCache,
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

describe('candidates', () => {
  test('keep the ladder order and never include css', () => {
    expect(listCandidates(LADDER, all)).toEqual(['webgl', 'svg']);
  });
  test('skip methods that are not usable', () => {
    expect(listCandidates(LADDER, (name) => name !== 'webgl')).toEqual(['svg']);
    expect(listCandidates(LADDER, () => false)).toEqual([]);
  });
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
  const read = (storage: PickStorage | null) => readCache(storage, '1.0.0', 'UA', LADDER);

  test('round trips', () => {
    const storage = memoryStorage();
    writeCache(storage, '1.0.0', 'UA', 'svg');
    expect(JSON.parse(storage.value!)).toEqual({ v: '1.0.0', ua: 'UA', method: 'svg' });
    expect(read(storage)).toBe('svg');
  });
  test('uses the key glass-auto-pick', () => {
    expect(AUTO_PICK_CACHE_KEY).toBe('glass-auto-pick');
  });
  test('junk is a miss', () => {
    for (const junk of ['', 'not json', 'null', '42', '"svg"', '[]', '{}', '{"v":"1.0.0"}']) {
      expect(read(memoryStorage(junk))).toBeNull();
    }
  });
  test('a wrong version or user agent is a miss', () => {
    expect(read(memoryStorage(JSON.stringify({ v: '0.9.0', ua: 'UA', method: 'svg' })))).toBeNull();
    expect(read(memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'other', method: 'svg' })))).toBeNull();
  });
  test('an unknown method is a miss', () => {
    expect(read(memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'UA', method: 'canvas' })))).toBeNull();
    expect(read(memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'UA', method: 3 })))).toBeNull();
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
    expect(read(null)).toBeNull();
    expect(read(throwing)).toBeNull();
    expect(() => writeCache(throwing, '1.0.0', 'UA', 'svg')).not.toThrow();
    expect(() => writeCache(null, '1.0.0', 'UA', 'svg')).not.toThrow();
  });
  test('a cached WebGL on a page that cannot cover it steps down to svg and does not rewrite the cache', () => {
    const storage = memoryStorage(JSON.stringify({ v: '1.0.0', ua: 'UA', method: 'webgl' }));
    const cached = read(storage)!;
    const coverage = computeCoverage([{ inView: true, declared: false }], 0, 16);
    expect(coverage.ok).toBe(false);
    const method = methodAtOrBelow(LADDER, cached, (name) => name !== 'webgl' || coverage.ok);
    expect(method).toBe('svg');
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
  test('the caller can never go up: stepDown from css stays css', () => {
    expect(stepDown(LADDER, stepDown(LADDER, 'webgl', all), all)).toBe('css');
    expect(stepDown(LADDER, 'css', all)).toBe('css');
  });
});
