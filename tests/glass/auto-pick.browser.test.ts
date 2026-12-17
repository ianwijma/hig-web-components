// Runs the auto-pick helper in a real Chromium (G11): the bench on the page's own `auto` surfaces, the per-method cache,
// the stall retry, the watchdog, coverage and the switch off. Fake renderers stand in for WebGL and SVG, so the numbers
// come from busy waits. The page is served from a fake origin, because `localStorage` does not exist on about:blank.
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

interface Cached {
  v: string;
  ua: string;
  outcomes: Record<string, { o: string; t: number }>;
}

describe('chromium', () => {
  let browser: Browser;
  let page: Page;
  let errors: string[];
  let pageErrors: string[];

  beforeAll(async () => {
    // Software GL, so the tests with the real WebGL renderer have a WebGL 2 context in headless.
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  });

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(async () => {
    page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    errors = [];
    pageErrors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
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
  const autoPickOff = (): Promise<void> => page.evaluate(() => window.glassAutoPick.configure({ autoPick: false }));
  const waitForResult = (): Promise<unknown> =>
    page.waitForFunction(() => window.glassAutoPick.getAutoPickResult() !== null, null, { timeout: 60_000, polling: 100 });
  const waitForMethod = (method: string): Promise<unknown> =>
    page.waitForFunction((name) => window.glassAutoPick.getAutoPickResult()?.method === name, method, { timeout: 80_000, polling: 100 });
  const result = () => page.evaluate(() => window.glassAutoPick.getAutoPickResult());
  const cache = () => page.evaluate(() => localStorage.getItem('glass-auto-pick'));
  /** The cached outcomes by method (`pass` or `fail`); each is stored with the time it was measured. */
  const outcomes = async (): Promise<Record<string, string>> => {
    const stored = (JSON.parse((await cache())!) as Cached).outcomes;
    return Object.fromEntries(Object.entries(stored).map(([name, entry]) => [name, entry.o]));
  };
  const active = (id: string) => page.evaluate((target) => (document.getElementById(target) as GlassSurface).activeRenderer, id);
  const hostCount = () => page.evaluate(() => window.glassAutoPick.getAutoPickHostCount());
  /** Real frames pass (rAF is paused for a hidden tab, so this is only for visible pages). */
  const frames = (count: number): Promise<void> =>
    page.evaluate(async (total) => {
      for (let frame = 0; frame < total; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    }, count);
  const setHidden = (hidden: boolean): Promise<void> =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (value ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

  const ONE_AUTO = `<glass-surface id="a" renderer="auto" style="${SIZE}">A</glass-surface>`;
  const TWO_AUTO = `<glass-surface id="a" renderer="auto" style="${SIZE}">A</glass-surface><glass-surface id="b" renderer="auto" style="${SIZE}">B</glass-surface>`;

  test('picks the first method that passes and writes its outcome', async () => {
    await mount(TWO_AUTO);
    expect(await active('a')).toBe('css');
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench', covered: 2, total: 2 });
    expect(await active('a')).toBe('webgl');
    expect(await active('b')).toBe('webgl');
    expect(JSON.parse((await cache())!)).toMatchObject({ outcomes: { webgl: { o: 'pass', t: expect.any(Number) } }, ua: expect.any(String), v: expect.any(String) });
    expect(errors).toEqual([]);
  });

  test('a method that is too slow is skipped and cached as fail', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => (window.__busy.webgl = 45));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'bench' });
    expect(await active('a')).toBe('svg');
    expect(await outcomes()).toEqual({ webgl: 'fail', svg: 'pass' });
  });

  test('without a declared backdrop WebGL is not tried: svg is benched and cached, and the second load runs no bench', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'bench', covered: 0, total: 2 });
    expect(await outcomes()).toEqual({ svg: 'pass' });
    await page.reload();
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    const second = (await result()) as { method: string; source: string; p90?: number };
    expect(second).toMatchObject({ method: 'svg', source: 'cache', covered: 0, total: 2 });
    expect(second.p90).toBeUndefined();
    expect(await outcomes()).toEqual({ svg: 'pass' });
    // A later page that has a backdrop benches WebGL only, and svg's outcome stays.
    await page.reload();
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench', covered: 2, total: 2 });
    expect(await outcomes()).toEqual({ svg: 'pass', webgl: 'pass' });
  });

  test('a backdrop that is not ready, or webglBackdrop none, leaves WebGL uncovered', async () => {
    await mount(TWO_AUTO);
    // An image without a source has no size yet: WebGL cannot make a texture of it.
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(new Image()));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', covered: 0, total: 2 });
    expect(await outcomes()).toEqual({ svg: 'pass' });
    await page.reload();
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.configure({ webglBackdrop: 'none' }));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'cache', covered: 0, total: 2 });
  });

  test('the cap counts surfaces set to webgl, found from the surfaces themselves', async () => {
    await mount(`${TWO_AUTO}<glass-surface id="manual" renderer="webgl" style="${SIZE}">M</glass-surface>`);
    await page.evaluate(() => window.glassAutoPick.configure({ webglMaxSurfaces: 2 }));
    await autoPickOn();
    await waitForResult();
    // Two auto surfaces and one by hand do not fit two slots: WebGL is left out for this page.
    expect(await result()).toMatchObject({ method: 'svg', covered: 1, total: 2 });
    expect(await active('manual')).toBe('webgl');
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

  test('a cached WebGL pass on a page that cannot cover it benches svg once and leaves the WebGL outcome alone', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await outcomes()).toEqual({ webgl: 'pass' });
    await page.reload();
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'bench', covered: 0, total: 2 });
    expect(await outcomes()).toEqual({ webgl: 'pass', svg: 'pass' });
    await page.reload();
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.setGlassBackdrop(null));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'cache' });
  });

  test('autoPick false puts auto surfaces back on css and clears the picker; on again works', async () => {
    await mount(`${TWO_AUTO}<glass-surface id="manual" renderer="svg" style="${SIZE}">M</glass-surface>`);
    await autoPickOn();
    await waitForResult();
    expect(await active('a')).toBe('webgl');
    await autoPickOff();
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

  test('switching off while the chunk loads: the helper never starts', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => window.glassAutoPick.deferChunk());
    await autoPickOn();
    await autoPickOff();
    await page.evaluate(() => window.__releaseChunk());
    await page.waitForTimeout(500);
    await frames(10);
    expect(await result()).toBeNull();
    expect(await hostCount()).toBe(0);
    expect(await active('a')).toBe('css');
    expect(await cache()).toBeNull();
  });

  test('a chunk that fails to load leaves auto surfaces on css, throws nothing, and loads on the next switch on', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => {
      (window as unknown as { __unhandled: string[] }).__unhandled = [];
      window.addEventListener('unhandledrejection', (event) => (window as unknown as { __unhandled: string[] }).__unhandled.push(String(event.reason)));
      window.glassAutoPick.failChunk();
    });
    await autoPickOn();
    await page.waitForTimeout(500);
    await frames(10);
    expect(await result()).toBeNull();
    expect(await active('a')).toBe('css');
    expect(await page.evaluate(() => (window as unknown as { __unhandled: string[] }).__unhandled)).toEqual([]);
    expect(pageErrors).toEqual([]);
    // The importer works again: switching off and on loads the helper.
    await page.evaluate(() => {
      window.glassAutoPick.setAutoPickImporter(null);
      window.glassAutoPick.configure({ autoPick: false });
    });
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl' });
  });

  test('switching off during the bench stops it: css, nothing cached, no frame kept alive', async () => {
    await mount(TWO_AUTO);
    // 40 ms frames: the bench takes over a second, so there is time to switch off in the middle of it.
    await page.evaluate(() => (window.__busy.webgl = 40));
    await autoPickOn();
    await page.waitForFunction(() => (document.getElementById('a') as GlassSurface).activeRenderer === 'webgl', null, { polling: 20 });
    expect(await result()).toBeNull();
    await autoPickOff();
    expect(await result()).toBeNull();
    expect(await active('a')).toBe('css');
    expect(await hostCount()).toBe(0);
    await page.evaluate(() => {
      const w = window as unknown as { __raf: number };
      w.__raf = 0;
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => {
        w.__raf++;
        return original(callback);
      };
    });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __raf: number }).__raf)).toBe(0);
    expect(await cache()).toBeNull();
  });

  test('a hidden page writes no cache and benches again when it is visible', async () => {
    await mount(TWO_AUTO);
    await setHidden(true);
    await autoPickOn();
    await page.waitForTimeout(500);
    expect(await result()).toBeNull();
    expect(await cache()).toBeNull();
    expect(await active('a')).toBe('css');
    await setHidden(false);
    await waitForResult();
    expect(await result()).toMatchObject({ source: 'bench' });
    expect(await cache()).not.toBeNull();
  });

  test('a page that turns hidden during a candidate aborts it, and only visibilitychange resumes it, never input', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => (window.__busy.webgl = 40));
    await autoPickOn();
    await page.waitForFunction(() => (document.getElementById('a') as GlassSurface).activeRenderer === 'webgl', null, { polling: 20 });
    await setHidden(true);
    expect(await active('a')).toBe('css');
    // Input and scrolling are not a reason to bench again.
    await page.evaluate(() => {
      for (const type of ['scroll', 'wheel', 'pointermove', 'pointerdown', 'keydown', 'resize']) window.dispatchEvent(new Event(type));
      document.dispatchEvent(new Event('pointermove'));
    });
    await page.waitForTimeout(800);
    expect(await result()).toBeNull();
    expect(await active('a')).toBe('css');
    expect(await cache()).toBeNull();
    await page.evaluate(() => (window.__busy.webgl = 0));
    await setHidden(false);
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench' });
  });

  test('a stall in the warm-up is ignored: the candidate just continues', async () => {
    await mount(ONE_AUTO);
    // The second update burns 1.2 s: that frame is a warm-up frame.
    await page.evaluate(() => (window.__busyQueue.webgl = [0, 1200]));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench' });
    expect(await outcomes()).toEqual({ webgl: 'pass' });
  });

  test('one stall in a measured frame is retried once, and then the candidate passes', async () => {
    await mount(ONE_AUTO);
    await page.evaluate(() => (window.__busyQueue.webgl = [...Array(9).fill(0), 1200]));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl', source: 'bench' });
    expect(await outcomes()).toEqual({ webgl: 'pass' });
  });

  test('a second stall counts as too slow: fail is cached and the next method is benched', async () => {
    await mount(ONE_AUTO);
    await page.evaluate(() => (window.__busyQueue.webgl = [...Array(9).fill(0), 1200, ...Array(12).fill(0), 1200]));
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'bench' });
    expect(await outcomes()).toEqual({ webgl: 'fail', svg: 'pass' });
    expect(await active('a')).toBe('svg');
  });

  test('coverage loss: a surface without a backdrop connects while WebGL is watched, the page steps down and the cache is untouched', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl' });
    const before = await cache();
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<glass-surface id="c" renderer="auto" webgl-backdrop="none" style="width:200px;height:60px">C</glass-surface>');
    });
    await waitForMethod('svg');
    expect(await active('a')).toBe('svg');
    expect(await active('b')).toBe('svg');
    expect(await active('c')).toBe('svg');
    expect(await cache()).toBe(before);
    // Never back up in this visit: the surface leaves, WebGL stays off.
    await page.evaluate(() => document.getElementById('c')!.remove());
    await frames(60);
    expect(await result()).toMatchObject({ method: 'svg' });
    expect(await active('a')).toBe('svg');
    expect(await cache()).toBe(before);
  });

  test('removed surfaces are not held, whatever the pick', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await hostCount()).toBe(2);
    await page.evaluate(() => document.getElementById('a')!.remove());
    expect(await hostCount()).toBe(1);
    await page.evaluate(() => document.getElementById('b')!.remove());
    expect(await hostCount()).toBe(0);
  });

  test('removed surfaces are not held when the pick is css', async () => {
    await mount(TWO_AUTO);
    await page.evaluate(() => {
      window.__busy.webgl = 45;
      window.__busy.svg = 45;
    });
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'css' });
    expect(await hostCount()).toBe(2);
    await page.evaluate(() => document.body.replaceChildren());
    expect(await hostCount()).toBe(0);
  });

  test('a surface whose resolved renderer is not auto any more is dropped on a config change', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    await page.evaluate(() => {
      document.getElementById('a')!.setAttribute('renderer', 'css');
      window.glassAutoPick.configure({ webglMaxSurfaces: 8 });
    });
    await frames(5);
    expect(await hostCount()).toBe(1);
  });

  /** Surfaces inside a `glass-effect-group` that is not defined yet: they draw their own glass until the group is defined (a late group). */
  const groupShapes = () => page.evaluate(() => document.getElementById('grp')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length);

  test('a surface that a late group adopts after it drew its own glass is dropped from the hosts (the group draws it)', async () => {
    // Fails when the helper keeps the member: it still counts toward coverage and the cap although the group draws its glass.
    await mount(`<glass-effect-group id="grp" style="display:flex">${TWO_AUTO}</glass-effect-group>`);
    await autoPickOn();
    await waitForResult();
    expect(await hostCount()).toBe(2);
    await page.evaluate(() => {
      window.glassAutoPick.defineGroup();
      window.glassAutoPick.configure({ webglMaxSurfaces: 8 });
    });
    await frames(10);
    // The members are gone from the hosts; the group's own shape surfaces (they draw the glass) are the hosts now.
    expect(await hostCount()).toBe(await groupShapes());
    expect(await groupShapes()).toBeGreaterThan(0);
  });

  test('the cap does not count members of a group that are set to webgl: the group draws them', async () => {
    // Fails when `otherWebgl` counts a grouped member whose setting is `webgl`: two members and two auto surfaces do not fit the cap.
    await mount(
      `<glass-effect-group id="grp" style="display:flex"><glass-surface renderer="webgl" style="${SIZE}">M1</glass-surface><glass-surface renderer="webgl" style="${SIZE}">M2</glass-surface></glass-effect-group>${TWO_AUTO}`,
    );
    await page.evaluate(() => {
      window.glassAutoPick.defineGroup();
      window.glassAutoPick.configure({ webglMaxSurfaces: 3 });
    });
    await frames(5);
    await autoPickOn();
    await waitForResult();
    // Two auto surfaces and one shape surface (the merged members) fit the three slots.
    expect(await result()).toMatchObject({ method: 'webgl', total: 2 });
  });

  test('Reduce Transparency switched off mid-visit brings auto surfaces back to the picked method', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await active('a')).toBe('webgl');
    await page.evaluate(() => document.documentElement.setAttribute('transparency', 'reduced'));
    await page.waitForFunction(() => (document.getElementById('a') as GlassSurface).activeRenderer === 'css', null, { timeout: 5000, polling: 50 });
    await page.evaluate(() => document.documentElement.removeAttribute('transparency'));
    await page.waitForFunction(() => (document.getElementById('a') as GlassSurface).activeRenderer === 'webgl', null, { timeout: 5000, polling: 50 });
    expect(await active('b')).toBe('webgl');
  });

  // The real WebGL renderer: the fakes above cannot tell the helper apart from the renderer (hidden, off-target surfaces).
  describe('with the real WebGL renderer', () => {
    async function mountReal(markup: string, pageBackdrop: boolean): Promise<void> {
      await page.evaluate(
        async ({ html, declare }) => {
          const t = window.glassAutoPick;
          t.define();
          t.registerRealWebgl();
          t.registerBusyRenderer('svg');
          if (declare) t.setGlassBackdrop({ type: 'linear', stops: [[0, '#112233'], [1, '#aabbcc']] });
          document.body.innerHTML = html;
          await Promise.all([...document.querySelectorAll<GlassSurface>('glass-surface')].map((surface) => surface.updateComplete));
        },
        { html: markup, declare: pageBackdrop },
      );
    }

    /** Runs a load, waits for the decision, then loads again: the first run must have cached a WebGL outcome, the second must not bench. */
    async function expectCachedThenNoBench(markup: string, pageBackdrop: boolean): Promise<void> {
      await mountReal(markup, pageBackdrop);
      await autoPickOn();
      await waitForResult();
      expect((await outcomes()).webgl).toMatch(/^(pass|fail)$/);
      await page.reload();
      await mountReal(markup, pageBackdrop);
      await autoPickOn();
      await waitForResult();
      expect(await result()).toMatchObject({ source: 'cache' });
    }

    test('hidden auto surfaces and a hidden hand-set webgl surface do not taint the run or count: an outcome is cached, no second bench', async () => {
      const hidden = 'display:none;width:200px;height:60px';
      await expectCachedThenNoBench(
        `<glass-surface id="a" renderer="auto" style="${SIZE}">A</glass-surface>` +
          `<glass-surface id="h" renderer="auto" style="${hidden}">H</glass-surface>` +
          `<glass-surface id="m" renderer="webgl" style="${hidden}">M</glass-surface>`,
        true,
      );
    });

    test('a surface outside its scoped backdrop does not taint the run or count: an outcome is cached, no second bench', async () => {
      const markup =
        `<glass-backdrop id="bd" gradient='{"type":"linear","stops":[[0,"#112233"],[1,"#aabbcc"]]}' style="position:fixed;left:0;top:0;width:300px;height:200px">` +
        `<glass-surface id="in" renderer="auto" style="position:fixed;left:20px;top:20px;${SIZE}">I</glass-surface>` +
        `<glass-surface id="out" renderer="auto" style="position:fixed;left:500px;top:300px;${SIZE}">O</glass-surface>` +
        `</glass-backdrop>`;
      await expectCachedThenNoBench(markup, false);
    });

    /** A scroll container (200px tall, overflow auto) with surfaces inside it; `top` is where each one sits inside its content. */
    const scroller = (tops: Record<string, number>): string =>
      `<div id="sc" style="position:fixed;left:0;top:0;width:700px;height:200px;overflow:auto"><div style="position:relative;height:1200px">` +
      Object.entries(tops)
        .map(([id, top]) => `<glass-surface id="${id}" renderer="auto" style="position:absolute;left:20px;top:${top}px;${SIZE}">${id}</glass-surface>`)
        .join('') +
      `</div></div>`;

    test('a surface just outside a scroll container is not in view for the renderer or the helper: an outcome is cached, no second bench', async () => {
      // "out" is inside the viewport and its 25% margin, but clipped by the container: the shared observer says not in view.
      await expectCachedThenNoBench(scroller({ a: 20, out: 300 }), true);
    });

    test('a surface in a scroll container that scrolls into view later is handled by the coverage recheck: same pick, no extra bench', async () => {
      await mountReal(scroller({ a: 20, later: 600 }), true);
      await autoPickOn();
      await waitForResult();
      const before = await outcomes();
      const picked = ((await result()) as { method: 'css' | 'svg' | 'webgl' }).method;
      expect(await page.evaluate(() => window.glassAutoPick.inView('later'))).toBe(false);
      await page.evaluate(() => {
        document.getElementById('sc')!.scrollTop = 500;
      });
      await page.waitForFunction(() => window.glassAutoPick.inView('later') === true, null, { timeout: 10_000, polling: 50 });
      await frames(20);
      expect(await result()).toMatchObject({ method: picked, source: 'bench' });
      expect(await outcomes()).toEqual(before);
      // The renderer and the helper agree on every surface.
      for (const id of ['a', 'later']) {
        const mode = await page.evaluate((target) => window.glassAutoPick.webglMode(target), id);
        expect(await active(id)).toBe(picked);
        // "a" scrolled out of the container (paused, no slot), "later" scrolled in (drawing).
        if (picked === 'webgl') expect(mode).toBe(id === 'later' ? 'gl' : 'paused');
      }
    });

    test('the shared observer is gone when autoPick is off and the renderer holds nothing', async () => {
      await mountReal(scroller({ a: 20 }), true);
      await autoPickOn();
      await waitForResult();
      expect((await page.evaluate(() => window.glassAutoPick.inViewStats())).observer).toBe(true);
      await autoPickOff();
      await frames(5);
      expect(await page.evaluate(() => window.glassAutoPick.inViewStats())).toEqual({ observer: false, hosts: 0 });
    });

    /** What the WebGL renderer really does with the markup when every surface is set to webgl by hand: the ids that got a slot. */
    async function rendererSlots(ids: string[]): Promise<string[]> {
      await page.evaluate((list) => {
        for (const id of list) document.getElementById(id)!.setAttribute('renderer', 'webgl');
      }, ids);
      await frames(10);
      const modes = await page.evaluate((list) => list.map((id) => [id, window.glassAutoPick.webglMode(id)] as const), ids);
      await page.evaluate((list) => {
        for (const id of list) document.getElementById(id)!.setAttribute('renderer', 'auto');
      }, ids);
      await frames(5);
      return modes.filter(([, mode]) => mode === 'gl').map(([id]) => id);
    }

    test('a zero-size surface takes a slot in the renderer and counts in the helper: covered and total match, the cap decides', async () => {
      await page.evaluate(() => window.glassAutoPick.configure({ webglMaxSurfaces: 1 }));
      // "z" comes first, so it is the one that gets the single slot when the renderer counts it.
      await mountReal(
        `<glass-surface id="z" renderer="auto" style="position:fixed;left:10px;top:10px;width:0;height:0">z</glass-surface>` +
          `<glass-surface id="a" renderer="auto" style="position:fixed;left:10px;top:100px;${SIZE}">A</glass-surface>`,
        true,
      );
      expect(await rendererSlots(['z', 'a'])).toEqual(['z']);
      await autoPickOn();
      await waitForResult();
      // Two surfaces in view, one slot: WebGL cannot cover them, so it is not tried.
      expect(await result()).toMatchObject({ covered: 1, total: 2 });
      expect((await outcomes()).webgl).toBeUndefined();
    });

    test('a display:none surface takes no slot in the renderer and does not count in the helper: covered and total match', async () => {
      await page.evaluate(() => window.glassAutoPick.configure({ webglMaxSurfaces: 1 }));
      await mountReal(
        `<glass-surface id="h" renderer="auto" style="display:none;width:200px;height:60px">H</glass-surface>` +
          `<glass-surface id="a" renderer="auto" style="position:fixed;left:10px;top:100px;${SIZE}">A</glass-surface>`,
        true,
      );
      expect(await rendererSlots(['h', 'a'])).toEqual(['a']);
      await autoPickOn();
      await waitForResult();
      expect(await result()).toMatchObject({ covered: 1, total: 1 });
      expect((await outcomes()).webgl).toMatch(/^(pass|fail)$/);
    });
  });

  test('the watchdog steps an auto surface down with no input at all, and never touches a surface set by hand', async () => {
    await mount(`${TWO_AUTO}<glass-surface id="manual" renderer="webgl" style="${SIZE}">M</glass-surface>`);
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'webgl' });
    // Now WebGL gets slow. Nothing touches the page: the running glass frame loop is what the watchdog samples.
    await page.evaluate(() => (window.__busy.webgl = 45));
    await waitForMethod('svg');
    expect(await active('a')).toBe('svg');
    expect(await active('b')).toBe('svg');
    expect(await active('manual')).toBe('webgl');
    expect(await outcomes()).toMatchObject({ webgl: 'fail' });
  });

  test('the watchdog also steps down while input arrives', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    await page.evaluate(() => {
      window.__busy.webgl = 45;
      setInterval(() => window.dispatchEvent(new Event('pointermove')), 100);
    });
    await waitForMethod('svg');
    expect(await outcomes()).toMatchObject({ webgl: 'fail' });
  });

  test('never up: a step down stays down while frames and input go on, and after a reload', async () => {
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    await page.evaluate(() => (window.__busy.webgl = 45));
    await waitForMethod('svg');
    // WebGL is fast again, and the page is busy: still svg.
    await page.evaluate(async () => {
      window.__busy.webgl = 0;
      for (let frame = 0; frame < 120; frame++) {
        window.dispatchEvent(new Event('pointermove'));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    });
    expect(await result()).toMatchObject({ method: 'svg' });
    expect(await active('a')).toBe('svg');
    // svg was never measured on this device (the walk stopped at WebGL's pass). Say it was, so the reload needs no bench.
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('glass-auto-pick')!);
      data.outcomes.svg = { o: 'pass', t: Date.now() };
      localStorage.setItem('glass-auto-pick', JSON.stringify(data));
    });
    await page.reload();
    await mount(TWO_AUTO);
    await autoPickOn();
    await waitForResult();
    expect(await result()).toMatchObject({ method: 'svg', source: 'cache' });
    await frames(60);
    expect(await result()).toMatchObject({ method: 'svg' });
    expect(await active('a')).toBe('svg');
    expect(await outcomes()).toEqual({ webgl: 'fail', svg: 'pass' });
  });
});
