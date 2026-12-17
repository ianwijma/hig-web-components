import { describe, expect, test } from 'bun:test';
import { createShape, shapeField, shapePath, type GlassShape, type GlassShapeRect } from '../../packages/core/src/glass/shape';
import { row } from './shape.bench';

const SPACING = 16;
const K = 2 * SPACING;
/** y of the rows below: the centre line (y + 22) sits on the 4px lattice, so `moving` sees the neck like `rest`. */
const Y = 42;

/** Loops in a path = its `M` commands. */
function loops(path: string): number {
  return (path.match(/M/g) ?? []).length;
}

/** All points of a path as [x, y] pairs. */
function points(path: string): [number, number][] {
  const numbers = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i < numbers.length; i += 2) out.push([numbers[i]!, numbers[i + 1]!]);
  return out;
}

/** Two pills `gap` px apart, in an area that leaves room on every side. */
function pair(gap: number): { shape: GlassShape; width: number; height: number } {
  const rects: GlassShapeRect[] = [
    { x: 40, y: Y, w: 100, h: 44, r: 22 },
    { x: 140 + gap, y: Y, w: 100, h: 44, r: 22 },
  ];
  return { shape: createShape(rects, K), width: 280 + gap, height: 128 };
}

/** Four rects around a hole of 100 x 60. */
function ring(): { shape: GlassShape; width: number; height: number } {
  const rects: GlassShapeRect[] = [
    { x: 40, y: 40, w: 200, h: 44, r: 22 },
    { x: 40, y: 84, w: 44, h: 60, r: 22 },
    { x: 196, y: 84, w: 44, h: 60, r: 22 },
    { x: 40, y: 144, w: 200, h: 44, r: 22 },
  ];
  return { shape: createShape(rects, K), width: 280, height: 230 };
}

describe('shapePath loops', () => {
  const cases: [string, number, number][] = [
    ['gap far above the spacing', 2 * SPACING, 2],
    ['gap above the spacing', SPACING + 4, 2],
    ['gap one above the spacing', SPACING + 1, 2],
    ['gap equal to the spacing minus one', SPACING - 1, 1],
    ['gap below the spacing', SPACING / 2, 1],
    ['gap 0', 0, 1],
  ];
  for (const [name, gap, expected] of cases) {
    test(`${name}: ${expected} loop(s) at rest and moving`, () => {
      const { shape, width, height } = pair(gap);
      expect(loops(shapePath(shape, width, height, 'rest'))).toBe(expected);
      expect(loops(shapePath(shape, width, height, 'moving'))).toBe(expected);
    });
  }

  test('four rects around a hole: outer loop and hole, at rest and moving', () => {
    const { shape, width, height } = ring();
    expect(loops(shapePath(shape, width, height, 'rest'))).toBe(2);
    expect(loops(shapePath(shape, width, height, 'moving'))).toBe(2);
  });

  test('a rect smaller than a coarse cell, inside one, is still drawn (coarse skip keeps cells that can hold the outline)', () => {
    const shape = createShape([{ x: 9, y: 9, w: 5, h: 5, r: 2 }], 2);
    for (const quality of ['rest', 'moving'] as const) {
      expect(loops(shapePath(shape, 40, 40, quality))).toBe(1);
    }
  });

  test('every outline segment follows the field (no cell of the outline is missed)', () => {
    for (const { shape, width, height } of [pair(SPACING / 2), pair(2 * SPACING), ring()]) {
      for (const loop of shapePath(shape, width, height, 'rest').split('M').filter(Boolean)) {
        const pts = points(loop);
        for (let i = 0; i < pts.length; i++) {
          const [x0, y0] = pts[i]!;
          const [x1, y1] = pts[(i + 1) % pts.length]!;
          // The cap makes a corner in the field where it meets the union, so the straight cell interpolation is off by up to a cell.
          expect(Math.abs(shapeField(shape, (x0 + x1) / 2, (y0 + y1) / 2))).toBeLessThan(1.0);
        }
      }
    }
  });

  test('an empty shape or an empty area gives an empty path', () => {
    expect(shapePath(createShape([], K), 100, 100)).toBe('');
    expect(shapePath(pair(0).shape, 0, 100)).toBe('');
  });
});

describe('shapePath bounds', () => {
  test('stay inside the rects box grown by k/4 and one cell', () => {
    for (const { shape, width, height } of [pair(0), pair(SPACING / 2), pair(2 * SPACING), ring()]) {
      for (const [quality, cell] of [
        ['rest', 2],
        ['moving', 4],
      ] as const) {
        const grow = K / 4 + cell;
        const left = Math.min(...shape.rects.map((r) => r.x)) - grow;
        const top = Math.min(...shape.rects.map((r) => r.y)) - grow;
        const right = Math.max(...shape.rects.map((r) => r.x + r.w)) + grow;
        const bottom = Math.max(...shape.rects.map((r) => r.y + r.h)) + grow;
        const pts = points(shapePath(shape, width, height, quality));
        expect(pts.length).toBeGreaterThan(8);
        for (const [x, y] of pts) {
          expect(x).toBeGreaterThanOrEqual(left);
          expect(x).toBeLessThanOrEqual(right);
          expect(y).toBeGreaterThanOrEqual(top);
          expect(y).toBeLessThanOrEqual(bottom);
        }
      }
    }
  });

  test('the neck does not swell past the members: equal heights give a straight top and bottom across the gap', () => {
    const rects: GlassShapeRect[] = [
      { x: 20, y: 20, w: 60, h: 28, r: 6 },
      { x: 88, y: 20, w: 60, h: 28, r: 6 },
    ];
    const shape = createShape(rects, 32);
    expect(shape.bridges).toHaveLength(1);
    for (const quality of ['rest', 'moving'] as const) {
      const path = shapePath(shape, 170, 70, quality);
      expect(loops(path)).toBe(1);
      for (const [, y] of points(path)) {
        expect(y).toBeGreaterThanOrEqual(20 - 0.5);
        expect(y).toBeLessThanOrEqual(48 + 0.5);
      }
    }
  });

  test('a short member next to a tall one: the fillet stays inside their joint box', () => {
    const rects: GlassShapeRect[] = [
      { x: 20, y: 36, w: 60, h: 28, r: 6 },
      { x: 88, y: 20, w: 60, h: 44, r: 6 },
    ];
    const shape = createShape(rects, 32);
    for (const quality of ['rest', 'moving'] as const) {
      const pts = points(shapePath(shape, 170, 90, quality));
      expect(pts.length).toBeGreaterThan(8);
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(20 - 0.5);
        expect(x).toBeLessThanOrEqual(148 + 0.5);
        expect(y).toBeGreaterThanOrEqual(20 - 0.5);
        expect(y).toBeLessThanOrEqual(64 + 0.5);
      }
    }
  });

  test('bridges: only pairs closer than k, at most twice the rects, part of the key', () => {
    const far = createShape(pair(2 * SPACING).shape.rects, K);
    expect(far.bridges).toHaveLength(0);
    const near = pair(8).shape;
    expect(near.bridges).toEqual([{ x: 40, y: Y, w: 208, h: 44, r: 22 }]);
    expect(near.key).toContain(';b');
    // A 6 x 6 grid of touching rects has many close pairs: capped at 2 x 36.
    const grid: GlassShapeRect[] = [];
    for (let i = 0; i < 36; i++) grid.push({ x: (i % 6) * 30, y: Math.floor(i / 6) * 30, w: 28, h: 28, r: 6 });
    expect(createShape(grid, 32).bridges.length).toBe(72);
  });

  test('bridge boxes are rounded: radius is the smaller of the two, at most half the shorter side', () => {
    const shape = createShape(
      [
        { x: 0, y: 0, w: 60, h: 20, r: 10 },
        { x: 70, y: 0, w: 60, h: 8, r: 4 },
      ],
      32,
    );
    expect(shape.bridges).toHaveLength(1);
    expect(shape.bridges[0]!.r).toBe(4);
    expect(createShape([{ x: 0, y: 0, w: 20, h: 20, r: 10 }, { x: 5, y: 0, w: 20, h: 10, r: 30 }], 32).bridges[0]!.r).toBe(10);
  });

  test('where the cap falls back to the bridge box the corner is round (two rects on top of each other, no square end)', () => {
    // Identical pills: the smooth minimum swells the field by k / 4 everywhere, so near the corner the cap is the bridge box.
    // A sharp box would keep (2, 2) inside (a square end); the rounded box leaves it outside, as for one pill.
    const pill: GlassShapeRect = { x: 0, y: 0, w: 100, h: 44, r: 22 };
    const shape = createShape([pill, { ...pill }], K);
    expect(shape.bridges).toHaveLength(1);
    expect(shapeField(shape, 2, 2)).toBeGreaterThan(5);
    expect(shapeField(shape, 2, 22)).toBeLessThan(0);
  });

  test('the outline reaches the rects (the path is not a shrunk or empty shape)', () => {
    const { shape, width, height } = pair(0);
    const pts = points(shapePath(shape, width, height));
    expect(Math.min(...pts.map((p) => p[0]))).toBeLessThanOrEqual(40.5);
    expect(Math.max(...pts.map((p) => p[0]))).toBeGreaterThanOrEqual(239.5 - 0.5);
  });
});

/** Rounded rect distance, written out again here. */
function rectDistance(r: GlassShapeRect, x: number, y: number): number {
  const qx = Math.abs(x - (r.x + r.w / 2)) - r.w / 2 + r.r;
  const qy = Math.abs(y - (r.y + r.h / 2)) - r.h / 2 + r.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r.r;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

/** Distance to a bridge box (rounded corners). */
function boxDistance(b: { x: number; y: number; w: number; h: number; r: number }, x: number, y: number): number {
  const qx = Math.abs(x - (b.x + b.w / 2)) - b.w / 2 + b.r;
  const qy = Math.abs(y - (b.y + b.h / 2)) - b.h / 2 + b.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.r;
}

/** Brute force: fold over the rects in order and cap by the envelope, taking those whose box grown by k + 8 holds the point (a linear scan, no window). */
function reference(shape: GlassShape, x: number, y: number): number {
  const reach = shape.k + 8;
  const inside = (b: { x: number; y: number; w: number; h: number }): boolean =>
    !(x < b.x - reach || x > b.x + b.w + reach || y < b.y - reach || y > b.y + b.h + reach);
  let d = 1e9;
  let e = 1e9;
  for (const r of shape.rects) {
    if (!inside(r)) continue;
    d = smin(d, rectDistance(r, x, y), shape.k);
    e = Math.min(e, rectDistance(r, x, y));
  }
  if (d === 1e9) return d;
  for (const b of shape.bridges) if (inside(b)) e = Math.min(e, boxDistance(b, x, y));
  return Math.max(d, e);
}

/** The capped fold over every rect and bridge, no skipping at all. */
function fullFold(shape: GlassShape, x: number, y: number): number {
  let d = 1e9;
  let e = 1e9;
  for (const r of shape.rects) {
    d = smin(d, rectDistance(r, x, y), shape.k);
    e = Math.min(e, rectDistance(r, x, y));
  }
  for (const b of shape.bridges) e = Math.min(e, boxDistance(b, x, y));
  return Math.max(d, e);
}

describe('shapeField', () => {
  /** Small seeded generator so the points are the same every run. */
  function random(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 2 ** 32;
    };
  }

  test('matches the brute-force fold at random points (unsorted input, many rects)', () => {
    const rand = random(7);
    // 40 rects of random size on a wide strip, handed over in shuffled order, to hit every window position.
    const rects: GlassShapeRect[] = [];
    for (let i = 0; i < 40; i++) {
      const w = 30 + rand() * 80;
      const h = 30 + rand() * 40;
      rects.push({ x: rand() * 1500, y: rand() * 120, w, h, r: Math.min(w, h) / 2 });
    }
    const shape = createShape(rects, 40);
    for (let i = 0; i < 4000; i++) {
      const x = rand() * 1700 - 100;
      const y = rand() * 300 - 60;
      expect(shapeField(shape, x, y)).toBeCloseTo(reference(shape, x, y), 6);
    }
  });

  test('is the full capped fold (smooth minimum, capped by the envelope) inside and near the shape, and never changes the sign', () => {
    const { rects } = row(30);
    const shape = createShape(rects, 48);
    const rand = random(11);
    let near = 0;
    for (let i = 0; i < 4000; i++) {
      const x = rand() * 2040 - 20;
      const y = rand() * 124;
      const full = fullFold(shape, x, y);
      const got = shapeField(shape, x, y);
      expect(got < 0).toBe(full < 0);
      if (full < 4) {
        near++;
        expect(Math.abs(got - full)).toBeLessThan(0.3);
      }
    }
    expect(near).toBeGreaterThan(500);
  });

  test('gives the rect distance for one rect and is negative inside, zero on the edge', () => {
    const shape = createShape([{ x: 10, y: 10, w: 100, h: 40, r: 20 }], K);
    expect(shapeField(shape, 60, 30)).toBeCloseTo(-20, 6);
    expect(shapeField(shape, 60, 10)).toBeCloseTo(0, 6);
    expect(shapeField(shape, 60, 60)).toBeCloseTo(10, 6);
  });
});

describe('createShape', () => {
  test('same input gives the same key and the same path (memo hit)', () => {
    const a = pair(8);
    const b = pair(8);
    expect(a.shape.key).toBe(b.shape.key);
    const first = shapePath(a.shape, a.width, a.height);
    expect(shapePath(b.shape, b.width, b.height)).toBe(first);
    // 0.04px apart rounds to the same key, so the cached path must come back (a recomputed one would differ).
    const rects = a.shape.rects.map((r) => ({ ...r, x: r.x + 0.04 }));
    const jitter = createShape(rects, K);
    expect(jitter.key).toBe(a.shape.key);
    expect(shapePath(jitter, a.width, a.height)).toBe(first);
  });

  test('a different k, size or quality gives a different key or path', () => {
    const rects = pair(8).shape.rects;
    expect(createShape(rects, 32).key).not.toBe(createShape(rects, 33).key);
    expect(createShape(rects, 32).key).not.toBe(createShape(rects.map((r) => ({ ...r, w: r.w + 1 })), 32).key);
    const { shape, width, height } = pair(8);
    expect(shapePath(shape, width, height, 'rest')).not.toBe(shapePath(shape, width, height, 'moving'));
  });

  test('sorts the rects by x, so the input order does not matter', () => {
    const rects = pair(8).shape.rects;
    const reversed = createShape([...rects].reverse(), K);
    expect(reversed.key).toBe(createShape(rects, K).key);
    expect(reversed.rects[0]!.x).toBeLessThan(reversed.rects[1]!.x);
  });

  test('k = 0 (or NaN, or negative) gives no NaN', () => {
    for (const k of [0, -5, Number.NaN]) {
      const shape = createShape(pair(0).shape.rects, k);
      expect(shape.k).toBeGreaterThan(0);
      expect(Number.isFinite(shapeField(shape, 100, 64))).toBe(true);
      expect(Number.isNaN(shapeField(shape, 140, 64))).toBe(false);
      const path = shapePath(shape, 280, 128);
      expect(path).not.toContain('NaN');
      expect(loops(path)).toBeGreaterThanOrEqual(1);
    }
  });

  test('evicts old entries but still returns the right path (memo is small)', () => {
    const first = pair(2);
    const expected = shapePath(first.shape, first.width, first.height);
    for (let i = 0; i < 20; i++) shapePath(pair(40 + i).shape, 400, 128);
    expect(shapePath(first.shape, first.width, first.height)).toBe(expected);
  });
});

describe('speed', () => {
  test('30 members stay well under a frame (generous guard, the real numbers are in shape.ts)', () => {
    const { rects, width, height } = row(30);
    for (let i = 0; i < 5; i++) shapePath(createShape(rects, 100 + i), width, height, 'rest'); // warm up
    const times: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now();
      shapePath(createShape(rects, 48 + i), width, height, 'rest');
      times.push(performance.now() - t0);
    }
    expect(Math.min(...times)).toBeLessThan(10);
  });
});
