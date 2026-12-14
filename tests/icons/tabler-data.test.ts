// Unit tests for the Tabler data generator, the RTL list and the icon tokens. No browser needed.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { assertSupportedNode, generateTablerModule } from '../../scripts/build-icons';
import { generateMetricCss } from '../../packages/core/src/tokens/generate';
import { ICON_SCALES, iconStrokeWidth, TEXT_STYLES } from '../../packages/core/src/tokens/metrics';
import { getTablerRtl, TABLER_RTL_NAMES } from '../../packages/core/src/icons/tabler-rtl';
import * as tabler from '../../packages/core/src/icons/tabler.generated';
import type { TablerIconData } from '../../packages/core/src/icons/types';

const require = createRequire(import.meta.url);
const outline = require('@tabler/icons/tabler-nodes-outline.json') as Record<string, unknown[]>;
const filled = require('@tabler/icons/tabler-nodes-filled.json') as Record<string, unknown[]>;
const icons = tabler as unknown as Record<string, TablerIconData>;

test('every Tabler icon has one outline export and every filled icon one Filled export', () => {
  expect(Object.keys(icons).length).toBe(Object.keys(outline).length + Object.keys(filled).length);
});

test('names: home -> tablerHome, arrow-left -> tablerArrowLeft, filled -> tablerHomeFilled', () => {
  expect(tabler.tablerHome.name).toBe('home');
  expect(tabler.tablerHome.filled).toBe(false);
  expect(tabler.tablerArrowLeft.name).toBe('arrow-left');
  expect(tabler.tablerHomeFilled.name).toBe('home');
  expect(tabler.tablerHomeFilled.filled).toBe(true);
});

test('every export name is a valid identifier and every icon has path nodes', () => {
  for (const [id, icon] of Object.entries(icons)) {
    expect(id).toMatch(/^tabler[A-Z0-9][A-Za-z0-9]*$/);
    expect(icon.nodes.length).toBeGreaterThan(0);
    for (const [tag, attrs] of icon.nodes) {
      expect(tag).toBe('path');
      expect(typeof attrs.d).toBe('string');
    }
  }
});

test('the data matches the package JSON for one icon', () => {
  const [tag, attrs] = tabler.tablerHome.nodes[0]!;
  expect([tag, attrs]).toEqual((outline.home as [string, Record<string, string>][])[0]!);
});

test('every TABLER_RTL name exists as an outline and a filled-or-outline Tabler icon', () => {
  expect(TABLER_RTL_NAMES.length).toBeGreaterThanOrEqual(30);
  expect(TABLER_RTL_NAMES.length).toBeLessThanOrEqual(100);
  expect(new Set(TABLER_RTL_NAMES).size).toBe(TABLER_RTL_NAMES.length);
  for (const name of TABLER_RTL_NAMES) expect(outline[name], name).toBeDefined();
  expect(getTablerRtl().has('arrow-left')).toBe(true);
  expect(getTablerRtl().has('home')).toBe(false);
});

test('the RTL list has no glyph icons (digits) and no icon that names a fixed text direction', () => {
  for (const name of TABLER_RTL_NAMES) {
    expect(name, name).not.toMatch(/\d/);
    expect(name, name).not.toMatch(/(^|-)(ltr|rtl)(-|$)/);
  }
  expect(getTablerRtl().has('rewind-forward-10')).toBe(false);
  expect(getTablerRtl().has('text-direction-rtl')).toBe(false);
});

test('the RTL list has no media-control icon (player-*, playlist-*), which keep their direction', () => {
  for (const name of TABLER_RTL_NAMES) {
    expect(name, name).not.toMatch(/^player-/);
    expect(name, name).not.toMatch(/^playlist/);
  }
  for (const name of ['player-skip-back', 'player-skip-forward', 'player-track-prev', 'player-track-next']) {
    expect(getTablerRtl().has(name), name).toBe(false);
  }
});

test('the generator rejects a node tag or attribute that the renderer does not draw', () => {
  expect(() => assertSupportedNode('ok', false, ['path', { d: 'M0 0', fill: 'none', stroke: 'red', opacity: '1' }])).not.toThrow();
  expect(() => assertSupportedNode('circle-icon', false, ['circle', { cx: '1' }])).toThrow(/"circle-icon".*<circle>/);
  expect(() => assertSupportedNode('rule-icon', true, ['path', { d: 'M0 0', 'fill-rule': 'evenodd' }])).toThrow(
    /"rule-icon" \(filled\).*"fill-rule"/,
  );
});

test('the generated file starts with the Tabler copyright and MIT notice', () => {
  const text = generateTablerModule();
  expect(text.startsWith('/*!')).toBe(true);
  expect(text).toMatch(/Copyright \(c\) \d{4}(-\d{4})? Paweł Kuna/);
  expect(text).toContain('Permission is hereby granted, free of charge');
});

test('icon scales are 0.8, 1 and 1.25 and are in both stylesheets', () => {
  expect(ICON_SCALES.map((s) => [s.name, s.value])).toEqual([
    ['small', 0.8],
    ['medium', 1],
    ['large', 1.25],
  ]);
  for (const mode of ['host', 'root'] as const) {
    const css = generateMetricCss(mode);
    if (mode === 'host') {
      expect(css).toContain('--glass-icon-scale-small: 0.8;');
      expect(css).toContain('--glass-icon-scale-medium: 1;');
      expect(css).toContain('--glass-icon-scale-large: 1.25;');
    } else {
      expect(css).toContain('--glass-icon-scale-large: 1.25;');
    }
  }
});

test('icon stroke: 1.5 below weight 590, else 2', () => {
  expect(iconStrokeWidth(400)).toBe(1.5);
  expect(iconStrokeWidth(500)).toBe(1.5);
  expect(iconStrokeWidth(590)).toBe(2);
  expect(iconStrokeWidth(600)).toBe(2);
  expect(iconStrokeWidth(700)).toBe(2);
  const css = generateMetricCss('host');
  const ios = css.slice(0, css.indexOf(':host(:state(platform-macos))'));
  const macos = css.slice(css.indexOf(':host(:state(platform-macos))'));
  for (const style of TEXT_STYLES) {
    expect(ios).toContain(`--glass-font-${style.name}-icon-stroke: ${style.ios.weight < 590 ? 1.5 : 2};`);
    expect(macos).toContain(`--glass-font-${style.name}-icon-stroke: ${style.macos.weight < 590 ? 1.5 : 2};`);
  }
  expect(ios).toContain('--glass-font-headline-icon-stroke: 2;');
  expect(macos).toContain('--glass-font-body-icon-stroke: 1.5;');
});

test('the generated file is the generator output', async () => {
  const { generateTablerModule } = await import('../../scripts/build-icons');
  const file = new URL('../../packages/core/src/icons/tabler.generated.ts', import.meta.url);
  expect(readFileSync(file, 'utf8')).toBe(generateTablerModule());
});
