// Runs the auto-pick helper in a real Chromium (G11): the bench on the page's own `auto` surfaces, the cache, the
// watchdog and the switch off. Fake renderers stand in for WebGL and SVG, so the numbers come from busy waits.
// The page is served from a fake origin, because `localStorage` does not exist on about:blank.
// Frames are real time here (the bench needs about 35 frames per method), so the waits are long.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassSurface } from '../../packages/core/src/index';
import type {} from './auto-pick-fixture';

setDefaultTimeout(90_000);

const ORIGIN = 'http://glass.test/';
const SIZE = 'width:200px;height:60px';

let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      // The helper is a dynamic import of core; an IIFE bundle inlines it, so no chunk has to be served.
      lib: { entry: fileURLToPath(new URL('./auto-pick-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
});

describe('chromium', () => {
  let browser: Browser;
  let page: Page;
  let errors: string[];

  beforeAll(async () => {
    browser = await chromium.launch();
  });

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(async () => {
    page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route(`${ORIGIN}**`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
    await page.addInitScript({ content: code });
    await page.goto(ORIGIN);
  });

  afterEach(async () => {
    await page.close();
  });

  /** Defines the elements, registers fast fake `webgl` and `svg` renderers, declares a page backdrop and mounts the markup. */
  async function mount(markup: string): Promise<void> {
    await page.evaluate(async (html) => {
      const t = window.glassAutoPick;
      t.define();
      t.registerBusyRenderer('webgl');
      t.registerBusyRenderer('svg');
      t.setGlassBackdrop({ type: 'linear', stops: [[0, '#112233'], [1, '#aabbcc']] });
      document.body.innerHTML = html;
      await Promise.all([...document.querySelectorAll<GlassSurface>('glass-surface')].map((surface) => surface.updateComplete));
    }, markup);
  }

  const autoPickOn = (): Promise<void> => page.evaluate(() => window.glassAutoPick.configure({ autoPick: true }));
  const waitForResult = (): Promise<unknown> =>
    page.waitForFunction(() => window.glassAutoPick.getAutoPickResult() !== null, null, { timeout: 60_000, polling: 100 });
  const result = () => page.evaluate(() => window.glassAutoPick.getAutoPickResult());
  const cache = () => page.evaluate(() => localStorage.getItem('glass-auto-pick'));
  const active = (id: string) => page.evaluate((target) => (document.getElementById(target) as GlassSurface).activeRenderer, id);

  const TWO_AUTO = `<glass-surface id="a" renderer="auto" style="${SIZE}">A</glass-surface><glass-surface id="b" renderer="auto" style="${SIZE}">B</glass-surface>`;

  test('picks the first method that passes and writes the cache', async () => {
    await mount(TWO_AUTO);
    expect(await active('a')).toBe('css');
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench', covered: 2, total: 2 });
    expect(await active('a')).toBe('webgl');
    expect(await active('b')).toBe('webgl');
    expect(JSON.parse((await cache())!)).toMatchObject({ method: 'webgl', ua: expect.any(String), v: expect.any(String) });
    expect(errors).toEqual([]);
  });

  test('a method that is too slow is skipped', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => (window.__busy.webgl = 45));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'bench' });
    expect(await active('a')).toBe('svg');
    expect(JSON.parse((await cache())!).method).toBe('svg');
  });

  test('without a declared backdrop WebGL is not tried: the result says how many surfaces it covers', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', covered: 0, total: 2 });
    // WebGL was left out for a page reason: the svg result says nothing about the device, so it is not cached.
    expect(await cache()).toBeNull();
  });

  test('a second load uses the cache and runs no bench', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect((await result()) as { source: string }).toMatchObject({ source: 'bench' });
    await page.reload();
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    const second = (await result()) as { method: string; source: string; p90?: number };
    expect(second).toMatchObject({ method: 'webgl', source: 'cache' });
    expect(second.p90).toBeUndefined();
    expect(await active('a')).toBe('webgl');
  });

  test('a cached WebGL on a page that cannot cover it uses svg and leaves the cache alone', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    const before = await cache();
    await page.reload();
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'cache', covered: 0, total: 2 });
    expect(await cache()).toBe(before);
  });

  test('autoPick false puts auto surfaces back on css and clears the picker; on again works', async () => {
    await mount(`${TWO_AUTO}<glass-surface id="manual" renderer="svg" style="${SIZE}">M</glass-surface>`);
    await autoPickOn();
    await waitForResult();
    expect(await active('a')).toBe('webgl');
    await page.evaluate(() => window.glassAutoPick.configure({ autoPick: false }));
    expect(await result()).toBeNull();
    expect(await active('a')).toBe('css');
    expect(await active('b')).toBe('css');
    expect(await active('manual')).toBe('svg');
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'cache' });
    await page.evaluate(() => window.glassAutoPick.resetConfig());
    expect(await result()).toBeNull();
    expect(await active('a')).toBe('css');
  });

  test('a hidden page writes no cache and benches again when it is visible', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window as unknown as { __hidden?: boolean }).__hidden ? 'hidden' : 'visible' });
      (window as unknown as { __hidden?: boolean }).__hidden = true;
    });
    await autoPickOn();
    await page.evaluate(async () => {
      for (let frame = 0; frame < 30; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(await result()).toBeNull();
    expect(await cache()).toBeNull();
    expect(await active('a')).toBe('css');
    await page.evaluate(() => {
      (window as unknown as { __hidden?: boolean }).__hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitForResult();
    expect(await result()).toMatchObject({ source: 'bench' });
    expect(await cache()).not.toBeNull();
  });

  test('the watchdog steps an auto surface down when frames drop, and never touches a surface set by hand', async () => {
    await mount(`${TWO_AUTO}<glass-surface id="manual" renderer="webgl" style="${SIZE}">M</glass-surface>`);
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl' });
    // Now WebGL gets slow, and the page is active (the watchdog only samples inside an activity window).
    await page.evaluate(() => {
      window.__busy.webgl = 45;
      setInterval(() => window.dispatchEvent(new Event('pointermove')), 100);
    });
    await page.waitForFunction(() => window.glassAutoPick.getAutoPickResult()?.method === 'svg', null, { timeout: 80_000, polling: 200 });
    expect(await active('a')).toBe('svg');
    expect(await active('b')).toBe('svg');
    expect(await active('manual')).toBe('webgl');
    expect(JSON.parse((await cache())!).method).toBe('svg');
    // svg is fast: it stays there, and nothing goes back up.
    await page.evaluate(async () => {
      window.__busy.webgl = 0;
      for (let frame = 0; frame < 120; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(await active('a')).toBe('svg');
    expect(await active('manual')).toBe('webgl');
  });
});
