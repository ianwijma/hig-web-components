import type { GlassSurfaceTail } from './renderer';

/**
 * The shape of a glass surface with a tail (the arrow of a popover), in one place for the three renderers (S09).
 * `surfacePath` is the outline as an SVG path (the css renderer clips and strokes with it, the svg renderer clips with it).
 * `surfaceDistance` is the signed distance to that outline (the svg renderer builds its displacement map from it).
 * The WebGL fragment shader (`renderer-webgl.ts`) has a GLSL twin of `surfaceDistance`: keep the three in step.
 *
 * Coordinates are CSS px with the origin at the top-left of the surface box. The box includes the tail strip: the body
 * is the box minus `tail.height` on `tail.side`, and the tip of the tail touches that side of the box.
 * Inside, every function works in a canonical frame where the tail points down (+v) from the bottom edge of the body;
 * the other three sides are that frame mirrored or transposed.
 */

/** Number of straight segments the tail curve is cut into for the distance. 12 keeps the error far below 0.1 px for a 13 px tail. */
export const TAIL_STEPS = 12;
/** How far, in px, the tail and the body melt into each other in the distance (a smooth union). Mirrors the GLSL constant. */
export const TAIL_BLEND = 2;

/** The side names in the order the shader numbers them. */
export const TAIL_SIDES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * The control points of the right half of the tail, as fractions of the half width and the height.
 * Both ends are horizontal: the curve flares into the edge of the body, and the tip is round.
 */
const FLARE = 0.5;
const TIP = 0.22;
/** The same two numbers for the shader, which writes them into the GLSL source. */
export const TAIL_FLARE = FLARE;
export const TAIL_TIP = TIP;

/** The geometry of one surface in the canonical frame (tail down). */
interface Frame {
  /** Length of the body along the tail's edge, and body depth (the box minus the tail). */
  length: number;
  depth: number;
  radius: number;
  /** Half the width of the tail at its base, and its height. */
  halfWidth: number;
  height: number;
  /** Centre of the tail along the edge. */
  centre: number;
}

const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);

/** The canonical frame of a box, or `null` when there is no tail to draw (no tail given, or a tail with no size). */
function frameOf(width: number, height: number, radius: number, tail: GlassSurfaceTail): Frame | null {
  const horizontal = tail.side === 'top' || tail.side === 'bottom';
  const length = horizontal ? width : height;
  const total = horizontal ? height : width;
  const tailHeight = clamp(tail.height, 0, total);
  const depth = total - tailHeight;
  const corner = clamp(radius, 0, Math.min(length, depth) / 2);
  const halfWidth = clamp(tail.width / 2, 0, Math.max(0, length / 2 - corner));
  if (tailHeight <= 0 || halfWidth <= 0) return null;
  // `halfWidth <= length / 2 - corner`, so the range is never empty.
  const centre = clamp(tail.offset, corner + halfWidth, length - corner - halfWidth);
  return { length, depth, radius: corner, halfWidth, height: tailHeight, centre };
}

/** Box coordinates to canonical (u along the edge, v from the far edge towards the tail). */
function toCanonical(side: GlassSurfaceTail['side'], x: number, y: number, width: number, height: number): [number, number] {
  switch (side) {
    case 'bottom':
      return [x, y];
    case 'top':
      return [x, height - y];
    case 'right':
      return [y, x];
    default:
      return [y, width - x];
  }
}

/** Canonical coordinates back to the box. */
function fromCanonical(side: GlassSurfaceTail['side'], u: number, v: number, width: number, height: number): [number, number] {
  switch (side) {
    case 'bottom':
      return [u, v];
    case 'top':
      return [u, height - v];
    case 'right':
      return [v, u];
    default:
      return [width - v, u];
  }
}

const number = (value: number): string => String(Math.round(value * 100) / 100);

/**
 * The outline of a rounded box, with the tail on `tail.side` when `tail` is given, as an SVG path (clockwise, closed).
 * The radius is clamped to the body, the tail width to the straight part of the body edge, and the tail offset so that
 * the tail never runs into a corner. `tail` of `null` (or a tail of no size) gives the plain rounded box.
 * `shift` moves the whole outline by that many px in x and y (for an element whose own origin is not the box's).
 */
export function surfacePath(width: number, height: number, radius: number, tail?: GlassSurfaceTail | null, shift = 0): string {
  const frame = tail ? frameOf(width, height, radius, tail) : null;
  const side = tail?.side ?? 'bottom';
  const horizontal = side === 'top' || side === 'bottom';
  const length = frame?.length ?? (horizontal ? width : height);
  const depth = frame?.depth ?? (horizontal ? height : width);
  const corner = frame?.radius ?? clamp(radius, 0, Math.min(length, depth) / 2);
  // A mirrored frame draws the same arcs the other way round.
  const mirrored = side === 'top' || side === 'right';
  const sweep = mirrored ? 0 : 1;
  const point = (u: number, v: number): string => {
    const [x, y] = fromCanonical(side, u, v, width, height);
    return `${number(x + shift)},${number(y + shift)}`;
  };
  const arc = (u: number, v: number): string => (corner > 0 ? `A${number(corner)},${number(corner)} 0 0 ${sweep} ${point(u, v)}` : `L${point(u, v)}`);
  const parts = [`M${point(corner, 0)}`, `L${point(length - corner, 0)}`, arc(length, corner), `L${point(length, depth - corner)}`, arc(length - corner, depth)];
  if (frame) {
    const { centre, halfWidth, height: tailHeight } = frame;
    const tip = depth + tailHeight;
    parts.push(
      `L${point(centre + halfWidth, depth)}`,
      `C${point(centre + halfWidth * FLARE, depth)} ${point(centre + halfWidth * TIP, tip)} ${point(centre, tip)}`,
      `C${point(centre - halfWidth * TIP, tip)} ${point(centre - halfWidth * FLARE, depth)} ${point(centre - halfWidth, depth)}`,
    );
  }
  parts.push(`L${point(corner, depth)}`, arc(0, depth - corner), `L${point(0, corner)}`, arc(corner, 0), 'Z');
  return parts.join('');
}

/** The right half of the tail as a polyline from the base `(halfWidth, 0)` to the tip `(0, height)`, in the tail's own frame. Cached for the last tail. */
let cachedKey = '';
let cachedPoints: Float64Array | undefined;
function profile(halfWidth: number, tailHeight: number): Float64Array {
  const key = `${halfWidth}|${tailHeight}`;
  if (cachedPoints && key === cachedKey) return cachedPoints;
  const points = new Float64Array((TAIL_STEPS + 1) * 2);
  const x1 = halfWidth * FLARE;
  const x2 = halfWidth * TIP;
  for (let step = 0; step <= TAIL_STEPS; step++) {
    const t = step / TAIL_STEPS;
    const m = 1 - t;
    // Cubic with the control points (hw, 0), (hw * FLARE, 0), (hw * TIP, h), (0, h).
    points[step * 2] = m * m * m * halfWidth + 3 * m * m * t * x1 + 3 * m * t * t * x2;
    points[step * 2 + 1] = (3 * m * t * t + t * t * t) * tailHeight;
  }
  cachedKey = key;
  cachedPoints = points;
  return points;
}

/** Signed distance to the tail alone (negative inside), in the tail's frame: `dx` from the centre line, `dy` below the base of the tail. */
function tailDistance(dx: number, dy: number, frame: Frame): number {
  const points = profile(frame.halfWidth, frame.height);
  let nearest = Number.POSITIVE_INFINITY;
  let inside = false;
  for (let step = 1; step <= TAIL_STEPS; step++) {
    const ax = points[(step - 1) * 2]!;
    const ay = points[(step - 1) * 2 + 1]!;
    const bx = points[step * 2]!;
    const by = points[step * 2 + 1]!;
    const sx = bx - ax;
    const sy = by - ay;
    const along = clamp(((dx - ax) * sx + (dy - ay) * sy) / (sx * sx + sy * sy), 0, 1);
    nearest = Math.min(nearest, Math.hypot(dx - ax - sx * along, dy - ay - sy * along));
    if (dy >= ay && dy < by && ax + ((dy - ay) / (by - ay)) * sx > dx) inside = true;
  }
  return inside ? -nearest : nearest;
}

/** Polynomial smooth minimum: the union of two distances with a rounded join over `blend` px. */
function smoothMin(a: number, b: number, blend: number): number {
  const mix = Math.max(blend - Math.abs(a - b), 0) / blend;
  return Math.min(a, b) - (mix * mix * blend) / 4;
}

/**
 * The signed distance, in px, from the point `(x, y)` to the outline `surfacePath` draws: negative inside, positive outside.
 * The body is an exact rounded box; the tail is the distance to a polyline of its curve; they join with a smooth union.
 * The GLSL twin in the WebGL renderer does the same arithmetic.
 */
export function surfaceDistance(x: number, y: number, width: number, height: number, radius: number, tail?: GlassSurfaceTail | null): number {
  const frame = tail ? frameOf(width, height, radius, tail) : null;
  if (!tail || !frame) {
    const halfX = width / 2;
    const halfY = height / 2;
    const corner = clamp(radius, 0, Math.min(halfX, halfY));
    const qx = Math.abs(x - halfX) - halfX + corner;
    const qy = Math.abs(y - halfY) - halfY + corner;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - corner;
  }
  const [u, v] = toCanonical(tail.side, x, y, width, height);
  const qx = Math.abs(u - frame.length / 2) - frame.length / 2 + frame.radius;
  const qy = Math.abs(v - frame.depth / 2) - frame.depth / 2 + frame.radius;
  const body = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - frame.radius;
  return smoothMin(body, tailDistance(Math.abs(u - frame.centre), v - frame.depth, frame), TAIL_BLEND);
}
