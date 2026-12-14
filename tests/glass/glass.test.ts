// Runs the glass surface, the renderer registry and the CSS renderer in real Chromium, Firefox and WebKit.
// Needs the Playwright browsers (see test:browser). Every test gets a fresh page, so each one runs on its own.
// test:browser runs this file in its own `bun test` process: in one process with the other browser files,
// WebKit hooks timed out and other files lost their browser (seen locally and in the CI Playwright image).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { FakeRenderer } from './fake-renderer';
import type { GlassGlassMotionTest } from './fixture';
import type { GlassSurface } from '../../packages/core/src/index';

declare global {
  interface Window {
    __fake: FakeRenderer | undefined;
    __off: (() => void) | undefined;
    __frames: (count: number) => Promise<void>;
  }
}

const ENGINES: [string, BrowserType][] = [
  ['chromium', chromium],
  ['firefox', firefox],
  ['webkit', webkit],
];

let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
});

for (const [engine, type] of ENGINES) {
  describe(engine, () => {
    let browser: Browser;
    let page: Page;
    let errors: string[];
    let warnings: string[];

    beforeAll(async () => {
      browser = await type.launch();
      console.log(`[glass test] ${engine} ${browser.version()}`);
    });

    afterAll(async () => {
      await browser?.close();
    });

    beforeEach(async () => {
      page = await browser.newPage();
      errors = [];
      warnings = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
        if (message.type() === 'warning') warnings.push(message.text());
      });
      // Count the calls that a side-effect-free import must not make, from before the bundle loads.
      await page.addInitScript(() => {
        window.__defineCalls = 0;
        window.__rafCalls = 0;
        const define = customElements.define.bind(customElements);
        customElements.define = (...args: Parameters<typeof customElements.define>) => {
          window.__defineCalls++;
          define(...args);
        };
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback: FrameRequestCallback) => {
          window.__rafCalls++;
          return raf(callback);
        };
        window.__frames = (count: number) =>
          new Promise<void>((resolve) => {
            const step = () => (count-- <= 0 ? resolve() : raf(step));
            step();
          });
      });
      await page.goto('about:blank');
      await page.addScriptTag({ content: code });
    });

    afterEach(async () => {
      await page.close();
    });

    /** Defines the elements and puts markup on the page. Waits until every surface rendered. */
    async function mount(markup: string): Promise<void> {
      await page.evaluate(async (html) => {
        window.glassSurfaceTest.define();
        document.body.innerHTML = html;
        await Promise.all([...document.querySelectorAll<GlassSurface>('glass-surface')].map((s) => s.updateComplete));
        await window.__frames(2);
      }, markup);
    }

    const SIZE = 'width:200px;height:60px';

    test('importing registers and animates nothing; the loop runs only while a surface is connected', async () => {
      const before = await page.evaluate(() => ({ define: window.__defineCalls, raf: window.__rafCalls }));
      expect(before).toEqual({ define: 0, raf: 0 });
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const running = await page.evaluate(async () => {
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { first, later: window.__rafCalls };
      });
      expect(running.first).toBeGreaterThan(0);
      expect(running.later).toBeGreaterThan(running.first);
      const stopped = await page.evaluate(async () => {
        document.body.innerHTML = '';
        await new Promise((resolve) => setTimeout(resolve, 100));
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { first, later: window.__rafCalls };
      });
      expect(stopped.later).toBe(stopped.first);
    });

    test('the default renderer is css, with a lens, a rim, a backdrop filter and shadows', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const result = await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        const layer = el.shadowRoot!.querySelector<HTMLElement>('.layer')!;
        const lens = layer.querySelector<HTMLElement>('.lens');
        const rim = layer.querySelector<HTMLElement>('.rim');
        const lensStyle = lens && getComputedStyle(lens);
        return {
          active: el.activeRenderer,
          hasGlass: layer.classList.contains('glass'),
          hasLens: !!lens,
          hasRim: !!rim,
          filter: lensStyle ? lensStyle.backdropFilter || (lensStyle as unknown as Record<string, string>).webkitBackdropFilter : '',
          layerShadow: getComputedStyle(layer).boxShadow,
          rimShadow: rim ? getComputedStyle(rim).boxShadow : '',
        };
      });
      expect(result.active).toBe('css');
      expect(result.hasGlass && result.hasLens && result.hasRim).toBe(true);
      expect(result.filter).toContain('blur(');
      expect(result.filter).toContain('saturate(');
      expect(result.layerShadow).not.toBe('none');
      expect(result.rimShadow).not.toBe('none');
    });

    test('settings resolve: component, then area, then global, then default', async () => {
      await mount('<glass-surface id="a" style="width:200px;height:60px"></glass-surface>');
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        window.__fake = t.createFakeRenderer('svg');
        t.registerRenderer(window.__fake);
        const a = document.getElementById('a') as GlassSurface;
        const area = document.createElement('glass-config');
        area.setAttribute('renderer', 'css');
        const b = document.createElement('glass-surface') as GlassSurface;
        area.append(b);
        document.body.append(area);
        await b.updateComplete;
        const settle = async () => {
          await Promise.all([a.updateComplete, b.updateComplete]);
          await window.__frames(2);
          return [a.activeRenderer, b.activeRenderer];
        };
        const out: Record<string, unknown> = {};
        out.default = await settle();
        t.configure({ renderer: 'svg' });
        out.global = await settle();
        b.setAttribute('renderer', 'svg');
        out.component = await settle();
        b.removeAttribute('renderer');
        out.areaAgain = await settle();
        area.removeAttribute('renderer');
        out.globalAgain = await settle();
        t.resetConfig();
        out.defaultAgain = await settle();
        return out;
      });
      expect(result).toEqual({
        default: ['css', 'css'],
        global: ['svg', 'css'],
        component: ['svg', 'svg'],
        areaAgain: ['svg', 'css'],
        globalAgain: ['svg', 'svg'],
        defaultAgain: ['css', 'css'],
      });
    });

    test('a per-surface override does not touch the other surface', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface><glass-surface id="b" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const fake = t.createFakeRenderer('svg');
        t.registerRenderer(fake);
        const a = document.getElementById('a') as GlassSurface;
        const b = document.getElementById('b') as GlassSurface;
        const ids = (hosts: HTMLElement[]) => hosts.map((host) => host.id);
        a.setAttribute('renderer', 'css');
        t.configure({ renderer: 'svg' });
        await Promise.all([a.updateComplete, b.updateComplete]);
        await window.__frames(2);
        const first = { active: [a.activeRenderer, b.activeRenderer], attach: ids(fake.calls.attach), detach: ids(fake.calls.detach) };
        a.setAttribute('renderer', 'svg');
        await Promise.all([a.updateComplete, b.updateComplete]);
        await window.__frames(2);
        const second = { active: [a.activeRenderer, b.activeRenderer], attach: ids(fake.calls.attach), detach: ids(fake.calls.detach) };
        a.setAttribute('renderer', 'css');
        await a.updateComplete;
        const third = { active: [a.activeRenderer, b.activeRenderer], attach: ids(fake.calls.attach), detach: ids(fake.calls.detach) };
        return { first, second, third };
      });
      expect(result.first).toEqual({ active: ['css', 'svg'], attach: ['b'], detach: [] });
      expect(result.second).toEqual({ active: ['svg', 'svg'], attach: ['b', 'a'], detach: [] });
      expect(result.third).toEqual({ active: ['css', 'svg'], attach: ['b', 'a'], detach: ['a'] });
    });

    test('a missing renderer steps down: webgl to svg to css, auto to css, a throwing attach to css', async () => {
      await mount(`<glass-surface id="a" renderer="webgl" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const a = document.getElementById('a') as GlassSurface;
        const settle = async () => {
          await a.updateComplete;
          await window.__frames(2);
          return a.activeRenderer;
        };
        const out: Record<string, unknown> = {};
        out.nothingRegistered = await settle();
        const fake = t.createFakeRenderer('svg');
        window.__off = t.registerRenderer(fake);
        out.webglWithSvg = await settle();
        window.__off();
        out.unregistered = await settle();
        a.setAttribute('renderer', 'auto');
        out.auto = await settle();
        a.setAttribute('renderer', 'svg');
        out.wantSvgNone = await settle();
        window.__off = t.registerRenderer(fake);
        out.wantSvgRegistered = await settle();
        window.__off();
        out.wantSvgUnregistered = await settle();
        t.registerRenderer(t.createThrowingRenderer('svg'));
        out.throwing = await settle();
        return out;
      });
      expect(result).toEqual({
        nothingRegistered: 'css',
        webglWithSvg: 'svg',
        unregistered: 'css',
        auto: 'css',
        wantSvgNone: 'css',
        wantSvgRegistered: 'svg',
        wantSvgUnregistered: 'css',
        throwing: 'css',
      });
      expect(errors.some((text) => text.includes('[glass]'))).toBe(true);
    });

    test('switching the renderer while an animation runs keeps the node, its children and the run', async () => {
      await mount(
        `<glass-glass-motion-test id="w"><glass-surface id="s" style="${SIZE}"><span id="child">Hi</span></glass-surface></glass-glass-motion-test>`,
      );
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const fake = t.createFakeRenderer('svg');
        t.registerRenderer(fake);
        const wrap = document.getElementById('w') as GlassGlassMotionTest;
        const surface = document.getElementById('s') as GlassSurface;
        const child = document.getElementById('child')!;
        const attributes = surface.getAttributeNames().join();
        const layer = () => surface.shadowRoot!.querySelector('.layer')!;
        const snapshot = () => ({
          running: wrap.motion.isRunning(),
          active: surface.activeRenderer,
          lens: !!layer().querySelector('.lens'),
          rim: !!layer().querySelector('.rim'),
          outline: !!layer().querySelector('.fake-svg'),
          x: wrap.motion.current('x') ?? -1,
        });
        const press = wrap.motion.run('press', { x: 300 });
        const enter = wrap.motion.run('enter', { opacity: 1 }, { from: { opacity: 0.3 } });
        await window.__frames(3);
        const before = snapshot();
        t.configure({ renderer: 'svg' });
        const toSvg = snapshot();
        await window.__frames(3);
        const midSvg = snapshot();
        t.configure({ renderer: 'css' });
        const toCss = snapshot();
        await window.__frames(2);
        const midCss = snapshot();
        const finished = [await press, await enter];
        return {
          before,
          toSvg,
          midSvg,
          toCss,
          midCss,
          finished,
          end: wrap.motion.current('x'),
          sameSurface: wrap.firstElementChild === surface && document.getElementById('s') === surface,
          sameChild: surface.firstElementChild === child && child.isConnected,
          sameAttributes: surface.getAttributeNames().join() === attributes,
          attach: fake.calls.attach.length,
          detach: fake.calls.detach.length,
        };
      });
      expect(result.before).toMatchObject({ running: true, active: 'css', lens: true, rim: true, outline: false });
      expect(result.toSvg).toMatchObject({ running: true, active: 'svg', lens: false, rim: false, outline: true });
      expect(result.midSvg).toMatchObject({ running: true, active: 'svg' });
      expect(result.toCss).toMatchObject({ running: true, active: 'css', lens: true, rim: true, outline: false });
      expect(result.midCss.active).toBe('css');
      // The spring continues from where it was: it does not go back to the start.
      const xs = [result.before.x, result.toSvg.x, result.midSvg.x, result.toCss.x, result.midCss.x];
      expect(xs[0]).toBeGreaterThan(0);
      for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThanOrEqual(xs[i - 1]!);
      expect(result.finished).toEqual([true, true]);
      expect(result.end).toBe(300);
      expect(result.sameSurface).toBe(true);
      expect(result.sameChild).toBe(true);
      expect(result.sameAttributes).toBe(true);
      expect(result.attach).toBe(1);
      expect(result.detach).toBe(1);
    });

    test('tint reaches the lens, and an invalid tint is ignored with a warning', async () => {
      await mount(`<glass-surface id="a" tint="rgb(255 0 0)" style="${SIZE}"></glass-surface><glass-surface id="b" tint="not-a-colour" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(() => {
        const background = (id: string) => {
          const el = document.getElementById(id) as GlassSurface;
          return getComputedStyle(el.shadowRoot!.querySelector('.lens')!).backgroundColor;
        };
        return { tinted: background('a'), invalid: background('b') };
      });
      expect(result.tinted).toBe('rgb(255, 0, 0)');
      expect(result.invalid).not.toBe('rgb(255, 0, 0)');
      expect(warnings.some((text) => text.includes('Invalid tint'))).toBe(true);
    });

    test('radius: a number reaches the renderer and the host, capsule is half the short side, large values clamp', async () => {
      await mount(
        `<glass-surface id="n" radius="12" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="c" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="big" radius="100" renderer="svg" style="${SIZE}"></glass-surface>`,
      );
      const result = await page.evaluate(async () => {
        const fake = window.glassSurfaceTest.createFakeRenderer('svg');
        window.glassSurfaceTest.registerRenderer(fake);
        const radii: Record<string, number | undefined> = {};
        const hostRadius: Record<string, string> = {};
        for (const id of ['n', 'c', 'big']) {
          const el = document.getElementById(id) as GlassSurface;
          await el.updateComplete;
          await window.__frames(3);
          hostRadius[id] = getComputedStyle(el).borderTopLeftRadius;
          radii[id] = fake.calls.byHost[id]?.radius;
        }
        return { radii, hostRadius };
      });
      expect(result.radii).toEqual({ n: 12, c: 30, big: 30 });
      expect(result.hostRadius.n).toBe('12px');
    });
  });
}
