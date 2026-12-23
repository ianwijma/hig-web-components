// Unit tests for the metric token generator. No browser needed.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  concentricRadius,
  CONTROL_ALIASES,
  DERIVED_RADII,
  FONT_FAMILIES,
  HIT_TARGETS,
  RADII,
  SHEET_VALUES,
  SIZES,
  SPACING,
  TARGET_GAPS,
  TEXT_STYLES,
  WIDTHS,
} from '../../packages/core/src/tokens/metrics';
import {
  generateMetricCss,
  generateMetricModule,
  generateTokenStylesheet,
} from '../../packages/core/src/tokens/generate';

const host = generateMetricCss('host');
const root = generateMetricCss('root');

/** The text of the block that starts with `header` (up to its closing brace on its own line). */
function block(css: string, header: string): string {
  const start = css.indexOf(`${header} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('\n}', start));
}

test('there are 11 text styles and each has both platforms', () => {
  expect(TEXT_STYLES.map((s) => s.name)).toEqual([
    'large-title',
    'title-1',
    'title-2',
    'title-3',
    'headline',
    'body',
    'callout',
    'subheadline',
    'footnote',
    'caption-1',
    'caption-2',
  ]);
  for (const style of TEXT_STYLES) {
    for (const platform of [style.ios, style.macos]) {
      expect(platform.size).toBeGreaterThan(0);
      expect(platform.lineHeight).toBeGreaterThanOrEqual(platform.size);
      expect(platform.weight).toBeGreaterThan(0);
      expect(typeof platform.tracking).toBe('number');
    }
  }
});

test('known text values: iOS body 17/22 and macOS body 13/16', () => {
  const body = TEXT_STYLES.find((s) => s.name === 'body')!;
  expect(body.ios).toMatchObject({ size: 17, lineHeight: 22, weight: 400, emphasizedWeight: 590, tracking: -0.43 });
  expect(body.macos).toMatchObject({ size: 13, lineHeight: 16, weight: 400, emphasizedWeight: 600, tracking: 0 });
  expect(TEXT_STYLES.find((s) => s.name === 'headline')!.ios.emphasizedWeight).toBeUndefined();
});

test('the generated module equals the committed file', () => {
  const committed = readFileSync(new URL('../../packages/core/src/tokens/metrics.generated.ts', import.meta.url), 'utf8');
  expect(generateMetricModule()).toBe(committed);
  expect(committed).toContain('src/tokens/metrics.ts');
  expect(committed).toContain('export const metricTokenStyles = css`');
});

test('the host sheet declares every token name', () => {
  const names: string[] = [];
  for (const style of TEXT_STYLES) {
    for (const part of ['size', 'line-height', 'weight', 'tracking']) names.push(`--glass-font-${style.name}-${part}`);
    if (style.ios.emphasizedWeight !== undefined) names.push(`--glass-font-${style.name}-weight-emphasized`);
  }
  for (const f of FONT_FAMILIES) names.push(`--glass-font-${f.name}`);
  for (const t of SPACING) names.push(`--glass-space-${t.name}`);
  for (const t of TARGET_GAPS) names.push(`--glass-space-${t.name}`);
  for (const t of RADII) names.push(`--glass-radius-${t.name}`);
  for (const t of DERIVED_RADII) names.push(`--glass-radius-${t.name}`);
  for (const t of SIZES) names.push(`--glass-size-${t.name}`);
  for (const t of HIT_TARGETS) names.push(`--glass-size-${t.name}`);
  for (const t of WIDTHS) names.push(`--glass-width-${t.name}`);
  for (const t of SHEET_VALUES) names.push(t.name);
  for (const base of CONTROL_ALIASES) names.push(`--glass-${base}`);
  expect(names.length).toBeGreaterThan(90);
  for (const name of names) {
    expect(host).toContain(`  ${name}: `);
    expect(root).toContain(`  ${name}: `);
  }
});

test('G6: button, switch and spinner tokens are in the iOS and macOS blocks, with control-size aliases', () => {
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  expect(ios).toContain('--glass-size-switch-track-width-large: 80px;');
  expect(ios).toContain('--glass-size-switch-knob-pressed-width-medium: 58px;');
  expect(ios).toContain('--glass-size-spinner-large: 35px;');
  expect(ios).toContain('--glass-space-button-gap-small: 3px;');
  expect(ios).toContain('--glass-font-button-label-size-large: var(--glass-font-body-size);');
  expect(macos).toContain('--glass-size-switch-track-width-medium: 54px;');
  expect(macos).toContain('--glass-size-switch-knob-pressed-height-medium: 31px;');
  expect(macos).toContain('--glass-size-spinner-medium: 24px;');
  expect(macos).toContain('--glass-font-button-label-weight-medium: 510;');
  // Shared values.
  expect(ios).toContain('--glass-opacity-disabled: 0.5;');
  expect(ios).toContain('--glass-opacity-pressed: 0.5;');
  expect(ios).toContain('--glass-size-spinner-tick-width-ratio: 0.13335;');
  expect(ios).toContain('--glass-size-spinner-tick-length-ratio: 0.33335;');
  expect(macos).not.toContain('--glass-opacity-disabled');
  expect(block(host, ':host(:state(control-size-small))')).toContain(
    '--glass-size-switch-knob-width: var(--glass-size-switch-knob-width-small);',
  );
  expect(block(host, ':host(:state(control-size-large))')).toContain(
    '--glass-font-button-label-size: var(--glass-font-button-label-size-large);',
  );
  expect(block(root, ':where(:root)')).toContain('--glass-opacity-disabled: 0.5;');
  expect(block(root, IOS_HEADER)).toContain('--glass-size-spinner-large: 35px;');
  expect(root).toContain('--glass-size-spinner: var(--glass-size-spinner-small);');
});

test('S03: avatar sizes (iOS 30/42/60, macOS 20/28/40) and the keycap radius (iOS 6, macOS 4) per platform', () => {
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  expect(ios).toContain('--glass-size-avatar-small: 30px;');
  expect(ios).toContain('--glass-size-avatar-medium: 42px;');
  expect(ios).toContain('--glass-size-avatar-large: 60px;');
  expect(ios).toContain('--glass-radius-keycap: 6px;');
  expect(macos).toContain('--glass-size-avatar-small: 20px;');
  expect(macos).toContain('--glass-size-avatar-medium: 28px;');
  expect(macos).toContain('--glass-size-avatar-large: 40px;');
  expect(macos).toContain('--glass-radius-keycap: 4px;');
  expect(block(root, IOS_HEADER)).toContain('--glass-size-avatar-large: 60px;');
});

test('text lengths use the text unit and scale', () => {
  expect(host).toContain(
    '--glass-font-body-size: calc(17 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1));',
  );
  expect(host).toContain('--glass-font-body-tracking: calc(-0.43 * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1));');
  expect(host).toContain('--glass-font-sans: var(--glass-font, system-ui,');
  // The settings themselves belong to G3: this sheet never sets them.
  expect(host).not.toContain('--glass-text-unit:');
  expect(host).not.toContain('--glass-text-scale:');
  expect(host).not.toMatch(/^\s*--glass-font:/m);
});

test('host sheet: iOS by default, macOS and control sizes by custom state, density by pointer', () => {
  expect(block(host, ':host')).toContain('--glass-size-control-height-medium: 34px;');
  expect(block(host, ':host(:state(platform-macos))')).toContain('--glass-size-control-height-medium: 24px;');
  // G4b-c: macOS small and large are AppKit heights.
  expect(block(host, ':host(:state(platform-macos))')).toContain('--glass-size-control-height-small: 20px;');
  expect(block(host, ':host(:state(platform-macos))')).toContain('--glass-size-control-height-large: 32px;');
  // G4b-b: iOS focus ring radius is the macOS kit value.
  expect(block(host, ':host')).toContain('--glass-radius-focus-ring: 6px;');
  expect(block(host, ':host(:state(control-size-small))')).toContain(
    '--glass-size-control-height: var(--glass-size-control-height-small);',
  );
  expect(block(host, ':host(:state(control-size-large))')).toContain(
    '--glass-space-control-inline: var(--glass-space-control-inline-large);',
  );
  expect(block(host, ':host')).toContain('--glass-size-hit-target: 28px;');
  expect(host).toContain('@media (pointer: coarse) {\n  :host {\n    --glass-size-hit-target: 44px;');
});

test('G24a-e: the radius size names small, medium and large per platform', () => {
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  for (const [name, iosPx, macosPx] of [['small', 12, 6], ['medium', 26, 12], ['large', 38, 20]] as const) {
    expect(ios).toContain(`--glass-radius-${name}: ${iosPx}px;`);
    expect(macos).toContain(`--glass-radius-${name}: ${macosPx}px;`);
  }
});

test('the macOS block differs from the iOS block for platform tokens', () => {
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  for (const t of [...SPACING, ...RADII, ...SIZES]) {
    const group = SPACING.includes(t) ? 'space' : RADII.includes(t) ? 'radius' : 'size';
    // A size that follows the text settings (the badge) is a calc of the text unit, the rest is px.
    const scaled = (n: number) => `calc(${n} * var(--glass-text-unit, 0.0625rem) * var(--glass-text-scale, 1))`;
    const value = (n: number) => ('scales' in t && t.scales ? scaled(n) : `${n}px`);
    expect(ios).toContain(`--glass-${group}-${t.name}: ${value(t.ios)};`);
    expect(macos).toContain(`--glass-${group}-${t.name}: ${value(t.macos)};`);
  }
  expect(ios).toContain('--glass-font-body-size: calc(17 ');
  expect(macos).toContain('--glass-font-body-size: calc(13 ');
  // Fonts and target gaps do not depend on the platform.
  expect(macos).not.toContain('--glass-font-sans');
  expect(macos).not.toContain('target-gap');
  // Hit targets follow the pointer, not the platform.
  expect(macos).not.toContain('hit-target');
});

test('width tokens: every one is in the iOS and macOS blocks and the root sheet (G4b-d, G4b-e)', () => {
  expect(WIDTHS.map((t) => t.name)).toEqual([
    'separator',
    'field-ring',
    'stroke',
    'stroke-tooltip',
    'focus-ring',
    'focus-ring-inner',
    'outline-disclosure-stroke',
  ]);
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  for (const t of WIDTHS) {
    expect(ios).toContain(`--glass-width-${t.name}: ${t.ios}px;`);
    expect(macos).toContain(`--glass-width-${t.name}: ${t.macos}px;`);
    expect(block(root, IOS_HEADER)).toContain(`--glass-width-${t.name}: ${t.ios}px;`);
    expect(block(root, MACOS_HEADER)).toContain(`--glass-width-${t.name}: ${t.macos}px;`);
    expect(block(root, ':where(:root)')).toContain(`--glass-width-${t.name}: ${t.macos}px;`);
  }
  // G4b-e: macOS focus ring is 3.5 plus a 1 inner line, not 3.
  expect(macos).toContain('--glass-width-focus-ring: 3.5px;');
  expect(macos).toContain('--glass-width-focus-ring-inner: 1px;');
  // iOS is not in the kit: the macOS values are reused (G4b-d).
  expect(ios).toContain('--glass-width-focus-ring: 3.5px;');
  expect(ios).toContain('--glass-width-focus-ring-inner: 1px;');
  expect(ios).toContain('--glass-width-field-ring: 1px;');
  expect(ios).toContain('--glass-width-stroke-tooltip: 0.6px;');
  expect(macos).toContain('--glass-width-stroke: 0.5px;');
});

test('concentricRadius subtracts the padding and never goes below zero', () => {
  expect(concentricRadius('var(--a)', 'var(--b)')).toBe('max(0px, calc(var(--a) - var(--b)))');
  expect(concentricRadius('38px', '16px')).toBe('max(0px, calc(38px - 16px))');
  expect(host).toContain(
    '--glass-radius-sheet-inner: max(0px, calc(var(--glass-radius-sheet) - var(--glass-space-content)));',
  );
  expect(host).toContain(
    '--glass-radius-menu-inner: max(0px, calc(var(--glass-radius-menu) - var(--glass-space-menu-block)));',
  );
  expect(host).toContain(
    '--glass-radius-alert-inner: max(0px, calc(var(--glass-radius-alert) - var(--glass-space-alert)));',
  );
  // The alert has its own padding (iOS 14, macOS 16): 34 - 14 = 20 and 10 - 16 -> 0.
  expect(SPACING.find((t) => t.name === 'alert')).toMatchObject({ ios: 14, macos: 16 });
});

const EXCLUDE_HOSTS = ':not(:state(platform-ios), :state(platform-macos))';
const IOS_HEADER = `:where([platform="ios"]${EXCLUDE_HOSTS})`;
const MACOS_HEADER = `:where([platform="macos"]${EXCLUDE_HOSTS})`;

test('root sheet: macOS default, iOS on touch and by attribute, only :where() selectors', () => {
  expect(block(root, ':where(:root)')).toContain('--glass-size-control-height-medium: 24px;');
  expect(root).toContain('@media (pointer: coarse) {\n  :where(:root) {');
  expect(block(root, IOS_HEADER)).toContain('--glass-size-control-height-medium: 34px;');
  expect(block(root, MACOS_HEADER)).toContain('--glass-size-control-height-medium: 24px;');
  const selectors = root.split('\n').filter((line) => /^\s*[^\s@].*\{$/.test(line));
  expect(selectors.length).toBeGreaterThanOrEqual(6);
  for (const selector of selectors) expect(selector.trim().startsWith(':where(')).toBe(true);
  expect(root).not.toContain(':host');
  // Derived radii are declared again in every block that changes their inputs.
  for (const header of [':where(:root)', IOS_HEADER, MACOS_HEADER]) {
    expect(block(root, header)).toContain('--glass-radius-sheet-inner: ');
  }
});

test('root sheet: glass hosts are excluded from every attribute-driven block', () => {
  for (const line of root.split('\n')) {
    if (/\[(platform|control-size)/.test(line) && line.includes('{')) expect(line).toContain(EXCLUDE_HOSTS);
  }
});

test('root sheet: control size aliases are scoped, so the nearest [control-size] wins', () => {
  for (const step of ['small', 'medium', 'large']) {
    const header = `@scope (:where([control-size="${step}"]${EXCLUDE_HOSTS})) {`;
    const start = root.indexOf(header);
    expect(start).toBeGreaterThanOrEqual(0);
    const scoped = root.slice(start, root.indexOf('\n}', start));
    expect(scoped).toContain(`:where(:scope, [platform]${EXCLUDE_HOSTS}) {`);
    expect(scoped).toContain(`--glass-size-control-height: var(--glass-size-control-height-${step});`);
  }
});

test('S11: sheet metric tokens are declared with the recommended values, in both platform blocks', () => {
  const ios = block(host, ':host');
  const macos = block(host, ':host(:state(platform-macos))');
  for (const platform of [ios, macos]) {
    expect(platform).toContain('--glass-size-sheet-grabber-width: 60px;');
    expect(platform).toContain('--glass-size-sheet-grabber-height: 4px;');
    expect(platform).toContain('--glass-space-sheet-grabber-top: 6px;');
    expect(platform).toContain('--glass-space-sheet-inset: 6px;');
    expect(platform).toContain('--glass-size-sheet-max-inline-size: 640px;');
  }
  // The shared ones are in the :host block once (the macOS block inherits them).
  expect(ios).toContain('--glass-size-sheet-detent-medium: 0.5252;');
  expect(ios).toContain('--glass-space-sheet-large-top: max(var(--glass-space-safe-area-top, 0px), 10px);');
  expect(ios).toContain('--glass-radius-sheet-grabber: var(--glass-radius-capsule);');
  for (const token of SHEET_VALUES) {
    expect(host).toContain(`  ${token.name}: ${token.value};`);
    expect(root).toContain(`  ${token.name}: ${token.value};`);
  }
  // The radius is the iOS 38 and macOS 16 that already exist.
  expect(RADII.find((t) => t.name === 'sheet')).toMatchObject({ ios: 38, macos: 16 });
});

test('the combined stylesheet has colours, then metrics', () => {
  const sheet = generateTokenStylesheet();
  expect(sheet.indexOf('--glass-color-red')).toBeGreaterThan(0);
  expect(sheet.indexOf('--glass-color-red')).toBeLessThan(sheet.indexOf('--glass-font-body-size'));
  expect(sheet).toContain(root);
  expect(sheet).toContain('metrics.ts');
});
