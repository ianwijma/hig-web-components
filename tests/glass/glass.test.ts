// Runs the glass surface, the renderer registry and the CSS renderer in a real browser: Chromium in test:browser,
// WebKit and Firefox through BROWSER in the CI job (see ENGINES). Needs the Playwright browsers.
// Every test gets a fresh page, so each one runs on its own.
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
    __log: string[];
    /** The first svg filter node a test read, to check that a level change keeps it. */
    __filterNode?: Element;
    __matchMediaCalls: number;
    __mutationObserverCalls: number;
    /** Reduce Transparency stub state, installed by `stubReducedTransparency`. */
    __reducedTransparency: { value: boolean; set: (value: boolean) => void };
    __dpr: { value: number; lists: FakeResolutionList[]; set: (value: number) => void };
  }

  /** A controllable `(resolution: ...)` media query list, installed by the DPR test. */
  interface FakeResolutionList {
    media: string;
    listeners: Set<() => void>;
  }
}

// One engine per run, like tests/layout (G21): BROWSER=webkit or BROWSER=firefox runs the same tests in that
// engine. Default: chromium. The CI job `Browser tests (Playwright)` runs all three.
const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';
if (!BROWSER_TYPES[ENGINE_NAME]) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
const ENGINES: [string, BrowserType][] = [[ENGINE_NAME, BROWSER_TYPES[ENGINE_NAME]!]];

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
        window.__matchMediaCalls = 0;
        window.__mutationObserverCalls = 0;
        const RealMutationObserver = window.MutationObserver;
        window.MutationObserver = class extends RealMutationObserver {
          // Only observers the library makes (on the root, filtered to attributes); the test tool makes its own.
          override observe(target: Node, options?: MutationObserverInit): void {
            if (target === document.documentElement && options?.attributeFilter) window.__mutationObserverCalls++;
            super.observe(target, options);
          }
        };
        const matchMedia = window.matchMedia.bind(window);
        window.matchMedia = (query: string) => {
          window.__matchMediaCalls++;
          return matchMedia(query);
        };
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
        // Net count of colour-scheme `change` listeners, to prove a disconnected surface lets go of its media query.
        window.__schemeListeners = 0;
        const isScheme = (list: MediaQueryList, type: string) => type === 'change' && list.media.includes('prefers-color-scheme');
        const addListener = MediaQueryList.prototype.addEventListener as (this: MediaQueryList, ...args: unknown[]) => void;
        const removeListener = MediaQueryList.prototype.removeEventListener as (this: MediaQueryList, ...args: unknown[]) => void;
        MediaQueryList.prototype.addEventListener = function (this: MediaQueryList, ...args: unknown[]) {
          if (isScheme(this, String(args[0]))) window.__schemeListeners++;
          return addListener.apply(this, args);
        } as MediaQueryList['addEventListener'];
        MediaQueryList.prototype.removeEventListener = function (this: MediaQueryList, ...args: unknown[]) {
          if (isScheme(this, String(args[0]))) window.__schemeListeners--;
          return removeListener.apply(this, args);
        } as MediaQueryList['removeEventListener'];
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

    test('importing registers and animates nothing; a still surface costs no frames, an everyFrame renderer does', async () => {
      const before = await page.evaluate(() => ({
        define: window.__defineCalls,
        raf: window.__rafCalls,
        matchMedia: window.__matchMediaCalls,
        mutationObserver: window.__mutationObserverCalls,
      }));
      expect(before).toEqual({ define: 0, raf: 0, matchMedia: 0, mutationObserver: 0 });
      // The svg renderer is built in, but importing builds no node and detects no engine; css never asks for it.
      const nodes = await page.evaluate(() => ({
        svg: document.querySelectorAll('svg, filter, canvas').length,
        detected: window.glassSurfaceTest.engineDetected(),
      }));
      expect(nodes).toEqual({ svg: 0, detected: false });
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      expect(await page.evaluate(() => window.glassSurfaceTest.engineDetected())).toBe(false);
      const idle = await page.evaluate(async () => {
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 250));
        return { first, later: window.__rafCalls, pending: window.glassSurfaceTest.pendingFrameClients() };
      });
      expect(idle.first).toBeGreaterThan(0);
      expect(idle.later).toBe(idle.first);
      expect(idle.pending).toBe(0);
      const animated = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        t.registerRenderer(t.createFakeRenderer('svg', true));
        t.configure({ renderer: 'svg' });
        await window.__frames(2);
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { first, later: window.__rafCalls };
      });
      expect(animated.later).toBeGreaterThan(animated.first);
      const stopped = await page.evaluate(async () => {
        document.body.innerHTML = '';
        await new Promise((resolve) => setTimeout(resolve, 100));
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { first, later: window.__rafCalls, pending: window.glassSurfaceTest.pendingFrameClients() };
      });
      expect(stopped.later).toBe(stopped.first);
      expect(stopped.pending).toBe(0);
    });

    test('connecting and disconnecting five times leaks no listener, frame request or media query listener', async () => {
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        t.define();
        const count = () => ({
          pending: t.pendingFrameClients(),
          renderers: t.rendererListenerCount(),
          scheme: window.__schemeListeners,
          dpr: t.dprSubscriberCount(),
        });
        const baseline = count();
        const surface = document.createElement('glass-surface') as GlassSurface;
        surface.style.cssText = 'width:200px;height:60px';
        document.body.append(surface);
        await surface.updateComplete;
        // The first ResizeObserver callback asks for one more frame; four frames let it settle.
        await window.__frames(4);
        const connected = [count()];
        const disconnected: ReturnType<typeof count>[] = [];
        for (let round = 0; round < 5; round++) {
          surface.remove();
          disconnected.push(count());
          document.body.append(surface);
          await surface.updateComplete;
          await window.__frames(4);
          connected.push(count());
        }
        const active = surface.activeRenderer;
        surface.remove();
        await window.__frames(3);
        const removed = count();
        const first = window.__rafCalls;
        await new Promise((resolve) => setTimeout(resolve, 250));
        return { baseline, connected, disconnected, active, removed, rafGrowth: window.__rafCalls - first };
      });
      expect(result.baseline).toEqual({ pending: 0, renderers: 0, scheme: 0, dpr: 0 });
      for (const state of result.connected) expect(state).toEqual({ pending: 0, renderers: 1, scheme: 1, dpr: 1 });
      for (const state of result.disconnected) expect(state).toEqual({ pending: 0, renderers: 0, scheme: 0, dpr: 0 });
      expect(result.active).toBe('css');
      expect(result.removed).toEqual(result.baseline);
      expect(result.rafGrowth).toBe(0);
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
        // Nothing registered: the built-in svg renderer answers in Blink, and css everywhere else.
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
        // A registered svg renderer whose probe says no steps down to css.
        window.__off = t.registerRenderer(t.createFakeRenderer('svg', false, undefined, () => false));
        out.probeFalse = await settle();
        window.__off();
        t.registerRenderer(t.createThrowingRenderer('svg'));
        out.throwing = await settle();
        return out;
      });
      const builtIn = engine === 'chromium' ? 'svg' : 'css';
      expect(result).toEqual({
        nothingRegistered: builtIn,
        webglWithSvg: 'svg',
        unregistered: builtIn,
        auto: 'css',
        wantSvgNone: builtIn,
        wantSvgRegistered: 'svg',
        wantSvgUnregistered: builtIn,
        probeFalse: 'css',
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
        // Every animation runs on the surface itself: a JS spring (x), a CSS run (opacity) and a plain Web Animation.
        const press = wrap.motion.run('press', { x: 300 }, { target: surface });
        const enter = wrap.motion.run('enter', { opacity: 1 }, { from: { opacity: 0.3 }, target: surface });
        const web = surface.animate([{ outlineOffset: '0px' }, { outlineOffset: '20px' }], { duration: 1500, easing: 'linear' });
        await window.__frames(2);
        const attributes = surface.getAttributeNames().join();
        const layer = () => surface.shadowRoot!.querySelector('.layer')!;
        const snapshot = () => ({
          running: wrap.motion.isRunning(),
          active: surface.activeRenderer,
          lens: !!layer().querySelector('.lens'),
          rim: !!layer().querySelector('.rim'),
          outline: !!layer().querySelector('.fake-svg'),
          x: wrap.motion.current('x', surface) ?? -1,
          velocity: wrap.motion.velocity('x', surface),
          opacity: wrap.motion.current('opacity', surface) ?? -1,
          webInList: surface.getAnimations().includes(web),
          webState: web.playState,
          webTime: Number(web.currentTime ?? -1),
        });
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
        await web.finished;
        return {
          before,
          toSvg,
          midSvg,
          toCss,
          midCss,
          finished,
          end: wrap.motion.current('x', surface),
          endOpacity: wrap.motion.current('opacity', surface),
          webEnd: web.playState,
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
      const samples = [result.before, result.toSvg, result.midSvg, result.toCss, result.midCss];
      // The spring continues from where it was: it does not go back to the start, and its velocity is not reset.
      expect(samples[0]!.x).toBeGreaterThan(0);
      for (const [i, sample] of samples.entries()) {
        expect(sample.velocity).toBeGreaterThan(0);
        // The same Web Animation object stays on the surface, running, and its clock moves on.
        expect(sample.webInList).toBe(true);
        expect(sample.webState).toBe('running');
        if (i > 0) {
          const last = samples[i - 1]!;
          expect(sample.x).toBeGreaterThanOrEqual(last.x);
          expect(sample.opacity).toBeGreaterThanOrEqual(last.opacity);
          expect(sample.webTime).toBeGreaterThanOrEqual(last.webTime);
        }
      }
      // A swap must not restart the CSS run either: opacity never goes back to its start value.
      for (const sample of samples) expect(sample.opacity).toBeGreaterThanOrEqual(0.3);
      expect(result.finished).toEqual([true, true]);
      expect(result.end).toBe(300);
      expect(result.endOpacity).toBe(1);
      expect(result.webEnd).toBe('finished');
      expect(result.sameSurface).toBe(true);
      expect(result.sameChild).toBe(true);
      expect(result.sameAttributes).toBe(true);
      expect(result.attach).toBe(1);
      expect(result.detach).toBe(1);
    });

    test('brightness follows the colour scheme, and the size of a surface does not change blur or tint', async () => {
      await mount(
        `<glass-surface id="small" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="big" style="width:300px;height:200px"></glass-surface>` +
          `<glass-surface id="bigTint" tint="rgb(255 0 0 / 0.5)" style="width:300px;height:200px"></glass-surface>`,
      );
      const result = await page.evaluate(async () => {
        const lens = (id: string) => {
          const el = document.getElementById(id) as GlassSurface;
          const node = el.shadowRoot!.querySelector<HTMLElement>('.lens')!;
          const style = getComputedStyle(node);
          return {
            large: el.shadowRoot!.querySelector('.layer')!.classList.contains('large'),
            filter: style.backdropFilter || (style as unknown as Record<string, string>).webkitBackdropFilter,
            background: style.backgroundColor,
          };
        };
        const light = { small: lens('small'), big: lens('big'), bigTint: lens('bigTint') };
        const small = document.getElementById('small') as GlassSurface;
        small.setAttribute('color-scheme', 'dark');
        await small.updateComplete;
        await window.__frames(3);
        const dark = lens('small');
        small.removeAttribute('color-scheme');
        await small.updateComplete;
        await window.__frames(3);
        return { light, dark, again: lens('small') };
      });
      // One value per level (D: G8b-a): the size no longer changes blur or tint.
      expect(result.light.small.large).toBe(false);
      expect(result.light.small.filter).toContain('blur(20px)');
      expect(result.light.small.filter).toContain('brightness(1.04)');
      expect(result.light.big.large).toBe(false);
      expect(result.light.big.filter).toContain('blur(20px)');
      expect(result.light.big.background).toBe(result.light.small.background);
      expect(result.light.bigTint.large).toBe(false);
      expect(result.light.bigTint.background).toBe('rgba(255, 0, 0, 0.5)');
      expect(result.dark.filter).toContain('brightness(1)');
      expect(result.dark.filter).not.toContain('brightness(1.04)');
      expect(result.again.filter).toContain('brightness(1.04)');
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

    test('parser-created markup with every setting attribute upgrades without an error', async () => {
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        // Attributes first, define after: the upgrade runs attributeChangedCallback before the element connects.
        const attributes = t.settingAttributes().map((name) => `${name}="auto"`).join(' ');
        document.body.innerHTML = `<glass-surface id="a" ${attributes}>Hi</glass-surface>`;
        const thrown: string[] = [];
        window.addEventListener('error', (event) => thrown.push(event.message));
        try {
          t.define();
        } catch (error) {
          thrown.push(String(error));
        }
        const el = document.getElementById('a') as GlassSurface;
        await el.updateComplete;
        await window.__frames(3);
        return { thrown, active: el.activeRenderer, rendered: !!el.shadowRoot!.querySelector('.layer') };
      });
      expect(result.thrown).toEqual([]);
      expect(result.rendered).toBe(true);
      expect(result.active).not.toBeNull();
    });

    test('press glow: a surface inside a pressed surface does not glow and starts its own press from 0', async () => {
      await mount(
        `<glass-surface id="outer" style="${SIZE}"><glass-surface id="inner" style="${SIZE}">Hi</glass-surface></glass-surface>`,
      );
      const result = await page.evaluate(async () => {
        const outer = document.getElementById('outer') as GlassSurface;
        const inner = document.getElementById('inner') as GlassSurface;
        const glow = (el: GlassSurface) => Number(getComputedStyle(el.shadowRoot!.querySelector('.glow')!).opacity);
        outer.pressed = true;
        await outer.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 700));
        const innerWhileOuterPressed = glow(inner);
        inner.pressed = true;
        await inner.updateComplete;
        return { outer: glow(outer), innerWhileOuterPressed, innerStart: glow(inner) };
      });
      expect(result.outer).toBe(1);
      expect(result.innerWhileOuterPressed).toBe(0);
      // The inner run starts at 0 and has not reached 1 yet (it fades).
      expect(result.innerStart).toBeLessThan(1);
    });

    /** Host radius as CSS resolves it and as the renderer received it (D: G24a-d). Needs a fake `svg` renderer registered in the page. */
    const radiusOf = (id: string) =>
      page.evaluate(async (target) => {
        const el = document.getElementById(target) as GlassSurface;
        await el.updateComplete;
        await window.__frames(3);
        return { css: getComputedStyle(el).borderTopLeftRadius, renderer: window.__fake!.calls.byHost[target]?.radius };
      }, id);

    const mountNamed = async (markup: string) => {
      await mount(markup);
      await page.evaluate(() => {
        window.__fake = window.glassSurfaceTest.createFakeRenderer('svg');
        window.glassSurfaceTest.registerRenderer(window.__fake);
      });
    };

    test('radius names: every name is its token per platform, in the host and in the renderer (clamped to half the short side)', async () => {
      // SIZE is 200x60: half the short side is 30, so only names below 30px are not clamped.
      await mountNamed(
        `<div style="width:300px;height:200px"><glass-surface id="s" radius="small" renderer="svg" platform="ios" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="m" radius="small" renderer="svg" platform="macos" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="f" radius="field" renderer="svg" platform="ios" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="l" radius="large" renderer="svg" platform="ios" style="${SIZE}"></glass-surface></div>`,
      );
      expect(await radiusOf('s')).toEqual({ css: '12px', renderer: 12 });
      expect(await radiusOf('m')).toEqual({ css: '6px', renderer: 6 });
      expect(await radiusOf('f')).toEqual({ css: '26px', renderer: 26 });
      // 38px is above half of 60: the renderer clamps, the host keeps the token.
      expect(await radiusOf('l')).toEqual({ css: '38px', renderer: 30 });
    });

    test('radius names: a platform switch moves the host and the renderer; a CSS token override reaches the renderer only at the next surface update', async () => {
      await page.evaluate(() => window.glassSurfaceTest.configure({ platform: 'ios' }));
      await mountNamed(`<glass-surface id="a" radius="small" renderer="svg" style="${SIZE}"></glass-surface>`);
      expect(await radiusOf('a')).toEqual({ css: '12px', renderer: 12 });
      await page.evaluate(() => window.glassSurfaceTest.configure({ platform: 'macos' }));
      expect(await radiusOf('a')).toEqual({ css: '6px', renderer: 6 });
      await page.evaluate(() => document.getElementById('a')!.style.setProperty('--glass-radius-small', '20px'));
      // The host follows the override at once, the renderer keeps the old px: the surface does not poll.
      expect(await radiusOf('a')).toEqual({ css: '20px', renderer: 6 });
      // Any surface update (here: the radius set again) reads the token again.
      await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        el.setAttribute('radius', 'medium');
        el.setAttribute('radius', 'small');
      });
      expect(await radiusOf('a')).toEqual({ css: '20px', renderer: 20 });
    });

    /** The surface inside the shadow root of the test host (G3), after it rendered and drew. */
    const innerState = () =>
      page.evaluate(async () => {
        const inner = document.querySelector('glass-surface-host-test')!.shadowRoot!.getElementById('inner') as GlassSurface;
        await inner.updateComplete;
        await window.__frames(3);
        return {
          active: inner.activeRenderer,
          css: getComputedStyle(inner).borderTopLeftRadius,
          renderer: window.__fake!.calls.byHost.inner?.radius,
        };
      });

    test('a setting attribute on a shadow host reaches the surface in its shadow root, and follows live changes (G3)', async () => {
      await mountNamed('<glass-surface-host-test style="display:block;width:200px;height:60px"></glass-surface-host-test>');
      expect((await innerState()).active).toBe('css');
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.setAttribute('renderer', 'svg'));
      expect((await innerState()).active).toBe('svg');
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.setAttribute('renderer', 'css'));
      expect((await innerState()).active).toBe('css');
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.setAttribute('renderer', 'svg'));
      expect((await innerState()).active).toBe('svg');
      // Removing the attribute falls through to the next level (here the default).
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.removeAttribute('renderer'));
      expect((await innerState()).active).toBe('css');
    });

    test('a platform switch on a shadow host moves the radius of the surface inside, in the host and in the renderer (G7)', async () => {
      await mountNamed('<glass-surface-host-test platform="ios" renderer="svg" style="display:block;width:200px;height:60px"></glass-surface-host-test>');
      expect(await innerState()).toEqual({ active: 'svg', css: '12px', renderer: 12 });
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.setAttribute('platform', 'macos'));
      expect(await innerState()).toEqual({ active: 'svg', css: '6px', renderer: 6 });
      await page.evaluate(() => document.querySelector('glass-surface-host-test')!.setAttribute('platform', 'ios'));
      expect(await innerState()).toEqual({ active: 'svg', css: '12px', renderer: 12 });
    });

    test('radius: a px number and capsule still work, an invalid value or a non-radius token name warns and uses capsule', async () => {
      await mountNamed(
        `<glass-surface id="n" radius="14" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="c" radius="capsule" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="bad" radius="huge" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="ring" radius="focus-ring" renderer="svg" style="${SIZE}"></glass-surface>` +
          `<glass-surface id="inner" radius="menu-inner" renderer="svg" style="${SIZE}"></glass-surface>`,
      );
      expect((await radiusOf('n')).renderer).toBe(14);
      expect((await radiusOf('c')).renderer).toBe(30);
      for (const id of ['bad', 'ring', 'inner']) expect((await radiusOf(id)).renderer).toBe(30);
      expect(warnings.filter((text) => text.includes('Invalid radius')).length).toBe(3);
    });

    test('a batched renderer gets a last endFrame with count 0 after its last surface is removed or swapped away', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const batched = t.createBatchedRenderer('svg');
        t.registerRenderer(batched);
        t.configure({ renderer: 'svg' });
        await window.__frames(3);
        const attached = batched.counts.at(-1);
        batched.counts.length = 0;
        document.getElementById('a')!.remove();
        await window.__frames(2);
        const removed = [...batched.counts];
        // A swap away from it, with a new surface.
        document.body.insertAdjacentHTML('beforeend', '<glass-surface id="b" style="width:200px;height:60px"></glass-surface>');
        await (document.getElementById('b') as GlassSurface).updateComplete;
        await window.__frames(3);
        const attachedAgain = batched.counts.at(-1);
        batched.counts.length = 0;
        t.configure({ renderer: 'css' });
        await window.__frames(2);
        return { attached, removed, attachedAgain, swapped: [...batched.counts], active: (document.getElementById('b') as GlassSurface).activeRenderer };
      });
      expect(result.attached).toBe(1);
      expect(result.removed.length).toBeGreaterThan(0);
      expect(result.removed.at(-1)).toBe(0);
      expect(result.attachedAgain).toBe(1);
      expect(result.swapped.length).toBeGreaterThan(0);
      expect(result.swapped.at(-1)).toBe(0);
      expect(result.active).toBe('css');
    });

    test('a frame reads every surface first, then writes every surface', async () => {
      await mount(
        `<glass-surface id="a" style="${SIZE}"></glass-surface><glass-surface id="b" style="${SIZE}"></glass-surface><glass-surface id="c" style="${SIZE}"></glass-surface>`,
      );
      const log = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        t.registerRenderer(t.createFakeRenderer('svg'));
        t.configure({ renderer: 'svg' });
        await window.__frames(3);
        window.__log = [];
        const original = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function (this: Element) {
          if (this.localName === 'glass-surface') window.__log.push(`read:${this.id}`);
          return original.call(this);
        };
        // One shared change that makes every surface update in the same frame.
        t.configure({ colorScheme: 'dark' });
        await window.__frames(3);
        return window.__log;
      });
      expect(log).toHaveLength(6);
      const reads = log.slice(0, 3);
      expect(reads.every((entry) => entry.startsWith('read:'))).toBe(true);
      expect(new Set(reads).size).toBe(3);
      expect(log.slice(3)).toEqual(reads.map((entry) => entry.replace('read:', 'write:')));
    });

    test('a pixel ratio change gives the renderer a new update with the new dpr, and the watcher arms again', async () => {
      // Stub the ratio and the `resolution` queries before anything watches them.
      await page.evaluate(() => {
        const state = { value: 1, lists: [] as FakeResolutionList[], set: (_value: number) => {} };
        Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => state.value });
        const original = window.matchMedia.bind(window);
        window.matchMedia = ((query: string) => {
          if (!query.startsWith('(resolution:')) return original(query);
          const list: FakeResolutionList = { media: query, listeners: new Set() };
          state.lists.push(list);
          return {
            media: query,
            matches: true,
            addEventListener: (_type: string, listener: () => void) => list.listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => list.listeners.delete(listener),
          } as unknown as MediaQueryList;
        }) as typeof window.matchMedia;
        state.set = (value: number) => {
          const media = `(resolution: ${state.value}dppx)`;
          state.value = value;
          for (const list of state.lists.filter((item) => item.media === media)) for (const listener of [...list.listeners]) listener();
        };
        window.__dpr = state;
      });
      await mount(`<glass-surface id="a" renderer="svg" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const fake = t.createFakeRenderer('svg');
        t.registerRenderer(fake);
        await window.__frames(3);
        const armed = () => window.__dpr.lists.filter((list) => list.listeners.size > 0).map((list) => list.media);
        const first = { dpr: fake.calls.lastParams?.dpr, armed: armed() };
        const updates = fake.calls.update;
        window.__dpr.set(2);
        await window.__frames(3);
        const second = { dpr: fake.calls.lastParams?.dpr, armed: armed(), updated: fake.calls.update > updates };
        window.__dpr.set(3);
        await window.__frames(3);
        const third = { dpr: fake.calls.lastParams?.dpr, armed: armed() };
        return { first, second, third };
      });
      expect(result.first).toEqual({ dpr: 1, armed: ['(resolution: 1dppx)'] });
      expect(result.second).toEqual({ dpr: 2, armed: ['(resolution: 2dppx)'], updated: true });
      expect(result.third).toEqual({ dpr: 3, armed: ['(resolution: 3dppx)'] });
    });

    if (engine === 'chromium') {
      test('real device pixel ratio emulation reaches the renderer as dpr', async () => {
        await mount(`<glass-surface id="a" renderer="svg" style="${SIZE}"></glass-surface>`);
        await page.evaluate(async () => {
          const t = window.glassSurfaceTest;
          window.__fake = t.createFakeRenderer('svg');
          t.registerRenderer(window.__fake);
          await window.__frames(3);
        });
        const before = await page.evaluate(() => window.__fake!.calls.lastParams?.dpr);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 2, mobile: false });
        const after = await page.evaluate(async () => {
          await window.__frames(4);
          return { dpr: window.__fake!.calls.lastParams?.dpr, real: window.devicePixelRatio };
        });
        expect(before).toBe(1);
        expect(after).toEqual({ dpr: 2, real: 2 });
      });
    }

    test('renderer styles are adopted on attach and removed on swap and disconnect', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        t.registerRenderer(t.createFakeRenderer('svg', false, t.fakeStyles));
        const a = document.getElementById('a') as GlassSurface;
        const sheets = () => {
          const text = [...a.shadowRoot!.adoptedStyleSheets].map((sheet) => [...sheet.cssRules].map((rule) => rule.cssText).join('')).join('');
          return { css: text.includes('.lens'), fake: text.includes('fake-sheet-marker'), own: text.includes('.content') };
        };
        const settle = async () => {
          await a.updateComplete;
          await window.__frames(2);
          return sheets();
        };
        const out: Record<string, unknown> = { start: sheets() };
        t.configure({ renderer: 'svg' });
        out.toFake = await settle();
        t.configure({ renderer: 'css' });
        out.toCss = await settle();
        t.configure({ renderer: 'svg' });
        await settle();
        a.remove();
        out.removed = sheets();
        return out;
      });
      expect(result.start).toEqual({ css: true, fake: false, own: true });
      expect(result.toFake).toEqual({ css: false, fake: true, own: true });
      expect(result.toCss).toEqual({ css: true, fake: false, own: true });
      expect(result.removed).toEqual({ css: false, fake: false, own: true });
    });

    // The built-in svg renderer (G9). Blink draws it. WebKit and Firefox report "not supported" and the surface
    // steps down to css, with the same nodes, styles and pixels as a css surface.
    const STRIPES = 'margin:0;background:repeating-linear-gradient(90deg,#e33 0 30px,#33e 30px 60px)';
    const STAGE = 'position:absolute;left:60px;top:60px;width:200px;height:60px';
    const SHOT = { x: 30, y: 30, width: 260, height: 120 };
    // A surface large enough that its middle is out of reach of the bezel and the blur: only the edge may differ.
    const BIG_STAGE = 'position:absolute;left:60px;top:60px;width:240px;height:120px';
    const BIG_SHOT = { x: 30, y: 30, width: 300, height: 180 };
    const BIG_CENTRE = { x: 140, y: 100, width: 80, height: 40 };
    const BIG_BEZEL = { x: 60, y: 90, width: 20, height: 60 };

    /** The refraction pixels of a big svg surface: the same surface with the displacement on and at scale 0. */
    const refractionShots = async (page: Page, dark: boolean) => {
      await page.evaluate((style) => {
        document.body.setAttribute('style', style);
      }, STRIPES);
      await page.evaluate(async (scheme) => {
        window.glassSurfaceTest.configure({ colorScheme: scheme });
        await window.__frames(3);
      }, dark ? ('dark' as const) : ('light' as const));
      await mount(`<glass-surface id="a" renderer="svg" style="${BIG_STAGE}"></glass-surface>`);
      await page.evaluate(() => window.__frames(3));
      const svg = {
        centre: await page.screenshot({ clip: BIG_CENTRE }),
        bezel: await page.screenshot({ clip: BIG_BEZEL }),
      };
      await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        el.shadowRoot!.querySelector('feDisplacementMap')?.setAttribute('scale', '0');
      });
      const flat = {
        centre: await page.screenshot({ clip: BIG_CENTRE }),
        bezel: await page.screenshot({ clip: BIG_BEZEL }),
      };
      return { svg, flat };
    };

    test('svg: the bezel bends the backdrop and the centre of the lens does not (light)', async () => {
      if (engine !== 'chromium') return;
      const { svg, flat } = await refractionShots(page, false);
      expect(svg.bezel.equals(flat.bezel)).toBe(false);
      // A broken or empty map would shift the whole lens.
      expect(svg.centre.equals(flat.centre)).toBe(true);
    });

    test('svg: the bezel bends the backdrop and the centre of the lens does not (dark)', async () => {
      if (engine !== 'chromium') return;
      const { svg, flat } = await refractionShots(page, true);
      expect(svg.bezel.equals(flat.bezel)).toBe(false);
      expect(svg.centre.equals(flat.centre)).toBe(true);
    });

    test('renderer="svg" needs no registration: Blink draws the lens, WebKit and Firefox step down to an identical css surface', async () => {
      await page.evaluate((style) => {
        document.body.setAttribute('style', style);
      }, STRIPES);
      await mount(`<glass-surface id="a" renderer="css" style="${BIG_STAGE}"></glass-surface>`);
      const layerState = () =>
        page.evaluate(() => {
          const el = document.getElementById('a') as GlassSurface;
          const layer = el.shadowRoot!.querySelector<HTMLElement>('.layer')!;
          const filter = el.shadowRoot!.querySelector('filter');
          const lens = layer.querySelector<HTMLElement>('.lens')!;
          const style = getComputedStyle(lens);
          return {
            active: el.activeRenderer,
            html: layer.innerHTML,
            className: layer.className,
            styleAttribute: layer.getAttribute('style'),
            filter: !!filter,
            nodes: layer.querySelectorAll('svg, filter, feImage, feDisplacementMap, canvas').length,
            map: filter?.querySelector('feImage')?.getAttribute('href')?.slice(0, 22) ?? null,
            scale: filter?.querySelector('feDisplacementMap')?.getAttribute('scale') ?? null,
            backdrop: style.backdropFilter || (style as unknown as Record<string, string>).webkitBackdropFilter,
          };
        });
      const setRenderer = (value: string) =>
        page.evaluate(async (renderer) => {
          const el = document.getElementById('a') as GlassSurface;
          el.setAttribute('renderer', renderer);
          await el.updateComplete;
          await window.__frames(3);
        }, value);
      const asCss = await layerState();
      const cssShot = await page.screenshot({ clip: BIG_SHOT });
      await setRenderer('svg');
      const asSvg = await layerState();
      const svgShot = await page.screenshot({ clip: BIG_SHOT });
      const svgCentre = await page.screenshot({ clip: BIG_CENTRE });
      // The same lens with the displacement switched off: the difference is the refraction alone.
      const flatShot = await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        el.shadowRoot!.querySelector('feDisplacementMap')?.setAttribute('scale', '0');
      }).then(() => page.screenshot({ clip: BIG_SHOT }));
      const flatCentre = await page.screenshot({ clip: BIG_CENTRE });
      await setRenderer('css');
      const backToCss = await layerState();
      const backShot = await page.screenshot({ clip: BIG_SHOT });
      expect(asCss).toMatchObject({ active: 'css', filter: false, nodes: 0 });
      expect(asCss.backdrop).not.toContain('url(');
      // Nothing is left behind by the svg renderer.
      expect(backToCss).toEqual(asCss);
      expect(backShot.equals(cssShot)).toBe(true);
      if (engine === 'chromium') {
        // A filter in the surface's own shadow root, with a displacement map, and the lens reads it.
        expect(asSvg).toMatchObject({ active: 'svg', filter: true, map: 'data:image/png;base64,', scale: '24' });
        expect(asSvg.nodes).toBe(4);
        expect(asSvg.backdrop).toContain('url(');
        // The default level is regular: blur 20px, refraction shift 12px (scale is twice the shift).
        expect(asSvg.backdrop).toContain('blur(20px)');
        expect(await page.evaluate(() => window.glassSurfaceTest.engineDetected())).toBe(true);
        // `backdrop-filter: url(#id)` from a shadow root DOES displace pixels in Chromium: the stripes bend near the edge.
        expect(svgShot.equals(cssShot)).toBe(false);
        expect(svgShot.equals(flatShot)).toBe(false);
        // Only the bezel differs: the centre of the lens matches the scale 0 lens, so a broken or empty map fails.
        expect(svgCentre.equals(flatCentre)).toBe(true);
      } else {
        // "Without wrong pixels": the same nodes, styles and pixels as css, and no svg leftovers.
        expect(asSvg).toEqual(asCss);
        expect(svgShot.equals(cssShot)).toBe(true);
      }
    });

    // D: G24a-b. Blur and refraction per level: [blur px, refraction depth px, refraction shift px].
    const SVG_LEVELS = {
      frosted: [40, 10, 6],
      thick: [30, 13, 9],
      regular: [20, 16, 12],
      thin: [10, 22, 16],
      clear: [1, 30, 22],
    } as const;

    /** What the svg lens of surface `a` is drawn with: its blur, the displacement scale and the filter node. */
    const svgLensState = () =>
      page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        const lens = el.shadowRoot!.querySelector<HTMLElement>('.clip .lens')!;
        const filter = el.shadowRoot!.querySelector('filter')!;
        const backdrop = getComputedStyle(lens).backdropFilter;
        return {
          blur: /blur\(([\d.]+)px\)/.exec(backdrop)?.[1] ?? null,
          scale: filter.querySelector('feDisplacementMap')!.getAttribute('scale'),
          href: filter.querySelector('feImage')!.getAttribute('href'),
          node: (window.__filterNode ??= filter) === filter,
        };
      });

    test('svg: the lens blur is the level blur and the displacement scale is twice the level shift, at every level', async () => {
      if (engine !== 'chromium') return;
      for (const [level, [blur, , shift]] of Object.entries(SVG_LEVELS)) {
        await mount(`<glass-surface id="a" renderer="svg" glass-level="${level}" style="${STAGE}"></glass-surface>`);
        await page.waitForTimeout(100);
        expect(await svgLensState()).toMatchObject({ blur: String(blur), scale: String(shift * 2) });
      }
    });

    test('svg: under Reduce Transparency the lens blur is the reduced level blur (30px at least)', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'reduced' }));
      for (const [level, [blur]] of Object.entries(SVG_LEVELS)) {
        await mount(`<glass-surface id="a" renderer="svg" glass-level="${level}" style="${STAGE}"></glass-surface>`);
        await page.waitForTimeout(100);
        expect((await svgLensState()).blur).toBe(String(Math.max(blur, 30)));
      }
    });

    test('svg: the blurred backdrop does not leak outside the rounded corners', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate((style) => {
        document.body.setAttribute('style', style);
      }, STRIPES);
      await mount(`<glass-surface id="a" renderer="svg" radius="40" style="${BIG_STAGE}"></glass-surface>`);
      await page.waitForTimeout(300);
      // The four 6px squares at the outer corners are outside the arc (radius 40) for every pixel in them.
      const corners = [
        { x: 60, y: 60 },
        { x: 294, y: 60 },
        { x: 60, y: 174 },
        { x: 294, y: 174 },
      ].map((origin) => ({ ...origin, width: 6, height: 6 }));
      const shoot = () => Promise.all(corners.map((clip) => page.screenshot({ clip })));
      const withLens = await shoot();
      // The same page without the lens: whatever differs at the corners is the lens drawing outside the shape.
      await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        el.shadowRoot!.querySelector<HTMLElement>('.clip')!.style.display = 'none';
      });
      const withoutLens = await shoot();
      withLens.forEach((shot, index) => expect(shot.equals(withoutLens[index]!)).toBe(true));
    });

    test('svg: a level change in place updates blur, scale and map without a new filter node', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" glass-level="regular" style="${STAGE}"></glass-surface>`);
      await page.waitForTimeout(100);
      const before = await svgLensState();
      expect(before.node).toBe(true);
      expect(before).toMatchObject({ blur: '20', scale: '24' });
      for (const [level, [blur, , shift]] of [['clear', SVG_LEVELS.clear], ['frosted', SVG_LEVELS.frosted]] as const) {
        await page.evaluate(async (next) => {
          document.getElementById('a')!.setAttribute('glass-level', next);
          await (document.getElementById('a') as GlassSurface).updateComplete;
          await window.__frames(3);
        }, level);
        await page.waitForTimeout(300);
        const after = await svgLensState();
        // The same filter node (no re-attach), the new blur and shift, and a map drawn with the new depth.
        expect(after.node).toBe(true);
        expect(after).toMatchObject({ blur: String(blur), scale: String(shift * 2) });
        expect(after.href).not.toBe(before.href);
      }
    });

    test('svg: a level change redraws the map at once, not after the resize settle time', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" glass-level="regular" style="${STAGE}"></glass-surface>`);
      await page.waitForTimeout(400);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        const href = () => el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        const before = href();
        el.setAttribute('glass-level', 'clear');
        await el.updateComplete;
        // Well under the 150 ms settle time of a size change.
        await new Promise((resolve) => setTimeout(resolve, 80));
        return { changed: href() !== before };
      });
      expect(result.changed).toBe(true);
    });

    test('svg: the map is drawn again only when the size or radius changes (after the resize settles)', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface>`);
      await page.waitForTimeout(300);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const filter = () => el.shadowRoot!.querySelector('filter')!;
        const href = () => el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        const first = href();
        // A tint change updates the surface but not the map.
        el.tint = 'rgb(255 0 0 / 0.3)';
        await el.updateComplete;
        await window.__frames(3);
        const tinted = href();
        el.style.width = '220px';
        await window.__frames(3);
        // The new size shows at once (the old map stretches), the new map comes after the settle time.
        const early = { sameMap: href() === first, size: filter().getAttribute('width') };
        await wait(400);
        const wider = href();
        const sizes = filter().getAttribute('width');
        el.setAttribute('radius', '10');
        await el.updateComplete;
        await window.__frames(3);
        await wait(400);
        return { same: tinted === first, early, widerChanged: wider !== first, sizes, radiusChanged: href() !== wider };
      });
      // 220 px plus the overscan on both sides.
      expect(result).toEqual({ same: true, early: { sameMap: true, size: '284' }, widerChanged: true, sizes: '284', radiusChanged: true });
    });

    test('svg: a surface mounted at size 0 gets a map of its real size at once, not after the settle time', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" style="position:absolute;left:60px;top:60px;width:0;height:0"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        const filter = () => el.shadowRoot!.querySelector('filter')!;
        const href = () => el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        await window.__frames(3);
        const hidden = href();
        // A size no other test uses, so the cache cannot answer.
        el.style.width = '237px';
        el.style.height = '61px';
        await window.__frames(3);
        // Well inside the 150 ms settle time: the map must already be the real one.
        return { changed: href() !== hidden, hasMap: !!href(), width: filter().getAttribute('width') };
      });
      // 237 px plus the overscan on both sides.
      expect(result).toEqual({ changed: true, hasMap: true, width: '301' });
    });

    test('svg: a pixel ratio change updates the surface but does not redraw the map', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface>`);
      await page.waitForTimeout(300);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        const href = () => el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        const first = href();
        let dpr = 1;
        Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr });
        let draws = 0;
        const original = HTMLCanvasElement.prototype.toDataURL;
        HTMLCanvasElement.prototype.toDataURL = function (...args) {
          draws++;
          return original.apply(this, args);
        };
        const before = getComputedStyle(el.shadowRoot!.querySelector('.lens')!).backdropFilter;
        dpr = 2;
        // `dirty` forces an update with the new pixel ratio.
        el.tint = 'rgb(0 0 255 / 0.2)';
        await el.updateComplete;
        await window.__frames(3);
        await new Promise((resolve) => setTimeout(resolve, 300));
        HTMLCanvasElement.prototype.toDataURL = original;
        const after = getComputedStyle(el.shadowRoot!.querySelector('.lens')!).backdropFilter;
        return { sameHref: href() === first, draws, filterKept: before === after && after.includes('url(') };
      });
      expect(result).toEqual({ sameHref: true, draws: 0, filterKept: true });
    });

    test('svg: the map follows the layout size, not the scaled on-screen box (scaled ancestor)', async () => {
      if (engine !== 'chromium') return;
      await mount(
        `<div id="wrap" style="position:absolute;left:0;top:0;transform:scale(.5);transform-origin:0 0">` +
          `<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface></div>`,
      );
      await page.waitForTimeout(300);
      const result = await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        const filter = el.shadowRoot!.querySelector('filter')!;
        const image = el.shadowRoot!.querySelector('feImage')!;
        return {
          rectWidth: Math.round(el.getBoundingClientRect().width),
          filter: [filter.getAttribute('width'), filter.getAttribute('height')],
          image: [image.getAttribute('width'), image.getAttribute('height')],
          hasMap: !!image.getAttribute('href'),
        };
      });
      // 200 x 60 plus 2 * 32 overscan, although the box on screen is 100 wide.
      expect(result.rectWidth).toBe(100);
      expect(result.filter).toEqual(['264', '124']);
      expect(result.image).toEqual(['264', '124']);
      expect(result.hasMap).toBe(true);
    });

    test('svg: a press scale on the surface never shrinks the map or the filter', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface>`);
      await page.waitForTimeout(300);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        const sizes = () => {
          const filter = el.shadowRoot!.querySelector('filter')!;
          const image = el.shadowRoot!.querySelector('feImage')!;
          return [filter.getAttribute('width'), filter.getAttribute('height'), image.getAttribute('width'), image.getAttribute('height')].join();
        };
        const seen = new Set<string>([sizes()]);
        const first = el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        el.style.scale = '0.9';
        await window.__frames(3);
        const scaledRect = Math.round(el.getBoundingClientRect().width);
        seen.add(sizes());
        // An update in the middle of the press.
        el.tint = 'rgb(255 0 0 / 0.3)';
        await el.updateComplete;
        await window.__frames(3);
        await new Promise((resolve) => setTimeout(resolve, 300));
        seen.add(sizes());
        const mid = el.shadowRoot!.querySelector('feImage')!.getAttribute('href');
        el.style.removeProperty('scale');
        await window.__frames(3);
        await new Promise((resolve) => setTimeout(resolve, 300));
        seen.add(sizes());
        return { seen: [...seen], scaledRect, sameMap: mid === first && el.shadowRoot!.querySelector('feImage')!.getAttribute('href') === first };
      });
      expect(result.scaledRect).toBe(180);
      expect(result.seen).toEqual(['264,124,264,124']);
      expect(result.sameMap).toBe(true);
    });

    test('svg: under a CSP without img-src data: the lens keeps the css look, shows no shift and is not marked broken', async () => {
      if (engine !== 'chromium') return;
      const csp = "default-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self'";
      await page.route('http://glass.test/**', async (route) => {
        await route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': csp }, body: '<!doctype html><html><body></body></html>' });
      });
      await page.goto('http://glass.test/');
      await page.addScriptTag({ content: code });
      await page.evaluate((style) => {
        document.body.setAttribute('style', style);
      }, STRIPES);
      await mount(`<glass-surface id="a" renderer="svg" style="${BIG_STAGE}"></glass-surface>`);
      await page.waitForTimeout(500);
      const result = await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        return {
          active: el.activeRenderer,
          backdrop: getComputedStyle(el.shadowRoot!.querySelector('.lens')!).backdropFilter,
          filterProperty: el.shadowRoot!.querySelector<HTMLElement>('.layer')!.style.getPropertyValue('--_glass-svg-filter'),
        };
      });
      expect(result.active).toBe('svg');
      expect(result.backdrop).not.toContain('url(');
      expect(result.filterProperty).toBe('');
      // No shift: the surface looks like the same lens with the displacement off (and without any filter).
      const shot = await page.screenshot({ clip: BIG_SHOT });
      await page.evaluate(() => {
        const el = document.getElementById('a') as GlassSurface;
        el.shadowRoot!.querySelector('feDisplacementMap')?.setAttribute('scale', '0');
      });
      expect((await page.screenshot({ clip: BIG_SHOT })).equals(shot)).toBe(true);
      // svg did not mark itself broken (no `[glass]` error).
      expect(errors.some((text) => text.includes('[glass]') && !text.includes('Content Security Policy'))).toBe(false);
      expect(warnings.some((text) => text.includes('img-src data:'))).toBe(true);
    });

    test('svg: a surface far larger than the map cap gets a capped map, and the other surfaces are not affected', async () => {
      if (engine !== 'chromium') return;
      await mount(
        `<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface>` +
          `<glass-surface id="huge" renderer="svg" style="position:absolute;left:0;top:300px;width:20000px;height:60px"></glass-surface>`,
      );
      await page.evaluate(() => window.__frames(4));
      const result = await page.evaluate(async () => {
        const read = (id: string) => {
          const el = document.getElementById(id) as GlassSurface;
          const image = el.shadowRoot!.querySelector('feImage');
          const png = new Image();
          png.src = image?.getAttribute('href') ?? '';
          return {
            active: el.activeRenderer,
            backdrop: getComputedStyle(el.shadowRoot!.querySelector('.lens')!).backdropFilter,
            href: image?.getAttribute('href') ?? null,
            width: image?.getAttribute('width') ?? null,
            png,
          };
        };
        const huge = read('huge');
        await huge.png.decode().catch(() => {});
        return {
          a: read('a').active,
          hugeActive: huge.active,
          hugeFilter: huge.backdrop.includes('url('),
          hugeHasMap: !!huge.href?.startsWith('data:image/png'),
          hugeCssWidth: huge.width,
          hugePixels: [huge.png.naturalWidth, huge.png.naturalHeight],
        };
      });
      expect(result.a).toBe('svg');
      expect(result.hugeActive).toBe('svg');
      expect(errors.some((text) => text.includes('[glass]'))).toBe(false);
      // The map is capped (per side), and the filter still covers the whole surface in CSS px.
      expect(result.hugeCssWidth).toBe('20064');
      if (result.hugeFilter) {
        expect(result.hugeHasMap).toBe(true);
        expect(Math.max(...result.hugePixels)).toBeLessThanOrEqual(2048);
      }
    });

    test('svg: a map that cannot be made gives that surface the plain css look, never an error, and a new surface still gets the lens', async () => {
      if (engine !== 'chromium') return;
      await mount(`<glass-surface id="a" renderer="svg" style="${STAGE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const lensOf = (id: string) => document.getElementById(id) as GlassSurface;
        const backdrop = (id: string) => getComputedStyle(lensOf(id).shadowRoot!.querySelector('.lens')!).backdropFilter;
        // A size no other surface has: a map of a known size comes from the cache and is never drawn.
        const add = async (id: string, width = 200) => {
          const el = document.createElement('glass-surface') as GlassSurface;
          el.id = id;
          el.setAttribute('renderer', 'svg');
          el.setAttribute('style', `position:absolute;left:60px;top:200px;width:${width}px;height:60px`);
          document.body.append(el);
          await el.updateComplete;
          await window.__frames(3);
        };
        const original = HTMLCanvasElement.prototype.toDataURL;
        HTMLCanvasElement.prototype.toDataURL = () => 'data:,';
        await add('failing', 210);
        const failing = { active: lensOf('failing').activeRenderer, backdrop: backdrop('failing') };
        HTMLCanvasElement.prototype.toDataURL = original;
        // The failed surface tries again on its next size change.
        lensOf('failing').style.width = '230px';
        await window.__frames(3);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const retried = backdrop('failing');
        await add('fresh');
        return { failing, retried, fresh: { active: lensOf('fresh').activeRenderer, backdrop: backdrop('fresh') }, a: backdrop('a') };
      });
      expect(result.failing.active).toBe('svg');
      expect(result.failing.backdrop).not.toContain('url(');
      // The default level (regular) blur, not the old fixed 8px.
      expect(result.failing.backdrop).toContain('blur(20px)');
      expect(result.retried).toContain('url(');
      expect(result.fresh).toMatchObject({ active: 'svg' });
      expect(result.fresh.backdrop).toContain('url(');
      expect(result.a).toContain('url(');
      expect(errors.some((text) => text.includes('[glass]'))).toBe(false);
    });

    test('svg: switching css to svg and back while an animation runs keeps the node, its children and the run', async () => {
      if (engine !== 'chromium') return;
      await mount(
        `<glass-glass-motion-test id="w"><glass-surface id="s" style="${SIZE}"><span id="child">Hi</span></glass-surface></glass-glass-motion-test>`,
      );
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const wrap = document.getElementById('w') as GlassGlassMotionTest;
        const surface = document.getElementById('s') as GlassSurface;
        const child = document.getElementById('child')!;
        const press = wrap.motion.run('press', { x: 300 }, { target: surface });
        const web = surface.animate([{ outlineOffset: '0px' }, { outlineOffset: '20px' }], { duration: 1500, easing: 'linear' });
        await window.__frames(2);
        const attributes = surface.getAttributeNames().join();
        const snapshot = () => ({
          running: wrap.motion.isRunning(),
          active: surface.activeRenderer,
          filter: !!surface.shadowRoot!.querySelector('filter'),
          x: wrap.motion.current('x', surface) ?? -1,
          velocity: wrap.motion.velocity('x', surface),
          webInList: surface.getAnimations().includes(web),
          webState: web.playState,
          webTime: Number(web.currentTime ?? -1),
        });
        const before = snapshot();
        t.configure({ renderer: 'svg' });
        const toSvg = snapshot();
        await window.__frames(3);
        const midSvg = snapshot();
        t.configure({ renderer: 'css' });
        const toCss = snapshot();
        await window.__frames(2);
        const midCss = snapshot();
        const finished = await press;
        await web.finished;
        return {
          before,
          toSvg,
          midSvg,
          toCss,
          midCss,
          finished,
          end: wrap.motion.current('x', surface),
          sameSurface: wrap.firstElementChild === surface,
          sameChild: surface.firstElementChild === child && child.isConnected,
          sameAttributes: surface.getAttributeNames().join() === attributes,
        };
      });
      expect(result.before).toMatchObject({ running: true, active: 'css', filter: false });
      expect(result.toSvg).toMatchObject({ running: true, active: 'svg', filter: true });
      expect(result.midSvg).toMatchObject({ running: true, active: 'svg', filter: true });
      expect(result.toCss).toMatchObject({ running: true, active: 'css', filter: false });
      expect(result.midCss).toMatchObject({ running: true, active: 'css', filter: false });
      const samples = [result.before, result.toSvg, result.midSvg, result.toCss, result.midCss];
      expect(samples[0]!.x).toBeGreaterThan(0);
      for (const [i, sample] of samples.entries()) {
        expect(sample.velocity).toBeGreaterThan(0);
        expect(sample.webInList).toBe(true);
        expect(sample.webState).toBe('running');
        if (i > 0) {
          expect(sample.x).toBeGreaterThanOrEqual(samples[i - 1]!.x);
          expect(sample.webTime).toBeGreaterThanOrEqual(samples[i - 1]!.webTime);
        }
      }
      expect(result.finished).toBe(true);
      expect(result.end).toBe(300);
      expect(result.sameSurface && result.sameChild && result.sameAttributes).toBe(true);
    });

    test('a renderer whose update throws is not given an endFrame, and the surface steps down to css', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const broken = t.createUpdateThrowingRenderer('svg');
        t.registerRenderer(broken);
        t.configure({ renderer: 'svg' });
        await window.__frames(6);
        return { counts: { ...broken.counts }, active: (document.getElementById('a') as GlassSurface).activeRenderer };
      });
      expect(result.counts).toEqual({ update: 1, endFrame: 0 });
      expect(result.active).toBe('css');
      expect(errors.some((text) => text.includes('[glass]'))).toBe(true);
    });

    // The decided look (D: G8b-a..d, Q7), written out on purpose: not read from the token file.
    const LEVEL_LOOK = {
      // light: [normal, Increase Contrast, Reduce Transparency, both]
      frosted: { blur: 40, light: [0.92, 1, 0.92, 1], dim: false },
      thick: { blur: 30, light: [0.7, 1, 0.86, 1], dim: false },
      regular: { blur: 20, light: [0.48, 1, 0.86, 1], dim: false },
      thin: { blur: 10, light: [0.25, 0.85, 0.86, 0.86], dim: false },
      clear: { blur: 1, light: [0.03, 0.63, 0.86, 0.86], dim: true },
    } as const;
    const LEVEL_NAMES = ['frosted', 'thick', 'regular', 'thin', 'clear'] as const;

    /** `rgba(255, 255, 255, a)` as the browser prints it (`rgb(...)` when the alpha is 1). */
    const white = (alpha: number): string => (alpha === 1 ? 'rgb(255, 255, 255)' : `rgba(255, 255, 255, ${alpha})`);

    /** Reads what a surface draws: blur, tint, dim, rim, shadow and content styles. */
    async function look(id: string) {
      return page.evaluate((surfaceId) => {
        const el = document.getElementById(surfaceId) as GlassSurface;
        const root = el.shadowRoot!;
        const layer = root.querySelector<HTMLElement>('.layer')!;
        const lens = getComputedStyle(root.querySelector('.lens')!);
        const rim = root.querySelector('.rim')!;
        const content = getComputedStyle(root.querySelector('.content')!);
        return {
          filter: lens.backdropFilter || (lens as unknown as Record<string, string>).webkitBackdropFilter,
          tint: lens.backgroundColor,
          dim: getComputedStyle(root.querySelector('.dim')!).backgroundColor,
          layerShadow: getComputedStyle(layer).boxShadow,
          rimShadow: getComputedStyle(rim).boxShadow,
          rimBorder: `${getComputedStyle(rim).borderTopWidth} ${getComputedStyle(rim).borderTopStyle} ${getComputedStyle(rim).borderTopColor}`,
          layerWidth: layer.getBoundingClientRect().width,
          rimBefore: getComputedStyle(rim, '::before').display,
          fontWeight: content.fontWeight,
          color: content.color,
          classes: [...layer.classList],
        };
      }, id);
    }

    /** Stubs `(prefers-reduced-transparency: reduce)`: Playwright cannot emulate it. Real queries stay real. */
    async function stubReducedTransparency(): Promise<void> {
      await page.evaluate(() => {
        const real = window.matchMedia.bind(window);
        const listeners = new Set<EventListenerOrEventListenerObject>();
        const state = {
          value: false,
          set(value: boolean) {
            state.value = value;
            for (const listener of [...listeners]) {
              if (typeof listener === 'function') listener(new Event('change'));
              else listener.handleEvent(new Event('change'));
            }
          },
        };
        window.__reducedTransparency = state;
        window.matchMedia = (query: string) => {
          if (!query.includes('prefers-reduced-transparency')) return real(query);
          return {
            media: query,
            get matches() {
              return state.value;
            },
            addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => listeners.add(listener),
            removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => listeners.delete(listener),
          } as unknown as MediaQueryList;
        };
      });
    }

    const levelSurfaces = LEVEL_NAMES.map((level) => `<glass-surface id="${level}" glass-level="${level}" style="${SIZE}">Hi</glass-surface>`).join('');

    test('every level sets its blur, tint and dim; only clear dims', async () => {
      await mount(levelSurfaces);
      for (const level of LEVEL_NAMES) {
        const result = await look(level);
        const expected = LEVEL_LOOK[level];
        expect(result.filter).toContain(`blur(${expected.blur}px)`);
        expect(result.tint).toBe(white(expected.light[0]));
        expect(result.dim).toBe(expected.dim ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0)');
        expect(result.layerShadow).not.toBe('none');
        expect(result.classes).not.toContain('more-contrast');
      }
      // Dark: the dark tint colour and alphas.
      await page.evaluate(async () => {
        for (const el of document.querySelectorAll<GlassSurface>('glass-surface')) el.setAttribute('color-scheme', 'dark');
        await window.__frames(3);
      });
      expect((await look('regular')).tint).toBe('rgba(24, 24, 28, 0.52)');
      expect((await look('clear')).tint).toBe('rgba(24, 24, 28, 0.04)');
      expect((await look('clear')).dim).toBe('rgba(0, 0, 0, 0.35)');
    });

    test('the level resolves component, then area, then global, then default', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const blur = async () => (await look('a')).filter;
      const settle = () =>
        page.evaluate(async () => {
          await (document.getElementById('a') as GlassSurface).updateComplete;
          await window.__frames(3);
        });
      expect(await blur()).toContain('blur(20px)');
      await page.evaluate(() => window.glassSurfaceTest.configure({ glassLevel: 'thin' }));
      await settle();
      expect(await blur()).toContain('blur(10px)');
      await page.evaluate(() => {
        const area = document.createElement('glass-config');
        area.setAttribute('glass-level', 'thick');
        const a = document.getElementById('a')!;
        a.replaceWith(area);
        area.append(a);
      });
      await settle();
      expect(await blur()).toContain('blur(30px)');
      await page.evaluate(() => (document.getElementById('a') as GlassSurface).setAttribute('glass-level', 'frosted'));
      await settle();
      expect(await blur()).toContain('blur(40px)');
      await page.evaluate(() => {
        (document.getElementById('a') as GlassSurface).glassLevel = 'clear';
      });
      await settle();
      expect(await blur()).toContain('blur(1px)');
      // An invalid level falls through to the next level.
      await page.evaluate(() => (document.getElementById('a') as GlassSurface).setAttribute('glass-level', 'nope'));
      await settle();
      expect(await blur()).toContain('blur(30px)');
    });

    test('tint still works at every level, and the level tint is replaced by it', async () => {
      await mount(
        LEVEL_NAMES.map((level) => `<glass-surface id="${level}" glass-level="${level}" tint="rgb(255 0 0 / 0.5)" style="${SIZE}">Hi</glass-surface>`).join(''),
      );
      for (const level of LEVEL_NAMES) {
        const result = await look(level);
        expect(result.tint).toBe('rgba(255, 0, 0, 0.5)');
        expect(result.filter).toContain(`blur(${LEVEL_LOOK[level].blur}px)`);
      }
    });

    test('a custom tint is layered over the contrast tint, so Increase Contrast stays near-solid', async () => {
      await mount(
        `<glass-surface id="clear" glass-level="clear" tint="rgb(255 0 0 / 0.1)" style="${SIZE}">Hi</glass-surface>`,
      );
      await page.evaluate(() => window.glassSurfaceTest.configure({ contrast: 'more' }));
      await frames();
      const tint = await page.evaluate(() => {
        const layer = (document.getElementById('clear') as GlassSurface).shadowRoot!.querySelector<HTMLElement>('.layer')!;
        return layer.style.getPropertyValue('--_glass-tint');
      });
      expect(tint).toBe('linear-gradient(rgb(255 0 0 / 0.1), rgb(255 0 0 / 0.1)), var(--glass-material-clear-tint-contrast)');
    });

    test('the Increase Contrast border is a real border, survives forced colours and keeps the size', async () => {
      await mount(levelSurfaces);
      const before = (await look('regular')).layerWidth;
      await page.evaluate(() => window.glassSurfaceTest.configure({ contrast: 'more' }));
      await frames();
      expect((await look('regular')).layerWidth).toBe(before);
      await page.emulateMedia({ forcedColors: 'active' });
      try {
        await frames();
        const forced = await look('regular');
        expect(forced.rimBorder).toMatch(/^2px solid /);
        expect(forced.rimBorder).not.toContain('rgba(0, 0, 0, 0)');
      } finally {
        await page.emulateMedia({ forcedColors: 'none' });
      }
    });

    test('pressed shows the glow and pressOrigin moves it; the default origin is the centre', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const glow = () =>
        page.evaluate(async () => {
          const el = document.getElementById('a') as GlassSurface;
          await el.updateComplete;
          await window.__frames(3);
          // The glow fades in over a motion token; let it finish.
          await new Promise((resolve) => setTimeout(resolve, 700));
          const layer = el.shadowRoot!.querySelector<HTMLElement>('.layer')!;
          return {
            opacity: getComputedStyle(layer.querySelector('.glow')!).opacity,
            x: layer.style.getPropertyValue('--_glass-press-x'),
            y: layer.style.getPropertyValue('--_glass-press-y'),
          };
        });
      expect((await glow()).opacity).toBe('0');
      await page.evaluate(() => {
        (document.getElementById('a') as GlassSurface).pressed = true;
      });
      expect(await glow()).toEqual({ opacity: '1', x: '100px', y: '30px' });
      await page.evaluate(() => {
        (document.getElementById('a') as GlassSurface).pressOrigin = { x: 10, y: 20 };
      });
      expect(await glow()).toEqual({ opacity: '1', x: '10px', y: '20px' });
      await page.evaluate(() => {
        (document.getElementById('a') as GlassSurface).pressed = false;
      });
      expect((await glow()).opacity).toBe('0');
    });

    // The dim and the press glow in the svg renderer: the same nodes, tokens and pixels as css (D: G8b-d, Q30).
    const DARK_BACKDROP = 'margin:0;background:#303030';

    /** The mean colour of a screenshot, as `[r, g, b]`. */
    const meanColour = (shot: Buffer) =>
      page.evaluate(async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        const sum = [0, 0, 0];
        for (let index = 0; index < data.length; index += 4) for (let channel = 0; channel < 3; channel++) sum[channel]! += data[index + channel]!;
        return sum.map((value) => value / (data.length / 4));
      }, shot.toString('base64'));

    /** Sets the renderer of surface `a` and waits until it is drawn. */
    const useRenderer = (renderer: string) =>
      page.evaluate(async (value) => {
        const el = document.getElementById('a') as GlassSurface;
        el.setAttribute('renderer', value);
        await el.updateComplete;
        await window.__frames(4);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }, renderer);

    /** Presses surface `a` (origin in px, or the centre) and waits until the glow fade is over. */
    const pressSurface = (origin: { x: number; y: number } | null, pressed = true) =>
      page.evaluate(
        async ({ at, on }) => {
          const el = document.getElementById('a') as GlassSurface;
          el.pressOrigin = at;
          el.pressed = on;
          await el.updateComplete;
          await window.__frames(3);
          await new Promise((resolve) => setTimeout(resolve, 700));
        },
        { at: origin, on: pressed },
      );

    /** What the layer of surface `a` holds: its children by class, and what the dim and the glow draw. */
    const layerParts = () =>
      page.evaluate(() => {
        const layer = (document.getElementById('a') as GlassSurface).shadowRoot!.querySelector<HTMLElement>('.layer')!;
        const dim = layer.querySelector('.dim');
        const glow = layer.querySelector('.glow');
        const children = [...layer.children].map((child) => child.getAttribute('class') ?? child.tagName.toLowerCase());
        return {
          children,
          dim: dim ? getComputedStyle(dim).backgroundColor : null,
          glowOpacity: glow ? Number(getComputedStyle(glow).opacity) : null,
          glowImage: glow ? getComputedStyle(glow).backgroundImage.slice(0, 15) : null,
          glowRadius: glow ? getComputedStyle(glow).borderTopLeftRadius : null,
          layerRadius: getComputedStyle(layer).borderTopLeftRadius,
        };
      });

    test('svg: the clear level draws the 35% dim above the backdrop and below the content, like css', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate((style) => document.body.setAttribute('style', style), DARK_BACKDROP);
      await mount(`<glass-surface id="a" renderer="css" glass-level="clear" style="${BIG_STAGE}">Hi</glass-surface>`);
      await useRenderer('css');
      const css = { parts: await layerParts(), shot: await page.screenshot({ clip: BIG_CENTRE }) };
      await useRenderer('svg');
      const svg = { parts: await layerParts(), shot: await page.screenshot({ clip: BIG_CENTRE }) };
      expect(svg.parts.children).toEqual(['clip', 'dim', 'glow', 'rim', 'svg']);
      expect(svg.parts.dim).toBe('rgba(0, 0, 0, 0.35)');
      expect(svg.parts.dim).toBe(css.parts.dim);
      // The dim sits in the layer, which is behind the content.
      expect(await page.evaluate(() => (document.getElementById('a') as GlassSurface).shadowRoot!.querySelector('.layer + .content') !== null)).toBe(true);
      // Pixels: 0x30 backdrop plus 3% white is about 54, then 35% black makes about 35. Without the dim it would stay near 54.
      const [red] = await meanColour(svg.shot);
      expect(red).toBeGreaterThan(30);
      expect(red).toBeLessThan(42);
      expect(svg.shot.equals(css.shot)).toBe(true);
      // The other levels have no dim.
      await page.evaluate(() => ((document.getElementById('a') as GlassSurface).glassLevel = 'regular'));
      await page.evaluate(() => window.__frames(4));
      expect((await layerParts()).dim).toBe('rgba(0, 0, 0, 0)');
    });

    test('svg: pressed shows the glow at the press origin, clipped to the rounded corners, like css', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate((style) => document.body.setAttribute('style', style), DARK_BACKDROP);
      await mount(`<glass-surface id="a" renderer="css" radius="40" style="${BIG_STAGE}">Hi</glass-surface>`);
      const left = { x: 80, y: 90, width: 20, height: 20 };
      const right = { x: 260, y: 90, width: 20, height: 20 };
      const shots = async () => ({
        left: await meanColour(await page.screenshot({ clip: left })),
        right: await meanColour(await page.screenshot({ clip: right })),
        centre: await page.screenshot({ clip: BIG_CENTRE }),
        all: await page.screenshot({ clip: BIG_SHOT }),
      });
      await pressSurface({ x: 20, y: 60 });
      await useRenderer('css');
      const css = { parts: await layerParts(), ...(await shots()) };
      await useRenderer('svg');
      const svg = { parts: await layerParts(), ...(await shots()) };
      expect(css.parts.glowOpacity).toBe(1);
      expect(svg.parts.glowOpacity).toBe(1);
      expect(svg.parts.glowImage).toBe(css.parts.glowImage);
      expect(svg.parts.glowRadius).toBe(svg.parts.layerRadius);
      // The glow is centred near the left, so the left probe is lighter than the right one, and both are lighter than the bare backdrop.
      expect(svg.left[0]!).toBeGreaterThan(svg.right[0]! + 4);
      expect(svg.right[0]!).toBeGreaterThan(0x30);
      expect(svg.centre.equals(css.centre)).toBe(true);
      // Released: the glow is gone.
      await pressSurface(null, false);
      const released = await layerParts();
      expect(released.glowOpacity).toBe(0);
      expect((await meanColour(await page.screenshot({ clip: left })))[0]!).toBeLessThan(svg.left[0]! - 4);
    });

    test('svg: the glow and the dim follow a live renderer switch, also while pressed, and leave no extra nodes', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate((style) => document.body.setAttribute('style', style), DARK_BACKDROP);
      await mount(`<glass-surface id="a" renderer="css" glass-level="clear" style="${BIG_STAGE}">Hi</glass-surface>`);
      await pressSurface({ x: 30, y: 30 });
      const seen: Awaited<ReturnType<typeof layerParts>>[] = [];
      for (const renderer of ['svg', 'css', 'svg', 'css']) {
        await useRenderer(renderer);
        seen.push(await layerParts());
      }
      for (const parts of seen) {
        expect(parts.children.filter((name) => name === 'dim')).toHaveLength(1);
        expect(parts.children.filter((name) => name === 'glow')).toHaveLength(1);
        expect(parts.dim).toBe('rgba(0, 0, 0, 0.35)');
        expect(parts.glowOpacity).toBe(1);
      }
      expect(seen[1]!.children).toEqual(['lens', 'dim', 'glow', 'rim']);
      // A level change on a live svg surface changes the dim in place.
      await useRenderer('svg');
      await page.evaluate(() => ((document.getElementById('a') as GlassSurface).glassLevel = 'thin'));
      await page.evaluate(() => window.__frames(4));
      expect((await layerParts()).dim).toBe('rgba(0, 0, 0, 0)');
      await page.evaluate(() => ((document.getElementById('a') as GlassSurface).glassLevel = 'clear'));
      await page.evaluate(() => window.__frames(4));
      expect((await layerParts()).dim).toBe('rgba(0, 0, 0, 0.35)');
    });

    test('svg: Reduce Transparency and Increase Contrast have no dim and keep the glow, like css', async () => {
      if (engine !== 'chromium') return;
      await page.evaluate((style) => document.body.setAttribute('style', style), DARK_BACKDROP);
      await mount(`<glass-surface id="a" renderer="css" glass-level="clear" style="${BIG_STAGE}">Hi</glass-surface>`);
      await pressSurface({ x: 30, y: 30 });
      for (const config of [{ transparency: 'reduced' }, { contrast: 'more' }, { transparency: 'reduced', contrast: 'more' }] as const) {
        await page.evaluate(async (value) => {
          window.glassSurfaceTest.resetConfig();
          window.glassSurfaceTest.configure(value);
          await window.__frames(4);
        }, config);
        await useRenderer('css');
        const css = { parts: await layerParts(), shot: await page.screenshot({ clip: BIG_CENTRE }) };
        await useRenderer('svg');
        const svg = { parts: await layerParts(), shot: await page.screenshot({ clip: BIG_CENTRE }) };
        expect(svg.parts.dim).toBe('rgba(0, 0, 0, 0)');
        expect(svg.parts.glowOpacity).toBe(css.parts.glowOpacity);
        expect(svg.parts.glowOpacity).toBe(1);
        expect(svg.shot.equals(css.shot)).toBe(true);
      }
    });

    test('a property named like a setting does not break the surface: `el.motion = "none"` then pressing works', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const result = await page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface & Record<string, unknown>;
        const errors: string[] = [];
        window.addEventListener('error', (event) => errors.push(event.message));
        window.addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)));
        el.motion = 'none';
        el.pressed = true;
        await el.updateComplete;
        await window.__frames(3);
        // The expando is not the setting, so the glow still fades in (it does not jump) and reaches full.
        const early = Number(getComputedStyle(el.shadowRoot!.querySelector('.glow')!).opacity);
        await new Promise((resolve) => setTimeout(resolve, 700));
        const glow = Number(getComputedStyle(el.shadowRoot!.querySelector('.glow')!).opacity);
        return { errors, early, glow, attribute: el.getAttribute('motion'), own: Object.getOwnPropertyDescriptor(el, 'motion')?.value };
      });
      expect(result.errors).toEqual([]);
      expect(result.early).toBeLessThan(1);
      expect(result.glow).toBe(1);
      // Without a property of its own the name is a plain expando: the `motion` setting is still the attribute.
      expect(result.own).toBe('none');
      expect(result.attribute).toBeNull();
    });

    test('no public member of the surface or the backdrop shares a name with a setting, unless it is that setting', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface><glass-backdrop id="b"></glass-backdrop>`);
      const clashes = await page.evaluate(() => {
        const settings = window.glassSurfaceTest.settingNames();
        const found: string[] = [];
        for (const id of ['a', 'b']) {
          const el = document.getElementById(id)!;
          // Reactive properties that are the setting itself (`renderer`, `glassLevel`, `platform`) are fine.
          const reactive = new Set<string>((el.constructor as unknown as { elementProperties: Map<string, unknown> }).elementProperties.keys());
          const names = new Set<string>(Object.getOwnPropertyNames(el));
          for (let proto = Object.getPrototypeOf(el); proto && proto !== HTMLElement.prototype; proto = Object.getPrototypeOf(proto)) {
            for (const name of Object.getOwnPropertyNames(proto)) names.add(name);
          }
          for (const name of names) if (settings.includes(name) && !reactive.has(name)) found.push(`${el.localName}.${name}`);
        }
        return found;
      });
      expect(clashes).toEqual([]);
    });

    /** Presses surface `a` and reports, right after the update, whether the glow still runs and where it is. */
    const pressNow = () =>
      page.evaluate(async () => {
        const el = document.getElementById('a') as GlassSurface;
        el.pressed = true;
        await el.updateComplete;
        const glow = getComputedStyle(el.shadowRoot!.querySelector('.glow')!);
        // The controller is private. A run is a Web Animation on the host, so it shows as an animation there.
        return { running: el.getAnimations().length > 0, opacity: Number(glow.opacity) };
      });

    test('press glow: `motion="none"` and `motion-press="none"` make it jump, the default fades', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const fading = await pressNow();
      expect(fading.running).toBe(true);
      expect(fading.opacity).toBeLessThan(1);
      await mount(`<glass-surface id="a" motion="none" style="${SIZE}">Hi</glass-surface>`);
      expect(await pressNow()).toEqual({ running: false, opacity: 1 });
      await mount(`<glass-surface id="a" motion-press="none" style="${SIZE}">Hi</glass-surface>`);
      expect(await pressNow()).toEqual({ running: false, opacity: 1 });
    });

    test('press glow: Reduce Motion still fades it (a fade is allowed) and ends at full glow', async () => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      expect((await pressNow()).running).toBe(true);
      await page.waitForTimeout(700);
      expect(await page.evaluate(() => getComputedStyle(document.getElementById('a')!.shadowRoot!.querySelector('.glow')!).opacity)).toBe('1');
    });

    test('Increase Contrast sets the more-contrast custom state on the surface and clears it again', async () => {
      await mount(`<glass-surface id="a" style="${SIZE}">Hi</glass-surface>`);
      const state = () =>
        page.evaluate(async () => {
          await window.__frames(3);
          const el = document.getElementById('a')!;
          return { on: el.matches(':state(more-contrast)'), weight: getComputedStyle(el.shadowRoot!.querySelector('.content')!).fontWeight };
        });
      expect(await state()).toEqual({ on: false, weight: '400' });
      await page.evaluate(() => window.glassSurfaceTest.configure({ contrast: 'more' }));
      expect(await state()).toEqual({ on: true, weight: '700' });
      await page.evaluate(() => window.glassSurfaceTest.resetConfig());
      expect((await state()).on).toBe(false);
    });

    /** What each mode must draw for every level (light scheme). */
    async function expectMode(mode: 'reduced' | 'contrast' | 'both'): Promise<void> {
      for (const level of LEVEL_NAMES) {
        const result = await look(level);
        const look_ = LEVEL_LOOK[level];
        const reducedBlur = Math.max(look_.blur, 30);
        if (mode === 'contrast') expect(result.filter).toContain(`blur(${look_.blur}px)`);
        else expect(result.filter).toContain(`blur(${reducedBlur}px)`);
        expect(result.tint).toBe(white(mode === 'reduced' ? look_.light[2] : mode === 'contrast' ? look_.light[1] : look_.light[3]));
        // Neither mode keeps the dim.
        expect(result.dim).toBe('rgba(0, 0, 0, 0)');
        if (mode === 'reduced') {
          expect(result.classes).toContain('reduced-transparency');
          expect(result.classes).not.toContain('more-contrast');
          expect(result.layerShadow).not.toBe('none');
          expect(result.fontWeight).not.toBe('700');
        } else {
          expect(result.classes).toContain('more-contrast');
          expect(result.layerShadow).toBe('none');
          expect(result.rimShadow).toBe('none');
          expect(result.rimBorder).toBe('2px solid rgb(0, 0, 0)');
          expect(result.rimBefore).toBe('none');
          expect(result.fontWeight).toBe('700');
          expect(result.color).toBe('rgb(0, 0, 0)');
        }
      }
    }

    const frames = () => page.evaluate(() => window.__frames(4));

    test('Reduce Transparency, Increase Contrast and both through configure(), at every level', async () => {
      await mount(levelSurfaces);
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'reduced' }));
      await frames();
      await expectMode('reduced');
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'full', contrast: 'more' }));
      await frames();
      await expectMode('contrast');
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'reduced', contrast: 'more' }));
      await frames();
      await expectMode('both');
      await page.evaluate(() => window.glassSurfaceTest.resetConfig());
      await frames();
      const normal = await look('regular');
      expect(normal.classes).not.toContain('more-contrast');
      expect(normal.classes).not.toContain('reduced-transparency');
      expect(normal.tint).toBe(white(0.48));
      expect(normal.fontWeight).not.toBe('700');
    });

    /** Sets (or with null removes) a root attribute. Each test has its own page, so nothing leaks between tests. */
    const setRoot = (name: 'transparency' | 'contrast', value: string | null) =>
      page.evaluate(
        ([n, v]) => (v === null ? document.documentElement.removeAttribute(n) : document.documentElement.setAttribute(n, v)),
        [name, value] as const,
      );

    test('the root attributes alone switch each mode at every level, live, and removing them restores normal (D: Q7)', async () => {
      await mount(levelSurfaces);
      await setRoot('transparency', 'reduced');
      await frames();
      await expectMode('reduced');
      await setRoot('contrast', 'more');
      await frames();
      await expectMode('both');
      await setRoot('transparency', null);
      await frames();
      await expectMode('contrast');
      await setRoot('contrast', null);
      await frames();
      const normal = await look('regular');
      expect(normal.classes).not.toContain('more-contrast');
      expect(normal.classes).not.toContain('reduced-transparency');
      expect(normal.tint).toBe(white(0.48));
    });

    test('root attribute precedence: attribute, then configure(), then the media query; invalid values are ignored', async () => {
      await stubReducedTransparency();
      await mount(levelSurfaces);
      const classes = async () => (await look('regular')).classes;
      // Attribute `full` beats configure and the media query.
      await page.evaluate(() => {
        window.glassSurfaceTest.configure({ transparency: 'reduced' });
        window.__reducedTransparency.set(true);
      });
      await setRoot('transparency', 'full');
      await frames();
      expect(await classes()).not.toContain('reduced-transparency');
      // Attribute `auto` is a value too: it beats configure and follows the media query.
      await setRoot('transparency', 'auto');
      await frames();
      expect(await classes()).toContain('reduced-transparency');
      await page.evaluate(() => window.__reducedTransparency.set(false));
      await frames();
      expect(await classes()).not.toContain('reduced-transparency');
      // Removed: configure `reduced` applies again.
      await setRoot('transparency', null);
      await frames();
      expect(await classes()).toContain('reduced-transparency');
      await page.evaluate(() => window.__reducedTransparency.set(true));
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'full' }));
      await frames();
      // configure `full` beats the media query (still true).
      expect(await classes()).not.toContain('reduced-transparency');
      // `auto` everywhere falls to the media query.
      await page.evaluate(() => window.glassSurfaceTest.resetConfig());
      await setRoot('transparency', 'auto');
      await frames();
      expect(await classes()).toContain('reduced-transparency');
      await page.evaluate(() => window.__reducedTransparency.set(false));
      await frames();
      expect(await classes()).not.toContain('reduced-transparency');
      // An invalid value is ignored: configure still applies.
      await page.evaluate(() => window.glassSurfaceTest.configure({ transparency: 'reduced' }));
      await setRoot('transparency', 'bogus');
      await frames();
      expect(await classes()).toContain('reduced-transparency');
      await setRoot('transparency', null);
      await page.evaluate(() => window.glassSurfaceTest.resetConfig());

      // Contrast: attribute `more` beats configure `auto` with no media query.
      await setRoot('contrast', 'more');
      await frames();
      expect(await classes()).toContain('more-contrast');
      // Attribute `auto` beats configure `more`: no media query, so no more contrast.
      await setRoot('contrast', 'auto');
      await frames();
      expect(await classes()).not.toContain('more-contrast');
      await page.evaluate(() => window.glassSurfaceTest.configure({ contrast: 'more' }));
      await frames();
      expect(await classes()).not.toContain('more-contrast');
      // Attribute `auto` and the media query -> more.
      await page.evaluate(() => window.glassSurfaceTest.resetConfig());
      await frames();
      expect(await classes()).not.toContain('more-contrast');
      await page.emulateMedia({ contrast: 'more' });
      await frames();
      expect(await classes()).toContain('more-contrast');
      // Removing the attribute keeps the media query result.
      await setRoot('contrast', null);
      await frames();
      expect(await classes()).toContain('more-contrast');
    });

    test('the modes follow the system media queries (auto), at every level, and a custom tint stays near-solid when reduced', async () => {
      await stubReducedTransparency();
      await mount(levelSurfaces + `<glass-surface id="custom" tint="rgb(255 0 0 / 0.5)" style="${SIZE}">Hi</glass-surface>`);
      await page.evaluate(() => window.__reducedTransparency.set(true));
      await frames();
      await expectMode('reduced');
      const custom = await page.evaluate(() => {
        const el = document.getElementById('custom') as GlassSurface;
        // The tint is a gradient layer over the reduced tint: it is the first layer of the background image.
        const lens = el.shadowRoot!.querySelector('.lens')!;
        const style = getComputedStyle(lens);
        return { image: style.backgroundImage, colour: style.backgroundColor };
      });
      expect(custom.image).toContain('linear-gradient');
      expect(custom.colour).toBe(white(0.86));
      await page.emulateMedia({ contrast: 'more' });
      await frames();
      await expectMode('both');
      await page.evaluate(() => window.__reducedTransparency.set(false));
      await frames();
      await expectMode('contrast');
      await page.emulateMedia({ contrast: 'no-preference' });
      await frames();
      const normal = await look('regular');
      expect(normal.classes).not.toContain('more-contrast');
      expect(normal.tint).toBe(white(0.48));
    });

    test('changing the level, the modes or the tint keeps the layer nodes, the children and a running animation', async () => {
      await mount(`<glass-surface id="s" style="${SIZE}"><span id="child">Hi</span></glass-surface>`);
      const result = await page.evaluate(async () => {
        const t = window.glassSurfaceTest;
        const surface = document.getElementById('s') as GlassSurface;
        const child = document.getElementById('child')!;
        const layer = surface.shadowRoot!.querySelector('.layer')!;
        const nodes = [...layer.children];
        const web = surface.animate([{ outlineOffset: '0px' }, { outlineOffset: '40px' }], { duration: 3000, easing: 'linear' });
        await window.__frames(2);
        const start = Number(web.currentTime);
        const blurs: string[] = [];
        for (const level of ['frosted', 'thick', 'regular', 'thin', 'clear']) {
          surface.setAttribute('glass-level', level);
          await surface.updateComplete;
          await window.__frames(2);
          const lens = getComputedStyle(layer.querySelector('.lens')!);
          blurs.push(lens.backdropFilter || (lens as unknown as Record<string, string>).webkitBackdropFilter || '');
        }
        t.configure({ transparency: 'reduced', contrast: 'more' });
        surface.tint = 'rgb(0 0 255 / 0.3)';
        surface.pressed = true;
        await surface.updateComplete;
        await window.__frames(3);
        t.resetConfig();
        await window.__frames(3);
        return {
          blurs,
          sameLayer: surface.shadowRoot!.querySelector('.layer') === layer,
          sameNodes: [...layer.children].length === nodes.length && [...layer.children].every((node, index) => node === nodes[index]),
          sameChild: surface.firstElementChild === child,
          inList: surface.getAnimations().includes(web),
          playState: web.playState,
          advanced: Number(web.currentTime) > start,
          calls: window.__rafCalls > 0,
        };
      });
      expect(result.blurs.map((filter) => /blur\((\d+)px\)/.exec(filter)?.[1] ?? '')).toEqual(['40', '30', '20', '10', '1']);
      expect(result.sameLayer && result.sameNodes && result.sameChild).toBe(true);
      expect(result.inList).toBe(true);
      expect(result.playState).toBe('running');
      expect(result.advanced).toBe(true);
    });
  });
}
