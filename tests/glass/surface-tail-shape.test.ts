// The shape of a glass surface with a tail (S09): the SVG path and the signed distance have to describe the same outline.
// Pure maths, no browser. The GLSL twin of `surfaceDistance` is checked against the real renderer in surface-tail.test.ts.
import { describe, expect, test } from 'bun:test';
import { surfaceDistance, surfacePath } from '../../packages/core/src/glass/surface-tail';
import type { GlassSurfaceTail } from '../../packages/core/src/glass/renderer';

type Point = [number, number];

/** Points along every segment of a path made of M, L, A, C and Z (the commands `surfacePath` writes). */
function sample(path: string, perSegment = 24): Point[] {
  const points: Point[] = [];
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  for (const [, command, rest] of path.matchAll(/([MLACZ])([^MLACZ]*)/g)) {
    const n = (rest ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
    if (command === 'M') {
      current = start = [n[0]!, n[1]!];
    } else if (command === 'L' || command === 'Z') {
      const end: Point = command === 'Z' ? start : [n[0]!, n[1]!];
      for (let i = 1; i <= perSegment; i++) points.push([current[0] + ((end[0] - current[0]) * i) / perSegment, current[1] + ((end[1] - current[1]) * i) / perSegment]);
      current = end;
    } else if (command === 'C') {
      const [x1, y1, x2, y2, x3, y3] = n as [number, number, number, number, number, number];
      for (let i = 1; i <= perSegment; i++) {
        const t = i / perSegment;
        const m = 1 - t;
        points.push([
          m * m * m * current[0] + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3,
          m * m * m * current[1] + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3,
        ]);
      }
      current = [x3, y3];
    } else if (command === 'A') {
      const [radius, , , , sweep, x, y] = n as [number, number, number, number, number, number, number];
      const end: Point = [x, y];
      const chord = Math.hypot(end[0] - current[0], end[1] - current[1]);
      const height = Math.sqrt(Math.max(radius * radius - (chord / 2) ** 2, 0));
      const perp: Point = [-(end[1] - current[1]) / chord, (end[0] - current[0]) / chord];
      const middle: Point = [(current[0] + end[0]) / 2, (current[1] + end[1]) / 2];
      // The centre of the small arc that runs the asked way: the angle grows (clockwise on screen) for sweep 1.
      for (const sign of [1, -1]) {
        const centre: Point = [middle[0] + sign * perp[0] * height, middle[1] + sign * perp[1] * height];
        const a0 = Math.atan2(current[1] - centre[1], current[0] - centre[0]);
        let delta = Math.atan2(end[1] - centre[1], end[0] - centre[0]) - a0;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta <= -Math.PI) delta += 2 * Math.PI;
        if (sweep === 1 ? delta <= 0 : delta >= 0) continue;
        for (let i = 1; i <= perSegment; i++) {
          const a = a0 + (delta * i) / perSegment;
          points.push([centre[0] + radius * Math.cos(a), centre[1] + radius * Math.sin(a)]);
        }
        break;
      }
      current = end;
    }
  }
  return points;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const W = 240;
const H = 120;
const RADIUS = 20;
const TAIL = { width: 39, height: 13 };

/** The tip of the tail and the unit vector pointing out of the box, for a tail whose offset is not clamped. */
function tip(side: GlassSurfaceTail['side'], offset: number): { at: Point; out: Point } {
  switch (side) {
    case 'top':
      return { at: [offset, 0], out: [0, -1] };
    case 'right':
      return { at: [W, offset], out: [1, 0] };
    case 'bottom':
      return { at: [offset, H], out: [0, 1] };
    default:
      return { at: [0, offset], out: [-1, 0] };
  }
}

describe('surfacePath and surfaceDistance', () => {
  for (const side of SIDES) {
    const offset = side === 'top' || side === 'bottom' ? 90 : 50;
    const tail: GlassSurfaceTail = { side, offset, ...TAIL };

    test(`${side}: every point of the path is on the zero of the distance`, () => {
      const points = sample(surfacePath(W, H, RADIUS, tail));
      expect(points.length).toBeGreaterThan(100);
      for (const [x, y] of points) expect(Math.abs(surfaceDistance(x, y, W, H, RADIUS, tail))).toBeLessThan(0.6);
    });

    test(`${side}: the tip sticks out of the box at the offset; inside is negative, outside positive`, () => {
      const { at, out } = tip(side, offset);
      const probe = (depth: number) => surfaceDistance(at[0] - out[0] * depth, at[1] - out[1] * depth, W, H, RADIUS, tail);
      expect(probe(0)).toBeCloseTo(0, 0);
      expect(probe(2)).toBeLessThan(-1);
      expect(probe(-2)).toBeGreaterThan(1);
      // Beside the tail, in the strip it sticks out of, is outside; the same strip without the tail is not part of the shape.
      const along: Point = [Math.abs(out[1]), Math.abs(out[0])];
      expect(surfaceDistance(at[0] - out[0] * 3 + along[0] * 30, at[1] - out[1] * 3 + along[1] * 30, W, H, RADIUS, tail)).toBeGreaterThan(1);
      // The middle of the body is deep inside.
      expect(surfaceDistance(W / 2, H / 2, W, H, RADIUS, tail)).toBeLessThan(-20);
    });

    test(`${side}: the path touches the box on the tail side and stays inside the box`, () => {
      const points = sample(surfacePath(W, H, RADIUS, tail));
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.01);
      expect(Math.max(...xs)).toBeLessThanOrEqual(W + 0.01);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.01);
      expect(Math.max(...ys)).toBeLessThanOrEqual(H + 0.01);
      const reach = side === 'top' ? Math.min(...ys) : side === 'bottom' ? Math.max(...ys) : side === 'left' ? Math.min(...xs) : Math.max(...xs);
      expect(reach).toBeCloseTo(side === 'top' || side === 'left' ? 0 : side === 'bottom' ? H : W, 1);
      // The body is the box minus the tail strip on the other three sides: it reaches those edges.
      const opposite = { top: Math.max(...ys), bottom: Math.min(...ys), left: Math.max(...xs), right: Math.min(...xs) }[side];
      expect(opposite).toBeCloseTo({ top: H, bottom: 0, left: W, right: 0 }[side], 1);
    });
  }

  test('the four sides are mirrors of each other', () => {
    for (const [x, y] of [[100, 70], [30, 10], [200, 110], [120, 5], [5, 60], [235, 80]] as Point[]) {
      const bottom = surfaceDistance(x, y, W, H, RADIUS, { side: 'bottom', offset: 90, ...TAIL });
      const top = surfaceDistance(x, H - y, W, H, RADIUS, { side: 'top', offset: 90, ...TAIL });
      expect(top).toBeCloseTo(bottom, 6);
      // A transposed box: the right side of a H x W box is the bottom side of a W x H box.
      const right = surfaceDistance(y, x, H, W, RADIUS, { side: 'right', offset: 90, ...TAIL });
      expect(right).toBeCloseTo(bottom, 6);
      const left = surfaceDistance(H - y, x, H, W, RADIUS, { side: 'left', offset: 90, ...TAIL });
      expect(left).toBeCloseTo(bottom, 6);
    }
  });

  test('clamping: the offset keeps the tail clear of the corners, the width fits the straight edge, the height fits the box', () => {
    // Offset 0 and offset 1000 are pulled in to radius + half width from each end: the tip is there.
    const early = { side: 'bottom', offset: 0, ...TAIL } as const;
    expect(surfaceDistance(RADIUS + TAIL.width / 2, H - 2, W, H, RADIUS, early)).toBeLessThan(-1);
    expect(surfaceDistance(RADIUS + TAIL.width / 2, H + 2, W, H, RADIUS, early)).toBeGreaterThan(1);
    expect(surfaceDistance(5, H - 2, W, H, RADIUS, early)).toBeGreaterThan(1);
    const late = { side: 'bottom', offset: 1000, ...TAIL } as const;
    expect(surfaceDistance(W - RADIUS - TAIL.width / 2, H - 2, W, H, RADIUS, late)).toBeLessThan(-1);
    expect(surfaceDistance(W - 5, H - 2, W, H, RADIUS, late)).toBeGreaterThan(1);
    // A tail wider than the straight part of the edge is narrowed to it: the path stays inside the box and still closes.
    const wide = { side: 'bottom', offset: 120, width: 500, height: 13 } as const;
    for (const [x, y] of sample(surfacePath(W, H, RADIUS, wide))) {
      expect(x).toBeGreaterThanOrEqual(-0.01);
      expect(x).toBeLessThanOrEqual(W + 0.01);
      expect(y).toBeLessThanOrEqual(H + 0.01);
      expect(Math.abs(surfaceDistance(x, y, W, H, RADIUS, wide))).toBeLessThan(0.6);
    }
    // A tail taller than the box leaves a body of no height; nothing is NaN.
    const tall = { side: 'bottom', offset: 120, width: 39, height: 500 } as const;
    expect(surfacePath(W, H, RADIUS, tall)).not.toContain('NaN');
    expect(Number.isFinite(surfaceDistance(120, 60, W, H, RADIUS, tall))).toBe(true);
    // A radius bigger than the body is clamped.
    expect(surfacePath(60, 40, 500, { side: 'bottom', offset: 30, width: 20, height: 10 })).not.toContain('NaN');
  });

  test('no tail, or a tail of no size: the plain rounded box, with no curve', () => {
    for (const tail of [null, undefined, { side: 'top', offset: 50, width: 39, height: 0 }, { side: 'top', offset: 50, width: 0, height: 13 }] as const) {
      expect(surfacePath(W, H, RADIUS, tail)).not.toContain('C');
      // The distance of a rounded box: 0 on the edge, the corner arc exact.
      expect(surfaceDistance(W / 2, 0, W, H, RADIUS, tail)).toBeCloseTo(0, 6);
      expect(surfaceDistance(W / 2, H / 2, W, H, RADIUS, tail)).toBeCloseTo(-H / 2, 6);
      expect(surfaceDistance(RADIUS - RADIUS / Math.SQRT2, RADIUS - RADIUS / Math.SQRT2, W, H, RADIUS, tail)).toBeCloseTo(0, 6);
      expect(surfaceDistance(-5, H / 2, W, H, RADIUS, tail)).toBeCloseTo(5, 6);
    }
  });
});
