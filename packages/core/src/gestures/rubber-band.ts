/**
 * Rubber band: resistance past the edge of a range (docs/hig/02-motion.md 3.x).
 *
 * The further the finger goes past an edge, the less the element follows: f(x) = (1 - 1 / (x * c / d + 1)) * d,
 * with `x` the overshoot, `d` the size of the area and `c` the coefficient. The result stays below both the
 * overshoot and `d`. Importing this file does nothing (D: Q24).
 */

/** The rubber band coefficient `c`. A tunable default, unverified against iOS. */
export const RUBBER_BAND_COEFFICIENT = 0.55;

/**
 * How far an element moves for a finger that went `overshoot` px past an edge.
 *
 * @param overshoot - Distance past the edge in px. The sign is kept.
 * @param dimension - Size of the area in px. 0, negative or non-finite gives 0.
 * @param coefficient - The resistance. Smaller is stiffer.
 */
export function rubberBand(overshoot: number, dimension: number, coefficient: number = RUBBER_BAND_COEFFICIENT): number {
  if (!Number.isFinite(overshoot) || !Number.isFinite(dimension) || dimension <= 0) return 0;
  const distance = Math.abs(overshoot);
  const moved = (1 - 1 / ((distance * coefficient) / dimension + 1)) * dimension;
  return overshoot < 0 ? -moved : moved;
}

/**
 * Keeps a value inside `[min, max]` and lets it stretch past an edge with resistance.
 * Inside the range the value is unchanged.
 *
 * @param value - The unrestricted value, for example the finger position.
 * @param min - Lower edge.
 * @param max - Upper edge.
 * @param dimension - Size of the area in px, see `rubberBand`.
 * @param coefficient - The resistance.
 */
export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  dimension: number,
  coefficient: number = RUBBER_BAND_COEFFICIENT,
): number {
  if (value < min) return min - rubberBand(min - value, dimension, coefficient);
  if (value > max) return max + rubberBand(value - max, dimension, coefficient);
  return value;
}
