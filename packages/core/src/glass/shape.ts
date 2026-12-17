/**
 * Merged glass shape (S01): rounded rects joined by a quadratic smooth minimum, and its outline as SVG path data.
 * Pure and shared by every renderer (css, svg and webgl all use this one definition).
 *
 * Speed of `shapePath` (a row of rects 44 / 96 wide, 44 high, 4px gaps, k 48; bun 1.4.5, minimum of 20 runs, ms per path;
 * measured on a busy machine, load about 100, so the prototype column is a range over two runs). Run
 * `bun tests/glass/shape.bench.ts` to repeat:
 * | members | prototype (full grid, 2px) | now rest (2px) | now moving (4px) |
 * | 5  | 3.1 - 4.6   | 0.51      | 0.20 |
 * | 30 | 6.9 - 11.3  | 2.65      | 1.07 |
 * | 60 | 11.1 - 15.5 | 5.7       | 2.2  |
 *
 * How: the field is first sampled on a coarse 8px lattice. The union is 1-Lipschitz, so a coarse cell whose four
 * corners are all farther than half its diagonal from the outline holds no outline and is skipped. Only the
 * remaining cells are refined (2px at `rest`, 4px at `moving`) and walked with marching squares. Each field
 * evaluation only visits the rects whose box grown by `k + 8` contains the point: the rects are sorted by x once and
 * found with a binary search on the running maximum of their right edges. Cost follows the outline length.
 *
 * Definition of the field: the rects are folded in x order (then y, width, height) with `smin`, and a rect only joins
 * the fold at points inside its box grown by `k + 8`. `smin` is not associative, so the order is part of the
 * definition (the webgl shader must fold in the same order, which `GlassShape.rects` already is). A rect farther away
 * than that would only change the value at points more than 8px outside the shape, never the outline.
 *
 * The neck cap: the smooth minimum alone swells the outline up to k/4 past the members' top and bottom wherever two rects
 * are about equally near. So the field is `max(union, envelope)`, the envelope being the smallest of the members' own
 * distances and of the distances to the bridge boxes (`GlassShape.bridges`). The gap fills, but the outline stays inside
 * the members and their joint box. The capped field is still 1-Lipschitz.
 */

/** One member box in the shape surface's local px (top-left origin); r is already clamped to half the shorter side. */
export interface GlassShapeRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly r: number;
}

/** A rounded box in the shape surface's local px (a bridge between two members). */
export interface GlassShapeBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Corner radius: the smaller radius of the two members, at most half the shorter side. */
  readonly r: number;
}

/** A merged glass shape: rounded rects joined by a quadratic smooth minimum with width k (k = 2 x spacing). */
export interface GlassShape {
  /** The rects, sorted by x (then y, width, height). The fold order of the field. */
  readonly rects: readonly GlassShapeRect[];
  /** Width of the smooth minimum in px. Always above 0. */
  readonly k: number;
  /**
   * The bridge boxes: for every pair of rects whose gap is below `k`, the bounding box of the pair (at most 2 x rects, nearest
   * pairs first kept, then sorted by x), rounded with the smaller radius of the two. The merged shape never grows past them, so
   * the neck fills the gap but does not swell above or below the members. The corners are round, so where the cap falls back to
   * a box (two rects that overlap or nearly touch) the end of the shape is round, never square.
   */
  readonly bridges: readonly GlassShapeBox[];
  /** Cache key from the values rounded to 0.1 px. Equal keys draw the same outline. */
  readonly key: string;
  /** How finely the outline is sampled: `moving` (4px) while the shape animates, `rest` (2px, the default) when it is still. Not part of `key`. */
  readonly quality?: 'rest' | 'moving';
}

export { MAX_SHAPE_RECTS } from './renderer';

/** Smallest k: keeps the smooth minimum free of a division by zero. */
const MIN_K = 1e-3;
/** Side of the coarse lattice in px. */
const COARSE = 8;
/** Half the diagonal of a coarse cell: the farthest the nearest corner can be from any point of the cell. */
const COARSE_REACH = COARSE * Math.SQRT1_2 + 1e-6;
/** Field value of points that no rect reaches. */
const FAR = 1e9;
/** Entries of the path memo. */
const MEMO_SIZE = 16;

/** Marching squares: for each corner pattern (a=8, b=4, c=2, d=1 inside) the outline segments as pairs of sides (0 top, 1 right, 2 bottom, 3 left). */
const SEGMENTS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [
    [3, 0],
    [2, 1],
  ],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [
    [0, 1],
    [3, 2],
  ],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

/** Rounds to tenths of a px as an integer, for keys. */
function tenths(value: number): number {
  return Math.round(value * 10);
}

/**
 * Builds a shape from member rects and the smooth-minimum width.
 * @param rects - member boxes in local px; any order (the shape sorts them by x)
 * @param k - smooth-minimum width in px (2 x spacing); 0 or less (or NaN) is clamped to a tiny positive value
 * @param quality - the sampling the renderers use for the outline (`rest` when left out)
 */
export function createShape(rects: readonly GlassShapeRect[], k: number, quality: 'rest' | 'moving' = 'rest'): GlassShape {
  const width = k > MIN_K ? k : MIN_K;
  const sorted = [...rects].sort((a, b) => a.x - b.x || a.y - b.y || a.w - b.w || a.h - b.h);
  let key = String(tenths(width));
  for (const rect of sorted) {
    key += `;${tenths(rect.x)},${tenths(rect.y)},${tenths(rect.w)},${tenths(rect.h)},${tenths(rect.r)}`;
  }
  const bridges = findBridges(sorted, width);
  for (const box of bridges) key += `;b${tenths(box.x)},${tenths(box.y)},${tenths(box.w)},${tenths(box.h)},${tenths(box.r)}`;
  return { rects: sorted, k: width, bridges, key, quality };
}

/** The bridge boxes of x-sorted rects: pairs closer than `k`, nearest first up to twice the rect count, then sorted by x. */
function findBridges(rects: readonly GlassShapeRect[], k: number): GlassShapeBox[] {
  const found: { gap: number; box: GlassShapeBox }[] = [];
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i]!;
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j]!;
      const dx = b.x - (a.x + a.w);
      if (dx >= k) break;
      const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0);
      const gap = Math.hypot(Math.max(dx, 0), dy);
      if (gap >= k) continue;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.max(a.x + a.w, b.x + b.w) - x;
      const h = Math.max(a.y + a.h, b.y + b.h) - y;
      found.push({ gap, box: { x, y, w, h, r: Math.max(0, Math.min(a.r, b.r, w / 2, h / 2)) } });
    }
  }
  if (found.length > 2 * rects.length) {
    found.sort((p, q) => p.gap - q.gap);
    found.length = 2 * rects.length;
  }
  return found.map((entry) => entry.box).sort((a, b) => a.x - b.x || a.y - b.y || a.w - b.w || a.h - b.h);
}

/** Per-shape arrays for the hot loops. Built once per shape object. */
interface Prepared {
  readonly n: number;
  readonly k: number;
  /** Left edge grown by the reach. */
  readonly left: Float64Array;
  /** Right edge grown by the reach. */
  readonly right: Float64Array;
  /** Running maximum of `right`: monotone, so a binary search finds the first rect that can still reach a point. */
  readonly rightMax: Float64Array;
  readonly top: Float64Array;
  readonly bottom: Float64Array;
  readonly cx: Float64Array;
  readonly cy: Float64Array;
  readonly hw: Float64Array;
  readonly hh: Float64Array;
  readonly r: Float64Array;
  /** The bridge boxes, same layout (`bRightMax` is the running maximum of the right edges grown by the reach). */
  readonly bn: number;
  readonly bLeft: Float64Array;
  readonly bRight: Float64Array;
  readonly bRightMax: Float64Array;
  readonly bTop: Float64Array;
  readonly bBottom: Float64Array;
  readonly bcx: Float64Array;
  readonly bcy: Float64Array;
  readonly bhw: Float64Array;
  readonly bhh: Float64Array;
  readonly br: Float64Array;
}

/** Prepared arrays per shape. Created on first use. */
let prepared: WeakMap<GlassShape, Prepared> | undefined;

function prepare(shape: GlassShape): Prepared {
  prepared ??= new WeakMap();
  const cached = prepared.get(shape);
  if (cached) return cached;
  const n = shape.rects.length;
  const reach = shape.k + COARSE;
  const out: Prepared = {
    n,
    k: shape.k,
    left: new Float64Array(n),
    right: new Float64Array(n),
    rightMax: new Float64Array(n),
    top: new Float64Array(n),
    bottom: new Float64Array(n),
    cx: new Float64Array(n),
    cy: new Float64Array(n),
    hw: new Float64Array(n),
    hh: new Float64Array(n),
    r: new Float64Array(n),
    bn: shape.bridges.length,
    bLeft: new Float64Array(shape.bridges.length),
    bRight: new Float64Array(shape.bridges.length),
    bRightMax: new Float64Array(shape.bridges.length),
    bTop: new Float64Array(shape.bridges.length),
    bBottom: new Float64Array(shape.bridges.length),
    bcx: new Float64Array(shape.bridges.length),
    bcy: new Float64Array(shape.bridges.length),
    bhw: new Float64Array(shape.bridges.length),
    bhh: new Float64Array(shape.bridges.length),
    br: new Float64Array(shape.bridges.length),
  };
  let bridgeMax = -Infinity;
  for (let i = 0; i < out.bn; i++) {
    const box = shape.bridges[i]!;
    out.bLeft[i] = box.x - reach;
    out.bRight[i] = box.x + box.w + reach;
    bridgeMax = Math.max(bridgeMax, box.x + box.w + reach);
    out.bRightMax[i] = bridgeMax;
    out.bTop[i] = box.y - reach;
    out.bBottom[i] = box.y + box.h + reach;
    out.bcx[i] = box.x + box.w / 2;
    out.bcy[i] = box.y + box.h / 2;
    out.bhw[i] = box.w / 2;
    out.bhh[i] = box.h / 2;
    out.br[i] = box.r;
  }
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const rect = shape.rects[i]!;
    out.left[i] = rect.x - reach;
    out.right[i] = rect.x + rect.w + reach;
    max = Math.max(max, rect.x + rect.w + reach);
    out.rightMax[i] = max;
    out.top[i] = rect.y - reach;
    out.bottom[i] = rect.y + rect.h + reach;
    out.cx[i] = rect.x + rect.w / 2;
    out.cy[i] = rect.y + rect.h / 2;
    out.hw[i] = rect.w / 2;
    out.hh[i] = rect.h / 2;
    out.r[i] = rect.r;
  }
  prepared.set(shape, out);
  return out;
}

/** The field at one point: ordered smooth-minimum fold over the rects that can reach it. */
function evalField(p: Prepared, x: number, y: number): number {
  const { n, k, left, right, rightMax, top, bottom, cx, cy, hw, hh, r } = p;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rightMax[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  let d = FAR;
  // The envelope: the smallest of the members' own distances and of the bridge boxes' distances.
  let e = FAR;
  for (let i = lo; i < n && left[i]! <= x; i++) {
    if (right[i]! < x || y < top[i]! || y > bottom[i]!) continue;
    const radius = r[i]!;
    const qx = Math.abs(x - cx[i]!) - hw[i]! + radius;
    const qy = Math.abs(y - cy[i]!) - hh[i]! + radius;
    const mx = qx > 0 ? qx : 0;
    const my = qy > 0 ? qy : 0;
    const s = Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - radius;
    const h = Math.max(k - Math.abs(d - s), 0) / k;
    d = Math.min(d, s) - h * h * k * 0.25;
    if (s < e) e = s;
  }
  if (d === FAR) return d;
  const { bn, bLeft, bRight, bRightMax, bTop, bBottom, bcx, bcy, bhw, bhh, br } = p;
  lo = 0;
  hi = bn;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (bRightMax[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < bn && bLeft[i]! <= x; i++) {
    if (bRight[i]! < x || y < bTop[i]! || y > bBottom[i]!) continue;
    const radius = br[i]!;
    const qx = Math.abs(x - bcx[i]!) - bhw[i]! + radius;
    const qy = Math.abs(y - bcy[i]!) - bhh[i]! + radius;
    const mx = qx > 0 ? qx : 0;
    const my = qy > 0 ? qy : 0;
    const s = Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - radius;
    if (s < e) e = s;
  }
  // The union never grows past the envelope.
  return d > e ? d : e;
}

/**
 * Signed distance to the merged shape in px: below 0 inside, 0 on the outline. Exact near the outline; a point more
 * than `k + 8` px from every rect returns a large positive number.
 * @param shape - the shape
 * @param x - x in the shape's local px
 * @param y - y in the shape's local px
 */
export function shapeField(shape: GlassShape, x: number, y: number): number {
  return evalField(prepare(shape), x, y);
}

/** The path memo, most recently used last. Created on first use. */
let memo: Map<string, string> | undefined;

/**
 * Buffers shared by every `buildPath` call (it never runs re-entrantly) so a path costs no allocation. They only
 * grow. `nb` and `used` are zero outside a call: the call clears the entries it touched.
 */
let scratch:
  | {
      edges: number;
      vals: Float32Array;
      ex: Float32Array;
      ey: Float32Array;
      /** Neighbour edge ids + 1 (two slots per edge), 0 = none. */
      nb: Int32Array;
      used: Uint8Array;
    }
  | undefined;

/**
 * The outline of the shape as SVG path data in local px, for `clip-path: path(evenodd, ...)`. Holes come out as
 * inner loops. Returns `''` for an empty shape or an empty area. Memoised (16 entries).
 * @param shape - the shape
 * @param width - width of the area in px; the outline is closed at its edges
 * @param height - height of the area in px
 * @param quality - `rest` samples every 2px, `moving` every 4px (while the shape is animating)
 */
export function shapePath(shape: GlassShape, width: number, height: number, quality: 'rest' | 'moving' = 'rest'): string {
  if (shape.rects.length === 0 || !(width > 0) || !(height > 0)) return '';
  const memoKey = `${shape.key}|${width}|${height}|${quality}`;
  memo ??= new Map();
  const hit = memo.get(memoKey);
  if (hit !== undefined) {
    memo.delete(memoKey);
    memo.set(memoKey, hit);
    return hit;
  }
  const path = buildPath(prepare(shape), width, height, quality === 'moving' ? 4 : 2);
  memo.set(memoKey, path);
  if (memo.size > MEMO_SIZE) memo.delete(memo.keys().next().value as string);
  return path;
}

/** Marching squares over the refined cells; loops chained through a two-slot adjacency. */
function buildPath(p: Prepared, width: number, height: number, cell: number): string {
  const step = COARSE / cell;
  const nx = Math.ceil(width / cell) + 1;
  const ny = Math.ceil(height / cell) + 1;
  const ccx = Math.ceil((nx - 1) / step);
  const ccy = Math.ceil((ny - 1) / step);
  const cnx = ccx + 1;

  const coarse = new Float32Array(cnx * (ccy + 1));
  for (let j = 0; j <= ccy; j++) {
    for (let i = 0; i <= ccx; i++) coarse[j * cnx + i] = evalField(p, i * COARSE, j * COARSE);
  }

  // Fine lattice values, filled on demand. The lattice border is clamped to "outside" so every loop closes.
  const edges = 2 * nx * ny;
  if (!scratch || edges > scratch.edges) {
    scratch = {
      edges,
      vals: new Float32Array(nx * ny),
      ex: new Float32Array(edges),
      ey: new Float32Array(edges),
      nb: new Int32Array(edges * 2),
      used: new Uint8Array(edges),
    };
  }
  const { vals, ex, ey, nb, used } = scratch;
  vals.fill(Number.NaN, 0, nx * ny);
  const val = (i: number, j: number): number => {
    const o = j * nx + i;
    let v = vals[o]!;
    if (v !== v) {
      v = evalField(p, i * cell, j * cell);
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) v = Math.max(v, 0);
      vals[o] = v;
    }
    return v;
  };

  const starts: number[] = [];
  const touched: number[] = [];

  const crossing = (i: number, j: number, side: number, a: number, b: number, c: number, d: number): number => {
    let id: number;
    if (side === 0) {
      id = 2 * (j * nx + i);
      ex[id] = (i + a / (a - b)) * cell;
      ey[id] = j * cell;
    } else if (side === 2) {
      id = 2 * ((j + 1) * nx + i);
      ex[id] = (i + d / (d - c)) * cell;
      ey[id] = (j + 1) * cell;
    } else if (side === 3) {
      id = 2 * (j * nx + i) + 1;
      ex[id] = i * cell;
      ey[id] = (j + a / (a - d)) * cell;
    } else {
      id = 2 * (j * nx + i + 1) + 1;
      ex[id] = (i + 1) * cell;
      ey[id] = (j + b / (b - c)) * cell;
    }
    return id;
  };
  const link = (from: number, to: number): void => {
    if (nb[2 * from]! === 0) nb[2 * from] = to + 1;
    else nb[2 * from + 1] = to + 1;
  };

  for (let cj = 0; cj < ccy; cj++) {
    for (let ci = 0; ci < ccx; ci++) {
      const o = cj * cnx + ci;
      const c0 = coarse[o]!;
      const c1 = coarse[o + 1]!;
      const c2 = coarse[o + cnx + 1]!;
      const c3 = coarse[o + cnx]!;
      if (c0 > COARSE_REACH && c1 > COARSE_REACH && c2 > COARSE_REACH && c3 > COARSE_REACH) continue;
      const onBorder = ci === 0 || cj === 0 || (ci + 1) * step >= nx - 1 || (cj + 1) * step >= ny - 1;
      if (!onBorder && c0 < -COARSE_REACH && c1 < -COARSE_REACH && c2 < -COARSE_REACH && c3 < -COARSE_REACH) continue;
      const i1 = Math.min((ci + 1) * step, nx - 1);
      const j1 = Math.min((cj + 1) * step, ny - 1);
      for (let j = cj * step; j < j1; j++) {
        for (let i = ci * step; i < i1; i++) {
          const a = val(i, j);
          const b = val(i + 1, j);
          const c = val(i + 1, j + 1);
          const d = val(i, j + 1);
          const index = (a < 0 ? 8 : 0) | (b < 0 ? 4 : 0) | (c < 0 ? 2 : 0) | (d < 0 ? 1 : 0);
          const segments = SEGMENTS[index]!;
          for (let s = 0; s < segments.length; s++) {
            const [sideFrom, sideTo] = segments[s]!;
            const from = crossing(i, j, sideFrom, a, b, c, d);
            const to = crossing(i, j, sideTo, a, b, c, d);
            link(from, to);
            link(to, from);
            starts.push(from);
            touched.push(from, to);
          }
        }
      }
    }
  }

  const ids: number[] = [];
  let out = '';
  for (let s = 0; s < starts.length; s++) {
    const start = starts[s]!;
    if (used[start]) continue;
    ids.length = 0;
    let prev = -1;
    let cur = start;
    while (cur >= 0 && !used[cur]) {
      used[cur] = 1;
      ids.push(cur);
      const n0 = nb[2 * cur]! - 1;
      const n1 = nb[2 * cur + 1]! - 1;
      const next = n0 !== prev ? n0 : n1;
      prev = cur;
      cur = next;
    }
    if (ids.length < 3) continue;
    // Drop a point when it is within 0.2px of the line from the last kept point to the next point.
    let seg = '';
    const first = ids[0]!;
    let lx = ex[first]!;
    let ly = ey[first]!;
    for (let m = 1; m < ids.length; m++) {
      const id = ids[m]!;
      const q = ids[(m + 1) % ids.length]!;
      const px = ex[id]!;
      const py = ey[id]!;
      const ax = px - lx;
      const ay = py - ly;
      const bx = ex[q]! - lx;
      const by = ey[q]! - ly;
      const len = Math.hypot(bx, by) || 1;
      if (m < ids.length - 1 && Math.abs(ax * by - ay * bx) / len < 0.2) continue;
      seg += `L${px.toFixed(1)} ${py.toFixed(1)}`;
      lx = px;
      ly = py;
    }
    out += `M${ex[first]!.toFixed(1)} ${ey[first]!.toFixed(1)}${seg}Z`;
  }
  for (let t = 0; t < touched.length; t++) {
    const id = touched[t]!;
    nb[2 * id] = 0;
    nb[2 * id + 1] = 0;
    used[id] = 0;
  }
  return out;
}
