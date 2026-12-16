// Unit tests for the glass level tokens (D: G8b-a..d, Q7). No browser needed.
import { expect, test } from 'bun:test';
import { GLASS_LEVELS } from '../../packages/core/src/config/settings';
import { generateMaterialCss } from '../../packages/core/src/tokens/generate';
import {
  GLASS_CONTRAST_TINT_BOOST,
  GLASS_MATERIAL_LEVELS,
  GLASS_REDUCED_BLUR,
  GLASS_REDUCED_TINT,
  MATERIAL_COLOR_TOKENS,
  MATERIAL_VALUE_TOKENS,
} from '../../packages/core/src/tokens/material';

const values = new Map(MATERIAL_VALUE_TOKENS.map((token) => [token.name, token.value]));
const colors = new Map(MATERIAL_COLOR_TOKENS.map((token) => [token.name, token]));
const alpha = (value: number): number => Number(Math.min(value, 1).toFixed(2));

test('the level table has exactly the levels of GLASS_LEVELS, in order', () => {
  expect(Object.keys(GLASS_MATERIAL_LEVELS)).toEqual([...GLASS_LEVELS]);
});

test('the decided look of the five levels', () => {
  expect(GLASS_MATERIAL_LEVELS).toEqual({
    frosted: { blur: 40, tintLight: 0.92, tintDark: 0.92, dim: null, refractDepth: 10, refractShift: 6 },
    thick: { blur: 30, tintLight: 0.7, tintDark: 0.72, dim: null, refractDepth: 13, refractShift: 9 },
    regular: { blur: 20, tintLight: 0.48, tintDark: 0.52, dim: null, refractDepth: 16, refractShift: 12 },
    thin: { blur: 10, tintLight: 0.25, tintDark: 0.3, dim: null, refractDepth: 22, refractShift: 16 },
    clear: { blur: 1, tintLight: 0.03, tintDark: 0.04, dim: 'rgb(0 0 0 / 0.35)', refractDepth: 30, refractShift: 22 },
  });
});

test('every level has refraction depth and shift tokens, derived from the table (D: G24a-b)', () => {
  for (const level of GLASS_LEVELS) {
    const { refractDepth, refractShift } = GLASS_MATERIAL_LEVELS[level];
    expect(values.get(`--glass-material-${level}-refract-depth`)).toBe(`${refractDepth}px`);
    expect(values.get(`--glass-material-${level}-refract-shift`)).toBe(`${refractShift}px`);
  }
});

test('every level has its blur, reduced blur, dim and three tint tokens, derived from the table', () => {
  for (const level of GLASS_LEVELS) {
    const { blur, tintLight, tintDark, dim } = GLASS_MATERIAL_LEVELS[level];
    const prefix = `--glass-material-${level}`;
    expect(values.get(`${prefix}-blur`)).toBe(`${blur}px`);
    expect(values.get(`${prefix}-blur-reduced`)).toBe(`${Math.max(blur, GLASS_REDUCED_BLUR)}px`);
    expect(values.get(`${prefix}-dim`)).toBe(dim ?? 'transparent');
    const tint = (light: number, dark: number) => ({
      light: `rgb(255 255 255 / ${alpha(light)})`,
      dark: `rgb(24 24 28 / ${alpha(dark)})`,
    });
    expect(colors.get(`${prefix}-tint`)).toMatchObject(tint(tintLight, tintDark));
    expect(colors.get(`${prefix}-tint-contrast`)).toMatchObject(
      tint(tintLight + GLASS_CONTRAST_TINT_BOOST, tintDark + GLASS_CONTRAST_TINT_BOOST),
    );
    expect(colors.get(`${prefix}-tint-reduced`)).toMatchObject(
      tint(Math.max(tintLight, GLASS_REDUCED_TINT.light), Math.max(tintDark, GLASS_REDUCED_TINT.dark)),
    );
    const contrastLight = tintLight + GLASS_CONTRAST_TINT_BOOST;
    const contrastDark = tintDark + GLASS_CONTRAST_TINT_BOOST;
    expect(colors.get(`${prefix}-tint-reduced-contrast`)).toMatchObject(
      tint(
        Math.max(contrastLight, tintLight, GLASS_REDUCED_TINT.light),
        Math.max(contrastDark, tintDark, GLASS_REDUCED_TINT.dark),
      ),
    );
  }
});

test('both modes together are never more see-through than either mode alone, at every level and scheme', () => {
  const alphaOf = (value: string): number => Number(/\/ ([\d.]+)\)$/.exec(value)?.[1]);
  for (const level of GLASS_LEVELS) {
    const read = (suffix: string) => colors.get(`--glass-material-${level}-tint${suffix}`)!;
    for (const scheme of ['light', 'dark'] as const) {
      const both = alphaOf(read('-reduced-contrast')[scheme]);
      expect(both).toBeGreaterThanOrEqual(alphaOf(read('-contrast')[scheme]));
      expect(both).toBeGreaterThanOrEqual(alphaOf(read('-reduced')[scheme]));
    }
  }
});

test('the mode tokens and the generated CSS', () => {
  expect(values.get('--glass-material-reduced-blur')).toBe('30px');
  expect(values.get('--glass-material-contrast-border-width')).toBe('2px');
  expect(colors.get('--glass-material-reduced-tint')).toMatchObject({
    light: 'rgb(255 255 255 / 0.86)',
    dark: 'rgb(24 24 28 / 0.88)',
  });
  expect(colors.get('--glass-material-contrast-border')).toMatchObject({ light: 'rgb(0 0 0)', dark: 'rgb(255 255 255)' });
  const css = generateMaterialCss(':host');
  for (const level of GLASS_LEVELS) expect(css).toContain(`--glass-material-${level}-blur: `);
  expect(css).toContain('--glass-material-clear-dim: rgb(0 0 0 / 0.35);');
});
