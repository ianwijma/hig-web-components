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
 * Puts the box of a cluster on whole device pixels (both edges), and keeps the member rects where they were: a shape that sits on
 * a half pixel (items centred in a bar of odd width) is drawn blurred or one pixel off between runs. The rects are moved by the
 * shift of the box, so the outline stays under the members. `scale` is the device pixel ratio (below 1 or invalid: 1).
 */
export function snapCluster(cluster: Cluster, scale: number): Cluster {
  const dpr = Number.isFinite(scale) && scale >= 1 ? scale : 1;
  const snap = (value: number): number => Math.round(value * dpr) / dpr;
  const { box } = cluster;
  const x = snap(box.x);
  const y = snap(box.y);
  const w = Math.max(snap(box.x + box.w) - x, 1 / dpr);
  const h = Math.max(snap(box.y + box.h) - y, 1 / dpr);
  if (x === box.x && y === box.y && w === box.w && h === box.h) return cluster;
  const dx = box.x - x;
  const dy = box.y - y;
  return { ...cluster, box: { x, y, w, h }, rects: cluster.rects.map((rect) => ({ ...rect, x: rect.x + dx, y: rect.y + dy })) };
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
 *
 * With a `neighbour` within the spacing (`matchedGeometry`) the shape keeps its own height and its own radius. Along the axis
 * of the neighbour its size goes from `2r` (a capsule tucked fully inside the neighbour at the facing edge) to its full size,
 * and its outer end moves from that edge out to its final place. So the outer end is always the member's own rounded end, never
 * a taper or a bevel; the inner end stays inside the neighbour until the shape has grown out of it. At 1 it is `final`.
 *
 * Without a neighbour (`materialize`) the final rect is scaled by `progress` about its own centre, radius too, so every frame
 * is a smaller copy of the final shape and its end is round. At 0 it has no size.
 */
export function appearRect(final: ClusterItem, neighbour: LocalRect | null, progress: number): ClusterItem {
  const p = Math.min(Math.max(progress, 0), 1);
  if (!neighbour) {
    const ax = final.x + final.w / 2;
    const ay = final.y + final.h / 2;
    return { x: ax + (final.x - ax) * p, y: ay + (final.y - ay) * p, w: final.w * p, h: final.h * p, r: final.r * p, key: final.key };
  }
  if (horizontalGap(final, neighbour) >= verticalGap(final, neighbour)) {
    const far = final.x + final.w / 2 >= neighbour.x + neighbour.w / 2;
    const [x, w] = grow(far ? neighbour.x + neighbour.w : neighbour.x, far, final.x, final.w, final.r, p);
    return { x, y: final.y, w, h: final.h, r: final.r, key: final.key };
  }
  const far = final.y + final.h / 2 >= neighbour.y + neighbour.h / 2;
  const [y, h] = grow(far ? neighbour.y + neighbour.h : neighbour.y, far, final.y, final.h, final.r, p);
  return { x: final.x, y, w: final.w, h, r: final.r, key: final.key };
}

/**
 * One axis of `appearRect` with a neighbour: the start and size along it. `edge` is the neighbour's facing edge; `far` is true when
 * the shape lies after it. The size goes from `2r` to `size`, the outer end from `edge` to its final place.
 */
function grow(edge: number, far: boolean, start: number, size: number, r: number, p: number): [number, number] {
  const tucked = Math.min(2 * r, size);
  const length = tucked + (size - tucked) * p;
  const outer = far ? edge + (start + size - edge) * p : edge + (start - edge) * p;
  return [far ? outer - length : outer, length];
}
