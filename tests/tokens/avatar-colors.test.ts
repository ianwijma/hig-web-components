// Unit test of the avatar colour tokens (S03-c). No browser: it reads the generated CSS.
import { expect, test } from 'bun:test';
import { ACCENT_COLORS } from '../../packages/core/src/tokens/colors';
import { generateColorCss } from '../../packages/core/src/tokens/generate';

type Rgb = readonly [number, number, number];
type Mode = 'light' | 'dark' | 'lightContrast' | 'darkContrast';

const NAMES = ['red', 'orange', 'yellow', 'green', 'mint', 'teal', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'brown'] as const;
const MODES: readonly Mode[] = ['light', 'dark', 'lightContrast', 'darkContrast'];

const css = generateColorCss(':host');
const [baseCss, contrastCss] = css.split('@media (prefers-contrast: more) {') as [string, string];

/** The `[light, dark]` colours of a token in a block of generated CSS. */
function declared(block: string, name: string): [Rgb, Rgb] {
  const match = new RegExp(`--glass-color-${name}: light-dark\\(rgb\\((\\d+) (\\d+) (\\d+)\\), rgb\\((\\d+) (\\d+) (\\d+)\\)\\);`).exec(block);
  if (!match) throw new Error(`--glass-color-${name} is not declared`);
  const n = match.slice(1).map(Number);
  return [[n[0]!, n[1]!, n[2]!], [n[3]!, n[4]!, n[5]!]];
}

/** The four colours of a token: light, dark, and the two Increase Contrast ones. */
function fourModes(name: string): Record<Mode, Rgb> {
  const [light, dark] = declared(baseCss, name);
  const [lightContrast, darkContrast] = declared(contrastCss, name);
  return { light, dark, lightContrast, darkContrast };
}

function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast of white text on a fill. */
function whiteOn(fill: Rgb): number {
  return 1.05 / (luminance(fill) + 0.05);
}

test('white text reaches 4.5:1 on every avatar colour in light, dark and both Increase Contrast modes', () => {
  for (const name of NAMES) {
    const modes = fourModes(`${name}-avatar`);
    for (const mode of MODES) expect(whiteOn(modes[mode]), `${name}-avatar ${mode}`).toBeGreaterThanOrEqual(4.5);
  }
});

test('an avatar colour is the accent colour where that already passes, else a darker one of the same hue', () => {
  for (const name of NAMES) {
    const accent = ACCENT_COLORS.find((color) => color.name === name)!;
    const base: Record<Mode, Rgb> = {
      light: accent.light as Rgb,
      dark: accent.dark as Rgb,
      lightContrast: accent.lightContrast as Rgb,
      darkContrast: accent.darkContrast as Rgb,
    };
    const modes = fourModes(`${name}-avatar`);
    for (const mode of MODES) {
      const label = `${name} ${mode}`;
      if (whiteOn(base[mode]) >= 4.5) {
        expect(modes[mode], label).toEqual(base[mode]);
      } else {
        expect(luminance(modes[mode]), label).toBeLessThan(luminance(base[mode]));
        modes[mode].forEach((channel, i) => expect(channel, label).toBeLessThanOrEqual(base[mode][i]!));
        // Not darker than needed: a step lighter would fail again, so the fill keeps as much of the colour as it can.
        expect(whiteOn(modes[mode]), label).toBeLessThan(5);
      }
    }
  }
});

test('grey gradient: light is Apple lighter grey (S03-r, the documented exception), dark and Increase Contrast reach 4.5:1', () => {
  expect(declared(baseCss, 'avatar-gray-top')[0]).toEqual([168, 172, 182]);
  expect(declared(baseCss, 'avatar-gray-bottom')[0]).toEqual([134, 138, 150]);
  // The exception is exactly this one: it stays below 4.5:1, so it is not hiding a fill that could pass.
  expect(whiteOn([168, 172, 182])).toBeLessThan(4.5);
  for (const stop of ['avatar-gray-top', 'avatar-gray-bottom']) {
    expect(whiteOn(declared(baseCss, stop)[1]), `${stop} dark`).toBeGreaterThanOrEqual(4.5);
  }
  // The pair the avatar uses under Increase Contrast (the media query and the setting): light and dark both pass.
  for (const stop of ['avatar-gray-contrast-top', 'avatar-gray-contrast-bottom']) {
    const [light, dark] = declared(baseCss, stop);
    expect(whiteOn(light), `${stop} light`).toBeGreaterThanOrEqual(4.5);
    expect(whiteOn(dark), `${stop} dark`).toBeGreaterThanOrEqual(4.5);
  }
  expect(declared(baseCss, 'avatar-gray-contrast-top')[1]).toEqual(declared(baseCss, 'avatar-gray-top')[1]);
  // The gradient goes from lighter (top) to darker (bottom) in both modes.
  const [lightTop, darkTop] = declared(baseCss, 'avatar-gray-top');
  const [lightBottom, darkBottom] = declared(baseCss, 'avatar-gray-bottom');
  expect(luminance(lightTop)).toBeGreaterThan(luminance(lightBottom));
  expect(luminance(darkTop)).toBeGreaterThan(luminance(darkBottom));
});
