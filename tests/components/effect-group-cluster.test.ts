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
import { createShape, shapeField } from '../../packages/core/src/glass/shape';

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
  test('the box is the bounding box and no more, and the rects are local to it', () => {
    // Fails if the box is grown: a larger box than the members changes what backdrop-filter blurs at its edge, so a member
    // alone in a group would not look like the same member without a group.
    const [cluster] = clusterItems([pill(10), pill(110, 60)], SPACING);
    expect(cluster!.box).toEqual({ x: 10, y: 0, w: 160, h: 44 });
    expect(cluster!.rects[0]).toEqual({ x: 0, y: 0, w: 80, h: 44, r: 22 });
    expect(cluster!.rects[1]).toEqual({ x: 100, y: 0, w: 60, h: 44, r: 22 });
  });

  test('the merged shape stays inside the box: no point of the shape is outside it, also in the neck', () => {
    const [cluster] = clusterItems([pill(0), pill(80 + 20, 80)], SPACING);
    const shape = createShape(cluster!.rects, clusterReach(SPACING));
    for (let x = -3; x <= cluster!.box.w + 3; x += 0.5) {
      for (const y of [-0.5, -2, cluster!.box.h + 0.5, cluster!.box.h + 2]) expect(shapeField(shape, x, y)).toBeGreaterThan(0);
    }
    for (const x of [-0.5, -2, cluster!.box.w + 0.5, cluster!.box.w + 2]) {
      for (let y = -3; y <= cluster!.box.h + 3; y += 0.5) expect(shapeField(shape, x, y)).toBeGreaterThan(0);
    }
  });

  test('the reach is 2 x spacing, and never below 1px', () => {
    expect(clusterReach(16)).toBe(32);
    expect(clusterReach(0)).toBe(1);
    expect(clusterReach(Number.NaN)).toBe(1);
  });
});

describe('appearRect: a shape that appears or leaves', () => {
  const final: ClusterItem = { x: 100, y: 10, w: 80, h: 44, r: 22, key: KEY };

  test('within the spacing of a neighbour on the left it grows out of the middle of the neighbour right edge, a scaled copy with the radius scaled too', () => {
    // Fails if the shape grows from its own centre, or from a zero-width edge with radius 0.
    const neighbour = { x: 0, y: 10, w: 90, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 90, y: 32, w: 0, h: 0, r: 0 });
    const half = appearRect(final, neighbour, 0.5);
    expect(half).toMatchObject({ x: 95, y: 21, w: 40, h: 22, r: 11 });
    expect(appearRect(final, neighbour, 1)).toMatchObject({ x: 100, y: 10, w: 80, h: 44, r: 22 });
  });

  test('a neighbour on the right: it grows out of the neighbour left edge', () => {
    const neighbour = { x: 190, y: 10, w: 90, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 190, w: 0, h: 0 });
    const end = appearRect(final, neighbour, 1);
    expect(end.x + end.w).toBe(180);
  });

  test('a neighbour above: it grows out of the middle of the neighbour bottom edge', () => {
    const neighbour = { x: 100, y: -40, w: 80, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 140, y: 4, w: 0, h: 0 });
  });

  test('without a neighbour it grows from its own centre', () => {
    expect(appearRect(final, null, 0)).toMatchObject({ x: 140, y: 32, w: 0, h: 0, r: 0 });
    expect(appearRect(final, null, 0.5)).toMatchObject({ x: 120, y: 21, w: 40, h: 22, r: 11 });
  });

  test('the radius is the final radius times the progress at every frame, so the shape is never narrower than 2r', () => {
    for (const neighbour of [null, { x: 0, y: 10, w: 90, h: 44 }]) {
      for (const progress of [0.05, 0.2, 0.5, 0.8, 1]) {
        const rect = appearRect(final, neighbour, progress);
        expect(rect.r).toBeCloseTo(22 * progress, 9);
        expect(rect.r).toBeLessThanOrEqual(Math.min(rect.w, rect.h) / 2 + 1e-9);
      }
    }
  });

  test('a shape with radius 0 stays square', () => {
    expect(appearRect({ ...final, r: 0 }, null, 0.5).r).toBe(0);
  });

  test('progress outside 0..1 is clamped', () => {
    expect(appearRect(final, null, 2)).toMatchObject({ x: 100, w: 80 });
    expect(appearRect(final, null, -1)).toMatchObject({ w: 0, h: 0 });
  });

  test('the outer end of a bar with an appearing or leaving member is rounded at every progress', () => {
    // Fails on a start rect of zero width (radius min(r, w / 2) shrinks to 0) and on a radius that is not kept.
    const reach = 32;
    // The corner is read from the bounding box of the bar (the neighbour and the growing rect).
    const cases: { name: string; neighbour: ClusterItem; item: ClusterItem; corner: (rect: ClusterItem, neighbour: ClusterItem) => [number, number] }[] = [
      {
        name: 'appears on the right',
        neighbour: { x: 0, y: 0, w: 90, h: 44, r: 22, key: KEY },
        item: { x: 106, y: 0, w: 80, h: 44, r: 22, key: KEY },
        corner: (rect, other) => [Math.max(rect.x + rect.w, other.x + other.w) - 1, 1],
      },
      {
        name: 'appears on the left',
        neighbour: { x: 106, y: 0, w: 90, h: 44, r: 22, key: KEY },
        item: { x: 0, y: 0, w: 80, h: 44, r: 22, key: KEY },
        corner: (rect, other) => [Math.min(rect.x, other.x) + 1, 1],
      },
      {
        name: 'appears below (bottom corner)',
        // The neighbour is at least `tuck + 2r` high, so the start rect fits inside it (a smaller neighbour clamps the tuck).
        neighbour: { x: 0, y: 0, w: 120, h: 100, r: 22, key: KEY },
        item: { x: 0, y: 116, w: 120, h: 44, r: 22, key: KEY },
        corner: (rect, other) => [1, Math.max(rect.y + rect.h, other.y + other.h) - 1],
      },
    ];
    for (const { name, neighbour, item, corner } of cases) {
      // 0 and 0.02 too: a leaving shape sits near 0 for its last frames. The rect is a smaller copy, so it shares no corner
      // with the neighbour (two equal rounded rects that share a corner swell it square in the smooth minimum).
      for (const progress of [0, 0.02, 0.05, 0.2, 0.5, 0.8, 1]) {
        const rect = appearRect(item, neighbour, progress);
        // The group draws no rect smaller than 0.5px.
        const shape = createShape(rect.w >= 0.5 && rect.h >= 0.5 ? [neighbour, rect] : [neighbour], reach);
        const [x, y] = corner(rect, neighbour);
        // The point 1px inside the bounding box corner of the bar is outside the rounded shape.
        expect(`${name} ${progress} ${shapeField(shape, x, y) > 0}`).toBe(`${name} ${progress} true`);
        // The corner is round, not a bevel: a point 3px in along the diagonal is still outside (a capsule corner of r 22 is
        // cut 6.4px deep along the diagonal; the swollen corner of two equal rects was cut 0.3px).
        const midX = (Math.min(rect.x, neighbour.x) + Math.max(rect.x + rect.w, neighbour.x + neighbour.w)) / 2;
        const midY = (Math.min(rect.y, neighbour.y) + Math.max(rect.y + rect.h, neighbour.y + neighbour.h)) / 2;
        const dx = x > midX ? -2 : 2;
        const dy = y > midY ? -2 : 2;
        expect(`${name} ${progress} ${shapeField(shape, x + dx, y + dy) > 0}`).toBe(`${name} ${progress} true`);
      }
    }
    // Materialize: a circle that grows, the same.
    const alone: ClusterItem = { x: 0, y: 0, w: 100, h: 44, r: 22, key: KEY };
    for (const progress of [0.05, 0.2, 0.5, 0.8, 1]) {
      const rect = appearRect(alone, null, progress);
      // A point 15% of the radius in from the corner along both axes is outside a round corner (it would be inside a square one).
      const inset = 0.15 * rect.r;
      expect(shapeField(createShape([rect], reach), rect.x + inset, rect.y + inset)).toBeGreaterThan(0);
      expect(rect.r).toBeCloseTo(22 * progress, 9);
    }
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
