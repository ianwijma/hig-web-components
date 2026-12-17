/**
 * Pure helpers of `glass-effect-group` (S01): which member shapes merge, the box of a merged shape, and the rect a shape
 * has while it appears or leaves. No DOM, no state, so each rule can be tested alone.
 */
import type { GlassShapeRect } from './shape';

/** A box in px. */
export interface LocalRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** One shape the group draws: a member box (or a ghost) with its corner radius and its merge key. */
export interface ClusterItem extends LocalRect {
  /** Corner radius in px, already clamped to half the shorter side. */
  readonly r: number;
  /** `(renderer setting, level, tint, dark)` as one string. Only items with the same key merge. */
  readonly key: string;
}

/** Items that merge into one shape surface. */
export interface Cluster {
  /** The shared key of the items. */
  readonly key: string;
  /** Indexes into the items that were clustered, ascending. */
  readonly items: readonly number[];
  /**
   * The shape surface box: the bounding box of the items, no more. The merged shape never leaves it (the neck is capped by the
   * members' joint box), and a larger box would change what `backdrop-filter` blurs at its edge (the blur reads the box, so a
   * member alone in a group would look different from the same member without one). Same px space as the items.
   */
  readonly box: LocalRect;
  /** The items as shape rects in the local px of `box`. */
  readonly rects: readonly GlassShapeRect[];
}

/** Smallest reach in px, so a spacing of 0 still merges members that touch. */
const MIN_REACH = 1;

/** The smooth-minimum width `k`, and the edge gap below which two shapes can merge: 2 x spacing (never below 1px). */
export function clusterReach(spacing: number): number {
  return Math.max(2 * (Number.isFinite(spacing) ? spacing : 0), MIN_REACH);
}

/** The distance between the nearest edges of two boxes (0 when they touch or overlap). */
export function edgeGap(a: LocalRect, b: LocalRect): number {
  return Math.hypot(horizontalGap(a, b), verticalGap(a, b));
}

function horizontalGap(a: LocalRect, b: LocalRect): number {
  return Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
}

function verticalGap(a: LocalRect, b: LocalRect): number {
  return Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
}

/**
 * Groups the items that merge: the same key, and an edge gap below `2 x spacing`, also through other items (transitive).
 * Clusters come out in the order of their first item.
 */
export function clusterItems(items: readonly ClusterItem[], spacing: number): Cluster[] {
  const reach = clusterReach(spacing);
  const parent = items.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root]!;
    // Path compression.
    while (parent[index] !== root) {
      const next = parent[index]!;
      parent[index] = root;
      index = next;
    }
    return root;
  };
  for (let i = 0; i < items.length; i++) {
    const a = items[i]!;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j]!;
      if (a.key !== b.key || edgeGap(a, b) >= reach) continue;
      const rootA = find(i);
      const rootB = find(j);
      if (rootA !== rootB) parent[Math.max(rootA, rootB)] = Math.min(rootA, rootB);
    }
  }
  const groups = new Map<number, number[]>();
  items.forEach((_, index) => {
    const root = find(index);
    const list = groups.get(root);
    if (list) list.push(index);
    else groups.set(root, [index]);
  });
  return [...groups.values()].map((indexes) => {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const index of indexes) {
      const item = items[index]!;
      left = Math.min(left, item.x);
      top = Math.min(top, item.y);
      right = Math.max(right, item.x + item.w);
      bottom = Math.max(bottom, item.y + item.h);
    }
    const box: LocalRect = { x: left, y: top, w: right - left, h: bottom - top };
    const rects = indexes.map((index) => {
      const item = items[index]!;
      return { x: item.x - box.x, y: item.y - box.y, w: item.w, h: item.h, r: item.r };
    });
    return { key: items[indexes[0]!]!.key, items: indexes, box, rects };
  });
}

/**
 * Reads a computed `translate` value (`none`, `12px`, `12px 5px`, a third z length is ignored) as px. A value that is not
 * in px (a percentage) reads as 0, because the group only needs its own px animation back.
 */
export function parseTranslate(value: string): { x: number; y: number } {
  const parts = value.trim().split(/\s+/);
  const px = (part: string | undefined): number => {
    if (part === undefined || !part.endsWith('px')) return 0;
    const number = Number.parseFloat(part);
    return Number.isFinite(number) ? number : 0;
  };
  return { x: px(parts[0]), y: px(parts[1]) };
}

/** The index of the nearest box whose edge gap to `target` is below `spacing` (Apple's `matchedGeometry` range), or -1. */
export function nearestWithin(target: LocalRect, others: readonly LocalRect[], spacing: number): number {
  let best = -1;
  let bestGap = Infinity;
  others.forEach((other, index) => {
    const gap = edgeGap(target, other);
    if (gap < spacing && gap < bestGap) {
      best = index;
      bestGap = gap;
    }
  });
  return best;
}

/**
 * The rect of a shape that appears (`progress` 0 to 1) or leaves (1 to 0), S01-d.
 * The final rect is scaled by `progress` about an anchor: the middle of the facing edge of the `neighbour` within the spacing
 * (`matchedGeometry`, the shape grows out of it), or the shape's own centre without one (`materialize`). Width, height and
 * radius scale together, so the radius is always `progress x r`: every frame is a smaller copy of the final shape, and its
 * outer end is round (a zero-width edge with radius 0 was square). At 1 it is `final`; at 0 it has no size.
 *
 * The rect never starts inside the neighbour with the same height: two rounded rects that share an edge and a corner swell
 * that corner square in the smooth minimum (and the neck cap then fills it to the joint box), so a rect that moves through
 * the neighbour's edge would show a square end for a moment. A smaller copy has no corner near the neighbour's corner.
 */
export function appearRect(final: ClusterItem, neighbour: LocalRect | null, progress: number): ClusterItem {
  const p = Math.min(Math.max(progress, 0), 1);
  let ax = final.x + final.w / 2;
  let ay = final.y + final.h / 2;
  if (neighbour) {
    if (horizontalGap(final, neighbour) >= verticalGap(final, neighbour)) {
      ax = final.x + final.w / 2 >= neighbour.x + neighbour.w / 2 ? neighbour.x + neighbour.w : neighbour.x;
    } else {
      ay = final.y + final.h / 2 >= neighbour.y + neighbour.h / 2 ? neighbour.y + neighbour.h : neighbour.y;
    }
  }
  return {
    x: ax + (final.x - ax) * p,
    y: ay + (final.y - ay) * p,
    w: final.w * p,
    h: final.h * p,
    r: final.r * p,
    key: final.key,
  };
}
