// The pure rules of glass-effect-group (S01): which shapes merge, the box of a merged shape, and the rect of a shape that appears or leaves.
import { describe, expect, test } from 'bun:test';
import {
  appearRect,
  clusterItems,
  clusterReach,
  edgeGap,
  nearestWithin,
  parseTranslate,
  snapCluster,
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

  test('within the spacing of a neighbour on the left it keeps its own height and radius and grows from a 2r capsule tucked in the neighbour', () => {
    // Fails if the shape is scaled about the facing edge (a taper) or starts with no width and radius 0.
    const neighbour = { x: 0, y: 10, w: 90, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 46, y: 10, w: 44, h: 44, r: 22 });
    // The outer end moves from the neighbour edge (90) to the final end (180); the width from 2r (44) to 80.
    expect(appearRect(final, neighbour, 0.5)).toMatchObject({ x: 73, y: 10, w: 62, h: 44, r: 22 });
    expect(appearRect(final, neighbour, 1)).toMatchObject({ x: 100, y: 10, w: 80, h: 44, r: 22 });
  });

  test('a neighbour on the right: it grows out of the neighbour left edge, the outer end is its left end', () => {
    const neighbour = { x: 190, y: 10, w: 90, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 190, w: 44, h: 44, r: 22 });
    const half = appearRect(final, neighbour, 0.5);
    expect(half).toMatchObject({ x: 145, w: 62 });
    const end = appearRect(final, neighbour, 1);
    expect(end.x + end.w).toBe(180);
  });

  test('a neighbour above (a vertical stack): it grows along the vertical axis, own width and radius', () => {
    const neighbour = { x: 100, y: -40, w: 80, h: 44 };
    expect(appearRect(final, neighbour, 0)).toMatchObject({ x: 100, y: -40, w: 80, h: 44, r: 22 });
    expect(appearRect(final, neighbour, 0.5)).toMatchObject({ x: 100, w: 80, h: 44, r: 22 });
    expect(appearRect(final, neighbour, 1)).toMatchObject({ y: 10, h: 44 });
    const tall: ClusterItem = { ...final, h: 100, r: 22 };
    expect(appearRect(tall, neighbour, 0)).toMatchObject({ x: 100, y: -40, w: 80, h: 44 });
    expect(appearRect(tall, neighbour, 0.5)).toMatchObject({ y: 4 + (110 - 4) * 0.5 - 72, h: 72, w: 80 });
  });

  test('without a neighbour it grows from its own centre', () => {
    expect(appearRect(final, null, 0)).toMatchObject({ x: 140, y: 32, w: 0, h: 0, r: 0 });
    expect(appearRect(final, null, 0.5)).toMatchObject({ x: 120, y: 21, w: 40, h: 22, r: 11 });
  });

  test('materialize: the radius is the final radius times the progress; with a neighbour it is the final radius at every frame and never wider than half the size', () => {
    for (const neighbour of [null, { x: 0, y: 10, w: 90, h: 44 }]) {
      for (const progress of [0.05, 0.2, 0.5, 0.8, 1]) {
        const rect = appearRect(final, neighbour, progress);
        expect(rect.r).toBeCloseTo(neighbour ? 22 : 22 * progress, 9);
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

describe('appearRect: the outer end is the member own rounded end at every progress (no point, no taper)', () => {
  const reach = 32;
  /** The distance from a point to a rounded rect (negative inside). */
  const outside = (item: ClusterItem, x: number, y: number): number => {
    const qx = Math.abs(x - (item.x + item.w / 2)) - item.w / 2 + item.r;
    const qy = Math.abs(y - (item.y + item.h / 2)) - item.h / 2 + item.r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - item.r;
  };
  /** The outline of the merged shape as points: a dense sample of the field's zero level, found by scanning rays. */
  const outline = (rects: ClusterItem[]): [number, number][] => {
    const shape = createShape(rects, reach);
    const left = Math.min(...rects.map((r) => r.x)) - 4;
    const right = Math.max(...rects.map((r) => r.x + r.w)) + 4;
    const top = Math.min(...rects.map((r) => r.y)) - 4;
    const bottom = Math.max(...rects.map((r) => r.y + r.h)) + 4;
    const points: [number, number][] = [];
    for (let y = top; y <= bottom; y += 1) {
      let previous = shapeField(shape, left, y);
      for (let x = left + 0.5; x <= right; x += 0.5) {
        const value = shapeField(shape, x, y);
        if (value < 0 !== previous < 0) points.push([x, y]);
        previous = value;
      }
    }
    for (let x = left; x <= right; x += 1) {
      let previous = shapeField(shape, x, top);
      for (let y = top + 0.5; y <= bottom; y += 0.5) {
        const value = shapeField(shape, x, y);
        if (value < 0 !== previous < 0) points.push([x, y]);
        previous = value;
      }
    }
    return points;
  };

  const cases: { name: string; neighbour: ClusterItem; item: ClusterItem; along: 'x' | 'y'; far: boolean }[] = [
    { name: 'on the right', neighbour: { x: 40, y: 40, w: 90, h: 44, r: 22, key: KEY }, item: { x: 146, y: 40, w: 80, h: 44, r: 22, key: KEY }, along: 'x', far: true },
    { name: 'on the left (rtl)', neighbour: { x: 146, y: 40, w: 90, h: 44, r: 22, key: KEY }, item: { x: 40, y: 40, w: 80, h: 44, r: 22, key: KEY }, along: 'x', far: false },
    { name: 'below (vertical stack)', neighbour: { x: 40, y: 40, w: 120, h: 60, r: 22, key: KEY }, item: { x: 40, y: 116, w: 120, h: 44, r: 22, key: KEY }, along: 'y', far: true },
  ];

  for (const { name, neighbour, item, along, far } of cases) {
    test(`${name}: the outline stays inside the final outline beyond the neighbour, and the end is as thick as the member`, () => {
      // Fails with the old scaled copy about the facing edge (its end tapers: the thickness at the cap is below the member height)
      // and with a bridge box that is not rounded (the outline bulges past the final outline at a corner).
      for (const progress of [0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1]) {
        const rect = appearRect(item, neighbour, progress);
        const points = outline([neighbour, rect]);
        expect(points.length).toBeGreaterThan(10);
        // No point of the outline lies outside the member's own rounded outline (at this progress) by more than 0.5px, except in the
        // neighbour's span and in the neck between the two (a point on the neighbour side of the member's inner end).
        const edge = along === 'x' ? (far ? neighbour.x + neighbour.w : neighbour.x) : far ? neighbour.y + neighbour.h : neighbour.y;
        const inner = along === 'x' ? (far ? rect.x : rect.x + rect.w) : far ? rect.y : rect.y + rect.h;
        for (const [x, y] of points) {
          const at = along === 'x' ? x : y;
          const pastNeighbour = far ? at > edge + 0.5 : at < edge - 0.5;
          // The rounded inner corner of the member and the neighbour's corner leave a notch that the neck fills (inside the pair box).
          const pastInnerEnd = far ? at > inner + rect.r : at < inner - rect.r;
          if (!pastNeighbour || !pastInnerEnd) continue;
          expect(`${name} ${progress} ${x},${y} ${outside(rect, x, y) <= 0.5}`).toBe(`${name} ${progress} ${x},${y} true`);
        }
        if (progress <= 0.1) continue;
        // The end at the start of its cap (r in from the outer end, along the axis) is as thick as the member, within 1px.
        const shape = createShape([neighbour, rect], reach);
        const outer = along === 'x' ? (far ? rect.x + rect.w : rect.x) : far ? rect.y + rect.h : rect.y;
        const cap = (far ? outer - rect.r : outer + rect.r) + (far ? -0.5 : 0.5);
        const [from, to] = along === 'x' ? [rect.y - 6, rect.y + rect.h + 6] : [rect.x - 6, rect.x + rect.w + 6];
        let thick = 0;
        for (let s = from; s <= to; s += 0.25) {
          if ((along === 'x' ? shapeField(shape, cap, s) : shapeField(shape, s, cap)) < 0) thick += 0.25;
        }
        const member = along === 'x' ? item.h : item.w;
        expect(`${name} ${progress} ${Math.abs(thick - member) <= 1}`).toBe(`${name} ${progress} true`);
      }
    });
  }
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

describe('snapCluster', () => {
  test('puts the box on whole device pixels and keeps the member rects where they were', () => {
    const [cluster] = clusterItems([pill(100.5, 80.25), pill(185, 40)], SPACING);
    const snapped = snapCluster(cluster!, 1);
    expect(snapped.box).toEqual({ x: 101, y: 0, w: 124, h: 44 });
    // The rect of the first member is still where the member is: 100.5 in the old frame, -0.5 in the snapped box.
    expect(snapped.rects[0]!.x).toBeCloseTo(-0.5);
    expect(snapped.box.x + snapped.rects[0]!.x).toBeCloseTo(100.5);
    expect(snapped.rects[1]!.x + snapped.box.x).toBeCloseTo(185);
  });

  test('on a 2x screen a half pixel is whole, and a box already on the grid is returned as it is', () => {
    const [cluster] = clusterItems([pill(100.5, 80)], SPACING);
    expect(snapCluster(cluster!, 2)).toBe(cluster!);
    expect(snapCluster(cluster!, 0).box.x).toBe(101);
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
