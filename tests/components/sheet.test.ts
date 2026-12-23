// glass-sheet (S11): detents, grabber, drag and settle, dismiss through the cancel guard, keyboard alternatives, scroll
// handoff, on-screen keyboard, renderers. Touch drags use real touch input through the DevTools protocol (Chromium only);
// taps use the touch screen of Playwright in every engine.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium. Run with Bun 1.4.5.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, type CDPSession, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassSheet } from '../../packages/core/src/index';

// Also the limit of the hooks: a new browser context on a busy machine takes more than the 5 s default.
setDefaultTimeout(30_000);

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

/** A test with 30 s: drags with pauses, springs that come to rest and a slow engine need more than the 5 s default. Inner waits are shorter (3 s), so a hang fails its own test. */
const test = (name: string, run: () => Promise<void>): void => bunTest(name, run, 30_000);
const chromiumOnly = engineName === 'chromium' ? test : bunTest.skip;

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./sheet-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context (the webgl renderer rows).
  // `--disable-gpu-rasterization`: the page is painted by the CPU. With the software GPU the first frames of every page
  // took seconds (it compiles the shaders of the blurs and the inset shadows of the full-window glass body, again for each
  // page), which made one test last 10 to 20 s here and more than 40 s on a CI runner. WebGL canvases still use the GPU path.
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium'
      ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization'] }
      : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

/** A phone: 390 by 844, touch on (a coarse pointer, so the hit targets are 44px). */
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };

/** Opens a fresh context and page. A test that needs other options calls it again. */
async function openPage(options: BrowserContextOptions = PHONE, init?: () => void): Promise<void> {
  await context?.close();
  context = await browser.newContext(options);
  page = await context.newPage();
  // Shorter than the 30 s of a test, so a wait that never ends fails its own test and does not hold the next ones.
  page.setDefaultTimeout(10_000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  if (init) await page.addInitScript(init);
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

beforeEach(async () => {
  await openPage();
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Sheet = GlassSheet;

const FILLER = '<p>Some text in the sheet.</p><button id="inner" type="button">Inner</button>';

/** Defines the elements and puts markup on the page. The sheet `s` gets a name, a grabber label and the filler content unless the markup brings its own. */
async function mount(markup = sheetMarkup()): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassSheet.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Sheet>('glass-sheet')].map((el) => el.updateComplete));
  }, markup);
}

function sheetMarkup(attributes = 'detents="medium large"', content = FILLER): string {
  return `<button id="opener" type="button">Open</button><glass-sheet id="s" aria-label="Test sheet" grabber-label="Resize sheet" ${attributes}>${content}</glass-sheet>`;
}

/** Runs a function on the sheet with this id in the page. The function may take one argument. */
function onSheet<T, A = undefined>(fn: (el: Sheet, arg: A) => T, arg?: A, id = 's'): Promise<Awaited<T>> {
  return page.evaluate(
    `(async () => { const el = document.getElementById(${JSON.stringify(id)}); return (${fn.toString()})(el, ${JSON.stringify(arg ?? null)}); })()`,
  ) as Promise<Awaited<T>>;
}

/** Opens the sheet and waits until it has come to rest. */
async function open(): Promise<void> {
  expect(await onSheet((el) => el.show())).toBe(true);
  await rest();
  // The first change of the height costs seconds in the software renderer of the test browsers and would distort the
  // pace of a drag. A programmatic move there and back (no event) pays that cost before the test starts.
  const home = await onSheet((el) => (el.detents.length > 1 ? el.detent : ''));
  if (home) {
    await onSheet((el, home) => { el.detent = el.detents.find((id: string) => id !== home)!; }, home);
    await rest();
    await onSheet((el, home) => { el.detent = home; }, home);
    await rest();
  }
}

/** The box of the dialog (the sheet) in the window. */
interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

const box = (): Promise<Box> =>
  onSheet((el) => {
    const r = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
  });

/** Waits until the sheet has stopped moving: the same box for a few frames in a row. */
async function rest(): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const el = document.getElementById('s')!;
        const dialog = el.shadowRoot!.querySelector('dialog')!;
        let last = '';
        let same = 0;
        const step = () => {
          const r = dialog.getBoundingClientRect();
          const now = `${r.top.toFixed(2)}|${r.height.toFixed(2)}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 6) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

const detent = (): Promise<string> => onSheet((el) => el.detent);
const isOpen = (): Promise<boolean> => onSheet((el) => el.open);

/** Waits until the dialog is closed and `close` reached the host. */
const closed = (): Promise<unknown> =>
  page.waitForFunction(() => {
    const host = document.getElementById('s') as Sheet & { _log?: string[] };
    return !host.shadowRoot!.querySelector('dialog')!.open && !host.hasAttribute('open');
  });

/** Logs `glass-detent-change`, `cancel` and `close` on the sheet into `window.__log`. */
async function record(): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById('s')!;
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    el.addEventListener('glass-detent-change', (event) => {
      const e = event as CustomEvent<{ detent: string; previousDetent: string }>;
      log.push(`change:${e.detail.previousDetent}>${e.detail.detent}:${e.bubbles}:${e.composed}:${e.cancelable}`);
    });
    el.addEventListener('cancel', () => log.push('cancel'));
    el.addEventListener('close', () => log.push('close'));
  });
}

const log = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]);

/** The point of the middle of the grabber, in the window. */
const grabberPoint = (): Promise<{ x: number; y: number }> =>
  onSheet((el) => {
    const r = el.shadowRoot!.querySelector('[part~="grabber"]')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

/** The height channel the sheet wrote on its dialog, in px. */
const channel = (name: string): Promise<number> =>
  onSheet((el, name) => parseFloat(el.shadowRoot!.querySelector('dialog')!.style.getPropertyValue(name)), name);

const MEDIUM = 0.5252 * 844;
const LARGE = 844 - 10;
const INSET = 6;

/** Presses the mouse at a point and moves in steps. Does not release. */
async function mouseDrag(from: { x: number; y: number }, toY: number, steps = 8): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, toY, { steps });
}

/**
 * A flick with a known speed: pointer events made in the page, one every `gap` ms of the page's own clock, so the
 * speed the sheet sees does not depend on how busy the machine or the protocol is. Presses on the grabber, moves by
 * `dy` in 6 steps and releases. Resolves with the height of the sheet at the moment of the release and, when `watch`
 * is set, the speed (px/s) it moves at in the second frame after the release.
 */
async function flick(dy: number, gap = 8, watch = false): Promise<{ atRelease: number; speed: number }> {
  return onSheet(
    (el, arg: { dy: number; gap: number; watch: boolean }) => {
      const grabber = el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement;
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const r = grabber.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const fire = (type: string, py: number): void => {
        grabber.dispatchEvent(
          new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 77, isPrimary: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: py }),
        );
      };
      const spin = (ms: number): void => {
        const end = performance.now() + ms;
        while (performance.now() < end);
      };
      fire('pointerdown', y);
      for (let step = 1; step <= 6; step++) {
        spin(arg.gap);
        fire('pointermove', y + (arg.dy * step) / 6);
      }
      const atRelease = dialog.getBoundingClientRect().height;
      fire('pointerup', y + arg.dy);
      if (!arg.watch) return Promise.resolve({ atRelease, speed: 0 });
      return new Promise<{ atRelease: number; speed: number }>((resolve) => {
        const released = performance.now();
        // The second frame after the release: the spring has run for one frame, however long a frame takes here.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const height = dialog.getBoundingClientRect().height;
            resolve({ atRelease, speed: ((height - atRelease) / (performance.now() - released)) * 1000 });
          }),
        );
      });
    },
    { dy, gap, watch },
  );
}

// Detents and layout

test('a sheet with the default detents opens at large: edge to edge below a top gap of 10px', async () => {
  await mount(sheetMarkup(''));
  await open();
  const b = await box();
  expect(b.height).toBeCloseTo(LARGE, 0);
  expect(b.top).toBeCloseTo(10, 0);
  expect(b.left).toBe(0);
  expect(b.width).toBe(390);
  expect(b.bottom).toBeCloseTo(844, 0);
  expect(await detent()).toBe('large');
});

test('detents medium large: opens at the smallest, medium is 0.5252 of the window, floating 6px from the sides and the bottom', async () => {
  await mount();
  await open();
  const b = await box();
  expect(b.height).toBeCloseTo(MEDIUM, 0);
  expect(b.left).toBeCloseTo(INSET, 0);
  expect(b.width).toBeCloseTo(390 - 2 * INSET, 0);
  expect(b.bottom).toBeCloseTo(844 - INSET, 0);
  expect(await detent()).toBe('medium');
  expect(await onSheet((el) => el.getAttribute('detent'))).toBe('medium');
});

test('detent large goes edge to edge; the opaque overlay follows the height (clear at medium, solid at large)', async () => {
  await mount(sheetMarkup('detents="medium large" detent="large"'));
  await open();
  const opacity = (): Promise<number> => onSheet((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).opacity));
  expect(await opacity()).toBeCloseTo(1, 1);
  const b = await box();
  expect(b.left).toBe(0);
  expect(b.width).toBe(390);
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await rest();
  expect(await opacity()).toBeCloseTo(0, 1);
  expect((await box()).left).toBeCloseTo(INSET, 0);
});

// large-glass: the overlay of the largest detent, in every renderer the engine can draw

const LARGE_GLASS_RENDERERS = engineName === 'chromium' ? ['css', 'svg', 'webgl'] : ['css'];

for (const renderer of LARGE_GLASS_RENDERERS) {
  for (const value of ['solid', 'frosted', 'same']) {
    test(`large-glass ${value} with the ${renderer} renderer: the overlay fades in with the height, and has its own look`, async () => {
      // A small window (480px is the lowest where medium is still a detent): the overlay is a computed style, so the pixels it
      // takes in the software rasteriser (the svg lens map, the webgl canvas) are only cost. No warm-up move of `open()` either.
      await openPage({ ...PHONE, viewport: { width: 390, height: 480 } });
      await page.evaluate(() => window.glassSheet.useWebgl('rgb(255, 150, 20)'));
      await mount(sheetMarkup(`detents="medium large" renderer="${renderer}" large-glass="${value}"`));
      expect(await onSheet((el) => el.show())).toBe(true);
      await rest();
      await page.waitForFunction((renderer) => {
        const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string };
        return surface.activeRenderer === renderer;
      }, renderer);
      const look = (): Promise<{ opacity: number; background: string; blur: string; display: string }> =>
        onSheet((el) => {
          const style = getComputedStyle(el.shadowRoot!.querySelector('.opaque')!);
          return { opacity: parseFloat(style.opacity), background: style.backgroundColor, blur: style.backdropFilter, display: style.display };
        });
      const atMedium = await look();
      await onSheet((el) => {
        el.detent = 'large';
      });
      await rest();
      const atLarge = await look();
      // Between the two detents the overlay is between the two looks (the fill follows the height).
      if (value === 'same') {
        expect(atMedium.display).toBe('none');
        expect(atLarge.display).toBe('none');
        return;
      }
      expect(atMedium.opacity).toBeCloseTo(0, 1);
      expect(atLarge.opacity).toBeCloseTo(1, 1);
      if (value === 'solid') {
        expect(atLarge.background).toBe('rgb(255, 255, 255)');
        expect(atLarge.blur).toBe('none');
      } else {
        expect(atLarge.background).toBe('rgba(255, 255, 255, 0.92)');
        expect(atLarge.blur).toContain('blur(40px)');
      }
    });
  }
}

test('light, glass-level clear: light text while the dim shows, the normal colour and readable contrast on the solid large sheet', async () => {
  const read = (): Promise<{ text: string; label: string; background: string }> =>
    onSheet((el) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--glass-color-label)';
      document.body.append(probe);
      const label = getComputedStyle(probe).color;
      probe.remove();
      return {
        text: getComputedStyle(el.querySelector('p')!).color,
        label,
        background: getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).backgroundColor,
      };
    });
  // `color-mix()` computes to `color(srgb r g b)` (0 to 1), a plain colour to `rgb()` (0 to 255).
  const luminance = (color: string): number => {
    const [r, g, b] = color.match(/[\d.]+/g)!.map(Number).map((part) => {
      const value = color.startsWith('color(') ? part : part / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  await mount(sheetMarkup('detents="medium large" glass-level="clear"'));
  await open();
  const medium = await read();
  expect(luminance(medium.text)).toBeCloseTo(1, 2);
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  const large = await read();
  expect(luminance(large.text)).toBeCloseTo(luminance(large.label), 2);
  expect((luminance(large.background) + 0.05) / (luminance(large.text) + 0.05)).toBeGreaterThan(4.5);
});

test('large-glass defaults to solid, and a change of the property moves the look', async () => {
  await mount();
  await open();
  expect(await onSheet((el) => el.largeGlass)).toBe('solid');
  expect(await onSheet((el) => el.getAttribute('large-glass'))).toBe('solid');
  await onSheet((el) => {
    el.largeGlass = 'same';
    el.detent = 'large';
  });
  await rest();
  expect(await onSheet((el) => getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).display)).toBe('none');
});

test('large-glass fades by height: halfway between medium and large the overlay is halfway', async () => {
  await mount(sheetMarkup('detents="medium large" large-glass="frosted"'));
  await open();
  const g = await grabberPoint();
  await mouseDrag(g, g.y - (LARGE - MEDIUM) / 2);
  const opacity = await onSheet((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).opacity));
  expect(opacity).toBeGreaterThan(0.3);
  expect(opacity).toBeLessThan(0.7);
  await pause(150);
  await page.mouse.up();
});

test('detents are sorted by height, duplicates dropped, and an invalid entry warns once and is dropped', async () => {
  await mount(sheetMarkup('detents="large banana medium 40% 40% 320px"', FILLER));
  await open();
  // 40% is 337.6px, 320px is smaller: the smallest is the 320px one.
  expect(await detent()).toBe('320px');
  const heights: number[] = [];
  for (const id of ['40%', 'medium', 'large']) {
    await onSheet((el, id) => {
      el.detent = id as string;
    }, id);
    await rest();
    heights.push((await box()).height);
  }
  expect(heights[0]!).toBeCloseTo(0.4 * 844, 0);
  expect(heights[0]!).toBeLessThan(heights[1]!);
  expect(heights[1]!).toBeLessThan(heights[2]!);
  expect(warnings.filter((text) => /banana/.test(text)).length).toBe(1);
});

test('a detent that is not in the list is ignored with a warning; the sheet stays where it is', async () => {
  await mount();
  await open();
  await onSheet((el) => {
    el.detent = '70%';
  });
  await rest();
  expect(await detent()).toBe('medium');
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect(warnings.filter((text) => /not in detents/.test(text)).length).toBe(1);
});

test('in a window lower than 480px medium acts as large: one detent, so no grabber button (a visible one is a decoration)', async () => {
  await openPage({ viewport: { width: 700, height: 400 }, hasTouch: true });
  await mount();
  await open();
  expect((await box()).height).toBeCloseTo(400 - 10, 0);
  expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]'))).toBeNull();
  await onSheet((el) => el.setAttribute('grabber', 'visible'));
  await page.waitForFunction(() => document.getElementById('s')!.shadowRoot!.querySelector('span[part~="grabber"]'));
});

test('a wide window: centred, at most 640px wide', async () => {
  await openPage({ viewport: { width: 1200, height: 800 } });
  await mount();
  await open();
  const b = await box();
  expect(b.width).toBeCloseTo(640, 0);
  expect(b.left + b.width / 2).toBeCloseTo(600, 0);
});

test('the body is a glass-surface with radius sheet, and the platform sets the radius (iOS 38, macOS 16)', async () => {
  await mount(sheetMarkup('detents="medium large" platform="macos"'));
  await open();
  const info = await onSheet((el) => {
    const surface = el.shadowRoot!.querySelector('[part="surface"]') as HTMLElement;
    return { tag: surface.localName, radius: surface.getAttribute('radius'), corner: getComputedStyle(surface).borderStartStartRadius };
  });
  expect(info).toEqual({ tag: 'glass-surface', radius: 'sheet', corner: '16px' });
  await onSheet((el) => el.setAttribute('platform', 'ios'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('s')!.shadowRoot!.querySelector('[part="surface"]')!).borderStartStartRadius === '38px');
});

test('safe areas: the top gap is the safe area when it is larger than 10px, the content keeps the bottom and side insets', async () => {
  await mount(sheetMarkup('detents="medium large" detent="large" style="--glass-env-safe-area-inset-top:40px;--glass-env-safe-area-inset-bottom:20px;--glass-env-safe-area-inset-left:12px"'));
  await open();
  expect((await box()).top).toBeCloseTo(40, 0);
  const padding = await onSheet((el) => {
    const style = getComputedStyle(el.shadowRoot!.querySelector('.content')!);
    return { bottom: parseFloat(style.paddingBottom), start: parseFloat(style.paddingInlineStart) };
  });
  // Bottom: the safe area plus the radius that the body reaches past the edge at large.
  expect(padding.bottom).toBeGreaterThanOrEqual(20);
  expect(padding.start).toBe(16 + 12);
});

test('the grabber: auto shows it with more than one detent; hidden stays a button that shows on focus; one detent has no button', async () => {
  await mount();
  await open();
  const grabber = (): Promise<{ tag: string; capsule: number; label: string | null }> =>
    onSheet((el) => {
      const g = el.shadowRoot!.querySelector('[part~="grabber"]')!;
      return { tag: g.localName, capsule: parseFloat(getComputedStyle(g.querySelector('.capsule')!).opacity), label: g.getAttribute('aria-label') };
    });
  expect(await grabber()).toEqual({ tag: 'button', capsule: 1, label: 'Resize sheet' });
  await onSheet((el) => el.setAttribute('grabber', 'hidden'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('s')!.shadowRoot!.querySelector('.capsule')!).opacity === '0');
  expect((await grabber()).tag).toBe('button');
  await onSheet((el) => (el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement).focus());
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  expect((await grabber()).capsule).toBe(1);
  await onSheet((el) => {
    el.detents = ['medium'];
  });
  await page.waitForFunction(() => !document.getElementById('s')!.shadowRoot!.querySelector('button[part~="grabber"]'));
  // One detent and `hidden`: nothing at all. `visible`: a decoration without a keyboard role.
  expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]'))).toBeNull();
  await onSheet((el) => el.setAttribute('grabber', 'visible'));
  await page.waitForFunction(() => document.getElementById('s')!.shadowRoot!.querySelector('span[part~="grabber"]'));
  expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]')!.getAttribute('aria-hidden'))).toBe('true');
});

test('a grabber button without grabber-label warns once', async () => {
  await mount('<glass-sheet id="s" aria-label="Test sheet" detents="medium large">x</glass-sheet>');
  await open();
  await onSheet((el) => el.close());
  await closed();
  await onSheet((el) => el.show());
  expect(warnings.filter((text) => /grabber button without a name/.test(text)).length).toBe(1);
});

// Drag with the mouse: 1:1, then the release

const pause = (ms: number): Promise<void> => page.evaluate((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)), ms);

test('a mouse drag on the grabber follows the pointer 1:1 and sets the dragging state', async () => {
  await mount();
  await open();
  await record();
  const g = await grabberPoint();
  const before = await box();
  await mouseDrag(g, g.y - 100);
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(true);
  const during = await box();
  expect(during.height - before.height).toBeCloseTo(100, 0);
  // (The floating inset shrinks while the sheet grows, so the top moves a little less than the pointer: the height is what follows.)
  await page.mouse.move(g.x, g.y - 160);
  expect((await box()).height - before.height).toBeCloseTo(160, 0);
  await pause(150);
  await page.mouse.up();
  // A short, slow drag goes back to the nearest detent (medium), and tells no one.
  await rest();
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect(await detent()).toBe('medium');
  expect(await log()).toEqual([]);
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(false);
});

test('a drag you can drag from the content area too (anywhere on the sheet), not only from the grabber', async () => {
  await mount();
  await open();
  const b = await box();
  const point = { x: b.left + b.width / 2, y: b.top + 200 };
  const before = b.height;
  await mouseDrag(point, point.y - 80);
  expect((await box()).height - before).toBeCloseTo(80, 0);
  await pause(150);
  await page.mouse.up();
});

test('a slow drag that ends nearer to large settles at large and fires glass-detent-change once, at release', async () => {
  await mount();
  await open();
  await record();
  const g = await grabberPoint();
  await mouseDrag(g, g.y - 250);
  // Nothing is reported while the finger is down.
  expect(await log()).toEqual([]);
  await pause(150);
  await page.mouse.up();
  // At release, before the spring is done.
  expect(await log()).toEqual(['change:medium>large:true:true:false']);
  await rest();
  expect((await box()).height).toBeCloseTo(LARGE, 0);
  expect(await detent()).toBe('large');
  expect(await onSheet((el) => el.getAttribute('detent'))).toBe('large');
  expect(await onSheet((el) => el.matches(':state(detent-large):state(at-largest)'))).toBe(true);
  expect(await onSheet((el) => el.matches(':state(detent-medium)'))).toBe(false);
  expect(await log()).toEqual(['change:medium>large:true:true:false']);
});

test('a fast short flick up picks large by its velocity; a fast flick down from large picks medium', async () => {
  await mount();
  await open();
  await record();
  // 60px in about 48ms: more than 1000px/s, which would carry the sheet far past large.
  await flick(-60);
  await rest();
  expect(await detent()).toBe('large');
  await flick(60);
  await rest();
  expect(await detent()).toBe('medium');
  expect(await log()).toEqual(['change:medium>large:true:true:false', 'change:large>medium:true:true:false']);
});

test('the release hands the speed of the pointer to the spring: a flick goes on moving in its direction', async () => {
  await mount();
  await open();
  // The same drag to 250px above, released fast and released slowly: both end at large, but the fast one has the speed
  // of the finger in its spring, so it moves much faster right after the release. (A slow engine draws few frames: the
  // speed is measured over the time of one frame, whatever its length.)
  const fast = await flick(-250, 8, true);
  await rest();
  expect(await detent()).toBe('large');
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await rest();
  const slow = await flick(-250, 300, true);
  await rest();
  expect(await detent()).toBe('large');
  expect(fast.atRelease).toBeCloseTo(slow.atRelease, -1);
  expect(fast.speed).toBeGreaterThan(slow.speed * 2 + 200);
});

test('dragging above the largest detent stretches into the top gap and never beyond it', async () => {
  await mount(sheetMarkup('detents="medium large" detent="large"'));
  await open();
  const g = await grabberPoint();
  // To the top edge of the window, not past it: Firefox sends no mouse move from outside the window.
  await mouseDrag(g, 2);
  const b = await box();
  expect(b.top).toBeGreaterThanOrEqual(0);
  expect(b.top).toBeLessThan(10);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect((await box()).height).toBeCloseTo(LARGE, 0);
});

test('a tap on the sheet is no drag: nothing moves, the click arrives', async () => {
  await mount();
  await open();
  await record();
  await page.evaluate(() => {
    document.getElementById('s')!.addEventListener('click', () => ((window as unknown as { __clicked: boolean }).__clicked = true));
  });
  const before = await box();
  const inner = await onSheet((el) => {
    const r = (el.querySelector('#inner') as HTMLElement).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(inner.x, inner.y);
  expect(await page.evaluate(() => (window as unknown as { __clicked?: boolean }).__clicked)).toBe(true);
  expect(await box()).toEqual(before);
  expect(await log()).toEqual([]);
});

test('inputs, text areas and selects keep their pointer: pressing on one starts no sheet drag', async () => {
  await mount(sheetMarkup('detents="medium large"', '<p style="height:60px">Space below the grabber.</p><input id="field" value="text" style="width:200px"><textarea id="area"></textarea><select id="pick"><option>a</option></select>'));
  await open();
  const before = await box();
  for (const id of ['field', 'area']) {
    const p = await onSheet((el, id) => {
      const r = (el.querySelector(`#${id}`) as HTMLElement).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, id);
    await mouseDrag(p, p.y - 80);
    await page.mouse.up();
    expect(await box()).toEqual(before);
  }
});

// Dismiss through the cancel guard

/** Starts recording the top of the dialog on every frame until the dialog is closed, into `window.__tops`. */
async function sampleTops(): Promise<void> {
  await page.evaluate(() => {
    const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
    const tops: number[] = [];
    (window as unknown as { __tops: number[] }).__tops = tops;
    const step = () => {
      // A closed dialog has no box (top 0): the frame after the close is not a sample.
      if (!dialog.open) return;
      tops.push(dialog.getBoundingClientRect().top);
      requestAnimationFrame(step);
    };
    step();
  });
}

const tops = (): Promise<number[]> => page.evaluate(() => [...(window as unknown as { __tops: number[] }).__tops]);

test('a drag far below the smallest detent dismisses through cancel: the exit goes on from where the sheet was left', async () => {
  await mount();
  await open();
  await record();
  const g = await grabberPoint();
  await mouseDrag(g, g.y + 250);
  await pause(150);
  const atRelease = (await box()).top;
  await sampleTops();
  await page.mouse.up();
  await closed();
  expect(await log()).toEqual(['cancel', 'close']);
  expect(await isOpen()).toBe(false);
  const seen = await tops();
  // Never above the place of the release (no jump back up), and it ends below the window.
  expect(Math.min(...seen)).toBeGreaterThanOrEqual(atRelease - 1);
  expect(seen.at(-1)!).toBeGreaterThan(800);
  for (let index = 1; index < seen.length; index++) expect(seen[index]!).toBeGreaterThanOrEqual(seen[index - 1]! - 0.5);
});

test('a fast flick down from medium dismisses even over a short distance, and the exit keeps its speed', async () => {
  await mount();
  await open();
  await sampleTops();
  await flick(48);
  await closed();
  const fast = await tops();
  // A close() from code has no speed: it starts slowly.
  await onSheet((el) => el.show());
  await rest();
  await sampleTops();
  await onSheet((el) => {
    void el.close();
  });
  await closed();
  const plain = await tops();
  const firstStep = (list: number[]): number => list[3]! - list[0]!;
  expect(firstStep(fast)).toBeGreaterThan(firstStep(plain) * 2);
});

test('a guard that prevents cancel keeps the sheet open: it springs back to the smallest detent', async () => {
  await mount();
  await open();
  await record();
  await page.evaluate(() => document.getElementById('s')!.addEventListener('cancel', (event) => event.preventDefault()));
  const g = await grabberPoint();
  await mouseDrag(g, g.y + 250);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect(await log()).toEqual(['cancel']);
  expect(await isOpen()).toBe(true);
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect((await box()).bottom).toBeCloseTo(844 - INSET, 0);
  expect(await channel('--glass-sheet-offset')).toBe(0);
  expect(await detent()).toBe('medium');
  // The sheet still works: a drag up after the refusal.
  const again = await grabberPoint();
  await mouseDrag(again, again.y - 250);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect(await detent()).toBe('large');
});

test('closedby none: a pull below the smallest detent only stretches, never dismisses; Esc does nothing either', async () => {
  await mount(sheetMarkup('detents="medium large" closedby="none"'));
  await open();
  await record();
  const g = await grabberPoint();
  const before = await box();
  await mouseDrag(g, g.y + 300);
  const pulled = (await box()).top - before.top;
  // 300px of finger, a rubber band of a good deal less.
  expect(pulled).toBeGreaterThan(20);
  expect(pulled).toBeLessThan(200);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect(await log()).toEqual([]);
  expect(await isOpen()).toBe(true);
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  await page.keyboard.press('Escape');
  await pause(100);
  expect(await log()).toEqual([]);
  expect(await isOpen()).toBe(true);
});

test('closedby any dismisses by a drag as well (a drag is a close request)', async () => {
  await mount(sheetMarkup('detents="medium large" closedby="any"'));
  await open();
  const g = await grabberPoint();
  await mouseDrag(g, g.y + 250);
  await pause(150);
  await page.mouse.up();
  await closed();
  expect(await isOpen()).toBe(false);
});

test('closedby defaults to any on a sheet: a tap on the dimmed page closes it, through cancel', async () => {
  await mount();
  await open();
  await record();
  expect(await onSheet((el) => el.closedBy)).toBe('any');
  await page.mouse.click(195, 100);
  await closed();
  expect(await log()).toEqual(['cancel', 'close']);
  expect(await isOpen()).toBe(false);
});

test('a guard that prevents cancel keeps the sheet open after a tap on the dimmed page', async () => {
  await mount();
  await open();
  await record();
  await page.evaluate(() => document.getElementById('s')!.addEventListener('cancel', (event) => event.preventDefault()));
  await page.mouse.click(195, 100);
  await pause(300);
  expect(await log()).toEqual(['cancel']);
  expect(await isOpen()).toBe(true);
});

for (const value of ['closerequest', 'none'] as const) {
  test(`closedby ${value}: a tap on the dimmed page does not close the sheet`, async () => {
    await mount(sheetMarkup(`detents="medium large" closedby="${value}"`));
    await open();
    await record();
    expect(await onSheet((el) => el.closedBy)).toBe(value);
    await page.mouse.click(195, 100);
    await pause(300);
    expect(await log()).toEqual([]);
    expect(await isOpen()).toBe(true);
  });
}

// glass-detent-settle

/** Logs `glass-detent-change` and `glass-detent-settle` in order; a settle also notes the height of the box at that moment. */
async function recordSettle(): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById('s')!;
    const dialog = el.shadowRoot!.querySelector('dialog')!;
    const log: string[] = [];
    (window as unknown as { __settle: string[] }).__settle = log;
    el.addEventListener('glass-detent-change', (event) => log.push(`change:${(event as CustomEvent).detail.detent}`));
    el.addEventListener('glass-detent-settle', (event) => {
      const e = event as CustomEvent<{ detent: string }>;
      log.push(`settle:${e.detail.detent}:${Math.round(dialog.getBoundingClientRect().height)}:${e.bubbles}:${e.composed}:${e.cancelable}`);
    });
  });
}
const settleLog = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __settle: string[] }).__settle]);

test('glass-detent-settle fires once after glass-detent-change, when the spring stands still at the detent', async () => {
  await mount();
  await open();
  await recordSettle();
  await focusGrabber();
  await page.keyboard.press('Enter');
  // The change is at once, the settle is later: the spring still runs.
  expect(await settleLog()).toEqual(['change:large']);
  await page.waitForFunction(() => (window as unknown as { __settle: string[] }).__settle.length === 2);
  expect(await settleLog()).toEqual(['change:large', `settle:large:${Math.round(LARGE)}:true:true:false`]);
  await pause(300);
  expect(await settleLog()).toHaveLength(2);
});

test('glass-detent-settle after a drag release fires when the sheet has come to rest', async () => {
  await mount();
  await open();
  await recordSettle();
  const g = await grabberPoint();
  await mouseDrag(g, g.y - 250);
  await pause(150);
  expect(await settleLog()).toEqual([]);
  await page.mouse.up();
  await page.waitForFunction(() => (window as unknown as { __settle: string[] }).__settle.length === 2);
  expect(await settleLog()).toEqual(['change:large', `settle:large:${Math.round(LARGE)}:true:true:false`]);
});

test('glass-detent-settle is not fired for a settle that a new change interrupts, only for the last one', async () => {
  await mount();
  await open();
  await recordSettle();
  // Two grabber clicks in a row: large, and at once back to medium, before the first spring is at rest.
  await onSheet(async (el) => {
    const grabber = el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement;
    grabber.click();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    grabber.click();
  });
  await page.waitForFunction(() => (window as unknown as { __settle: string[] }).__settle.some((entry) => entry.startsWith('settle')));
  await rest();
  await pause(300);
  const seen = await settleLog();
  expect(seen.filter((entry) => entry.startsWith('change'))).toEqual(['change:large', 'change:medium']);
  expect(seen.filter((entry) => entry.startsWith('settle'))).toEqual([`settle:medium:${Math.round(MEDIUM)}:true:true:false`]);
});

test('glass-detent-settle still fires when the window resizes during the settle: the new layout takes the settle over', async () => {
  await mount();
  await open();
  await recordSettle();
  // A grabber click starts the settle to large; a frame later the window reports a resize (the keyboard or a rotation
  // does the same): the sheet lays out again and its spring restarts to the same detent.
  await onSheet(async (el) => {
    (el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement).click();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    window.dispatchEvent(new Event('resize'));
  });
  expect(await settleLog()).toEqual(['change:large']);
  await page.waitForFunction(() => (window as unknown as { __settle: string[] }).__settle.length === 2);
  expect(await settleLog()).toEqual(['change:large', `settle:large:${Math.round(LARGE)}:true:true:false`]);
  await pause(300);
  expect(await settleLog()).toHaveLength(2);
});

test('glass-detent-settle is not fired when a new drag takes the sheet during the settle', async () => {
  await mount();
  await open();
  await recordSettle();
  await focusGrabber();
  await page.keyboard.press('Enter');
  // A drag starts in the middle of the settle and ends where it started: the first settle never completes.
  const g = await grabberPoint();
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x, g.y - 20, { steps: 3 });
  const early = await settleLog();
  expect(early.some((entry) => entry.startsWith('settle'))).toBe(false);
  await pause(400);
  expect((await settleLog()).some((entry) => entry.startsWith('settle'))).toBe(false);
  await page.mouse.up();
  await rest();
});

test('glass-detent-settle is not fired for a change of the detent from code, nor for opening', async () => {
  await mount();
  await recordSettle();
  await open();
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(300);
  expect(await settleLog()).toEqual([]);
});

for (const [name, options, markup] of [
  ['Reduce Motion', { ...PHONE, reducedMotion: 'reduce' as const }, 'detents="medium large"'],
  ['motion none', PHONE, 'detents="medium large" motion="none"'],
] as const) {
  test(`glass-detent-settle fires under ${name}, right after the jump`, async () => {
    await openPage(options);
    await mount(sheetMarkup(markup));
    await open();
    await recordSettle();
    await focusGrabber();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as unknown as { __settle: string[] }).__settle.length === 2);
    expect(await settleLog()).toEqual(['change:large', `settle:large:${Math.round(LARGE)}:true:true:false`]);
  });
}

test('a drag down from large stops at medium when it is not far enough to dismiss (no dismissal above the smallest detent)', async () => {
  await mount(sheetMarkup('detents="medium large" detent="large"'));
  await open();
  await record();
  const g = await grabberPoint();
  await mouseDrag(g, g.y + 300);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect(await isOpen()).toBe(true);
  expect(await detent()).toBe('medium');
  expect(await log()).toEqual(['change:large>medium:true:true:false']);
});

// Keyboard alternatives and the grabber

/** Focuses the grabber button. */
const focusGrabber = (): Promise<void> => onSheet((el) => (el.shadowRoot!.querySelector('button[part~="grabber"]') as HTMLElement).focus());

test('the grabber button: Enter and Space go to the next larger detent, and from the largest back to the smallest', async () => {
  await mount();
  await open();
  await record();
  await focusGrabber();
  const expanded = (): Promise<string | null> => onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]')!.getAttribute('aria-expanded'));
  expect(await expanded()).toBe('false');
  await page.keyboard.press('Enter');
  await rest();
  expect(await detent()).toBe('large');
  expect(await expanded()).toBe('true');
  expect((await box()).height).toBeCloseTo(LARGE, 0);
  await page.keyboard.press('Space');
  await rest();
  expect(await detent()).toBe('medium');
  expect(await expanded()).toBe('false');
  expect(await log()).toEqual(['change:medium>large:true:true:false', 'change:large>medium:true:true:false']);
});

test('the grabber button: ArrowUp and ArrowDown step by one detent, Home and End go to the ends, nothing goes past an end', async () => {
  await mount(sheetMarkup('detents="320px medium large"'));
  await open();
  await record();
  await focusGrabber();
  const press = async (key: string): Promise<string> => {
    await page.keyboard.press(key);
    return detent();
  };
  expect(await detent()).toBe('320px');
  expect(await press('ArrowDown')).toBe('320px');
  expect(await press('ArrowUp')).toBe('medium');
  expect(await press('ArrowUp')).toBe('large');
  expect(await press('ArrowUp')).toBe('large');
  expect(await press('ArrowDown')).toBe('medium');
  expect(await press('End')).toBe('large');
  expect(await press('Home')).toBe('320px');
  await rest();
  expect((await box()).height).toBeCloseTo(320, 0);
  // Five real changes, and the two keys that could not move the sheet said nothing.
  expect((await log()).length).toBe(5);
  // The grabber is a vertical control: the arrows are not mirrored in right-to-left text.
  await onSheet((el) => el.setAttribute('dir', 'rtl'));
  expect(await press('ArrowUp')).toBe('medium');
});

test('a click on the grabber cycles the detents (mouse), and a real touch tap does too', async () => {
  await mount();
  await open();
  await record();
  let g = await grabberPoint();
  await page.mouse.click(g.x, g.y);
  await rest();
  expect(await detent()).toBe('large');
  g = await grabberPoint();
  await page.touchscreen.tap(g.x, g.y);
  await rest();
  expect(await detent()).toBe('medium');
  expect((await log()).length).toBe(2);
});

test('programmatic changes of detent move the sheet and fire nothing; opening fires nothing', async () => {
  await mount();
  await record();
  await open();
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  expect((await box()).height).toBeCloseTo(LARGE, 0);
  await onSheet((el) => el.setAttribute('detent', 'medium'));
  await rest();
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect(await log()).toEqual([]);
});

test('the pressed grabber has its own state while the pointer is down', async () => {
  await mount();
  await open();
  const g = await grabberPoint();
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  expect(await onSheet((el) => el.matches(':state(grabber-pressed)'))).toBe(true);
  const colour = (): Promise<string> => onSheet((el) => getComputedStyle(el.shadowRoot!.querySelector('.capsule')!).backgroundColor);
  await page.waitForFunction(() => {
    const capsule = document.getElementById('s')!.shadowRoot!.querySelector('.capsule')!;
    return getComputedStyle(capsule).backgroundColor !== 'rgb(204, 204, 204)';
  });
  const pressed = await colour();
  await page.mouse.up();
  expect(await onSheet((el) => el.matches(':state(grabber-pressed)'))).toBe(false);
  await page.waitForFunction((pressed) => getComputedStyle(document.getElementById('s')!.shadowRoot!.querySelector('.capsule')!).backgroundColor !== pressed, pressed);
});

// gestures off

test('gestures off: no pointer drag; the grabber click and its keys still work', async () => {
  await mount(sheetMarkup('detents="medium large" gestures="off"'));
  await open();
  await record();
  const before = await box();
  const g = await grabberPoint();
  await mouseDrag(g, g.y - 250);
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(false);
  expect(await box()).toEqual(before);
  await pause(150);
  await page.mouse.up();
  // The mouse up after a no-drag press is a click on the grabber: it goes to large.
  await rest();
  expect(await onSheet((el) => el.shadowRoot!.querySelector('dialog')!.style.touchAction)).toBe('');
  await focusGrabber();
  await page.keyboard.press('ArrowDown');
  await rest();
  expect(await detent()).toBe('medium');
  await page.keyboard.press('Enter');
  await rest();
  expect(await detent()).toBe('large');
});

// Reduce Motion

/** Records [top, opacity] of the dialog on every frame, from now until `ms` have passed, into `window.__frames`. */
async function sampleFrames(ms: number): Promise<void> {
  await page.evaluate((ms) => {
    const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
    const frames: Array<[number, number]> = [];
    (window as unknown as { __frames: Array<[number, number]> }).__frames = frames;
    const start = performance.now();
    const step = () => {
      frames.push([dialog.getBoundingClientRect().top, parseFloat(getComputedStyle(dialog).opacity)]);
      if (performance.now() - start < ms) requestAnimationFrame(step);
    };
    step();
  }, ms);
}

const frames = (): Promise<Array<[number, number]>> => page.evaluate(() => [...(window as unknown as { __frames: Array<[number, number]> }).__frames]);

test('full motion: the sheet slides in from below the window (no fade) and out again', async () => {
  await mount();
  await sampleFrames(700);
  await onSheet((el) => el.show());
  await pause(750);
  const seen = await frames();
  const final = seen.at(-1)![0];
  expect(seen.some(([top]) => top > final + 100)).toBe(true);
  expect(seen.every(([, opacity]) => opacity === 1)).toBe(true);
});

test('Reduce Motion: enter and exit fade without moving, a drag still follows 1:1, the release does not overshoot, a key change jumps', async () => {
  await openPage({ ...PHONE, reducedMotion: 'reduce' });
  await mount();
  await sampleFrames(700);
  await onSheet((el) => el.show());
  await pause(750);
  // The frames before the open have no box (top 0): they are not part of the enter.
  let seen = (await frames()).filter(([top]) => top !== 0);
  const final = seen.at(-1)![0];
  // The top never moves (the dialog stays where it rests), the opacity goes from 0 to 1.
  expect(seen.every(([top]) => Math.abs(top - final) < 1)).toBe(true);
  expect(seen.some(([, opacity]) => opacity < 0.9)).toBe(true);
  // (The last frame of a slow engine can be a hair short of 1: the fade has a tail.)
  expect(seen.at(-1)![1]).toBeGreaterThan(0.99);
  await rest();
  // Drag: 1:1.
  const g = await grabberPoint();
  const before = await box();
  await mouseDrag(g, g.y - 120);
  expect((await box()).height - before.height).toBeCloseTo(120, 0);
  // Release toward large from a long way: it never goes past large.
  await page.mouse.move(g.x, g.y - 300);
  await pause(150);
  await page.evaluate(() => {
    const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
    const heights: number[] = [];
    (window as unknown as { __heights: number[] }).__heights = heights;
    const step = () => {
      heights.push(dialog.getBoundingClientRect().height);
      if (heights.length < 90) requestAnimationFrame(step);
    };
    step();
  });
  await page.mouse.up();
  await pause(1000);
  const heights = await page.evaluate(() => [...(window as unknown as { __heights: number[] }).__heights]);
  expect(Math.max(...heights)).toBeLessThanOrEqual(LARGE + 0.5);
  expect(await detent()).toBe('large');
  // A key change jumps: the height is the new one right away.
  await focusGrabber();
  await page.keyboard.press('Enter');
  expect(await channel('--glass-sheet-height')).toBeCloseTo(MEDIUM, 0);
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  // Exit: a fade in place.
  await sampleFrames(500);
  const restTop = (await box()).top;
  await onSheet((el) => {
    void el.close();
  });
  await pause(550);
  // The frames after the dialog closed have no box (top 0): they are not part of the exit.
  seen = (await frames()).filter(([top]) => top !== 0);
  expect(seen.every(([top]) => Math.abs(top - restTop) < 1)).toBe(true);
  expect(seen.some(([, opacity]) => opacity < 0.9)).toBe(true);
});

test('motion none: everything jumps (the first frame has the final box and full opacity)', async () => {
  await mount(sheetMarkup('detents="medium large" motion="none"'));
  // A long window: a slow engine can take a while to get the first frame with a box.
  await sampleFrames(1500);
  await onSheet((el) => el.show());
  await pause(1550);
  // The frames before the open have no box (top 0). Every frame with a box is already the final one.
  const seen = (await frames()).filter(([top]) => top !== 0);
  expect(seen.length).toBeGreaterThan(3);
  const final = seen.at(-1)![0];
  expect(seen.every(([top, opacity]) => Math.abs(top - final) < 1 && opacity === 1)).toBe(true);
  await focusGrabber();
  await page.keyboard.press('Enter');
  expect(await channel('--glass-sheet-height')).toBeCloseTo(LARGE, 0);
});

// Real touch (Chromium: the DevTools protocol; the other engines have no way to send a touch drag) and the scroll handoff

const TALL = Array.from({ length: 60 }, (_, index) => `<p>Line ${index}</p>`).join('');

interface Finger {
  move(y: number): Promise<void>;
  end(): Promise<void>;
}

/** Puts a finger down at a point. Moves and lifts it on request. */
async function fingerDown(x: number, y: number): Promise<Finger> {
  const cdp: CDPSession = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  return {
    move: async (to) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: to }] });
    },
    end: async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
  };
}

/** Moves a finger in steps, slowly enough to be a drag and not a flick, and keeps it down. */
async function fingerDrag(from: { x: number; y: number }, dy: number, steps = 10): Promise<Finger> {
  const finger = await fingerDown(from.x, from.y);
  for (let step = 1; step <= steps; step++) {
    await finger.move(from.y + (dy * step) / steps);
    await pause(20);
  }
  return finger;
}

const scrollTop = (selector = '[part~="content"]'): Promise<number> => onSheet((el, selector) => (el.shadowRoot!.querySelector(selector) ?? el.querySelector(selector))!.scrollTop, selector);

/** A point in the content of the sheet, away from the grabber. */
async function contentPoint(): Promise<{ x: number; y: number }> {
  const b = await box();
  return { x: b.left + b.width / 2, y: b.top + 150 };
}

chromiumOnly('a real touch drag on the content follows the finger 1:1', async () => {
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  await record();
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), -100);
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(true);
  expect((await box()).height - before.height).toBeCloseTo(100, 0);
  // The content did not scroll: the sheet took the gesture.
  expect(await scrollTop()).toBe(0);
  await pause(150);
  await finger.end();
  await rest();
  expect(await detent()).toBe('medium');
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(false);
});

chromiumOnly('a real touch on the grabber drags the sheet and a long drag ends at large', async () => {
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  await record();
  const finger = await fingerDrag(await grabberPoint(), -250);
  await pause(150);
  await finger.end();
  await rest();
  expect(await detent()).toBe('large');
  expect(await log()).toEqual(['change:medium>large:true:true:false']);
});

chromiumOnly('handoff: at the top of the content a downward drag moves the sheet (the content does not scroll)', async () => {
  await mount(sheetMarkup('detents="large"', TALL));
  await open();
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), 60);
  expect((await box()).top - before.top).toBeGreaterThan(30);
  expect(await scrollTop()).toBe(0);
  await pause(150);
  await finger.end();
  await rest();
});

chromiumOnly('handoff: in the middle of the content a downward drag scrolls the content and the sheet stays', async () => {
  await mount(sheetMarkup('detents="large"', TALL));
  await open();
  await onSheet((el) => {
    el.shadowRoot!.querySelector('[part~="content"]')!.scrollTop = 300;
  });
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), 100);
  await pause(100);
  expect(await box()).toEqual(before);
  expect(await scrollTop()).toBeLessThan(300);
  await finger.end();
});

chromiumOnly('handoff: at medium an upward drag expands the sheet instead of scrolling (the content keeps its place)', async () => {
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), -100);
  expect((await box()).height - before.height).toBeCloseTo(100, 0);
  expect(await scrollTop()).toBe(0);
  await pause(150);
  await finger.end();
  await rest();
});

chromiumOnly('handoff: at large an upward drag scrolls the content and the sheet stays', async () => {
  await mount(sheetMarkup('detents="medium large" detent="large"', TALL));
  await open();
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), -100);
  await pause(100);
  expect(await box()).toEqual(before);
  expect(await scrollTop()).toBeGreaterThan(20);
  await finger.end();
});

chromiumOnly('handoff: a scroller of the app inside the content scrolls first, the sheet takes the drag only at its top', async () => {
  const inner = '<div id="list" style="height:200px;overflow:auto"><div style="height:800px">Long list</div></div><p>After the list</p>';
  await mount(sheetMarkup('detents="large"', inner));
  await open();
  await onSheet((el) => {
    el.querySelector('#list')!.scrollTop = 200;
  });
  const point = await onSheet((el) => {
    const r = el.querySelector('#list')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const before = await box();
  const finger = await fingerDrag(point, 60);
  await pause(100);
  expect(await box()).toEqual(before);
  expect(await scrollTop('#list')).toBeLessThan(200);
  await finger.end();
  await rest();
  // At the top of the list the same drag moves the sheet.
  await onSheet((el) => {
    el.querySelector('#list')!.scrollTop = 0;
  });
  const top = await onSheet((el) => {
    const r = el.querySelector('#list')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const second = await fingerDrag(top, 60);
  expect((await box()).top - before.top).toBeGreaterThan(30);
  await pause(150);
  await second.end();
  await rest();
});

chromiumOnly('handoff: a list at its top inside content that is scrolled down: a downward drag scrolls the content, the sheet stays', async () => {
  const inner = `<div id="list" style="height:200px;overflow:auto"><div style="height:800px">Long list</div></div>${TALL}`;
  await mount(sheetMarkup('detents="large"', inner));
  await open();
  await onSheet((el) => {
    el.shadowRoot!.querySelector('[part~="content"]')!.scrollTop = 100;
    el.querySelector('#list')!.scrollTop = 0;
  });
  const point = await onSheet((el) => {
    const r = el.querySelector('#list')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.bottom - 40 };
  });
  const before = await box();
  const finger = await fingerDrag(point, 60);
  await pause(100);
  expect(await box()).toEqual(before);
  expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(false);
  expect(await scrollTop()).toBeLessThan(100);
  await finger.end();
  await rest();
  expect(await box()).toEqual(before);
});

chromiumOnly('inputs and text areas with real touch: a swipe on one starts no sheet drag, and the content scrolls under the finger', async () => {
  const content = `<p style="height:60px">Space below the grabber.</p><input id="field" value="text" style="width:200px"><textarea id="area"></textarea>${TALL}`;
  await mount(sheetMarkup('detents="medium large"', content));
  await open();
  for (const id of ['field', 'area']) {
    await onSheet((el) => {
      el.shadowRoot!.querySelector('[part~="content"]')!.scrollTop = 0;
    });
    await rest();
    const before = await box();
    const p = await onSheet((el, id) => {
      const r = (el.querySelector(`#${id}`) as HTMLElement).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, id);
    const finger = await fingerDrag(p, -100);
    await pause(100);
    expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(false);
    expect(await box()).toEqual(before);
    // The browser panned the content: the swipe was not swallowed.
    expect(await scrollTop()).toBeGreaterThan(20);
    await finger.end();
    await rest();
    expect(await box()).toEqual(before);
    expect(await detent()).toBe('medium');
  }
});

test('the wheel never moves the sheet: it scrolls the content', async () => {
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  const before = await box();
  const point = await contentPoint();
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, 200);
  await pause(150);
  expect(await box()).toEqual(before);
  expect(await detent()).toBe('medium');
});

// An ancestor that prevents default (a page that handles gestures itself) must not break the sheet

const PREVENT_ANCESTOR = (): void => {
  const stop = (event: Event): void => event.preventDefault();
  for (const type of ['pointerdown', 'pointermove', 'mousedown', 'touchstart', 'touchmove', 'keydown']) {
    document.addEventListener(type, stop, { capture: true, passive: false });
  }
};

test('an ancestor that calls preventDefault on pointer and key events does not stop the drag or the grabber keys', async () => {
  await openPage(PHONE, PREVENT_ANCESTOR);
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  const g = await grabberPoint();
  const before = await box();
  await mouseDrag(g, g.y - 100);
  expect((await box()).height - before.height).toBeCloseTo(100, 0);
  await pause(150);
  await page.mouse.up();
  await rest();
  expect(await detent()).toBe('medium');
  await focusGrabber();
  await page.keyboard.press('ArrowUp');
  await rest();
  expect(await detent()).toBe('large');
});

chromiumOnly('an ancestor that calls preventDefault on touchmove does not stop the touch drag', async () => {
  await openPage(PHONE, PREVENT_ANCESTOR);
  await mount(sheetMarkup('detents="medium large"', TALL));
  await open();
  const before = await box();
  const finger = await fingerDrag(await contentPoint(), -100);
  expect((await box()).height - before.height).toBeCloseTo(100, 0);
  await pause(150);
  await finger.end();
  await rest();
});

// On-screen keyboard (a fake visual viewport: no engine has a keyboard in a test)

const FAKE_VIEWPORT = (): void => {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  (window as unknown as { __viewport: typeof viewport }).__viewport = viewport;
};

/** Moves the bottom of the fake visual viewport up by `inset` px, as an on-screen keyboard does. */
const setKeyboard = (inset: number): Promise<void> =>
  page.evaluate((inset) => {
    const viewport = (window as unknown as { __viewport: EventTarget & { height: number } }).__viewport;
    viewport.height = 844 - inset;
    viewport.dispatchEvent(new Event('resize'));
  }, inset);

test('the on-screen keyboard lifts the sheet: it fits above the keyboard and keeps its detent', async () => {
  await openPage(PHONE, FAKE_VIEWPORT);
  await mount(sheetMarkup('detents="medium large" detent="large"', TALL));
  await open();
  await record();
  expect((await box()).bottom).toBeCloseTo(844, 0);
  await setKeyboard(300);
  await rest();
  const lifted = await box();
  // Above the keyboard, and as tall as fits below the top gap: the large detent is the room that is left.
  expect(lifted.bottom).toBeLessThanOrEqual(844 - 300 + 0.5);
  expect(lifted.top).toBeGreaterThanOrEqual(9.5);
  expect(lifted.height).toBeCloseTo(844 - 300 - 10, 0);
  expect(await detent()).toBe('large');
  expect(await onSheet((el) => el.style.getPropertyValue('--glass-env-keyboard-inset'))).toBe('300px');
  await setKeyboard(0);
  await rest();
  expect((await box()).bottom).toBeCloseTo(844, 0);
  expect((await box()).height).toBeCloseTo(LARGE, 0);
  expect(await onSheet((el) => el.style.getPropertyValue('--glass-env-keyboard-inset'))).toBe('0px');
  // Nothing was reported: the detent did not change.
  expect(await log()).toEqual([]);
});

test('the on-screen keyboard: a sheet at medium moves up above it and a focused control stays in view', async () => {
  await openPage(PHONE, FAKE_VIEWPORT);
  await mount(sheetMarkup('detents="medium large"', `${TALL}<input id="field">`));
  await open();
  await onSheet((el) => (el.querySelector('#field') as HTMLElement).focus());
  await setKeyboard(300);
  await rest();
  const lifted = await box();
  expect(lifted.bottom).toBeLessThanOrEqual(844 - 300 + 0.5);
  expect(await detent()).toBe('medium');
  const inView = await onSheet((el) => {
    const field = el.querySelector('#field')!.getBoundingClientRect();
    const dialog = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    return field.top >= dialog.top && field.bottom <= dialog.bottom + 0.5;
  });
  expect(inView).toBe(true);
  // The inset is gone when the sheet closes.
  await onSheet((el) => el.close());
  await closed();
  expect(await onSheet((el) => el.style.getPropertyValue('--glass-env-keyboard-inset'))).toBe('');
});

test('the on-screen keyboard: a focused glass-text-field (its input is in a shadow root) is scrolled into view', async () => {
  await openPage(PHONE, FAKE_VIEWPORT);
  await mount(sheetMarkup('detents="medium large"', `${TALL}<glass-text-field id="field" aria-label="Name"></glass-text-field>`));
  await open();
  await onSheet((el) => (el.querySelector('#field') as HTMLElement).shadowRoot!.querySelector('input')!.focus({ preventScroll: true }));
  await setKeyboard(300);
  await rest();
  const inView = await onSheet((el) => {
    const field = el.querySelector('#field')!.getBoundingClientRect();
    const dialog = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    return field.top >= dialog.top && field.bottom <= dialog.bottom + 0.5;
  });
  expect(inView).toBe(true);
});

// Renderers (css, svg, webgl) and a switch between them while open

const RENDERERS = engineName === 'chromium' ? ['css', 'svg', 'webgl'] : ['css'];

/** The renderer that draws the glass of the sheet now. */
const activeRenderer = (): Promise<string> => onSheet((el) => (el.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string }).activeRenderer);

const state = (name: string): Promise<boolean> => onSheet((el, name) => el.matches(`:state(${name})`), name);

/**
 * The renderer tests get 60 s, and the wait for a renderer to take over 25 s: the first WebGL context of a page in the
 * software rasteriser of a busy CI runner takes more than the 10 s of a plain wait, and a test that times out takes the
 * browser of the whole file with it (Bun kills the processes it left).
 */
const rendererTest = (name: string, run: () => Promise<void>): void => bunTest(name, run, 60_000);
const RENDERER_WAIT = { timeout: 25_000 };

for (const renderer of RENDERERS) {
  rendererTest(`renderer ${renderer}: the custom states follow open, drag, pressed, detent and exit`, async () => {
    await page.evaluate(() => window.glassSheet.useWebgl('rgb(255, 150, 20)'));
    await mount(sheetMarkup(`detents="medium large" renderer="${renderer}"`, TALL));
    await open();
    await page.waitForFunction(
      (renderer) => {
        const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string };
        return surface.activeRenderer === renderer;
      },
      renderer,
      RENDERER_WAIT,
    );
    expect(await state('has-grabber')).toBe(true);
    expect(await state('detent-medium')).toBe(true);
    expect(await state('at-largest')).toBe(false);
    expect(await state('dragging')).toBe(false);
    expect(await state('closing')).toBe(false);
    // Dragging, and the pressed grabber.
    const g = await grabberPoint();
    await mouseDrag(g, g.y - 60);
    expect(await state('dragging')).toBe(true);
    expect(await state('grabber-pressed')).toBe(true);
    await pause(150);
    await page.mouse.up();
    await rest();
    expect(await state('dragging')).toBe(false);
    expect(await state('grabber-pressed')).toBe(false);
    // Large.
    await onSheet((el) => {
      el.detent = 'large';
    });
    await rest();
    expect(await state('detent-large')).toBe(true);
    expect(await state('detent-medium')).toBe(false);
    expect(await state('at-largest')).toBe(true);
    // The exit.
    const closing = await onSheet(async (el) => {
      void el.close();
      let seen = false;
      for (let frame = 0; frame < 90; frame++) {
        if (el.matches(':state(closing)')) seen = true;
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return seen;
    });
    expect(closing).toBe(true);
    expect(await state('closing')).toBe(false);
    expect(await isOpen()).toBe(false);
  });

  rendererTest(`renderer ${renderer}: a switch of the renderer while open keeps the detent, the box and the drag`, async () => {
    await page.evaluate(() => window.glassSheet.useWebgl('rgb(255, 150, 20)'));
    await mount(sheetMarkup(`detents="medium large" detent="large" renderer="${renderer}"`, TALL));
    await open();
    await record();
    const before = await box();
    for (const next of RENDERERS.filter((name) => name !== renderer)) {
      await onSheet((el, next) => el.setAttribute('renderer', next), next);
      await page.waitForFunction(
        (next) => {
          const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string };
          return surface.activeRenderer === next;
        },
        next,
        RENDERER_WAIT,
      );
      await rest();
      expect(await detent()).toBe('large');
      expect(await box()).toEqual(before);
      expect(await state('at-largest')).toBe(true);
    }
    // And it still drags and settles after the switches.
    await flick(60);
    await rest();
    expect(await detent()).toBe('medium');
    expect(await log()).toEqual(['change:large>medium:true:true:false']);
  });
}

// Disconnect, early properties, initial focus

test('removing an open sheet from the page: no event, the scroll lock is released, it can be shown again elsewhere', async () => {
  await mount();
  await open();
  await record();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await onSheet((el) => {
    (window as unknown as { __held: Sheet }).__held = el;
    el.remove();
  });
  await pause(100);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  expect(await log()).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __held: Sheet }).__held.open)).toBe(false);
  await page.evaluate(() => {
    const el = (window as unknown as { __held: Sheet }).__held;
    document.body.append(el);
    return el.show();
  });
  await rest();
  expect(await isOpen()).toBe(true);
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
});

/** What a sheet looks like once its properties arrived early: at large, open, not dismissible by gesture. */
async function expectEarlyProperties(): Promise<void> {
  await rest();
  expect(await isOpen()).toBe(true);
  expect(await detent()).toBe('large');
  expect((await box()).height).toBeCloseTo(LARGE, 0);
  expect(await onSheet((el) => el.closedBy)).toBe('none');
  expect(await onSheet((el) => el.grabberLabel)).toBe('Early label');
  expect(await onSheet((el) => el.detents)).toEqual(['medium', 'large']);
  expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]')!.getAttribute('aria-label'))).toBe('Early label');
  expect(pageErrors).toEqual([]);
}

const EARLY = (el: Sheet): void => {
  el.setAttribute('id', 's');
  el.setAttribute('aria-label', 'Early sheet');
  el.detents = ['medium', 'large'];
  el.detent = 'large';
  el.closedBy = 'none';
  el.grabberLabel = 'Early label';
  el.open = true;
};

test('properties set before the element is defined arrive when it is', async () => {
  await page.evaluate((early) => {
    document.body.style.margin = '0';
    const el = document.createElement('glass-sheet') as Sheet;
    document.body.append(el);
    (0, eval)(`(${early})`)(el);
    window.glassSheet.defineAll();
  }, EARLY.toString());
  await expectEarlyProperties();
});

test('properties set before the element is connected arrive when it is', async () => {
  await page.evaluate((early) => {
    document.body.style.margin = '0';
    window.glassSheet.defineAll();
    const el = document.createElement('glass-sheet') as Sheet;
    (0, eval)(`(${early})`)(el);
    document.body.append(el);
  }, EARLY.toString());
  await expectEarlyProperties();
});

test('properties set in the same task as the element is made and connected arrive too', async () => {
  await page.evaluate((early) => {
    document.body.style.margin = '0';
    window.glassSheet.defineAll();
    const el = document.createElement('glass-sheet') as Sheet;
    document.body.append(el);
    (0, eval)(`(${early})`)(el);
  }, EARLY.toString());
  await expectEarlyProperties();
});

test('initial focus: autofocus first, else the first control of the content, else the dialog; never the grabber', async () => {
  const focused = (): Promise<string> =>
    page.evaluate(() => {
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active?.id || active?.tagName || '';
    });
  // A plain open: the detent warm-up of open() (seconds in a software renderer, three times here) is a drag matter.
  const openPlain = async (): Promise<void> => {
    expect(await onSheet((el) => el.show())).toBe(true);
    await rest();
  };
  await mount(sheetMarkup('detents="medium large"', '<button id="first" type="button">First</button><input id="wanted" autofocus>'));
  await openPlain();
  expect(await focused()).toBe('wanted');
  await onSheet((el) => el.close());
  await closed();
  await mount(sheetMarkup('detents="medium large"', '<p>Text</p><button id="first" type="button">First</button>'));
  await openPlain();
  expect(await focused()).toBe('first');
  await onSheet((el) => el.close());
  await closed();
  await mount(sheetMarkup('detents="medium large"', '<p>Only text</p>'));
  await openPlain();
  expect(await focused()).toBe('DIALOG');
});

test('initial focus sees a control inside a shadow root: it keeps autofocus, and a lone one gets the focus', async () => {
  // The host the focus is in, as the document sees it.
  const focused = (): Promise<string> => page.evaluate(() => document.activeElement?.id ?? '');
  const openPlain = async (): Promise<void> => {
    expect(await onSheet((el) => el.show())).toBe(true);
    await rest();
  };
  await mount(sheetMarkup('detents="medium large"', '<button id="first" type="button">First</button><glass-text-field id="wanted" aria-label="Name" autofocus></glass-text-field>'));
  await openPlain();
  expect(await focused()).toBe('wanted');
  await onSheet((el) => el.close());
  await closed();
  await mount(sheetMarkup('detents="medium large"', '<p>Text</p><glass-button id="only">Only</glass-button>'));
  await openPlain();
  expect(await focused()).toBe('only');
});

// undimmed-detent: the page behind is usable up to that detent, the sheet is modal above it

/** A page with a button in the top corner (out of the way of the sheet), a long filler for scrolling, and the sheet. */
function undimmedMarkup(attributes = '', extra = ''): string {
  return `<button id="behind" type="button" style="position:fixed;left:10px;top:10px;width:100px;height:40px" onclick="window.__behind=(window.__behind||0)+1">Behind</button>
    <div style="height:3000px"></div>
    <glass-sheet id="s" aria-label="Test sheet" grabber-label="Resize sheet" detents="medium large" undimmed-detent="medium" ${attributes}>${FILLER}</glass-sheet>${extra}`;
}

/** Whether the sheet blocks the page now: a native modal, or a sheet with an undimmed detent while it is modal (it is shown once, as a non-modal dialog, and the layer holds the page). */
const isModalNow = (id = 's'): Promise<boolean> =>
  onSheet(
    (el) => {
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      return dialog.matches(':modal') || dialog.hasAttribute('data-glass-modal');
    },
    undefined,
    id,
  );
const rootLocked = (): Promise<boolean> => page.evaluate(() => document.documentElement.style.overflow === 'hidden');
const behindClicks = (): Promise<number> => page.evaluate(() => (window as unknown as { __behind?: number }).__behind ?? 0);
/** What a real click on the top-corner button would hit. */
const hitAtBehind = (): Promise<string> =>
  page.evaluate(() => {
    const r = document.getElementById('behind')!.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id ?? '';
  });
const activeIn = (): Promise<string> =>
  page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active?.id || active?.tagName || '';
  });

/** Logs every event the host sees (cancel, close, beforetoggle, toggle, the two detent events) into `window.__all`. */
async function recordAll(id = 's'): Promise<void> {
  await page.evaluate((id) => {
    const el = document.getElementById(id)!;
    const log: string[] = [];
    (window as unknown as { __all: string[] }).__all = log;
    for (const type of ['cancel', 'close', 'beforetoggle', 'toggle']) {
      el.addEventListener(type, (event) => {
        const toggle = event as ToggleEvent;
        log.push(type.endsWith('toggle') ? `${type}:${toggle.oldState}>${toggle.newState}` : type);
      });
    }
    el.addEventListener('glass-detent-change', (event) => log.push(`change:${(event as CustomEvent).detail.detent}`));
  }, id);
}
const allLog = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __all: string[] }).__all]);

test('undimmed-detent: opens at the undimmed detent without being modal, and the host sees one beforetoggle and one toggle of the open', async () => {
  await mount(undimmedMarkup());
  await recordAll();
  await onSheet((el) => el.show());
  await rest();
  await pause(200);
  expect(await isOpen()).toBe(true);
  expect(await isModalNow()).toBe(false);
  expect(await onSheet((el) => el.matches(':state(non-modal)'))).toBe(true);
  expect(await rootLocked()).toBe(false);
  expect(await allLog()).toEqual(['beforetoggle:closed>open', 'toggle:closed>open']);
  expect(await activeIn()).toBe('inner');
});

test('undimmed-detent: the page behind is clickable and scrolls, the sheet stays above it and a tap on the page never closes it', async () => {
  await mount(undimmedMarkup());
  await open();
  await recordAll();
  expect(await hitAtBehind()).toBe('behind');
  await page.click('#behind');
  expect(await behindClicks()).toBe(1);
  // A tap on the plain page.
  await page.touchscreen.tap(200, 100);
  await page.mouse.click(300, 100);
  await pause(200);
  expect(await isOpen()).toBe(true);
  expect(await allLog()).toEqual([]);
  // The page scrolls under a wheel, the sheet keeps its place.
  const before = await box();
  await page.mouse.move(200, 100);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => window.scrollY > 100);
  expect((await box()).top).toBeCloseTo(before.top, 0);
  // And it stays above the page (the top layer): the middle of the sheet is the sheet.
  const hit = await page.evaluate((b) => document.elementFromPoint(b.left + b.width / 2, b.top + 60)?.id, before);
  expect(hit).toBe('s');
});

test('undimmed-detent: growing past it makes the sheet modal (page inert, scroll locked) with no event but the detent change, and back', async () => {
  await mount(undimmedMarkup());
  await open();
  await recordAll();
  await focusGrabber();
  await page.keyboard.press('Enter');
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  expect(await rootLocked()).toBe(true);
  expect(await hitAtBehind()).not.toBe('behind');
  expect(await onSheet((el) => el.matches(':state(non-modal)'))).toBe(false);
  // Focus kept: still on the grabber.
  expect(await onSheet((el) => el.shadowRoot!.activeElement?.matches('[part~="grabber"]'))).toBe(true);
  expect(await allLog()).toEqual(['change:large']);
  // Back down to the undimmed detent: the page is usable again.
  await page.keyboard.press('Enter');
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  expect(await rootLocked()).toBe(false);
  expect(await hitAtBehind()).toBe('behind');
  expect(await allLog()).toEqual(['change:large', 'change:medium']);
});

test('undimmed-detent: the swap keeps the focus, the scroll position and the value of the content', async () => {
  const content = `<div id="sc" style="height:80px;overflow:auto"><div style="height:600px"></div></div><input id="field">`;
  await mount(undimmedMarkup('').replace(FILLER, content));
  await open();
  await page.focus('#field');
  await page.keyboard.type('hello');
  await page.evaluate(() => {
    document.getElementById('sc')!.scrollTop = 77;
  });
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  const kept = await page.evaluate(() => ({ value: (document.getElementById('field') as HTMLInputElement).value, scroll: document.getElementById('sc')!.scrollTop }));
  expect(kept).toEqual({ value: 'hello', scroll: 77 });
  expect(await activeIn()).toBe('field');
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  expect(await activeIn()).toBe('field');
});

test('undimmed-detent: Esc closes through the guard only while focus is in the sheet', async () => {
  await mount(undimmedMarkup());
  await open();
  await recordAll();
  await page.focus('#behind');
  await page.keyboard.press('Escape');
  await pause(200);
  expect(await isOpen()).toBe(true);
  expect(await allLog()).toEqual([]);
  // A guard that refuses.
  await onSheet((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await page.focus('#inner');
  await page.keyboard.press('Escape');
  await pause(200);
  expect(await isOpen()).toBe(true);
  expect(await allLog()).toEqual(['cancel']);
  // Allowed.
  await page.keyboard.press('Escape');
  await closed();
  await pause(200);
  // The native order of `close` and `toggle` differs between engines.
  expect([...(await allLog())].sort()).toEqual(['beforetoggle:open>closed', 'cancel', 'cancel', 'close', 'toggle:open>closed']);
  expect(await rootLocked()).toBe(false);
  expect(await onSheet((el) => el.shadowRoot!.querySelector('dialog')!.hasAttribute('popover'))).toBe(false);
});

test('undimmed-detent: Esc closes the sheet through the guard while it is dimmed (modal), with focus inside', async () => {
  await mount(undimmedMarkup());
  await open();
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  await recordAll();
  await onSheet((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await page.focus('#inner');
  await page.keyboard.press('Escape');
  await pause(200);
  expect(await isOpen()).toBe(true);
  expect(await allLog()).toEqual(['cancel']);
  await page.keyboard.press('Escape');
  await closed();
  expect(await rootLocked()).toBe(false);
});

test('undimmed-detent: the sheet takes the focus when it grows over a page that has it (QU5)', async () => {
  await mount(undimmedMarkup());
  await open();
  await page.focus('#behind');
  expect(await activeIn()).toBe('behind');
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  // The first control of the content (the same place as the focus of an open).
  expect(await activeIn()).toBe('inner');
});

test('undimmed-detent: the scrim fades in with the height between the undimmed detent and the next one', async () => {
  await mount(undimmedMarkup());
  await open();
  const scrim = (): Promise<number> => onSheet((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('dialog')!, '::backdrop').opacity));
  const g = await grabberPoint();
  // A quarter and then three quarters of the way up.
  await mouseDrag(g, g.y - (LARGE - MEDIUM) / 4);
  expect(await isModalNow()).toBe(true);
  await pause(120);
  const quarter = await scrim();
  await page.mouse.move(g.x, g.y - ((LARGE - MEDIUM) * 3) / 4, { steps: 4 });
  await pause(120);
  const three = await scrim();
  expect(quarter).toBeGreaterThan(0.05);
  expect(quarter).toBeLessThan(0.5);
  expect(three).toBeGreaterThan(0.5);
  expect(three).toBeLessThan(0.95);
  await page.mouse.up();
  await rest();
  expect(await scrim()).toBeCloseTo(1, 1);
});

test('undimmed-detent: a drag across the boundary swaps in the middle of the drag and the sheet keeps following the pointer', async () => {
  await mount(undimmedMarkup());
  await open();
  await recordAll();
  const before = await box();
  const g = await grabberPoint();
  await mouseDrag(g, g.y - 100);
  expect(await isModalNow()).toBe(true);
  expect((await box()).height - before.height).toBeCloseTo(100, 0);
  await page.mouse.move(g.x, g.y - 180, { steps: 4 });
  expect((await box()).height - before.height).toBeCloseTo(180, 0);
  // Back down below the boundary: not modal again, still following.
  await page.mouse.move(g.x, g.y, { steps: 6 });
  await pause(100);
  expect(await isModalNow()).toBe(false);
  expect((await box()).height - before.height).toBeCloseTo(0, 0);
  await page.mouse.move(g.x, g.y - 250, { steps: 6 });
  await pause(100);
  expect(await isModalNow()).toBe(true);
  await page.mouse.up();
  await rest();
  expect(await detent()).toBe('large');
  expect(await isModalNow()).toBe(true);
  // No close, cancel or toggle on the way: the swaps made none. (The toggles of the first open are not in the log: it was recorded after.)
  expect((await allLog()).filter((entry) => !entry.startsWith('change'))).toEqual([]);
});

chromiumOnly('undimmed-detent: a real touch drag across the boundary keeps following the finger', async () => {
  await mount(undimmedMarkup());
  await open();
  const before = await box();
  const g = await grabberPoint();
  const finger = await fingerDrag(g, -200);
  expect(await isModalNow()).toBe(true);
  expect((await box()).height - before.height).toBeCloseTo(200, 0);
  await finger.move(g.y);
  await pause(120);
  expect(await isModalNow()).toBe(false);
  expect((await box()).height - before.height).toBeCloseTo(0, 0);
  await finger.move(g.y - 300);
  await pause(120);
  expect(await isModalNow()).toBe(true);
  await pause(150);
  await finger.end();
  await rest();
  expect(await detent()).toBe('large');
});

test('undimmed-detent: a modal that opens from the page stacks above the sheet and does not close it; the sheet waits to be modal', async () => {
  await mount(undimmedMarkup('', '<glass-sheet id="t" aria-label="Second" grabber-label="Resize" detents="large"><p>Second</p><button id="two" type="button">Two</button></glass-sheet>'));
  await open();
  await recordAll();
  await page.focus('#behind');
  expect(await onSheet((el) => el.show(), undefined, 't')).toBe(true);
  await rest();
  expect(await isOpen()).toBe(true);
  expect(await isModalNow('t')).toBe(true);
  expect(await isModalNow()).toBe(false);
  expect(await allLog()).toEqual([]);
  // The undimmed sheet grows while the second is open: it stays non-modal below it.
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  expect(await onSheet((el) => el.open, undefined, 't')).toBe(true);
  // The second closes: the first is modal now (it is at large).
  await onSheet((el) => el.close(), undefined, 't');
  await pause(500);
  expect(await isModalNow()).toBe(true);
  expect(await isOpen()).toBe(true);
  // The state follows, and the focus (back on the page, where the second sheet's opener was) moves into the sheet that is modal now (QU5).
  expect(await onSheet((el) => el.matches(':state(non-modal)'))).toBe(false);
  expect(await activeIn()).toBe('inner');
  expect((await allLog()).filter((entry) => !entry.startsWith('change'))).toEqual([]);
});

test('undimmed-detent: the scroll lock follows the swap, and a close from the undimmed state leaves nothing locked', async () => {
  await mount(undimmedMarkup());
  await open();
  expect(await rootLocked()).toBe(false);
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await rootLocked()).toBe(true);
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await rest();
  await pause(200);
  expect(await rootLocked()).toBe(false);
  await onSheet((el) => el.close());
  await closed();
  await pause(300);
  expect(await rootLocked()).toBe(false);
  expect(await onSheet((el) => el.shadowRoot!.querySelector('dialog')!.hasAttribute('popover'))).toBe(false);
  // It opens again, modal-capable, with its events.
  await recordAll();
  await onSheet((el) => el.show());
  await rest();
  await pause(300);
  expect(await isModalNow()).toBe(false);
  expect(await allLog()).toEqual(['beforetoggle:closed>open', 'toggle:closed>open']);
});

test('undimmed-detent: without the attribute the sheet is a native modal at every detent; the attribute is read when the sheet opens', async () => {
  await mount(undimmedMarkup('').replace('undimmed-detent="medium"', ''));
  await open();
  expect(await isModalNow()).toBe(true);
  expect(await rootLocked()).toBe(true);
  expect(await onSheet((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
  // A native modal cannot become non-modal without being shown again (which moves the focus): the change waits for the next open.
  await onSheet((el) => {
    el.undimmedDetent = 'medium';
  });
  await pause(200);
  expect(await isModalNow()).toBe(true);
  await onSheet((el) => el.close());
  await closed();
  await open();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  // Taken away while it is open: it is modal at once (the page is held out of reach again).
  await onSheet((el) => {
    el.undimmedDetent = '';
  });
  await pause(200);
  expect(await isModalNow()).toBe(true);
  expect(await rootLocked()).toBe(true);
});

// Second review: removal during the exit, no focus movement in the switch, a resize during a drag, the delayed switch to modal

/** A fake visual viewport (as above) and a count of the `resize` listeners of the window and every listener of the viewport that are alive. */
const SPY_LISTENERS = (): void => {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  const alive = { window: new Set<unknown>(), viewport: new Set<unknown>() };
  const spy = (target: EventTarget, set: Set<unknown>, only?: string): void => {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    target.addEventListener = (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void => {
      if (listener && (only === undefined || type === only)) set.add(`${type}:${String(listener)}`);
      add(type, listener, options);
    };
    target.removeEventListener = (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void => {
      set.delete(`${type}:${String(listener)}`);
      remove(type, listener, options);
    };
  };
  spy(window, alive.window, 'resize');
  spy(viewport, alive.viewport);
  (window as unknown as { __alive: () => { resize: number; viewport: number } }).__alive = () => ({ resize: alive.window.size, viewport: alive.viewport.size });
  (window as unknown as { __viewport: typeof viewport }).__viewport = viewport;
};

const alive = (): Promise<{ resize: number; viewport: number }> => page.evaluate(() => (window as unknown as { __alive: () => { resize: number; viewport: number } }).__alive());

test('removing a sheet during its exit motion lets go of its listeners and states, and the element can be shown again (close() then remove() in one task)', async () => {
  await openPage(PHONE, SPY_LISTENERS);
  await mount();
  const idle = await alive();
  await open();
  const held = await alive();
  // Sanity: an open sheet holds the window resize listener and the visual viewport tracker.
  expect(held.resize).toBeGreaterThan(idle.resize);
  expect(held.viewport).toBeGreaterThan(idle.viewport);
  await record();
  await onSheet((el) => {
    (window as unknown as { __held: Sheet }).__held = el;
    // The exit motion starts in `close()`; the element is gone in the same task (React: `open` false and unmount in one render).
    void el.close();
    el.remove();
  });
  await pause(200);
  expect(await alive()).toEqual(idle);
  expect(await log()).toEqual([]);
  const state = await page.evaluate(() => {
    const el = (window as unknown as { __held: Sheet }).__held;
    return { closing: el.matches(':state(closing)'), nonModal: el.matches(':state(non-modal)'), dragging: el.matches(':state(dragging)'), open: el.open };
  });
  expect(state).toEqual({ closing: false, nonModal: false, dragging: false, open: false });
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  // Put back and shown again: it opens at its detent, and a normal close lets go again.
  await page.evaluate(() => {
    const el = (window as unknown as { __held: Sheet }).__held;
    document.body.append(el);
    return el.show();
  });
  await rest();
  expect(await isOpen()).toBe(true);
  expect((await box()).height).toBeCloseTo(MEDIUM, 0);
  expect((await alive()).resize).toBe(held.resize);
  await onSheet((el) => el.close());
  await closed();
  await pause(100);
  expect(await alive()).toEqual(idle);
});

test('removing a sheet during its exit motion also works when the exit has run for a while', async () => {
  await openPage(PHONE, SPY_LISTENERS);
  await mount();
  const idle = await alive();
  await open();
  await onSheet((el) => {
    void el.close();
  });
  await pause(60);
  expect(await onSheet((el) => el.matches(':state(closing)'))).toBe(true);
  await onSheet((el) => el.remove());
  await pause(200);
  expect(await alive()).toEqual(idle);
});

/** The page behind has a button (`behind`), the sheet has a field with text that is not committed yet. Events of the focus and of `change` go into `window.__focus`. */
async function focusProbe(): Promise<void> {
  await mount(undimmedMarkup('').replace(FILLER, '<input id="field">'));
  await page.focus('#behind');
  await open();
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { __focus: string[] }).__focus = log;
    const record = (target: EventTarget, name: string, types: string[]): void => {
      for (const type of types) target.addEventListener(type, () => log.push(`${name}:${type}`), true);
    };
    record(document.getElementById('field')!, 'field', ['focus', 'blur', 'focusin', 'focusout', 'change']);
    record(document.getElementById('behind')!, 'behind', ['focus', 'blur', 'focusin', 'focusout']);
    record(document, 'document', ['focus', 'blur', 'focusin', 'focusout', 'change']);
  });
}

const focusLog = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __focus: string[] }).__focus]);

/** The user types in the field of the sheet (the text is not committed: a blur would fire `change`), and nothing has moved the focus yet. */
async function typeInField(): Promise<void> {
  await focusProbe();
  expect(await activeIn()).toBe('field');
  await page.keyboard.type('abc');
  expect(await focusLog()).toEqual([]);
}

chromiumOnly('undimmed-detent: a real touch drag across the boundary and back moves no focus: no blur, focus or change on the field, the opener or the document', async () => {
  await typeInField();
  const g = await grabberPoint();
  const finger = await fingerDrag(g, -150);
  expect(await isModalNow()).toBe(true);
  await finger.move(g.y);
  await pause(150);
  expect(await isModalNow()).toBe(false);
  await finger.move(g.y - 250);
  await pause(150);
  expect(await isModalNow()).toBe(true);
  await finger.end();
  await rest();
  expect(await detent()).toBe('large');
  expect(await isModalNow()).toBe(true);
  expect(await focusLog()).toEqual([]);
  expect(await activeIn()).toBe('field');
  expect(await page.evaluate(() => (document.getElementById('field') as HTMLInputElement).value)).toBe('abc');
});

test('undimmed-detent: crossing the boundary by `detent` moves no focus: no blur, focus or change on the field, the opener or the document', async () => {
  await typeInField();
  const before = await box();
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  expect((await box()).height).toBeCloseTo(before.height, 0);
  await onSheet((el) => {
    el.detent = 'large';
  });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(true);
  expect(await focusLog()).toEqual([]);
  expect(await activeIn()).toBe('field');
  expect(await page.evaluate(() => (document.getElementById('field') as HTMLInputElement).value)).toBe('abc');
});

test('undimmed-detent: a focus on a page element stays there while the sheet is non-modal, through a layout change and the same detent', async () => {
  await focusProbe();
  // A sheet at the undimmed detent leaves the page usable: the user focuses a page control.
  await page.focus('#behind');
  expect(await isModalNow()).toBe(false);
  await page.evaluate(() => {
    (window as unknown as { __focus: string[] }).__focus.length = 0;
  });
  await onSheet((el) => {
    el.detent = 'medium';
  });
  await page.setViewportSize({ width: 390, height: 800 });
  await rest();
  await pause(200);
  expect(await isModalNow()).toBe(false);
  expect(await onSheet((el) => el.matches(':state(non-modal)'))).toBe(true);
  expect(await activeIn()).toBe('behind');
  expect(await focusLog()).toEqual([]);
});

/** Puts a finger on the grabber and drags it up by `dy`, without lifting it. */
async function fingerUp(dy: number): Promise<Finger> {
  const g = await grabberPoint();
  return fingerDrag(g, -dy);
}

chromiumOnly('a viewport resize during a touch drag: the release rests at the detent of the new window, not above the top', async () => {
  await mount(sheetMarkup('detents="medium large"'));
  await open();
  const finger = await fingerUp(100);
  expect((await box()).height).toBeCloseTo(MEDIUM + 100, 0);
  // The phone turns, or the window shrinks, with the finger still down.
  await page.setViewportSize({ width: 390, height: 600 });
  await pause(150);
  // Live: the sheet follows the finger inside the new bounds (not out of the new window).
  expect((await box()).top).toBeGreaterThanOrEqual(0);
  await finger.end();
  await rest();
  const resting = await box();
  expect(await detent()).toBe('large');
  expect(resting.height).toBeCloseTo(600 - 10, 0);
  expect(resting.top).toBeGreaterThanOrEqual(9.5);
  expect(resting.bottom).toBeCloseTo(600, 0);
});

chromiumOnly('the on-screen keyboard opening during a touch drag: the release rests at the detent of the room that is left', async () => {
  await openPage(PHONE, FAKE_VIEWPORT);
  await mount(sheetMarkup('detents="medium large"'));
  await open();
  const finger = await fingerUp(100);
  await setKeyboard(300);
  await pause(150);
  // Live: above the keyboard already, and not taller than the room (the finger may stretch it a little into the top gap, never out of the window).
  const during = await box();
  expect(during.bottom).toBeLessThanOrEqual(844 - 300 + 0.5);
  expect(during.top).toBeGreaterThanOrEqual(0);
  await finger.end();
  await rest();
  const resting = await box();
  expect(await detent()).toBe('large');
  expect(resting.bottom).toBeLessThanOrEqual(844 - 300 + 0.5);
  expect(resting.top).toBeGreaterThanOrEqual(9.5);
  expect(resting.height).toBeCloseTo(844 - 300 - 10, 0);
});
