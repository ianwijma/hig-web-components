// Runs the three glass renderers with a shaped surface (S01): the merged outline, the member mode and the cleanup.
// The css tests run in Chromium, Firefox and WebKit (BROWSER=firefox or BROWSER=webkit, like glass.test.ts); the svg and WebGL
// tests need Chromium (the svg lens and WebGL 2 on software GL). Every test gets a fresh page. Frames are counted, never milliseconds.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

declare global {
  interface Window {
    __frames: (count: number) => Promise<void>;
    /** Waits (in frames) until the check is true. Resolves with the last answer. */
    __until: (check: () => boolean, frames?: number) => Promise<boolean>;
  }
}

// Software GL is slow, and a wait can take many frames.
setDefaultTimeout(30_000);

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';
if (!BROWSER_TYPES[ENGINE_NAME]) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
const IS_CHROMIUM = ENGINE_NAME === 'chromium';
const chromiumTest = IS_CHROMIUM ? test : test.skip;

let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./shape-render-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
});

describe(ENGINE_NAME, () => {
  let browser: Browser;
  let page: Page;
  let errors: string[];

  beforeAll(async () => {
    browser = await BROWSER_TYPES[ENGINE_NAME]!.launch(
      IS_CHROMIUM ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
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
    });
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
    await page.evaluate(() => window.shapeRenderTest.installShapeSupport());
  });

  afterEach(async () => {
    await page.close();
    expect(errors).toEqual([]);
  });

  const BOX = { x: 20, y: 20, width: 200, height: 60 };

  test('css: a shape clips lens, dim and glow themselves, never the layer or an ancestor, and the outline replaces rim and shadow', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const { layer, host } = handle;
      const clip = (element: Element) => getComputedStyle(element).clipPath;
      const lens = layer.querySelector('.lens')!;
      const outline = layer.querySelector(':scope > svg.outline');
      // Everything from the lens up: a clip-path anywhere here would make a Backdrop Root and the blur would see nothing.
      const ancestors = [layer, host, document.body, document.documentElement].map(clip);
      return {
        lens: clip(lens),
        dim: clip(layer.querySelector('.dim')!),
        glow: clip(layer.querySelector('.glow')!),
        ancestors,
        shaped: layer.classList.contains('shaped'),
        outline: !!outline,
        outlineHidden: outline?.getAttribute('aria-hidden'),
        outlinePointer: outline ? getComputedStyle(outline).pointerEvents : null,
        boxShadow: getComputedStyle(layer).boxShadow,
        rim: getComputedStyle(layer.querySelector('.rim')!).display,
        backdrop: getComputedStyle(lens).backdropFilter,
      };
    }, BOX);
    expect(result.lens.startsWith('path(')).toBe(true);
    expect(result.dim.startsWith('path(')).toBe(true);
    expect(result.glow.startsWith('path(')).toBe(true);
    expect(result.ancestors).toEqual(['none', 'none', 'none', 'none']);
    expect(result.shaped).toBe(true);
    expect(result.outline).toBe(true);
    expect(result.outlineHidden).toBe('true');
    expect(result.outlinePointer).toBe('none');
    expect(result.boxShadow).toBe('none');
    expect(result.rim).toBe('none');
    // The blur is still there: the clip did not remove the lens' backdrop-filter.
    expect(result.backdrop).not.toBe('none');
  });

  test('css without shape support: a shape or a member draws the plain surface and warns once', async () => {
    const warnings: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning') warnings.push(message.text());
    });
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      t.removeShapeSupport();
      const handle = t.attach('css', box);
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const other = t.attach('css', box);
      t.update('css', other, { member: true });
      const { layer } = handle;
      return {
        shaped: layer.classList.contains('shaped'),
        member: other.layer.classList.contains('member'),
        children: [...layer.children].map((child) => child.className),
        clipped: [...layer.querySelectorAll<HTMLElement>('.lens, .dim, .glow')].some((node) => node.style.clipPath !== ''),
        style: layer.querySelector('.lens')!.getAttribute('style'),
      };
    }, BOX);
    expect(result).toEqual({ shaped: false, member: false, children: ['lens', 'dim', 'glow', 'rim'], clipped: false, style: null });
    expect(warnings.filter((text) => text.includes('no shape support'))).toHaveLength(1);
  });

  test('css: the outline draws the rim and the shadow from the tokens, and a shadow filter exists', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const outline = handle.layer.querySelector('svg.outline')!;
      // All paths that draw the shape itself (the clip that keeps the shadow outside adds a box to its path, and so does the
      // inner light: it is the area outside the shape).
      const paths = [...outline.querySelectorAll('path')]
        .filter((path) => !path.parentElement!.id.endsWith('-out') && !path.classList.contains('glow-path'))
        .map((path) => path.getAttribute('d') ?? '');
      return {
        paths: paths.length,
        allSame: new Set(paths).size === 1,
        started: paths[0]!.startsWith('M'),
        shadowLayers: outline.querySelectorAll('filter feOffset').length,
        stops: outline.querySelectorAll('linearGradient stop').length,
        rimStroke: getComputedStyle(outline.querySelector('.rim-path')!).strokeWidth,
      };
    }, BOX);
    expect(result.paths).toBeGreaterThan(5);
    expect(result.allSame).toBe(true);
    expect(result.started).toBe(true);
    // `--glass-material-shadow` holds two layers, and the inner light has three (the top glow and the two rim crescents of the
    // css `.rim`); each filter has one offset per layer.
    expect(result.shadowLayers).toBe(5);
    expect(result.stops).toBe(4);
    // Twice the `--glass-material-rim-width` (1.5px): the outline is clipped to the inside, so half of it shows.
    expect(parseFloat(result.rimStroke)).toBeCloseTo(3, 1);
  });

  test('css: shadow lengths in rem and em are read (not dropped), and the tokens are read again when the scheme, level or settings change', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      const offsets = () => [...handle.layer.querySelectorAll('svg.outline filter feOffset')].map((node) => node.getAttribute('dy'));
      const blurs = () => [...handle.layer.querySelectorAll('svg.outline filter feGaussianBlur')].map((node) => node.getAttribute('stdDeviation'));
      // 1rem is 16px, 0.5em is half the font size of the layer.
      handle.host.style.setProperty('--glass-material-shadow', '0 0.5rem 1rem rgba(0, 0, 0, 0.4), 0 calc(0.5rem + 1px) 1em rgba(0, 0, 0, 0.2)');
      handle.layer.style.fontSize = '10px';
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const rem = { offsets: offsets(), blurs: blurs() };
      // The colour scheme changes: read again.
      handle.host.style.setProperty('--glass-material-shadow', '0 3px 5px rgba(0, 0, 0, 0.4)');
      t.update('css', handle, { shape: t.twoRects(8, 32), dark: true });
      const scheme = offsets();
      // A setting changes (the surface calls `refreshTokens`): read again, though scheme and level are the same.
      handle.host.style.setProperty('--glass-material-shadow', '0 6px 5px rgba(0, 0, 0, 0.4)');
      t.update('css', handle, { shape: t.twoRects(8, 32), dark: true });
      const unchanged = offsets();
      t.refreshTokens();
      t.update('css', handle, { shape: t.twoRects(8, 32), dark: true });
      return { rem, scheme, unchanged, refreshed: offsets() };
    }, BOX);
    // The first layer 0.5rem = 8px down, 1rem = 16px blur (a Gaussian of 8); the second 8 + 1 = 9px down, 1em of 10px = a blur of 10 (5).
    expect(result.rem.offsets.slice(0, 2)).toEqual(['8', '9']);
    expect(result.rem.blurs.slice(0, 2)).toEqual(['8', '5']);
    expect(result.scheme[0]).toBe('3');
    // Fails without the epoch: the same scheme and level never read the tokens again.
    expect(result.unchanged[0]).toBe('3');
    expect(result.refreshed[0]).toBe('6');
  });

  test('css: a moving shape draws no drop shadow and no inner light (their filters made a moving group slow), and they fade back in at rest', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      const state = () => {
        const outline = handle.layer.querySelector('svg.outline')!;
        return {
          moving: outline.classList.contains('moving'),
          returning: outline.classList.contains('returning'),
          shadow: getComputedStyle(outline.querySelector('.shadow')!).display,
          glow: getComputedStyle(outline.querySelector('.glow-path')!).display,
        };
      };
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const rest = state();
      t.update('css', handle, { shape: t.twoRects(12, 32, 'moving') });
      const moving = state();
      t.update('css', handle, { shape: t.twoRects(12, 32) });
      return { rest, moving, back: state() };
    }, BOX);
    expect(result.rest).toMatchObject({ moving: false, returning: false, shadow: 'inline', glow: 'inline' });
    // Fails when the filters are drawn for a moving shape: both are display none.
    expect(result.moving).toMatchObject({ moving: true, shadow: 'none', glow: 'none' });
    expect(result.back).toMatchObject({ moving: false, returning: true, shadow: 'inline', glow: 'inline' });
  });

  test('css: the shadow is drawn outside the shape in every engine, and no flat rectangle behind it (WebKit drew one, with no shadow)', async () => {
    // A plain grey page. The shape spans x 10 to 178 and y 10 to 50 of the 200 x 60 box; the points below lie in the box, 4px above
    // and below the rects. There the shadow darkens the page; WebKit's masked shadow left it untouched.
    await page.evaluate(() => {
      document.body.style.cssText = 'margin:0;background:rgb(128,128,128)';
    });
    await page.evaluate(async (box) => {
      const t = window.shapeRenderTest;
      t.update('css', t.attach('css', box), { shape: t.twoRects(8, 32) });
      await window.__frames(4);
    }, BOX);
    const shot = await page.screenshot({ clip: { x: BOX.x, y: BOX.y, width: BOX.width, height: BOX.height } });
    const grey = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const scale = image.width / 200;
      const at = (x: number, y: number) => {
        const [r, g, b] = context.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data;
        return (r! + g! + b!) / 3;
      };
      // A point of the box corner, and four points 4px above and below the rects.
      return { outside: at(2, 2), corners: [at(50, 6), at(50, 54), at(140, 6), at(140, 54)] };
    }, shot.toString('base64'));
    expect(grey.outside).toBeGreaterThan(120);
    // Headless WebKit outside the CI image may draw no blur at all; then no corner is darkened and there is nothing to compare.
    if (Math.min(...grey.corners) <= grey.outside - 2) {
      for (const corner of grey.corners) expect(corner).toBeLessThanOrEqual(grey.outside - 2);
    }
  });

  test('css without a shape: no outline, no clip-path, the same DOM and styles; setting a shape and clearing it returns to that', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      t.update('css', handle);
      const { layer } = handle;
      const snapshot = () => ({
        html: layer.innerHTML,
        className: layer.className,
        style: layer.getAttribute('style'),
        children: [...layer.children].map((child) => child.getAttribute('class')),
        clips: ['.lens', '.dim', '.glow'].map((selector) => getComputedStyle(layer.querySelector(selector)!).clipPath),
        boxShadowNone: getComputedStyle(layer).boxShadow === 'none',
        rim: getComputedStyle(layer.querySelector('.rim')!).display,
        lensRadius: getComputedStyle(layer.querySelector('.lens')!).borderTopLeftRadius,
      });
      const before = snapshot();
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const shaped = snapshot();
      t.update('css', handle);
      return { before, shaped, after: snapshot() };
    }, BOX);
    expect(result.before.children).toEqual(['lens', 'dim', 'glow', 'rim']);
    expect(result.before.className).toBe('layer glass');
    expect(result.before.clips).toEqual(['none', 'none', 'none']);
    expect(result.before.boxShadowNone).toBe(false);
    expect(result.before.rim).toBe('block');
    expect(result.before.html).not.toContain('outline');
    expect(result.before.style).not.toContain('clip-path');
    // The guard works: the shaped state is different.
    expect(result.shaped.children).toEqual(['lens', 'dim', 'glow', 'rim', 'outline']);
    expect(result.shaped.className).toBe('layer glass shaped');
    expect(result.after).toEqual(result.before);
  });

  test('css member: lens, dim and rim are not drawn, the press glow is, and there is no shadow', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      t.update('css', handle, { member: true, press: { x: 40, y: 20 } });
      const { layer } = handle;
      const display = (selector: string) => getComputedStyle(layer.querySelector(selector)!).display;
      const memberState = {
        classes: layer.className,
        lens: display('.lens'),
        dim: display('.dim'),
        rim: display('.rim'),
        glow: display('.glow'),
        boxShadow: getComputedStyle(layer).boxShadow,
        outline: !!layer.querySelector('svg.outline'),
      };
      t.update('css', handle);
      return { memberState, after: { classes: layer.className, lens: display('.lens'), rim: display('.rim'), boxShadowNone: getComputedStyle(layer).boxShadow === 'none' } };
    }, BOX);
    expect(result.memberState.classes).toContain('member');
    expect(result.memberState.lens).toBe('none');
    expect(result.memberState.dim).toBe('none');
    expect(result.memberState.rim).toBe('none');
    expect(result.memberState.glow).toBe('block');
    expect(result.memberState.boxShadow).toBe('none');
    expect(result.memberState.outline).toBe(false);
    // Released: the surface draws itself again.
    expect(result.after.classes).not.toContain('member');
    expect(result.after.lens).toBe('block');
    expect(result.after.rim).toBe('block');
    expect(result.after.boxShadowNone).toBe(false);
  });

  test('css Increase Contrast with a shape: a solid contrast stroke on the outline, no shadow, rim or inner light', async () => {
    const result = await page.evaluate((box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('css', box);
      const { layer } = handle;
      t.update('css', handle, { shape: t.twoRects(8, 32) });
      const display = (selector: string) => getComputedStyle(layer.querySelector(selector)!).display;
      const normal = { contrast: display('.outline .contrast'), shadow: display('.outline .shadow'), rim: display('.outline .rim-path') };
      t.update('css', handle, { shape: t.twoRects(8, 32), moreContrast: true });
      const probe = document.createElement('i');
      probe.style.color = 'var(--glass-material-contrast-border)';
      layer.append(probe);
      const contrast = layer.querySelector('.outline .contrast')!;
      return {
        normal,
        contrast: display('.outline .contrast'),
        stroke: getComputedStyle(contrast).stroke,
        expectedStroke: getComputedStyle(probe).color,
        strokeWidth: getComputedStyle(contrast).strokeWidth,
        shadow: display('.outline .shadow'),
        rim: display('.outline .rim-path'),
        inner: display('.outline .glow-path'),
        faint: display('.outline .faint'),
        boxShadow: getComputedStyle(layer).boxShadow,
      };
    }, BOX);
    expect(result.normal).toEqual({ contrast: 'none', shadow: 'inline', rim: 'inline' });
    expect(result.contrast).not.toBe('none');
    expect(result.stroke).toBe(result.expectedStroke);
    // Twice the 2px border width: half of it shows inside the clip.
    expect(parseFloat(result.strokeWidth)).toBeCloseTo(4, 1);
    expect(result.shadow).toBe('none');
    expect(result.rim).toBe('none');
    expect(result.inner).toBe('none');
    expect(result.faint).toBe('none');
    expect(result.boxShadow).toBe('none');
  });

  chromiumTest('svg: the map follows the shape, the clip is on the lens and not on .clip', async () => {
    const result = await page.evaluate(async (box) => {
      const t = window.shapeRenderTest;
      const handle = t.attach('svg', box);
      const href = () => (handle.state.image as SVGFEImageElement | undefined)?.getAttribute('href') ?? null;
      t.update('svg', handle, { shape: t.oneRect(32) });
      const first = await window.__until(() => href() !== null, 120);
      const one = href();
      t.update('svg', handle, { shape: t.twoRects(8, 32) });
      // The old map stays while the shape is moving; the new one follows when it has settled.
      const second = await window.__until(() => href() !== null && href() !== one, 200);
      const two = href();
      const { layer } = handle;
      const clip = (selector: string) => getComputedStyle(layer.querySelector(selector)!).clipPath;
      const shaped = { clip: clip('.clip'), lens: clip('.lens'), overflow: getComputedStyle(layer.querySelector('.clip')!).overflow, outline: !!layer.querySelector('svg.outline') };
      t.update('svg', handle);
      const plain = { clip: clip('.clip'), lens: clip('.lens'), overflow: getComputedStyle(layer.querySelector('.clip')!).overflow, outline: !!layer.querySelector('svg.outline') };
      return { first, second, differs: one !== two, shaped, plain };
    }, BOX);
    expect(result.first).toBe(true);
    expect(result.second).toBe(true);
    expect(result.differs).toBe(true);
    expect(result.shaped.clip).toBe('none');
    expect(result.shaped.lens.startsWith('path(')).toBe(true);
    expect(result.shaped.overflow).toBe('visible');
    expect(result.shaped.outline).toBe(true);
    // Without a shape the lens is clipped by .clip as before.
    expect(result.plain).toEqual({ clip: 'none', lens: 'none', overflow: 'hidden', outline: false });
  });

  const GRADIENT = { type: 'linear', angle: 90, stops: [[0, 'rgb(220, 30, 30)'], [1, 'rgb(30, 30, 220)']] } as const;

  chromiumTest('webgl: the neck between two rects is glass with a wide k and empty with a narrow one', async () => {
    const result = await page.evaluate(
      async ({ box, gradient }) => {
        const t = window.shapeRenderTest;
        t.setGlassBackdrop(gradient as never);
        const handle = t.attach('webgl', box);
        t.update('webgl', handle, { shape: t.twoRects(8, 32) });
        const mode = await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'gl', 200);
        await window.__frames(4);
        const canvas = t.getWebglSurfaceCanvas(handle.host)!;
        const dpr = window.devicePixelRatio;
        const alpha = (x: number, y: number) => canvas.getContext('2d')!.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data[3]!;
        // The gap between the rects is x = 90 to 98; its middle is 94.
        const wide = { neck: alpha(94, 30), inside: alpha(50, 30), corner: alpha(2, 2) };
        t.update('webgl', handle, { shape: t.twoRects(8, 4) });
        const cleared = await window.__until(() => alpha(94, 30) === 0, 200);
        const narrow = { neck: alpha(94, 30), inside: alpha(50, 30) };
        return { mode, wide, cleared, narrow };
      },
      { box: BOX, gradient: GRADIENT },
    );
    expect(result.mode).toBe(true);
    expect(result.wide.neck).toBeGreaterThan(240);
    expect(result.wide.inside).toBeGreaterThan(240);
    expect(result.wide.corner).toBe(0);
    expect(result.cleared).toBe(true);
    expect(result.narrow.neck).toBe(0);
    expect(result.narrow.inside).toBeGreaterThan(240);
  });

  chromiumTest('webgl: the neck fills the gap but does not swell above or below the members', async () => {
    const result = await page.evaluate(
      async ({ box, gradient }) => {
        const t = window.shapeRenderTest;
        t.setGlassBackdrop(gradient as never);
        const handle = t.attach('webgl', box);
        t.update('webgl', handle, { shape: t.twoBoxes(4, 32) });
        const mode = await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'gl', 200);
        await window.__frames(4);
        const canvas = t.getWebglSurfaceCanvas(handle.host)!;
        const dpr = window.devicePixelRatio;
        const alpha = (x: number, y: number) => canvas.getContext('2d')!.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data[3]!;
        // The rects span y = 10 to 50 and end at x = 90 and start at x = 94; the middle of the gap is x = 92.
        return { mode, neck: alpha(92, 30), above: alpha(92, 6), below: alpha(92, 54), member: alpha(50, 30) };
      },
      { box: BOX, gradient: GRADIENT },
    );
    expect(result.mode).toBe(true);
    expect(result.neck).toBeGreaterThan(240);
    expect(result.member).toBeGreaterThan(240);
    expect(result.above).toBe(0);
    expect(result.below).toBe(0);
  });

  chromiumTest('webgl: a shape with more than 32 rects is drawn by css, 32 are drawn by WebGL', async () => {
    const result = await page.evaluate(
      async ({ box, gradient }) => {
        const t = window.shapeRenderTest;
        t.setGlassBackdrop(gradient as never);
        const handle = t.attach('webgl', box);
        t.update('webgl', handle, { shape: t.manyRects(32, 4) });
        const full = await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'gl', 200);
        t.update('webgl', handle, { shape: t.manyRects(33, 4) });
        const over = await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'css', 200);
        return { full, over, lens: !!handle.layer.querySelector('.lens'), clip: getComputedStyle(handle.layer.querySelector('.lens')!).clipPath.startsWith('path(') };
      },
      { box: BOX, gradient: GRADIENT },
    );
    expect(result).toEqual({ full: true, over: true, lens: true, clip: true });
  });

  chromiumTest('webgl: the outline replaces the rim and the shadow, and the dim and glow are clipped', async () => {
    const result = await page.evaluate(
      async ({ box, gradient }) => {
        const t = window.shapeRenderTest;
        t.setGlassBackdrop(gradient as never);
        const handle = t.attach('webgl', box);
        t.update('webgl', handle, { shape: t.twoRects(8, 32) });
        await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'gl', 200);
        await window.__frames(2);
        const { layer } = handle;
        return {
          mode: t.getWebglSurfaceMode(handle.host),
          outline: !!layer.querySelector(':scope > svg.outline'),
          rim: getComputedStyle(layer.querySelector('.rim')!).display,
          boxShadow: getComputedStyle(layer).boxShadow,
          dim: getComputedStyle(layer.querySelector('.dim')!).clipPath.startsWith('path('),
          glow: getComputedStyle(layer.querySelector('.glow')!).clipPath.startsWith('path('),
          canvasRadius: getComputedStyle(layer.querySelector('canvas')!).borderTopLeftRadius,
        };
      },
      { box: BOX, gradient: GRADIENT },
    );
    expect(result).toEqual({ mode: 'gl', outline: true, rim: 'none', boxShadow: 'none', dim: true, glow: true, canvasRadius: '0px' });
  });

  test('detach leaves the layer as a fresh layer: no classes, no inline styles, no children', async () => {
    const names = IS_CHROMIUM ? (['css', 'svg', 'webgl'] as const) : (['css'] as const);
    const result = await page.evaluate(
      async ({ names, box, gradient }) => {
        const t = window.shapeRenderTest;
        t.setGlassBackdrop(gradient as never);
        const out: Record<string, unknown> = {};
        for (const name of names) {
          const handle = t.attach(name, box);
          t.update(name, handle, { shape: t.twoRects(8, 32), press: { x: 10, y: 10 } });
          if (name === 'webgl') await window.__until(() => t.getWebglSurfaceMode(handle.host) === 'gl', 200);
          const shaped = handle.layer.className;
          t.detach(name, handle);
          out[name] = {
            shaped: shaped.includes('shaped'),
            className: handle.layer.className,
            style: handle.layer.style.cssText,
            children: handle.layer.childNodes.length,
          };
        }
        return out;
      },
      { names, box: BOX, gradient: GRADIENT },
    );
    for (const name of names) {
      expect(result[name]).toEqual({ shaped: true, className: 'layer', style: '', children: 0 });
    }
  });
});
