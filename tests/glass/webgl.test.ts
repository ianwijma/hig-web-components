// Runs the WebGL renderer, the backdrop API and <glass-backdrop> in a real Chromium (G10). The GL tests need a WebGL 2
// context; the launch flags below let headless Chromium use the software rasteriser when there is no GPU.
// Every test gets a fresh page. Frames are counted in animation frames, never in milliseconds.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassGlassMotionTest } from './fixture';
import type { GlassBackdrop, GlassSurface } from '../../packages/core/src/index';

declare global {
  interface Window {
    __frames: (count: number) => Promise<void>;
    /** Waits (in frames) until the check is true. Resolves with the last answer. */
    __until: (check: () => boolean, frames?: number) => Promise<boolean>;
    __creates: { canvas: number; context: number };
  }
}

// Software GL is slow, and a wait can take many frames.
setDefaultTimeout(30_000);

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

describe('chromium', () => {
  let browser: Browser;
  let page: Page;
  let errors: string[];

  beforeAll(async () => {
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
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
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.__frames = (count: number) =>
        new Promise<void>((resolve) => {
          const step = () => (count-- <= 0 ? resolve() : raf(step));
          step();
        });
      window.__until = async (check, frames = 90) => {
        for (let i = 0; i < frames; i++) {
          if (check()) return true;
          await window.__frames(1);
        }
        return check();
      };
      // What a side-effect-free import must not make: a canvas, or a context.
      window.__creates = { canvas: 0, context: 0 };
      const createElement = document.createElement.bind(document);
      document.createElement = ((tag: string, options?: ElementCreationOptions) => {
        if (tag.toLowerCase() === 'canvas') window.__creates.canvas++;
        return createElement(tag, options);
      }) as typeof document.createElement;
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        window.__creates.context++;
        return (getContext as (...a: unknown[]) => unknown).apply(this, args);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
  });

  afterEach(async () => {
    await page.close();
  });

  /** Defines the elements, registers the WebGL renderer and puts markup on the page. */
  async function mount(markup: string, options: { backdrop?: boolean; config?: Record<string, unknown> } = {}): Promise<void> {
    await page.evaluate(
      async ({ html, backdrop, config }) => {
        const t = window.glassSurfaceTest;
        t.define();
        t.registerRenderer(t.webglRenderer);
        t.configure({ renderer: 'webgl', ...(config as { webglMaxSurfaces?: number }) });
        if (backdrop) {
          // A canvas that is red on the left half and blue on the right half, mapped to the viewport.
          const canvas = document.createElement('canvas');
          canvas.width = 64;
          canvas.height = 48;
          const context = canvas.getContext('2d')!;
          context.fillStyle = 'rgb(220, 30, 30)';
          context.fillRect(0, 0, 32, 48);
          context.fillStyle = 'rgb(30, 30, 220)';
          context.fillRect(32, 0, 32, 48);
          t.setGlassBackdrop(canvas);
        }
        document.body.innerHTML = html;
        await Promise.all([...document.querySelectorAll<GlassSurface>('glass-surface')].map((s) => s.updateComplete));
        await window.__frames(2);
      },
      { html: markup, backdrop: options.backdrop ?? false, config: options.config ?? {} },
    );
  }

  const BACKDROP = { backdrop: true };

  const SIZE = 'width:120px;height:60px';
  const modes = (ids: string[]) =>
    page.evaluate((list) => list.map((id) => window.glassSurfaceTest.getWebglSurfaceMode(document.getElementById(id)!)), ids);

  test('importing makes no canvas, no context and registers nothing; the first GL surface makes the one shared context', async () => {
    const before = await page.evaluate(() => window.__creates);
    expect(before).toEqual({ canvas: 0, context: 0 });
    await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`, BACKDROP);
    const after = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      await window.__until(() => t.getWebglSurfaceMode(document.getElementById('a')!) === 'gl');
      return { shared: !!t.peekSharedGl(), count: t.getWebglSurfaceCount() };
    });
    expect(after).toEqual({ shared: true, count: 1 });
    // The shared canvas is never in the page.
    expect(await page.evaluate(() => document.querySelectorAll('canvas').length)).toBe(0);
  });

  test('draws over a declared backdrop: the surface canvas has pixels of the backdrop behind it', async () => {
    await mount(
      `<glass-surface id="left" style="position:fixed;left:40px;top:100px;${SIZE}"></glass-surface>` +
        `<glass-surface id="right" style="position:fixed;right:40px;top:100px;${SIZE}"></glass-surface>`,
      BACKDROP,
    );
    const pixels = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const ready = await window.__until(
        () => ['left', 'right'].every((id) => t.getWebglSurfaceMode(document.getElementById(id)!) === 'gl'),
      );
      await window.__frames(3);
      const centre = (id: string) => {
        const canvas = t.getWebglSurfaceCanvas(document.getElementById(id)!)!;
        const data = canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
        return { width: canvas.width, rgba: [...data] };
      };
      return { ready, left: centre('left'), right: centre('right') };
    });
    expect(pixels.ready).toBe(true);
    for (const side of [pixels.left, pixels.right]) {
      expect(side.width).toBeGreaterThan(0);
      expect(side.rgba[3]).toBeGreaterThan(200);
    }
    const [lr, , lb] = pixels.left.rgba as [number, number, number];
    const [rr, , rb] = pixels.right.rgba as [number, number, number];
    expect(lr).toBeGreaterThan(lb + 40);
    expect(rb).toBeGreaterThan(rr + 40);
    expect(errors).toEqual([]);
  });

  test('`under`: the background colour of the element behind a surface is painted under the glass, inside its box only', async () => {
    // The backdrop is red on the left half. A green box sits behind the left surface and covers it only in part (its left 60px).
    await mount(
      `<div id="box" style="position:fixed;left:40px;top:100px;width:60px;height:60px;background:rgb(30,220,30)"></div>` +
        `<glass-surface id="with" style="position:fixed;left:40px;top:100px;${SIZE}" glass-level="clear"></glass-surface>` +
        `<glass-surface id="without" style="position:fixed;left:40px;top:300px;${SIZE}" glass-level="clear"></glass-surface>`,
      BACKDROP,
    );
    const pixels = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      (document.getElementById('with') as GlassSurface).under = document.getElementById('box');
      await window.__until(() => ['with', 'without'].every((id) => t.getWebglSurfaceMode(document.getElementById(id)!) === 'gl'));
      await window.__frames(6);
      // Left edge area (x = 20px, inside the box) and right part (x = 100px, past the box). Canvas px = css px at dpr 1.
      const at = (id: string, x: number) => {
        const canvas = t.getWebglSurfaceCanvas(document.getElementById(id)!)!;
        return [...canvas.getContext('2d')!.getImageData(Math.round((x / 120) * canvas.width), canvas.height >> 1, 1, 1).data];
      };
      return { inside: at('with', 15), outside: at('with', 105), plain: at('without', 15) };
    });
    const [ir, ig] = pixels.inside as [number, number];
    expect(ig).toBeGreaterThan(ir + 60);
    // Past the box the backdrop shows: red.
    const [or, og] = pixels.outside as [number, number];
    expect(or).toBeGreaterThan(og + 60);
    // The same place on a surface without `under` is the backdrop's red.
    const [pr, pg] = pixels.plain as [number, number];
    expect(pr).toBeGreaterThan(pg + 60);
    expect(errors).toEqual([]);
  });

  test('`under`: a new colour, a new size and clearing it redraw the surface', async () => {
    // Same page as above. The surface is 120px wide at left 40px; the box covers its left 60px.
    await mount(
      `<div id="box" style="position:fixed;left:40px;top:100px;width:60px;height:60px;background:rgb(30,220,30)"></div>` +
        `<glass-surface id="with" style="position:fixed;left:40px;top:100px;${SIZE}" glass-level="clear"></glass-surface>`,
      BACKDROP,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const surface = document.getElementById('with') as GlassSurface;
      const box = document.getElementById('box')!;
      surface.under = box;
      await window.__until(() => t.getWebglSurfaceMode(surface) === 'gl');
      const at = (x: number) => {
        const canvas = t.getWebglSurfaceCanvas(surface)!;
        return [...canvas.getContext('2d')!.getImageData(Math.round((x / 120) * canvas.width), canvas.height >> 1, 1, 1).data] as number[];
      };
      /** Waits until the pixel at `x` passes `check`, and returns it (the draw follows in a later frame). */
      const pixel = async (x: number, check: (rgb: number[]) => boolean) => {
        await window.__until(() => check(at(x)));
        return at(x);
      };
      const green = (c: number[]) => c[1]! > c[0]! + 60;
      const blue = (c: number[]) => c[2]! > c[0]! + 60 && c[2]! > c[1]! + 60;
      const red = (c: number[]) => c[0]! > c[1]! + 60;
      const first = await pixel(15, green);
      // A new colour.
      box.style.background = 'rgb(30,30,230)';
      const recoloured = await pixel(15, blue);
      // A new size: the box now covers only the left 20px, so x = 45 is outside it and shows the backdrop.
      const before = await pixel(45, blue);
      box.style.width = '20px';
      const resized = await pixel(45, red);
      const stillInside = await pixel(10, blue);
      // Clearing `under`: the colour goes away everywhere.
      surface.under = null;
      const cleared = await pixel(10, red);
      return { first, recoloured, before, resized, stillInside, cleared };
    });
    expect(result.first[1]).toBeGreaterThan(result.first[0]! + 60);
    expect(result.recoloured[2]).toBeGreaterThan(result.recoloured[0]! + 60);
    expect(result.before[2]).toBeGreaterThan(result.before[0]! + 60);
    expect(result.resized[0]).toBeGreaterThan(result.resized[1]! + 60);
    expect(result.stillInside[2]).toBeGreaterThan(result.stillInside[0]! + 60);
    expect(result.cleared[0]).toBeGreaterThan(result.cleared[1]! + 60);
    expect(errors).toEqual([]);
  });

  // D: G24a-b. Per level: [blur px, refraction depth px, refraction shift px].
  const GL_LEVELS = {
    frosted: [40, 10, 6],
    thick: [30, 13, 9],
    regular: [20, 16, 12],
    thin: [10, 22, 16],
    clear: [1, 30, 22],
  } as const;

  /** Waits until surface `a` is drawn by GL with the given blur, and returns what it was drawn with. */
  const materialOf = (blur: number) =>
    page.evaluate(async (wanted) => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a')!;
      await window.__until(() => t.getWebglSurfaceMode(a) === 'gl' && t.getWebglSurfaceMaterial(a)?.blur === wanted);
      return { mode: t.getWebglSurfaceMode(a), material: t.getWebglSurfaceMaterial(a) };
    }, blur);

  test('the blur, refraction depth and shift of a GL surface are the level tokens, at every level', async () => {
    for (const [level, [blur, depth, shift]] of Object.entries(GL_LEVELS)) {
      await mount(`<glass-surface id="a" glass-level="${level}" style="${SIZE}"></glass-surface>`, BACKDROP);
      expect(await materialOf(blur)).toEqual({ mode: 'gl', material: { blur, depth, shift } });
    }
  });

  test('under Reduce Transparency the GL blur is the reduced level blur (30px at least)', async () => {
    for (const [level, [blur, depth, shift]] of Object.entries(GL_LEVELS)) {
      await mount(`<glass-surface id="a" glass-level="${level}" style="${SIZE}"></glass-surface>`, {
        ...BACKDROP,
        config: { transparency: 'reduced' },
      });
      const reduced = Math.max(blur, 30);
      expect(await materialOf(reduced)).toEqual({ mode: 'gl', material: { blur: reduced, depth, shift } });
    }
  });

  test('a level change in place redraws with the new blur and refraction, on the same canvas', async () => {
    await mount(`<glass-surface id="a" glass-level="regular" style="${SIZE}"></glass-surface>`, BACKDROP);
    expect(await materialOf(20)).toEqual({ mode: 'gl', material: { blur: 20, depth: 16, shift: 12 } });
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a') as GlassSurface;
      const canvas = t.getWebglSurfaceCanvas(a);
      a.setAttribute('glass-level', 'clear');
      await a.updateComplete;
      await window.__until(() => t.getWebglSurfaceMaterial(a)?.blur === 1);
      await window.__frames(2);
      return { material: t.getWebglSurfaceMaterial(a), sameCanvas: t.getWebglSurfaceCanvas(a) === canvas, mode: t.getWebglSurfaceMode(a) };
    });
    expect(result).toEqual({ material: { blur: 1, depth: 30, shift: 22 }, sameCanvas: true, mode: 'gl' });
  });

  test('a gradient backdrop works and a missing backdrop uses CSS', async () => {
    await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`);
    expect(await modes(['a'])).toEqual(['css']);
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a')!;
      t.setGlassBackdrop({ type: 'linear', angle: 90, stops: [[0, 'rgb(220, 30, 30)'], [1, 'rgb(30, 30, 220)']] });
      const gl = await window.__until(() => t.getWebglSurfaceMode(a) === 'gl');
      t.setGlassBackdrop(null);
      const css = await window.__until(() => t.getWebglSurfaceMode(a) === 'css');
      return { gl, css, lens: !!(a as GlassSurface).shadowRoot!.querySelector('.lens') };
    });
    expect(result).toEqual({ gl: true, css: true, lens: true });
  });

  test('the cap counts only surfaces in view: the extra one is CSS, a scrolled-out one is paused and a waiting one is promoted', async () => {
    await mount(
      `<div style="height:5000px"></div>` +
        `<glass-surface id="a" style="position:absolute;left:10px;top:10px;${SIZE}"></glass-surface>` +
        `<glass-surface id="b" style="position:fixed;left:10px;top:100px;${SIZE}"></glass-surface>` +
        `<glass-surface id="c" style="position:fixed;left:10px;top:200px;${SIZE}"></glass-surface>`,
      { backdrop: true, config: { webglMaxSurfaces: 2 } },
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const mode = (id: string) => t.getWebglSurfaceMode(document.getElementById(id)!);
      const snapshot = () => [mode('a'), mode('b'), mode('c')];
      await window.__until(() => t.getWebglSurfaceCount() === 2);
      await window.__frames(3);
      const initial = snapshot();
      const initialCount = t.getWebglSurfaceCount();
      const lens = !!(document.getElementById('c') as GlassSurface).shadowRoot!.querySelector('.lens');
      window.scrollTo(0, 3000);
      await window.__until(() => mode('a') === 'paused' && mode('c') === 'gl');
      await window.__frames(2);
      const scrolled = snapshot();
      const scrolledCount = t.getWebglSurfaceCount();
      window.scrollTo(0, 0);
      await window.__until(() => mode('a') !== 'paused');
      await window.__frames(2);
      return { initial, initialCount, lens, scrolled, scrolledCount, back: snapshot() };
    });
    expect(result.initial).toEqual(['gl', 'gl', 'css']);
    expect(result.initialCount).toBe(2);
    expect(result.lens).toBe(true);
    expect(result.scrolled).toEqual(['paused', 'gl', 'gl']);
    expect(result.scrolledCount).toBe(2);
    // The two slots are taken, so the surface that came back waits in CSS.
    expect(result.back).toEqual(['css', 'gl', 'gl']);
  });

  test('glass over glass: two overlapping surfaces both stay in GL and both draw', async () => {
    await mount(
      `<glass-surface id="low" style="position:fixed;left:20px;top:20px;width:200px;height:100px"></glass-surface>` +
        `<glass-surface id="top" style="position:fixed;left:80px;top:50px;width:200px;height:100px"></glass-surface>`,
      BACKDROP,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      await window.__until(() => t.getWebglSurfaceCount() === 2);
      await window.__frames(3);
      const painted = (id: string) => {
        const canvas = t.getWebglSurfaceCanvas(document.getElementById(id)!)!;
        return canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3]!;
      };
      return {
        modes: ['low', 'top'].map((id) => t.getWebglSurfaceMode(document.getElementById(id)!)),
        alpha: [painted('low'), painted('top')],
        lens: ['low', 'top'].map((id) => !!(document.getElementById(id) as GlassSurface).shadowRoot!.querySelector('.lens')),
      };
    });
    expect(result.modes).toEqual(['gl', 'gl']);
    expect(result.alpha[0]).toBeGreaterThan(200);
    expect(result.alpha[1]).toBeGreaterThan(200);
    expect(result.lens).toEqual([false, false]);
  });

  test('context loss: every surface is CSS in the same frame as the event, and GL again after the restore', async () => {
    await mount(
      `<glass-surface id="a" style="position:fixed;left:10px;top:10px;${SIZE}"></glass-surface>` +
        `<glass-surface id="b" style="position:fixed;left:10px;top:100px;${SIZE}"></glass-surface>`,
      BACKDROP,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const ids = ['a', 'b'];
      const state = () =>
        ids.map((id) => {
          const el = document.getElementById(id) as GlassSurface;
          const layer = el.shadowRoot!.querySelector('.layer')!;
          return { mode: t.getWebglSurfaceMode(el), lens: !!layer.querySelector('.lens'), canvas: !!layer.querySelector('canvas') };
        });
      await window.__until(() => t.getWebglSurfaceCount() === 2);
      await window.__frames(2);
      const before = state();
      const shared = t.peekSharedGl()!;
      const extension = shared.gl.getExtension('WEBGL_lose_context')!;
      // Our own listener runs after the renderer's: when it runs, the surfaces must already be CSS.
      const inEvent = new Promise<ReturnType<typeof state>>((resolve) =>
        shared.canvas.addEventListener('webglcontextlost', () => resolve(state()), { once: true }),
      );
      extension.loseContext();
      const duringEvent = await inEvent;
      await window.__frames(2);
      const lost = state();
      extension.restoreContext();
      const back = await window.__until(() => t.getWebglSurfaceCount() === 2, 120);
      await window.__frames(3);
      return { before, duringEvent, lost, back, after: state() };
    });
    expect(result.before.every((s) => s.mode === 'gl' && s.canvas && !s.lens)).toBe(true);
    for (const state of [...result.duringEvent, ...result.lost]) expect(state).toEqual({ mode: 'css', lens: true, canvas: false });
    expect(result.back).toBe(true);
    expect(result.after.every((s) => s.mode === 'gl' && s.canvas && !s.lens)).toBe(true);
  });

  test('switching the renderer css to webgl and back mid spring keeps the node, its children and the run', async () => {
    await mount(
      `<glass-glass-motion-test id="w"><glass-surface id="s" style="${SIZE}"><span id="child">Hi</span></glass-surface></glass-glass-motion-test>`,
      { backdrop: true, config: { renderer: 'css' } },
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
      const snap = () => ({
        active: surface.activeRenderer,
        mode: t.getWebglSurfaceMode(surface),
        running: wrap.motion.isRunning(),
        x: wrap.motion.current('x', surface) ?? -1,
        velocity: wrap.motion.velocity('x', surface),
        webState: web.playState,
        webTime: Number(web.currentTime ?? -1),
        lens: !!surface.shadowRoot!.querySelector('.lens'),
      });
      const before = snap();
      t.configure({ renderer: 'webgl' });
      // The surface enters GL once the observer has reported it and a frame drew it.
      await window.__until(() => t.getWebglSurfaceMode(surface) === 'gl', 30);
      const toGl = snap();
      t.configure({ renderer: 'css' });
      await window.__frames(2);
      const toCss = snap();
      const finished = await press;
      await web.finished;
      return {
        before,
        toGl,
        toCss,
        finished,
        end: wrap.motion.current('x', surface),
        sameSurface: document.getElementById('s') === surface,
        sameChild: surface.firstElementChild === child && child.isConnected,
        sameAttributes: surface.getAttributeNames().join() === attributes,
      };
    });
    expect(result.before).toMatchObject({ active: 'css', mode: undefined, running: true, lens: true });
    expect(result.toGl).toMatchObject({ active: 'webgl', mode: 'gl', running: true, lens: false });
    expect(result.toCss).toMatchObject({ active: 'css', mode: undefined, running: true, lens: true });
    expect(result.toGl.x).toBeGreaterThanOrEqual(result.before.x);
    expect(result.toCss.x).toBeGreaterThanOrEqual(result.toGl.x);
    for (const sample of [result.before, result.toGl, result.toCss]) {
      expect(sample.velocity).toBeGreaterThan(0);
      expect(sample.webState).toBe('running');
    }
    expect(result.toCss.webTime).toBeGreaterThanOrEqual(result.toGl.webTime);
    expect(result.finished).toBe(true);
    expect(result.end).toBe(300);
    expect(result.sameSurface && result.sameChild && result.sameAttributes).toBe(true);
  });

  test('webglBackdrop="none" and "html-in-canvas" use CSS; an area can switch a group off', async () => {
    await mount(
      `<glass-surface id="plain" style="${SIZE}"></glass-surface>` +
        `<glass-surface id="none" webgl-backdrop="none" style="${SIZE}"></glass-surface>` +
        `<glass-surface id="hic" webgl-backdrop="html-in-canvas" style="${SIZE}"></glass-surface>` +
        `<glass-config webgl-backdrop="none"><glass-surface id="area" style="${SIZE}"></glass-surface></glass-config>`,
      BACKDROP,
    );
    await page.evaluate(() => window.__until(() => window.glassSurfaceTest.getWebglSurfaceMode(document.getElementById('plain')!) === 'gl'));
    await page.evaluate(() => window.__frames(3));
    expect(await modes(['plain', 'none', 'hic', 'area'])).toEqual(['gl', 'css', 'css', 'css']);
    expect(await page.evaluate(() => !!(document.getElementById('none') as GlassSurface).shadowRoot!.querySelector('.lens'))).toBe(true);
  });

  test('a surface outside the box of the declared backdrop element uses CSS', async () => {
    await mount(
      `<glass-backdrop id="bd" gradient='{"type":"linear","angle":90,"stops":[[0,"#dc1e1e"],[1,"#1e1edc"]]}' style="position:fixed;left:0;top:0;width:300px;height:200px">` +
        `<glass-surface id="inside" style="position:fixed;left:20px;top:20px;${SIZE}"></glass-surface>` +
        `<glass-surface id="outside" style="position:fixed;left:500px;top:400px;${SIZE}"></glass-surface>` +
        `</glass-backdrop>`,
    );
    await page.evaluate(() => window.__until(() => window.glassSurfaceTest.getWebglSurfaceMode(document.getElementById('inside')!) === 'gl'));
    await page.evaluate(() => window.__frames(3));
    expect(await modes(['inside', 'outside'])).toEqual(['gl', 'css']);
  });

  test('removing the last surface lets the shared context go and stops the frames', async () => {
    await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`, BACKDROP);
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      await window.__until(() => t.getWebglSurfaceCount() === 1);
      const during = !!t.peekSharedGl();
      document.body.innerHTML = '';
      await window.__frames(4);
      return { during, after: !!t.peekSharedGl(), count: t.getWebglSurfaceCount(), pending: t.pendingFrameClients() };
    });
    expect(result).toEqual({ during: true, after: false, count: 0, pending: 0 });
  });

  test('<glass-backdrop> declares itself as the backdrop and clears it when it leaves the page', async () => {
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      t.define();
      const gradient = { type: 'radial', stops: [[0, 'red'], [1, 'blue']] } as unknown;
      const before = { source: t.getGlassBackdrop(), listeners: t.backdropListenerCount() };
      const element = document.createElement('glass-backdrop') as GlassBackdrop;
      element.gradient = gradient as GlassBackdrop['gradient'];
      document.body.append(element);
      await element.updateComplete;
      const connected = {
        same: t.getGlassBackdrop(element) === element.gradient,
        element: t.getGlassBackdropElement(element) === element,
        // It is a scope, not the page default.
        pageDefault: t.getGlassBackdrop(),
      };
      element.remove();
      const removed = { source: t.getGlassBackdrop(element), element: t.getGlassBackdropElement(element) };
      document.body.append(element);
      await element.updateComplete;
      const again = t.getGlassBackdropElement(element) === element;
      // The page default is another backdrop: removing this one must not clear it.
      const other = document.createElement('canvas');
      t.setGlassBackdrop(other);
      element.remove();
      return { before, connected, removed, again, kept: t.getGlassBackdrop() === other };
    });
    expect(result.before.source).toBeNull();
    expect(result.connected).toEqual({ same: true, element: true, pageDefault: null });
    expect(result.removed).toEqual({ source: null, element: null });
    expect(result.again).toBe(true);
    expect(result.kept).toBe(true);
  });

  test('<glass-backdrop> takes a slotted image, and an attribute gradient is JSON', async () => {
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      t.define();
      document.body.innerHTML =
        '<glass-backdrop id="g" gradient=\'{"type":"linear","angle":45,"stops":[[0,"red"],[1,"blue"]]}\'></glass-backdrop>';
      const g = document.getElementById('g') as GlassBackdrop;
      await g.updateComplete;
      const gradient = t.getGlassBackdrop(g) as { type: string; angle: number };
      const fill = g.shadowRoot!.querySelector('.fill') as HTMLElement | null;
      g.remove();
      document.body.innerHTML = '<glass-backdrop id="s"><canvas id="c" width="4" height="4"></canvas><span>content</span></glass-backdrop>';
      const s = document.getElementById('s') as GlassBackdrop;
      await s.updateComplete;
      await window.__frames(1);
      return {
        type: gradient.type,
        angle: gradient.angle,
        fillHidden: fill?.getAttribute('aria-hidden'),
        slotted: t.getGlassBackdrop(s) === document.getElementById('c'),
      };
    });
    expect(result).toEqual({ type: 'linear', angle: 45, fillHidden: 'true', slotted: true });
  });

  // G10-d: scoped backdrops

  /** Page code that makes a solid canvas, for a scope. */
  const SOLID = `(color) => { const c = document.createElement('canvas'); c.width = 8; c.height = 8; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 8, 8); return c; }`;

  test('two backdrops side by side: each surface shows its own; removing one scope keeps the other', async () => {
    await mount(
      `<glass-backdrop id="a" style="position:fixed;left:0;top:0;width:300px;height:200px">` +
        `<glass-surface id="sa" style="position:fixed;left:20px;top:20px;${SIZE}"></glass-surface></glass-backdrop>` +
        `<glass-backdrop id="b" style="position:fixed;left:400px;top:0;width:300px;height:200px">` +
        `<glass-surface id="sb" style="position:fixed;left:420px;top:20px;${SIZE}"></glass-surface></glass-backdrop>`,
    );
    const result = await page.evaluate(async (solid) => {
      const t = window.glassSurfaceTest;
      const make = new Function(`return ${solid}`)() as (color: string) => HTMLCanvasElement;
      t.setGlassBackdrop(make('rgb(220, 30, 30)'), { element: document.getElementById('a')! });
      t.setGlassBackdrop(make('rgb(30, 30, 220)'), { element: document.getElementById('b')! });
      const mode = (id: string) => t.getWebglSurfaceMode(document.getElementById(id)!);
      const centre = (id: string) => {
        const canvas = t.getWebglSurfaceCanvas(document.getElementById(id)!)!;
        return [...canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data];
      };
      await window.__until(() => mode('sa') === 'gl' && mode('sb') === 'gl');
      await window.__frames(3);
      const both = { modes: [mode('sa'), mode('sb')], a: centre('sa'), b: centre('sb') };
      t.setGlassBackdrop(null, { element: document.getElementById('b')! });
      await window.__until(() => mode('sb') === 'css');
      await window.__frames(3);
      return { both, after: { modes: [mode('sa'), mode('sb')], a: centre('sa'), textures: t.getWebglTextureCount() } };
    }, SOLID);
    expect(result.both.modes).toEqual(['gl', 'gl']);
    expect(result.both.a[0]!).toBeGreaterThan(result.both.a[2]! + 40);
    expect(result.both.b[2]!).toBeGreaterThan(result.both.b[0]! + 40);
    expect(result.after.modes).toEqual(['gl', 'css']);
    expect(result.after.a[0]!).toBeGreaterThan(result.after.a[2]! + 40);
    // The cleared scope's texture is deleted.
    expect(result.after.textures).toBe(1);
  });

  test('the nearest scope wins and the page default is the fallback, whatever the order they were set in', async () => {
    await mount(
      `<div id="outer" style="position:fixed;left:0;top:0;width:400px;height:300px">` +
        `<div id="inner" style="position:absolute;left:0;top:0;width:200px;height:200px">` +
        `<glass-surface id="s" style="position:absolute;left:10px;top:10px;${SIZE}"></glass-surface></div></div>` +
        `<glass-surface id="free" style="position:fixed;left:500px;top:300px;${SIZE}"></glass-surface>`,
    );
    const result = await page.evaluate(async (solid) => {
      const t = window.glassSurfaceTest;
      const make = new Function(`return ${solid}`)() as (color: string) => HTMLCanvasElement;
      const s = document.getElementById('s')!;
      const free = document.getElementById('free')!;
      const outer = document.getElementById('outer')!;
      const inner = document.getElementById('inner')!;
      const [one, two, three] = [make('red'), make('blue'), make('green')];
      const winners: unknown[] = [];
      // Inner scope set first, then outer, then the page default.
      t.setGlassBackdrop(one, { element: inner });
      t.setGlassBackdrop(two, { element: outer });
      t.setGlassBackdrop(three);
      winners.push([t.getGlassBackdrop(s) === one, t.getGlassBackdrop(free) === three]);
      // Everything again in the opposite order.
      t.setGlassBackdrop(null);
      t.setGlassBackdrop(null, { element: outer });
      t.setGlassBackdrop(null, { element: inner });
      winners.push([t.getGlassBackdrop(s) === null]);
      t.setGlassBackdrop(three);
      t.setGlassBackdrop(two, { element: outer });
      winners.push([t.getGlassBackdrop(s) === two]);
      t.setGlassBackdrop(one, { element: inner });
      winners.push([t.getGlassBackdrop(s) === one, t.getGlassBackdrop(free) === three]);
      // Clearing the inner scope falls back to the next ancestor scope; the others stay.
      t.setGlassBackdrop(null, { element: inner });
      winners.push([t.getGlassBackdrop(s) === two, t.getGlassBackdrop(free) === three]);
      return winners;
    }, SOLID);
    expect(result).toEqual([[true, true], [true], [true], [true, true], [true, true]]);
  });

  test('a scope whose image has not loaded has no texture: its surfaces use CSS while another scope is unaffected', async () => {
    await mount(
      `<glass-backdrop id="a" style="position:fixed;left:0;top:0;width:300px;height:200px">` +
        `<glass-surface id="sa" style="position:fixed;left:20px;top:20px;${SIZE}"></glass-surface></glass-backdrop>` +
        `<glass-backdrop id="b" style="position:fixed;left:400px;top:0;width:300px;height:200px">` +
        `<glass-surface id="sb" style="position:fixed;left:420px;top:20px;${SIZE}"></glass-surface></glass-backdrop>`,
    );
    const result = await page.evaluate(async (solid) => {
      const t = window.glassSurfaceTest;
      const make = new Function(`return ${solid}`)() as (color: string) => HTMLCanvasElement;
      const mode = (id: string) => t.getWebglSurfaceMode(document.getElementById(id)!);
      // An image that never has a size yet (no source loaded).
      const pending = document.createElement('img');
      t.setGlassBackdrop(pending, { element: document.getElementById('a')! });
      t.setGlassBackdrop(make('rgb(30, 30, 220)'), { element: document.getElementById('b')! });
      await window.__until(() => mode('sb') === 'gl');
      await window.__frames(3);
      const waiting = [mode('sa'), mode('sb')];
      const lens = !!(document.getElementById('sa') as GlassSurface).shadowRoot!.querySelector('.lens');
      pending.src = make('rgb(220, 30, 30)').toDataURL();
      const loaded = await window.__until(() => mode('sa') === 'gl');
      return { waiting, lens, loaded, after: [mode('sa'), mode('sb')] };
    }, SOLID);
    expect(result.waiting).toEqual(['css', 'gl']);
    expect(result.lens).toBe(true);
    expect(result.loaded).toBe(true);
    expect(result.after).toEqual(['gl', 'gl']);
  });

  test('a cross-origin image without CORS: the page shows it, WebGL does not use it and the surface is CSS', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const requests: Array<{ cors: boolean }> = [];
    // It allows another origin only: a CORS load (origin `null`) fails, a plain load works.
    await page.route('http://images.test/**', (route) => {
      // Only a CORS request carries an Origin header.
      requests.push({ cors: 'origin' in route.request().headers() });
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': 'http://other.test' },
        body: png,
      });
    });
    await mount(
      `<glass-backdrop id="bd" src="http://images.test/a.png" style="position:fixed;left:0;top:0;width:300px;height:200px">` +
        `<glass-surface id="s" style="position:fixed;left:20px;top:20px;${SIZE}"></glass-surface></glass-backdrop>`,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const bd = document.getElementById('bd')!;
      const img = bd.shadowRoot!.querySelector('img')!;
      const shown = await window.__until(() => img.complete && img.naturalWidth > 0 && !img.hasAttribute('crossorigin'), 120);
      await window.__frames(6);
      return { shown, mode: t.getWebglSurfaceMode(document.getElementById('s')!), lens: !!(document.getElementById('s') as GlassSurface).shadowRoot!.querySelector('.lens') };
    });
    expect(result).toMatchObject({ shown: true, mode: 'css', lens: true });
    expect(requests.some((r) => r.cors)).toBe(true);
    expect(requests.some((r) => !r.cors)).toBe(true);
  });

  test('a source bigger than MAX_TEXTURE_SIZE is scaled down before the upload', async () => {
    await mount(`<glass-surface id="a" style="position:fixed;left:40px;top:100px;${SIZE}"></glass-surface>`);
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const big = document.createElement('canvas');
      big.width = 20_000;
      big.height = 100;
      const context = big.getContext('2d')!;
      context.fillStyle = 'rgb(220, 30, 30)';
      context.fillRect(0, 0, 20_000, 100);
      t.setGlassBackdrop(big);
      const gl = await window.__until(() => t.getWebglSurfaceMode(document.getElementById('a')!) === 'gl');
      await window.__frames(3);
      const shared = t.peekSharedGl()!;
      const canvas = t.getWebglSurfaceCanvas(document.getElementById('a')!)!;
      const data = canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
      return { gl, max: shared.gl.getParameter(shared.gl.MAX_TEXTURE_SIZE) as number, error: shared.gl.getError(), pixel: [...data] };
    });
    expect(result.max).toBeLessThan(20_000);
    expect(result.gl).toBe(true);
    expect(result.error).toBe(0);
    expect(result.pixel[0]!).toBeGreaterThan(result.pixel[2]! + 40);
    expect(errors).toEqual([]);
  });

  test('the frame loop asks for one animation frame per frame, not more (no doubling)', async () => {
    await mount(`<glass-surface id="a" style="${SIZE}"></glass-surface>`, BACKDROP);
    const asked = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      await window.__until(() => t.getWebglSurfaceMode(document.getElementById('a')!) === 'gl');
      let count = 0;
      const original = window.requestAnimationFrame;
      window.requestAnimationFrame = (callback) => {
        count++;
        return original.call(window, callback);
      };
      await window.__frames(30);
      window.requestAnimationFrame = original;
      return count;
    });
    // The loop runs every frame while a GL surface exists: about one request per frame.
    expect(asked).toBeGreaterThan(10);
    expect(asked).toBeLessThanOrEqual(45);
  });

  test('a surface that scrolls in from the margin is drawn the frame it enters GL: its canvas is never shown empty', async () => {
    await mount(
      `<glass-backdrop id="bd" style="position:absolute;left:0;top:0;width:800px;height:3000px">` +
        `<glass-surface id="a" style="position:absolute;left:10px;top:900px;${SIZE}"></glass-surface></glass-backdrop>`,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a')!;
      const mode = () => t.getWebglSurfaceMode(a);
      const solid = document.createElement('canvas');
      solid.width = 8;
      solid.height = 8;
      const context = solid.getContext('2d')!;
      context.fillStyle = 'rgb(220, 30, 30)';
      context.fillRect(0, 0, 8, 8);
      t.setGlassBackdrop(solid, { element: document.getElementById('bd')! });
      // 900px is outside the viewport (600px) and outside the 25% margin (150px): it stays CSS, takes no slot.
      await window.__frames(4);
      const far = { mode: mode(), count: t.getWebglSurfaceCount() };
      // At 700px it is still below the viewport but inside the margin: it enters GL before it is visible.
      window.scrollTo(0, 200);
      await window.__until(() => mode() === 'gl');
      const canvas = t.getWebglSurfaceCanvas(a)!;
      const shown = !canvas.hidden;
      const alpha = canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3]!;
      return { far, warm: { mode: mode(), shown, alpha, visible: a.getBoundingClientRect().top >= 600 } };
    });
    expect(result.far).toEqual({ mode: 'css', count: 0 });
    expect(result.warm.mode).toBe('gl');
    expect(result.warm.visible).toBe(true);
    // Shown only with pixels in it.
    expect(result.warm.shown).toBe(true);
    expect(result.warm.alpha).toBeGreaterThan(200);
  });

  // G10-e: html-in-canvas (a mock of the documented API: the browsers of the test do not have it)

  const HTML_MARKUP =
    `<glass-config webgl-backdrop="html-in-canvas"><glass-backdrop id="bd" style="position:fixed;left:0;top:0;width:300px;height:200px">` +
    `<div slot="live" id="live">Live</div>` +
    `<glass-surface id="s" style="position:fixed;left:20px;top:20px;${SIZE}"></glass-surface></glass-backdrop></glass-config>`;

  /** A mock of the documented html-in-canvas API. `refuse` makes the texture upload throw, like a browser that refuses it. */
  async function mockHtmlInCanvas(refuse = false): Promise<void> {
    await page.evaluate((refuseUpload) => {
      const calls = { upload: 0, capture: 0, paint: 0 };
      (window as unknown as { __hic: typeof calls }).__hic = calls;
      Object.defineProperty(CanvasRenderingContext2D.prototype, 'drawElementImage', { configurable: true, value() {} });
      Object.defineProperty(HTMLCanvasElement.prototype, 'content', {
        configurable: true,
        get(this: HTMLCanvasElement) {
          return this.getAttribute('content');
        },
      });
      Object.defineProperty(HTMLCanvasElement.prototype, 'captureElementImage', {
        configurable: true,
        value() {
          calls.capture++;
          return { fakeElementImage: true };
        },
      });
      Object.defineProperty(HTMLCanvasElement.prototype, 'getElementImageDefaultSize', { configurable: true, value: () => ({ width: 64.2, height: 32 }) });
      Object.defineProperty(HTMLCanvasElement.prototype, 'requestPaint', {
        configurable: true,
        value(this: HTMLCanvasElement) {
          calls.paint++;
          requestAnimationFrame(() => this.dispatchEvent(new Event('paint')));
        },
      });
      Object.defineProperty(WebGL2RenderingContext.prototype, 'texElementSubImage2D', {
        configurable: true,
        value() {
          calls.upload++;
          if (refuseUpload) throw new Error('upload refused');
        },
      });
    }, refuse);
  }

  test('html-in-canvas with the API present: the live slot is the texture and the surface draws with WebGL', async () => {
    await mockHtmlInCanvas();
    await mount(HTML_MARKUP);
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const calls = (window as unknown as { __hic: { upload: number; capture: number; paint: number } }).__hic;
      const s = document.getElementById('s')!;
      const gl = await window.__until(() => t.getWebglSurfaceMode(s) === 'gl', 120);
      await window.__frames(2);
      const bd = document.getElementById('bd')!;
      const canvas = bd.shadowRoot!.querySelector('canvas.live');
      return {
        gl,
        calls: { ...calls },
        content: canvas?.getAttribute('content'),
        drawable: canvas?.querySelector('[drawable]')?.getAttribute('drawable') !== undefined,
        liveInCanvas: !!canvas?.querySelector('slot[name=live]'),
      };
    });
    expect(result.gl).toBe(true);
    expect(result.calls.upload).toBeGreaterThan(0);
    expect(result.calls.capture).toBeGreaterThan(0);
    expect(result.content).toBe('drawable');
    expect(result.liveInCanvas).toBe(true);
    expect(errors).toEqual([]);
  });

  test('html-in-canvas without the API: the surface silently uses CSS and the live slot is plain DOM', async () => {
    await page.evaluate(() => {
      for (const name of ['captureElementImage', 'getElementImageDefaultSize', 'content']) {
        Object.defineProperty(HTMLCanvasElement.prototype, name, { configurable: true, value: undefined });
      }
    });
    await mount(HTML_MARKUP);
    await page.evaluate(() => window.__frames(6));
    const result = await page.evaluate(() => {
      const bd = document.getElementById('bd')!;
      const s = document.getElementById('s') as GlassSurface;
      return {
        mode: window.glassSurfaceTest.getWebglSurfaceMode(s),
        lens: !!s.shadowRoot!.querySelector('.lens'),
        canvas: !!bd.shadowRoot!.querySelector('canvas'),
        slot: !!bd.shadowRoot!.querySelector('slot[name=live]'),
      };
    });
    expect(result).toEqual({ mode: 'css', lens: true, canvas: false, slot: true });
    expect(errors).toEqual([]);
  });

  test('html-in-canvas with a partial API (no drawElementImage): CSS, and the live slot is plain DOM', async () => {
    await mockHtmlInCanvas();
    await page.evaluate(() => {
      delete (CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>).drawElementImage;
    });
    await mount(HTML_MARKUP);
    await page.evaluate(() => window.__frames(6));
    const result = await page.evaluate(() => {
      const bd = document.getElementById('bd')!;
      return {
        mode: window.glassSurfaceTest.getWebglSurfaceMode(document.getElementById('s')!),
        canvas: !!bd.shadowRoot!.querySelector('canvas'),
      };
    });
    expect(result).toEqual({ mode: 'css', canvas: false });
  });

  test('a refused html-in-canvas upload is tried once and warned once, however often the live DOM paints', async () => {
    const warnings: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('WebGL texture')) warnings.push(message.text());
    });
    await mockHtmlInCanvas(true);
    await mount(HTML_MARKUP);
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const calls = (window as unknown as { __hic: { upload: number } }).__hic;
      await window.__until(() => calls.upload > 0, 120);
      await window.__frames(4);
      const canvas = document.getElementById('bd')!.shadowRoot!.querySelector('canvas.live')!;
      for (let i = 0; i < 6; i++) {
        canvas.dispatchEvent(new Event('paint'));
        await window.__frames(2);
      }
      return { upload: calls.upload, mode: t.getWebglSurfaceMode(document.getElementById('s')!) };
    });
    expect(result).toEqual({ upload: 1, mode: 'css' });
    expect(warnings.length).toBe(1);
  });

  test('page-default backdrop: a surface that enters from the margin is GL, and stays GL when it scrolls fully in', async () => {
    await mount(
      `<div style="height:3000px"></div><glass-surface id="a" style="position:absolute;left:10px;top:700px;${SIZE}"></glass-surface>`,
      BACKDROP,
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a')!;
      // 700px is below the viewport (600px) and inside the 25% margin.
      const warm = await window.__until(() => t.getWebglSurfaceMode(a) === 'gl');
      window.scrollTo(0, 400);
      await window.__frames(6);
      return { warm, visible: a.getBoundingClientRect().bottom <= 600, mode: t.getWebglSurfaceMode(a) };
    });
    expect(result).toEqual({ warm: true, visible: true, mode: 'gl' });
  });

  test('the cap gives slots to surfaces inside the viewport first: a margin surface yields its slot to a visible one', async () => {
    await mount(
      `<div style="height:3000px"></div>` +
        `<glass-surface id="m" style="position:absolute;left:10px;top:700px;${SIZE}"></glass-surface>` +
        `<glass-surface id="v" style="position:absolute;left:10px;top:1000px;${SIZE}"></glass-surface>`,
      { backdrop: true, config: { webglMaxSurfaces: 1 } },
    );
    const result = await page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const mode = (id: string) => t.getWebglSurfaceMode(document.getElementById(id)!);
      // m is in the margin below the viewport and holds the only slot; v is far below.
      await window.__until(() => mode('m') === 'gl');
      const before = [mode('m'), mode('v')];
      // Now m is just above the viewport (in the margin) and v is inside it.
      window.scrollTo(0, 900);
      const done = await window.__until(() => mode('v') === 'gl');
      await window.__frames(3);
      return { before, done, after: [mode('m'), mode('v')], count: t.getWebglSurfaceCount() };
    });
    expect(result.before).toEqual(['gl', 'css']);
    expect(result.done).toBe(true);
    expect(result.after).toEqual(['css', 'gl']);
    expect(result.count).toBe(1);
  });

  test('a scope with no surface in GL has no texture; it is uploaded again when a surface returns', async () => {
    await mount(
      `<glass-backdrop id="bd" style="position:absolute;left:0;top:0;width:800px;height:4000px">` +
        `<glass-surface id="a" style="position:absolute;left:10px;top:100px;${SIZE}"></glass-surface></glass-backdrop>`,
    );
    const result = await page.evaluate(async (solid) => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a')!;
      const make = new Function(`return ${solid}`)() as (color: string) => HTMLCanvasElement;
      t.setGlassBackdrop(make('rgb(220, 30, 30)'), { element: document.getElementById('bd')! });
      await window.__until(() => t.getWebglSurfaceMode(a) === 'gl');
      await window.__frames(2);
      const shown = t.getWebglTextureCount();
      window.scrollTo(0, 2000);
      await window.__until(() => t.getWebglSurfaceMode(a) === 'paused');
      await window.__frames(3);
      const away = t.getWebglTextureCount();
      window.scrollTo(0, 0);
      await window.__until(() => t.getWebglSurfaceMode(a) === 'gl');
      await window.__frames(3);
      return { shown, away, back: t.getWebglTextureCount(), mode: t.getWebglSurfaceMode(a) };
    }, SOLID);
    expect(result).toEqual({ shown: 1, away: 0, back: 1, mode: 'gl' });
  });

  // The dim and the press glow (D: G8b-d, Q30): drawn as DOM layers over the canvas, the same nodes and tokens as css.
  const GL_STAGE = `position:fixed;left:40px;top:100px;width:200px;height:100px`;
  /** A probe box inside the surface, 10px square, `dx` px from its left edge. */
  const probe = (dx: number) => ({ x: 40 + dx, y: 145, width: 10, height: 10 });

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

  /** The children of the layer of surface `a` by class, what the dim and the glow draw, and the mode. */
  const layerParts = () =>
    page.evaluate(() => {
      const el = document.getElementById('a') as GlassSurface;
      const layer = el.shadowRoot!.querySelector<HTMLElement>('.layer')!;
      const dim = layer.querySelector('.dim');
      const glow = layer.querySelector('.glow');
      return {
        mode: window.glassSurfaceTest.getWebglSurfaceMode(el),
        children: [...layer.children].map((child) => child.getAttribute('class') ?? child.tagName.toLowerCase()),
        dim: dim ? getComputedStyle(dim).backgroundColor : null,
        glowOpacity: glow ? Number(getComputedStyle(glow).opacity) : null,
        glowRadius: glow ? getComputedStyle(glow).borderTopLeftRadius : null,
        layerRadius: getComputedStyle(layer).borderTopLeftRadius,
      };
    });

  const settleGl = () =>
    page.evaluate(async () => {
      const t = window.glassSurfaceTest;
      const a = document.getElementById('a') as GlassSurface;
      await window.__until(() => t.getWebglSurfaceMode(a) === 'gl');
      await window.__frames(3);
    });

  const press = (x: number, y: number, on = true) =>
    page.evaluate(
      async ({ at, pressed }) => {
        const a = document.getElementById('a') as GlassSurface;
        a.pressOrigin = at;
        a.pressed = pressed;
        await a.updateComplete;
        await window.__frames(3);
        await new Promise((resolve) => setTimeout(resolve, 700));
      },
      { at: { x, y }, pressed: on },
    );

  // The GL blur has the strength of the css blur (it used a flat disk, whose sigma is half of css, and left stripes much sharper).
  test('GL: the blur leaves about as much stripe contrast as the css renderer, at thick and regular', async () => {
    /** Max minus min luminance along the centre line of a surface drawn by `renderer` over black and white stripes. */
    const spread = async (renderer: string, level: string, period: number): Promise<number> => {
      await mount(`<glass-surface id="a" renderer="${renderer}" glass-level="${level}" radius="20" style="position:fixed;left:100px;top:100px;width:500px;height:180px"></glass-surface>`);
      await page.evaluate(async (size) => {
        const canvas = document.createElement('canvas');
        canvas.width = 800;
        canvas.height = 600;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#000';
        context.fillRect(0, 0, 800, 600);
        context.fillStyle = '#fff';
        for (let x = 0; x < 800; x += size) context.fillRect(x, 0, size / 2, 600);
        document.body.style.cssText = `margin:0;background:url(${canvas.toDataURL()}) 0 0/800px 600px no-repeat`;
        window.glassSurfaceTest.setGlassBackdrop(canvas);
        const a = document.getElementById('a') as GlassSurface;
        await window.__until(() => a.activeRenderer !== 'webgl' || window.glassSurfaceTest.getWebglSurfaceMode(a) === 'gl');
        await window.__frames(4);
      }, period);
      const shot = await page.screenshot({ clip: { x: 160, y: 190, width: 380, height: 1 } });
      return page.evaluate(async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const data = context.getImageData(0, 0, bitmap.width, 1).data;
        let min = 255;
        let max = 0;
        for (let index = 0; index < data.length; index += 4) {
          const luminance = 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
          min = Math.min(min, luminance);
          max = Math.max(max, luminance);
        }
        return max - min;
      }, shot.toString('base64'));
    };
    // Measured in Chromium: css 20 and 64 (60px stripes), 51 (120px); the old disk gave 28, 102 and 75.
    for (const [level, period] of [['thick', 120], ['regular', 60]] as const) {
      const css = await spread('css', level, period);
      const gl = await spread('webgl', level, period);
      expect(Math.abs(gl - css)).toBeLessThan(14);
    }
  });

  test('GL: the clear level dims the drawn canvas by 35%, above the canvas and below the content', async () => {
    await mount(`<glass-surface id="a" glass-level="clear" style="${GL_STAGE}">Hi</glass-surface>`, BACKDROP);
    await settleGl();
    const parts = await layerParts();
    expect(parts.children).toEqual(['canvas', 'dim', 'glow', 'rim']);
    expect(parts.dim).toBe('rgba(0, 0, 0, 0.35)');
    // The canvas has the backdrop (red); the screen shows that colour with 35% black over it.
    const canvasRed = await page.evaluate(() => {
      const canvas = window.glassSurfaceTest.getWebglSurfaceCanvas(document.getElementById('a')!)!;
      return canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[0]!;
    });
    const [shown] = await meanColour(await page.screenshot({ clip: probe(95) }));
    expect(canvasRed).toBeGreaterThan(150);
    expect(Math.abs(shown! - canvasRed * 0.65)).toBeLessThan(8);
    // The other levels have no dim.
    await page.evaluate(() => ((document.getElementById('a') as GlassSurface).glassLevel = 'regular'));
    await settleGl();
    expect((await layerParts()).dim).toBe('rgba(0, 0, 0, 0)');
    expect(errors).toEqual([]);
  });

  test('GL: pressed draws the glow at the press origin over the canvas, clipped to the rounded corners', async () => {
    await mount(`<glass-surface id="a" radius="40" style="${GL_STAGE}">Hi</glass-surface>`, BACKDROP);
    await settleGl();
    const bare = await meanColour(await page.screenshot({ clip: probe(20) }));
    await press(20, 50);
    await settleGl();
    const parts = await layerParts();
    expect(parts.mode).toBe('gl');
    expect(parts.glowOpacity).toBe(1);
    expect(parts.glowRadius).toBe(parts.layerRadius);
    const near = await meanColour(await page.screenshot({ clip: probe(20) }));
    const far = await meanColour(await page.screenshot({ clip: probe(170) }));
    // Lighter at the origin than before and than far from it (the blue channel carries the glow on the red backdrop).
    expect(near[2]!).toBeGreaterThan(bare[2]! + 8);
    expect(near[2]!).toBeGreaterThan(far[2]! + 4);
    await press(20, 50, false);
    expect((await layerParts()).glowOpacity).toBe(0);
    expect(errors).toEqual([]);
  });

  test('GL: a live switch between css, GL and the css fallback keeps one dim and one glow, also while pressed', async () => {
    await mount(`<glass-surface id="a" glass-level="clear" renderer="css" style="${GL_STAGE}">Hi</glass-surface>`, BACKDROP);
    await press(20, 50);
    const names = ['dim', 'glow'];
    const count = (parts: Awaited<ReturnType<typeof layerParts>>) => names.map((name) => parts.children.filter((child) => child === name).length);
    const seen: Awaited<ReturnType<typeof layerParts>>[] = [];
    const set = (renderer: string) =>
      page.evaluate(async (value) => {
        const a = document.getElementById('a') as GlassSurface;
        a.setAttribute('renderer', value);
        await a.updateComplete;
        await window.__frames(4);
      }, renderer);
    for (const round of [1, 2]) {
      void round;
      await set('webgl');
      await settleGl();
      seen.push(await layerParts());
      await set('css');
      seen.push(await layerParts());
    }
    expect(seen.map((parts) => parts.children)).toEqual([
      ['canvas', 'dim', 'glow', 'rim'],
      ['lens', 'dim', 'glow', 'rim'],
      ['canvas', 'dim', 'glow', 'rim'],
      ['lens', 'dim', 'glow', 'rim'],
    ]);
    for (const parts of seen) {
      expect(count(parts)).toEqual([1, 1]);
      expect(parts.dim).toBe('rgba(0, 0, 0, 0.35)');
      expect(parts.glowOpacity).toBe(1);
    }
    // The css fallback of the webgl renderer (no usable backdrop) draws them once too.
    await page.evaluate(() => {
      window.glassSurfaceTest.configure({ renderer: 'webgl', webglBackdrop: 'none' });
      (document.getElementById('a') as GlassSurface).removeAttribute('renderer');
    });
    await page.evaluate(() => window.__frames(6));
    const fallback = await layerParts();
    expect(fallback.mode).toBe('css');
    expect(fallback.children).toEqual(['lens', 'dim', 'glow', 'rim']);
    expect(fallback.dim).toBe('rgba(0, 0, 0, 0.35)');
    expect(fallback.glowOpacity).toBe(1);
    // Leaving the renderer leaves nothing of GL behind.
    await set('css');
    expect((await layerParts()).children).toEqual(['lens', 'dim', 'glow', 'rim']);
  });

  test('GL: Reduce Transparency and Increase Contrast have no dim and keep the glow', async () => {
    for (const config of [{ transparency: 'reduced' }, { contrast: 'more' }]) {
      await mount(`<glass-surface id="a" glass-level="clear" style="${GL_STAGE}">Hi</glass-surface>`, { ...BACKDROP, config });
      await press(20, 50);
      await settleGl();
      const parts = await layerParts();
      expect(parts.dim).toBe('rgba(0, 0, 0, 0)');
      expect(parts.glowOpacity).toBe(1);
      expect(parts.children.filter((child) => child === 'dim')).toHaveLength(1);
      expect(parts.children.filter((child) => child === 'glow')).toHaveLength(1);
    }
  });
});
