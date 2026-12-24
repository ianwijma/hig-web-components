// Colour maths of the colour picker (S30).
import { expect, test } from 'bun:test';
import { formatHex, GRID_COLUMNS, GRID_ROWS, gridColors, hslToRgb, parseHex, rgbToHsl } from '../../packages/core/src/color/color-value';

test('parseHex reads 3, 4, 6 and 8 digits, any case, with or without #', () => {
  expect(parseHex('#0088FF')).toEqual({ r: 0, g: 136, b: 255, a: 1 });
  expect(parseHex('08f')).toEqual({ r: 0, g: 136, b: 255, a: 1 });
  expect(parseHex(' #08f0 ')).toEqual({ r: 0, g: 136, b: 255, a: 0 });
  expect(parseHex('#0088ff80')!.a).toBeCloseTo(0.502, 3);
  for (const bad of ['', '#', '#12', '#12345', '#1234567', '#gggggg', 'red', '#0088ff 1']) expect(parseHex(bad)).toBeNull();
});

test('formatHex writes lower case, and the opacity only when asked', () => {
  const color = { r: 0, g: 136, b: 255, a: 0.5 };
  expect(formatHex(color)).toBe('#0088ff');
  expect(formatHex(color, true)).toBe('#0088ff80');
  expect(formatHex({ r: -5, g: 300, b: 9.6, a: 2 }, true)).toBe('#00ff0aff');
});

test('HSL and back gives the same colour, for a spread of the whole cube', () => {
  for (let r = 0; r <= 255; r += 15)
    for (let g = 0; g <= 255; g += 15)
      for (let b = 0; b <= 255; b += 15) expect(hslToRgb(rgbToHsl({ r, g, b }))).toEqual({ r, g, b, a: 1 });
});

test('the known hues', () => {
  const hue = (hex: string) => rgbToHsl(parseHex(hex)!).h;
  expect(['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff'].map(hue)).toEqual([0, 60, 120, 180, 240, 300]);
  expect(formatHex(hslToRgb({ h: 360, s: 1, l: 0.5 }))).toBe('#ff0000');
});

test('the grid is 10 rows of 12 different colours, the first row from white to black', () => {
  const grid = gridColors();
  expect(grid.length).toBe(GRID_ROWS);
  expect(grid.every((row) => row.length === GRID_COLUMNS)).toBe(true);
  expect(new Set(grid.flat()).size).toBe(GRID_ROWS * GRID_COLUMNS);
  expect(grid[0]![0]).toBe('#ffffff');
  expect(grid[0]!.at(-1)).toBe('#000000');
});
