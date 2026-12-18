// Unit tests for the colour token generator. No browser needed.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  ACCENT_COLORS,
  AVATAR_COLORS,
  AVATAR_GRAY_COLORS,
  BACKGROUND_COLORS,
  FILL_COLORS,
  GRAY_COLORS,
  LABEL_COLORS,
  OVERLAY_COLORS,
  SELECTION_COLORS,
  FIELD_COLORS,
  SEGMENTED_COLORS,
  SOLID_COLORS,
  TEXT_COLORS,
  type ColorTuple,
} from '../../packages/core/src/tokens/colors';
import {
  generateColorCss,
  generateColorModule,
  generateColorStylesheet,
  generateMaterialCss,
  generateMaterialModule,
  generateTokenStylesheet,
} from '../../packages/core/src/tokens/generate';
import {
  GLASS_MATERIAL_LARGE_MIN,
  MATERIAL_COLOR_TOKENS,
  MATERIAL_VALUE_TOKENS,
} from '../../packages/core/src/tokens/material';

const css = generateColorCss(':host');
const [base = '', contrast = ''] = css.split('@media (prefers-contrast: more)');
const allTokens = [
  ...ACCENT_COLORS,
  ...GRAY_COLORS,
  ...LABEL_COLORS,
  ...FILL_COLORS,
  ...BACKGROUND_COLORS,
  ...OVERLAY_COLORS,
  ...SELECTION_COLORS,
  ...FIELD_COLORS,
  ...SEGMENTED_COLORS,
  ...TEXT_COLORS,
  ...SOLID_COLORS,
  ...AVATAR_COLORS,
  ...AVATAR_GRAY_COLORS,
];

function count(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

test('every token name is declared once in the base block, plus accent', () => {
  expect(ACCENT_COLORS).toHaveLength(12);
  expect(GRAY_COLORS).toHaveLength(6);
  for (const token of allTokens) expect(count(base, `  --glass-color-${token.name}: `)).toBe(1);
  expect(count(base, '  --glass-color-accent: ')).toBe(1);
  const declared = base.match(/^ {2}--glass-color-[a-z0-9-]+:/gm) ?? [];
  // The accent and its text shade (`accent-text`) follow `--glass-accent`, so they have no colour of their own here.
  expect(count(base, '  --glass-color-accent-text: ')).toBe(1);
  expect(count(base, '  --glass-color-accent-solid: ')).toBe(1);
  expect(declared).toHaveLength(allTokens.length + 3);
});

test('12 accents x 4 variants', () => {
  expect(base).toContain('--glass-color-red: light-dark(rgb(255 56 60), rgb(255 66 69));');
  expect(base).toContain('--glass-color-blue: light-dark(rgb(0 136 255), rgb(0 145 255));');
  expect(contrast).toContain('--glass-color-red: light-dark(rgb(233 21 45), rgb(255 97 101));');
  expect(contrast).toContain('--glass-color-blue: light-dark(rgb(30 110 244), rgb(92 184 255));');
  for (const accent of ACCENT_COLORS) {
    expect(accent.lightContrast).toBeDefined();
    expect(accent.darkContrast).toBeDefined();
  }
});

test('contrast block holds the 12 accents, 6 grays, the solid fills and 12 avatar fills only', () => {
  const declared = contrast.match(/--glass-color-[a-z0-9-]+:/g) ?? [];
  expect(declared).toHaveLength(18 + SOLID_COLORS.length + AVATAR_COLORS.length);
  for (const token of [...ACCENT_COLORS, ...GRAY_COLORS, ...SOLID_COLORS, ...AVATAR_COLORS]) expect(contrast).toContain(`--glass-color-${token.name}: light-dark(`);
  expect(contrast).not.toContain('--glass-color-label');
  expect(contrast).not.toContain('--glass-color-fill');
  expect(contrast).not.toContain('--glass-color-background');
  expect(contrast).not.toContain('--glass-color-accent');
});

/** WCAG contrast of white text on an opaque colour. */
function whiteContrast([r, g, b]: ColorTuple): number {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  return 1.05 / (luminance + 0.05);
}

test('solid fills: Increase Contrast never lowers the contrast of white text, in light and in dark (S05-f, S06-a)', () => {
  expect(base).toContain('--glass-color-red-solid: light-dark(rgb(255 56 60), rgb(255 66 69));');
  expect(contrast).toContain('--glass-color-red-solid: light-dark(rgb(233 21 45), rgb(255 66 69));');
  expect(base).toContain('--glass-color-blue-solid: light-dark(rgb(0 136 255), rgb(0 145 255));');
  expect(contrast).toContain('--glass-color-blue-solid: light-dark(rgb(30 110 244), rgb(0 145 255));');
  expect(base).toContain('--glass-color-accent-solid: var(--glass-accent, var(--glass-color-blue-solid));');
  expect(SOLID_COLORS.map((token) => token.name)).toEqual(['red-solid', 'blue-solid']);
  for (const token of SOLID_COLORS) {
    expect(whiteContrast(token.lightContrast!)).toBeGreaterThanOrEqual(whiteContrast(token.light));
    expect(whiteContrast(token.darkContrast!)).toBeGreaterThanOrEqual(whiteContrast(token.dark));
  }
});

test('alpha colours use the slash form', () => {
  expect(base).toContain('--glass-color-label-secondary: light-dark(rgb(60 60 67 / 0.6), rgb(235 235 245 / 0.6));');
});

test('S11: scrim and sheet colour tokens have the kit values', () => {
  expect(base).toContain('--glass-color-scrim: light-dark(rgb(0 0 0 / 0.2), rgb(0 0 0 / 0.2));');
  expect(base).toContain('--glass-color-sheet-grabber: light-dark(rgb(204 204 204), rgb(51 51 51));');
  // Not in the Increase Contrast block.
  expect(contrast).not.toContain('--glass-color-scrim');
  const values = new Map(MATERIAL_VALUE_TOKENS.map((token) => [token.name, token.value]));
  expect(values.get('--glass-shadow-sheet')).toBe('0 15px 75px rgb(0 0 0 / 0.18)');
  // The overlay of the sheet at its largest detent is the existing system background colour; pressed is the secondary label.
  expect(values.get('--glass-color-sheet-opaque')).toBe('var(--glass-color-background)');
  expect(base).toContain('--glass-color-background: ');
  expect(values.get('--glass-color-sheet-grabber-pressed')).toBe('var(--glass-color-label-secondary)');
  expect(base).toContain('--glass-color-label-secondary: ');
  expect(generateMaterialCss(':host')).toContain('--glass-shadow-sheet: 0 15px 75px rgb(0 0 0 / 0.18);');
});

test('accent falls back to blue and color-scheme to light dark', () => {
  expect(base).toContain('--glass-color-accent: var(--glass-accent, var(--glass-color-blue));');
  expect(base).toContain('color-scheme: var(--glass-color-scheme, light dark);');
  expect(base).toContain('accent-color: var(--glass-color-accent);');
});

test('the selector is used in both blocks', () => {
  expect(generateColorCss(':root').startsWith(':root {')).toBe(true);
  expect(contrast).toContain('  :host {');
});

test('the plain stylesheet uses :where(:root), so an app html rule wins on specificity', () => {
  const sheet = generateColorStylesheet();
  expect(sheet).toContain(':where(:root) {');
  expect(sheet).toContain('  :where(:root) {');
  expect(sheet).not.toMatch(/^\s*:root\b/m);
});

test('material tokens are in the combined stylesheet and in the committed module', () => {
  const sheet = generateTokenStylesheet();
  for (const token of MATERIAL_VALUE_TOKENS) expect(sheet).toContain(`${token.name}: ${token.value};`);
  for (const token of MATERIAL_COLOR_TOKENS) {
    expect(sheet).toContain(`${token.name}: light-dark(${token.light}, ${token.dark});`);
  }
  expect(sheet).toContain('--glass-material-brightness-light: 1.04;');
  expect(sheet).toContain('--glass-material-tint-large: light-dark(');
  expect(GLASS_MATERIAL_LARGE_MIN).toBe(120);
  const committed = readFileSync(new URL('../../packages/core/src/tokens/material.generated.ts', import.meta.url), 'utf8');
  expect(committed).toBe(generateMaterialModule());
  expect(committed).toContain(generateMaterialCss(':host'));
});

test('the committed generated file equals fresh output', () => {
  const committed = readFileSync(new URL('../../packages/core/src/tokens/colors.generated.ts', import.meta.url), 'utf8');
  expect(committed).toBe(generateColorModule());
});
