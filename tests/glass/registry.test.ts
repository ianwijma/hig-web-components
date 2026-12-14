// Unit tests of the renderer registry (no browser). Each test unregisters what it registers.
import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import {
  RENDERER_LADDER,
  chooseRenderer,
  getRenderer,
  isAvailable,
  markBroken,
  onRendererChange,
  registerRenderer,
  setAutoPicker,
} from '../../packages/core/src/glass/registry';
import { cssRenderer } from '../../packages/core/src/glass/renderer-css';
import { svgRenderer } from '../../packages/core/src/glass/renderer-svg';
import type { GlassRenderer, GlassRendererName } from '../../packages/core/src/glass/renderer';

const host = {} as Element;
let cleanups: (() => void)[];
let errors: ReturnType<typeof spyOn>;

function fake(name: GlassRendererName, probe?: () => boolean): GlassRenderer {
  return { name, probe, attach() {}, update() {}, detach() {} };
}

function register(renderer: GlassRenderer): () => void {
  const off = registerRenderer(renderer);
  cleanups.push(off);
  return off;
}

beforeEach(() => {
  cleanups = [];
  errors = spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  for (const off of cleanups) off();
  setAutoPicker(null);
  errors.mockRestore();
});

test('the ladder is webgl, svg, css and frozen', () => {
  expect([...RENDERER_LADDER]).toEqual(['webgl', 'svg', 'css']);
  expect(Object.isFrozen(RENDERER_LADDER)).toBe(true);
});

test('css is always returned, also with nothing registered', () => {
  expect(chooseRenderer('css', host)).toBe(cssRenderer);
  // Outside a browser the built-in svg renderer's probe says no, so webgl steps down past it to css.
  expect(chooseRenderer('webgl', host)).toBe(cssRenderer);
  expect(getRenderer('css')).toBe(cssRenderer);
  expect(getRenderer('webgl')).toBeUndefined();
});

test('svg is built in: found without registration, available by its probe, replaced by a registered one', () => {
  expect(getRenderer('svg')).toBe(svgRenderer);
  expect(svgRenderer.name).toBe('svg');
  // No browser here: the engine is not Blink.
  expect(isAvailable(svgRenderer)).toBe(false);
  expect(chooseRenderer('svg', host)).toBe(cssRenderer);
  const own = fake('svg');
  register(own);
  expect(getRenderer('svg')).toBe(own);
  expect(chooseRenderer('svg', host)).toBe(own);
});

test('markBroken works on the built-in svg renderer', () => {
  let notified = 0;
  cleanups.push(onRendererChange(() => notified++));
  expect(errors).not.toHaveBeenCalled();
  markBroken(svgRenderer, new Error('boom'));
  // Without markBroken neither the log nor the notification happens.
  expect(errors).toHaveBeenCalledTimes(1);
  expect(notified).toBe(1);
  expect(isAvailable(svgRenderer)).toBe(false);
});

test('markBroken takes an available renderer out of the ladder', () => {
  // The built-in svg renderer is not available without Blink, so a registered one shows the step down.
  const svg = fake('svg', () => true);
  register(svg);
  expect(isAvailable(svg)).toBe(true);
  expect(chooseRenderer('svg', host)).toBe(svg);
  markBroken(svg, new Error('boom'));
  expect(isAvailable(svg)).toBe(false);
  expect(chooseRenderer('svg', host)).toBe(cssRenderer);
});

test('the ladder walks webgl, svg, css', () => {
  const svg = fake('svg');
  const webgl = fake('webgl');
  register(svg);
  expect(chooseRenderer('webgl', host)).toBe(svg);
  register(webgl);
  expect(chooseRenderer('webgl', host)).toBe(webgl);
  expect(chooseRenderer('svg', host)).toBe(svg);
  expect(chooseRenderer('css', host)).toBe(cssRenderer);
});

test('a registered css renderer replaces the built-in one', () => {
  const css = fake('css');
  register(css);
  expect(chooseRenderer('css', host)).toBe(css);
});

test('unregister removes it; the unregister function of a replaced renderer does nothing', () => {
  const first = fake('svg');
  const second = fake('svg');
  const offFirst = register(first);
  const offSecond = register(second);
  expect(getRenderer('svg')).toBe(second);
  offFirst();
  expect(getRenderer('svg')).toBe(second);
  offSecond();
  expect(getRenderer('svg')).toBe(svgRenderer);
});

test('a renderer whose probe says false is skipped; the probe runs once', () => {
  let calls = 0;
  const svg = fake('svg', () => {
    calls++;
    return false;
  });
  register(svg);
  expect(isAvailable(svg)).toBe(false);
  expect(chooseRenderer('svg', host)).toBe(cssRenderer);
  expect(chooseRenderer('webgl', host)).toBe(cssRenderer);
  expect(calls).toBe(1);
});

test('markBroken skips the renderer, logs and notifies', () => {
  const svg = fake('svg');
  register(svg);
  let notified = 0;
  cleanups.push(onRendererChange(() => notified++));
  markBroken(svg, new Error('boom'));
  expect(notified).toBe(1);
  expect(errors).toHaveBeenCalled();
  expect(String(errors.mock.calls[0]![0])).toContain('[glass]');
  expect(isAvailable(svg)).toBe(false);
  expect(chooseRenderer('svg', host)).toBe(cssRenderer);
});

test('the built-in css renderer is never unavailable', () => {
  markBroken(cssRenderer, new Error('boom'));
  expect(isAvailable(cssRenderer)).toBe(true);
  expect(chooseRenderer('css', host)).toBe(cssRenderer);
});

test('auto is css without a picker, and follows the picker when one is set', () => {
  const svg = fake('svg');
  register(svg);
  expect(chooseRenderer('auto', host)).toBe(cssRenderer);
  let notified = 0;
  cleanups.push(onRendererChange(() => notified++));
  setAutoPicker(() => 'svg');
  expect(notified).toBe(1);
  expect(chooseRenderer('auto', host)).toBe(svg);
  setAutoPicker(() => 'webgl');
  expect(chooseRenderer('auto', host)).toBe(svg);
  setAutoPicker(null);
  expect(chooseRenderer('auto', host)).toBe(cssRenderer);
});

test('listeners are notified on register and unregister, and can unsubscribe', () => {
  let notified = 0;
  const unsubscribe = onRendererChange(() => notified++);
  const off = registerRenderer(fake('svg'));
  expect(notified).toBe(1);
  off();
  expect(notified).toBe(2);
  unsubscribe();
  register(fake('svg'));
  expect(notified).toBe(2);
});
