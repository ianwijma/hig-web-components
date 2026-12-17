// The pure rules of glass-effect-group (S01): which shapes merge, the box of a merged shape, and the rect of a shape that appears or leaves.
import { describe, expect, test } from 'bun:test';
import {
  appearRect,
  clusterItems,
  clusterReach,
  edgeGap,
  nearestWithin,
  parseTranslate,
  type ClusterItem,
} from '../../packages/core/src/glass/group-cluster';

const SPACING = 16;
const KEY = 'css\u0001regular\u0001\u00010';

/** A pill 44 high at x, on the row y = 0. */
function pill(x: number, w = 80, key = KEY): ClusterItem {
  return { x, y: 0, w, h: 44, r: 22, key };
}

describe('clusterItems: who merges', () => {
  test('a gap below 2 x spacing merges, a gap of 2 x spacing and more does not', () => {
    // Fails if the reach is spacing (not 2 x spacing) or if the comparison is <= .
    expect(clusterItems([pill(0), pill(80 + 31)], SPACING)).toHaveLength(1);
    expect(clusterItems([pill(0), pill(80 + 32)], SPACING)).toHaveLength(2);
    expect(clusterItems([pill(0), pill(80 + 40)], SPACING)).toHaveLength(2);
  });

  test('touching and overlapping shapes merge, also at spacing 0', () => {
    expect(clusterItems([pill(0), pill(80)], 0)).toHaveLength(1);
    expect(clusterItems([pill(0), pill(60)], SPACING)).toHaveLength(1);
    expect(clusterItems([pill(0), pill(83)], 0)).toHaveLength(2);
  });

  test('merging is transitive: a chain of shapes 30px apart is one cluster', () => {
    // Fails without the union-find (pairs only).
    const items = [pill(0), pill(110), pill(220), pill(330)];
    const clusters = clusterItems(items, SPACING);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.items).toEqual([0, 1, 2, 3]);
    // The ends are 250px apart, far beyond 2 x spacing.
    expect(edgeGap(items[0]!, items[3]!)).toBeGreaterThan(2 * SPACING);
  });

  test('a far shape stays alone and clusters come out in the order of their first item', () => {
    const clusters = clusterItems([pill(0), pill(500), pill(100)], SPACING);
    expect(clusters.map((cluster) => cluster.items)).toEqual([[0, 2], [1]]);
  });

  test('a different key never merges, however close (level, tint, renderer, colour scheme)', () => {
    // Fails if the key is ignored.
    for (const other of ['css\u0001thin\u0001\u00010', 'css\u0001regular\u0001red\u00010', 'svg\u0001regular\u0001\u00010', 'css\u0001regular\u0001\u00011']) {
      const clusters = clusterItems([pill(0), pill(80, 80, other)], SPACING);
      expect(clusters).toHaveLength(2);
    }
  });

  test('a shape of another key does not carry a merge across', () => {
    // A (key 1) - B (key 2) - C (key 1): A and C are 140px apart, so they stay apart, though B sits between them.
    const clusters = clusterItems([pill(0), pill(90, 80, 'other'), pill(180)], SPACING);
    expect(clusters).toHaveLength(3);
  });

  test('the gap is the distance between edges, also diagonally', () => {
    const a: ClusterItem = { x: 0, y: 0, w: 40, h: 40, r: 20, key: KEY };
    const b: ClusterItem = { x: 70, y: 70, w: 40, h: 40, r: 20, key: KEY };
    // dx 30, dy 30: the distance is 42.4, above 2 x spacing.
    expect(edgeGap(a, b)).toBeCloseTo(42.43, 1);
    expect(clusterItems([a, b], SPACING)).toHaveLength(2);
    expect(clusterItems([a, { ...b, x: 60, y: 60 }], SPACING)).toHaveLength(1);
  });

  test('an empty list has no clusters', () => {
    expect(clusterItems([], SPACING)).toEqual([]);
  });
});

describe('clusterItems: the box', () => {
  test('the box is the bounding box grown by spacing / 2, and the rects are local to it', () => {
    // Fails if the padding is k, or missing (the neck would be cut at the box).
    const [cluster] = clusterItems([pill(10), pill(110, 60)], SPACING);
    expect(cluster!.box).toEqual({ x: 10 - SPACING / 2, y: -SPACING / 2, w: 160 + SPACING, h: 44 + SPACING });
    expect(cluster!.rects[0]).toEqual({ x: SPACING / 2, y: SPACING / 2, w: 80, h: 44, r: 22 });
    expect(cluster!.rects[1]).toEqual({ x: 100 + SPACING / 2, y: SPACING / 2, w: 60, h: 44, r: 22 });
  });

  test('the reach is 2 x spacing, and never below 1px', () => {
    expect(clusterReach(16)).toBe(32);
    expect(clusterReach(0)).toBe(1);
    expect(clusterReach(Number.NaN)).toBe(1);
  });
});

describe('appearRect: a shape that appears or leaves', () => {
  const final: ClusterItem = { x: 100, y: 10, w: 80, h: 44, r: 22, key: KEY };

  test('within the spacing of a neighbour on the left it grows out of the neighbour right edge: zero width, same height', () => {
    // Fails if the shape grows from its own centre.
    const neighbour = { x: 0, y: 10, w: 90, h: 44 };
    const start = appearRect(final, neighbour, 0);
    expect(start).toMatchObject({ x: 90, w: 0, y: 10, h: 44 });
    const half = appearRect(final, neighbour, 0.5);
    expect(half.x).toBeCloseTo(95, 5);
    expect(half.w).toBeCloseTo(40, 5);
    expect(half.h).toBe(44);
    expect(appearRect(final, neighbour, 1)).toMatchObject({ x: 100, y: 10, w: 80, h: 44, r: 22 });
  });

  test('a neighbour on the right: it grows out of the neighbour left edge', () => {
    const neighbour = { x: 190, y: 10, w: 90, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 190, w: 0, h: 44 });
    const end = appearRect(final, neighbour, 1);
    expect(end.x + end.w).toBe(180);
  });

  test('a neighbour above: it grows out of the neighbour bottom edge, zero height and the same width', () => {
    const neighbour = { x: 100, y: -40, w: 80, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 100, y: 4, w: 80, h: 0 });
  });

  test('without a neighbour it grows from its own centre', () => {
    const start = appearRect(final, null, 0);
    expect(start).toMatchObject({ x: 140, y: 32, w: 0, h: 0 });
    const half = appearRect(final, null, 0.5);
    expect(half).toMatchObject({ x: 120, y: 21, w: 40, h: 22 });
    // The radius never exceeds half the shorter side.
    expect(half.r).toBe(11);
  });

  test('progress outside 0..1 is clamped', () => {
    expect(appearRect(final, null, 2)).toMatchObject({ x: 100, w: 80 });
    expect(appearRect(final, null, -1)).toMatchObject({ w: 0, h: 0 });
  });
});

describe('nearestWithin', () => {
  test('finds the nearest box whose edge gap is below the spacing, else -1', () => {
    const target = { x: 100, y: 0, w: 80, h: 44 };
    const others = [
      { x: 0, y: 0, w: 70, h: 44 },
      { x: 190, y: 0, w: 70, h: 44 },
    ];
    // gaps 30 and 10, spacing 16: the second.
    expect(nearestWithin(target, others, 16)).toBe(1);
    expect(nearestWithin(target, others, 8)).toBe(-1);
    expect(nearestWithin(target, [], 16)).toBe(-1);
  });
});

describe('parseTranslate', () => {
  test('reads the computed translate in px', () => {
    expect(parseTranslate('none')).toEqual({ x: 0, y: 0 });
    expect(parseTranslate('12px')).toEqual({ x: 12, y: 0 });
    expect(parseTranslate('-12.5px 4px')).toEqual({ x: -12.5, y: 4 });
    expect(parseTranslate('12px 4px 0px')).toEqual({ x: 12, y: 4 });
    expect(parseTranslate('50% 10%')).toEqual({ x: 0, y: 0 });
  });
});
