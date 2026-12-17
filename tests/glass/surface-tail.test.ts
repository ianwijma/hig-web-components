// The tail (arrow) of a glass surface in a real browser (S09): the css renderer in every engine (BROWSER=webkit or firefox runs
// the same tests there), the svg and WebGL renderers in Chromium. A pixel probe at the tip of the tail on all four sides,
// and the rule that a surface without a tail renders exactly as before.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassSurface } from '../../packages/core/src/index';

declare global {
  interface Window {
    __frames: (count: number) => Promise<void>;
    /** Waits (in frames) until the check is true. Resolves with the last answer. */
    __until: (check: () => boolean, frames?: number) => Promise<boolean>;
  }
}

// Software GL is slow.
setDefaultTimeout(30_000);

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';
if (!BROWSER_TYPES[ENGINE_NAME]) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
/** The svg renderer is Chromium only (its backdrop filter); the WebGL renderer is tested where the software rasteriser is set up. */
const RENDERERS = ENGINE_NAME === 'chromium' ? (['css', 'svg', 'webgl'] as const) : (['css'] as const);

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

type Side = 'top' | 'right' | 'bottom' | 'left';
type Renderer = (typeof RENDERERS)[number];
type Rgb = [number, number, number];

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
/** The backdrop: flat and dark, so glass (a light tint over it) and bare backdrop are far apart. */
const BACKDROP: Rgb = [10, 60, 30];
/** The surface box on the page: 240 x 100 at (60, 60), tail strip included. */
const BOX = { x: 60, y: 60, width: 240, height: 100 };
const TAIL = { width: 39, height: 13 };
/** Where the tip of the tail is, and a point beside the tail in its strip, 3 px from the edge of the box. */
function probes(side: Side): { offset: number; tip: [number, number]; beside: [number, number] } {
  const { x, y, width, height } = BOX;
  const horizontal = side === 'top' || side === 'bottom';
  const offset = horizontal ? 80 : 40;
  const edge = { top: y + 3, bottom: y + height - 3, left: x + 3, right: x + width - 3 }[side];
  return horizontal
    ? { offset, tip: [x + offset, edge], beside: [x + offset + 30, edge] }
    : { offset, tip: [edge, y + offset], beside: [edge, y + offset + 30] };
}

/** The layer of a no-tail surface, as the code drew it before the tail existed (captured from the commit before S09). */
const NO_TAIL_OUTLINE: Record<Renderer, string> = {
  css: 'div.layer glass(div.lens,div.dim,div.glow,div.rim)',
  svg: 'div.layer glass(div.clip(div.lens),div.dim,div.glow,div.rim,svg(filter(feImage,feDisplacementMap)))',
  webgl: 'div.layer glass(canvas,div.dim,div.glow,div.rim)',
};
/** The custom properties on that layer. The svg renderer adds the filter. */
const NO_TAIL_PROPERTIES = [
  '--_glass-blur',
  '--_glass-refract-depth',
  '--_glass-refract-shift',
  '--_glass-dim',
  '--_glass-tint',
  '--_glass-brightness',
];

describe(ENGINE_NAME, () => {
  let browser: Browser;
  let page: Page;
  let errors: string[];

  beforeAll(async () => {
    browser = await BROWSER_TYPES[ENGINE_NAME]!.launch(
      ENGINE_NAME === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
  });

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(async () => {
    page = await browser.newPage({ viewport: { width: 400, height: 300 } });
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
      window.__until = async (check, frames = 120) => {
        for (let i = 0; i < frames; i++) {
          if (check()) return true;
          await window.__frames(1);
        }
        return check();
      };
    });
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
  });

  afterEach(async () => {
    expect(errors).toEqual([]);
    await page.close();
  });

  /** One glass surface over the flat backdrop, with a tail or without, drawn by `renderer`. Waits until the renderer has drawn it. */
  async function mount(renderer: Renderer, tail: { side: Side; offset: number } | null, shadow?: string): Promise<void> {
    await page.evaluate(
      async ({ name, wanted, size, colour, box, shadowToken }) => {
        const t = window.glassSurfaceTest;
        t.define();
        t.registerRenderer(t.webglRenderer);
        t.configure({ renderer: name });
        document.documentElement.style.colorScheme = 'light';
        document.body.style.cssText = `margin:0;width:400px;height:300px;background:rgb(${colour.join(',')})`;
        // The WebGL renderer sees only the declared backdrop: the same flat colour, over the viewport (the other renderers read the page).
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 8;
        const context = canvas.getContext('2d')!;
        context.fillStyle = `rgb(${colour.join(',')})`;
        context.fillRect(0, 0, 8, 8);
        t.setGlassBackdrop(canvas);
        document.body.innerHTML = `<glass-surface id="s" radius="20" style="position:absolute;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px"></glass-surface>`;
        const surface = document.getElementById('s') as GlassSurface;
        // A popover sets its own shadow token on its surface; the tail shadow must follow it.
        if (shadowToken) surface.style.setProperty('--glass-material-shadow', shadowToken);
        if (wanted) surface.tail = { ...wanted, ...size };
        await surface.updateComplete;
        const layer = surface.renderRoot.querySelector('.layer')!;
        await window.__until(() => {
          if (name === 'webgl') return t.getWebglSurfaceMode(surface) === 'gl';
          if (name === 'svg') return !!layer.querySelector('feImage')?.getAttribute('href');
          return true;
        });
        await window.__frames(8);
      },
      { name: renderer, wanted: tail, size: TAIL, colour: BACKDROP, box: BOX, shadowToken: shadow ?? null },
    );
  }

  /** The pixels of the page at the given points, as the user sees them (a real screenshot, read back through a canvas). */
  async function pixels(points: [number, number][]): Promise<Rgb[]> {
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(
      async ({ data, at }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return at.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3) as Rgb);
      },
      { data: png, at: points },
    );
  }

  const distance = (a: Rgb, b: Rgb): number => Math.max(...a.map((value, index) => Math.abs(value - b[index]!)));

  for (const renderer of RENDERERS) {
    describe(renderer, () => {
      for (const side of SIDES) {
        test(`${side}: the tail is drawn as glass at its tip and the strip beside it shows the backdrop`, async () => {
          const { offset, tip, beside } = probes(side);
          await mount(renderer, { side, offset });
          const [atTip, atSide] = await pixels([tip, beside]);
          // The strip beside the tail is outside the body, so only the backdrop (and a whisper of shadow) is there.
          expect(distance(atSide!, BACKDROP)).toBeLessThan(25);
          // The tip is glass: a light tint over the dark backdrop.
          expect(distance(atTip!, BACKDROP)).toBeGreaterThan(40);
        });
      }

      for (const [name, token, layers] of [
        ['one layer (iOS look)', '0 10px 80px rgb(0 0 0 / 0.9)', 1],
        ['two layers (macOS look)', '0 8px 15px rgb(0 0 0 / 0.6), 0 2px 4px rgb(0 0 0 / 0.5)', 2],
      ] as const) {
        test(`the shadow of a tailed surface follows --glass-material-shadow and looks like the shadow without a tail: ${name}`, async () => {
          // Below the box, well away from the tail (on top): only the shadow darkens the backdrop there.
          const below: [number, number][] = [
            [BOX.x + 200, BOX.y + BOX.height + 4],
            [BOX.x + 200, BOX.y + BOX.height + 20],
          ];
          await mount(renderer, null, token);
          const plain = await pixels(below);
          await mount(renderer, { side: 'top', offset: 80 }, token);
          const tailed = await pixels(below);
          // The shadow shows (the backdrop is darker there) ...
          expect(distance(plain[0]!, BACKDROP)).toBeGreaterThan(6);
          // ... and the tailed surface casts the same one.
          expect(distance(plain[0]!, tailed[0]!)).toBeLessThanOrEqual(6);
          expect(distance(plain[1]!, tailed[1]!)).toBeLessThanOrEqual(6);
          // One shadow node per layer of the token.
          const nodes = await page.evaluate(() => [...(document.getElementById('s') as GlassSurface).renderRoot.querySelectorAll<HTMLElement>('.tail-shadow')].map((node) => node.style.filter));
          expect(nodes.length).toBe(layers);
        });
      }

      test('a surface without a tail draws exactly what it drew before the tail existed, and returns to it when the tail goes away', async () => {
        await mount(renderer, null);
        const read = () =>
          page.evaluate(() => {
            // What the renderer drew into the layer as one string: tag, class, children.
            const outline = (node: Element): string => {
              const own = node.localName + (node.getAttribute('class') ? `.${node.getAttribute('class')}` : '');
              return node.children.length ? `${own}(${[...node.children].map(outline).join(',')})` : own;
            };
            const layer = (document.getElementById('s') as GlassSurface).renderRoot.querySelector('.layer') as HTMLElement;
            const href = layer.querySelector('feImage')?.getAttribute('href') ?? null;
            return {
              outline: outline(layer),
              properties: [...layer.style].filter((name) => name.startsWith('--')),
              tail: (document.getElementById('s') as GlassSurface).tail,
              href,
              layerClass: layer.className,
            };
          });
        const before = await read();
        expect(before.outline).toBe(NO_TAIL_OUTLINE[renderer]);
        expect(before.layerClass).toBe('layer glass');
        expect(before.tail).toBeNull();
        expect(before.properties.filter((name) => !name.startsWith('--_glass-svg-filter'))).toEqual(NO_TAIL_PROPERTIES);
        const shotBefore = await page.screenshot();

        // A tail on, then off again: the layer is the one it was, down to the pixels (and the same svg map).
        await page.evaluate(async () => {
          const surface = document.getElementById('s') as GlassSurface;
          surface.tail = { side: 'bottom', offset: 80, width: 39, height: 13 };
          await surface.updateComplete;
          await window.__frames(8);
        });
        expect((await read()).layerClass).toBe('layer glass tailed');
        await page.evaluate(async () => {
          const surface = document.getElementById('s') as GlassSurface;
          surface.tail = null;
          await surface.updateComplete;
          await window.__until(() => !surface.renderRoot.querySelector('.tailed'));
          await window.__frames(8);
        });
        const after = await read();
        expect(after).toEqual(before);
        const shotAfter = await page.screenshot();
        expect(shotAfter.equals(shotBefore)).toBe(true);
      });
    });
  }

  test('the tail follows a new offset and a new side (css)', async () => {
    const renderer = RENDERERS[0];
    await mount(renderer, { side: 'bottom', offset: 80 });
    const before = probes('bottom');
    const moved = { x: BOX.x + 180, y: before.tip[1] };
    const [oldTip, oldMoved] = await pixels([before.tip, [moved.x, moved.y]]);
    expect(distance(oldTip!, BACKDROP)).toBeGreaterThan(40);
    expect(distance(oldMoved!, BACKDROP)).toBeLessThan(25);
    await page.evaluate(async () => {
      const surface = document.getElementById('s') as GlassSurface;
      surface.tail = { side: 'bottom', offset: 180, width: 39, height: 13 };
      await surface.updateComplete;
      await window.__frames(8);
    });
    const [gone, here] = await pixels([before.tip, [moved.x, moved.y]]);
    expect(distance(gone!, BACKDROP)).toBeLessThan(25);
    expect(distance(here!, BACKDROP)).toBeGreaterThan(40);
  });

  test('the tail shadow follows a shadow token that changes after the first draw (a platform switch moves it, the size does not)', async () => {
    await mount('css', { side: 'top', offset: 80 }, '0 10px 80px rgb(0 0 0 / 0.9)');
    const count = () =>
      page.evaluate(() => (document.getElementById('s') as GlassSurface).renderRoot.querySelectorAll('.tail-shadow').length);
    expect(await count()).toBe(1);
    await page.evaluate(async () => {
      const surface = document.getElementById('s') as GlassSurface;
      // The token as the other platform resolves it; the platform attribute is the change the surface is told about.
      surface.style.setProperty('--glass-material-shadow', '0 8px 15px rgb(0 0 0 / 0.6), 0 2px 4px rgb(0 0 0 / 0.5)');
      surface.setAttribute('platform', 'macos');
      await window.__frames(8);
    });
    expect(await count()).toBe(2);
  });

  test('svg: the displacement map follows the tail (a new map for a tail, and for an offset a pixel away)', async () => {
    if (ENGINE_NAME !== 'chromium') return;
    await mount('svg', null);
    const hrefs: (string | null)[] = [];
    const read = () => page.evaluate(() => (document.getElementById('s') as GlassSurface).renderRoot.querySelector('feImage')?.getAttribute('href') ?? null);
    hrefs.push(await read());
    for (const offset of [80, 81, 80]) {
      await page.evaluate(async (next) => {
        const surface = document.getElementById('s') as GlassSurface;
        const before = surface.renderRoot.querySelector('feImage')?.getAttribute('href');
        surface.tail = { side: 'bottom', offset: next, width: 39, height: 13 };
        await surface.updateComplete;
        await window.__until(() => surface.renderRoot.querySelector('feImage')?.getAttribute('href') !== before);
        await window.__frames(4);
      }, offset);
      hrefs.push(await read());
    }
    expect(new Set(hrefs).size).toBe(3);
    // Back at 80: the cached map of the first 80, byte for byte.
    expect(hrefs[3]).toBe(hrefs[1]);
    // Half a pixel more rounds to the same key: no new map.
    await page.evaluate(async () => {
      const surface = document.getElementById('s') as GlassSurface;
      surface.tail = { side: 'bottom', offset: 80.4, width: 39, height: 13 };
      await surface.updateComplete;
      await window.__frames(8);
    });
    expect(await read()).toBe(hrefs[1]!);
  });

  test('the renderer can change while the tail is shown, and the tail stays', async () => {
    if (ENGINE_NAME !== 'chromium') return;
    const { offset, tip, beside } = probes('left');
    await mount('css', { side: 'left', offset });
    for (const name of ['svg', 'webgl', 'css'] as const) {
      await page.evaluate(async (next) => {
        const t = window.glassSurfaceTest;
        t.configure({ renderer: next });
        const surface = document.getElementById('s') as GlassSurface;
        await window.__until(() => surface.activeRenderer === next && (next !== 'webgl' || t.getWebglSurfaceMode(surface) === 'gl'));
        await window.__frames(12);
      }, name);
      const [atTip, atSide] = await pixels([tip, beside]);
      expect(distance(atSide!, BACKDROP)).toBeLessThan(25);
      expect(distance(atTip!, BACKDROP)).toBeGreaterThan(40);
    }
  });
});
