/**
 * Colour maths of the colour picker and the colour well (S30): hex text, sRGB and HSL, and the colours of the grid.
 * Everything is sRGB with 8 bits per channel, like the value of a native `<input type="color">`. Importing this file does
 * nothing (D: Q24).
 */

/** An sRGB colour: `r`, `g` and `b` are whole numbers from 0 to 255, `a` is the opacity from 0 to 1. */
export interface RgbaColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/** A colour as hue (0 to 360), saturation and lightness (0 to 1). */
export interface HslColor {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

/** What a colour control holds when it has no usable value: black, like a native `<input type="color">`. */
export const BLACK: RgbaColor = Object.freeze({ r: 0, g: 0, b: 0, a: 1 });

/** The number of columns of the colour grid. */
export const GRID_COLUMNS = 12;

/** The number of rows of the colour grid: one of greys, nine from dark to light. */
export const GRID_ROWS = 10;

const HEX = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Reads `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` (the `#` may be missing, any case). `null` for anything else. */
export function parseHex(text: string): RgbaColor | null {
  const digits = HEX.exec(text.trim())?.[1];
  if (!digits) return null;
  const full = digits.length < 6 ? [...digits].map((digit) => digit + digit).join('') : digits;
  const at = (index: number): number => parseInt(full.slice(index, index + 2), 16);
  return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) / 255 : 1 };
}

/** Writes a colour as `#rrggbb`, or as `#rrggbbaa` with `alpha`. Lower case, like a native `<input type="color">`. */
export function formatHex(color: RgbaColor, alpha = false): string {
  const channels = [color.r, color.g, color.b, ...(alpha ? [color.a * 255] : [])];
  return `#${channels.map((channel) => Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
}

/** sRGB to hue, saturation and lightness. A grey has hue 0 and saturation 0. */
export function rgbToHsl({ r, g, b }: Pick<RgbaColor, 'r' | 'g' | 'b'>): HslColor {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  const range = max - min;
  if (range === 0) return { h: 0, s: 0, l };
  const s = range / (1 - Math.abs(2 * l - 1));
  const sector = max === red ? ((green - blue) / range + 6) % 6 : max === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return { h: sector * 60, s: Math.min(1, s), l };
}

/** Hue, saturation and lightness to opaque sRGB, rounded to whole channels. */
export function hslToRgb({ h, s, l }: HslColor): RgbaColor {
  const chroma = s * Math.min(l, 1 - l);
  const channel = (offset: number): number => {
    const k = (offset + h / 30) % 12;
    return Math.round(255 * (l - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return { r: channel(0), g: channel(8), b: channel(4), a: 1 };
}

/** The hue of each grid column: from cyan over blue, purple and red to green. Closer together where the eye sees more names (orange, yellow). */
const gridHues = (): readonly number[] => [195, 217, 255, 285, 335, 5, 20, 35, 45, 55, 70, 105];

/** The colours of the grid as `#rrggbb`, by row: greys from white to black, then every hue from dark to light. */
export function gridColors(): string[][] {
  const greys = Array.from({ length: GRID_COLUMNS }, (_, column) => {
    const level = Math.round(255 * (1 - column / (GRID_COLUMNS - 1)));
    return formatHex({ r: level, g: level, b: level, a: 1 });
  });
  const hues = gridHues();
  const shades = Array.from({ length: GRID_ROWS - 1 }, (_, row) => {
    const l = 0.14 + row * 0.095;
    return hues.map((h) => formatHex(hslToRgb({ h, s: 0.95, l })));
  });
  return [greys, ...shades];
}
