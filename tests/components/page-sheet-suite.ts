// The tests of glass-page-sheet and glass-form-sheet (S20): the same behaviour, two sizes. Called by page-sheet.test.ts and
// form-sheet.test.ts. Not a test file itself (no `.test.` in the name), so Bun does not run it alone.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassPageSheet } from '../../packages/core/src/index';

export interface CardSheetSpec {
  /** `glass-page-sheet` or `glass-form-sheet`. */
  tag: string;
  /** The size of the card in a 1024 by 768 window (px). */
  card: { width: number; height: number };
}

type Sheet = GlassPageSheet;

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

const REGULAR: BrowserContextOptions = { viewport: { width: 1024, height: 768 } };
const COMPACT: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };
const GAP = 10;
const MEDIUM = 0.5252 * 844;

export function cardSheetSuite(spec: CardSheetSpec): void {
  setDefaultTimeout(30_000);
  const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';
  const test = (name: string, run: () => Promise<void>): void => bunTest(name, run, 30_000);

  let browser: Browser;
  let context: BrowserContext;
  let page: Page;
  let code: string;
  let pageErrors: string[];

  beforeAll(async () => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./page-sheet-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization'] } : {},
    );
  });

  afterAll(async () => {
    await browser?.close();
  });

  async function openPage(options: BrowserContextOptions = REGULAR): Promise<void> {
    await context?.close();
    context = await browser.newContext(options);
    page = await context.newPage();
    page.setDefaultTimeout(10_000);
    pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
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

  const FILLER = '<p id="filler" style="margin:0">Some text in the sheet.</p><button id="inner" type="button">Inner</button>';

  function markup(attributes = 'detents="medium large"', content = FILLER): string {
    return `<main><h1>Page</h1><button id="opener" type="button">Open</button><${spec.tag} id="s" aria-label="Test sheet" grabber-label="Resize sheet" ${attributes}>${content}</${spec.tag}></main>`;
  }

  async function mount(html = markup()): Promise<void> {
    await page.evaluate(
      async ({ html, tag }) => {
        window.glassCardSheet.defineAll();
        document.documentElement.lang = 'en';
        document.title = 'sheet test';
        document.body.style.margin = '0';
        document.body.innerHTML = html;
        await Promise.all([...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>(tag)].map((el) => el.updateComplete));
      },
      { html, tag: spec.tag },
    );
  }

  function onSheet<T, A = undefined>(fn: (el: Sheet, arg: A) => T, arg?: A): Promise<Awaited<T>> {
    return page.evaluate(`(async () => { const el = document.getElementById('s'); return (${fn.toString()})(el, ${JSON.stringify(arg ?? null)}); })()`) as Promise<Awaited<T>>;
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
          const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
          let last = '';
          let same = 0;
          const step = () => {
            const r = dialog.getBoundingClientRect();
            const now = `${r.top.toFixed(2)}|${r.height.toFixed(2)}|${r.left.toFixed(2)}`;
            same = now === last ? same + 1 : 0;
            last = now;
            if (same >= 6) resolve();
            else requestAnimationFrame(step);
          };
          step();
        }),
    );
  }

  async function open(): Promise<void> {
    expect(await onSheet((el) => el.show())).toBe(true);
    await rest();
  }

  const isOpen = (): Promise<boolean> => onSheet((el) => el.open);
  const centred = (): Promise<boolean> => onSheet((el) => el.matches(':state(centred)'));

  /** Logs `glass-detent-change`, `glass-detent-settle`, `cancel` and `close` on the sheet into `window.__log`. */
  async function record(prevent = false): Promise<void> {
    await page.evaluate((prevent) => {
      const el = document.getElementById('s')!;
      const log: string[] = [];
      (window as unknown as { __log: string[] }).__log = log;
      el.addEventListener('glass-detent-change', () => log.push('change'));
      el.addEventListener('glass-detent-settle', () => log.push('settle'));
      el.addEventListener('cancel', (event) => {
        log.push('cancel');
        if (prevent) event.preventDefault();
      });
      el.addEventListener('close', () => log.push('close'));
    }, prevent);
  }
  const log = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]);

  /** Waits until `close` reached the host (the log of `record()`). */
  const closed = (): Promise<unknown> => page.waitForFunction(() => (window as unknown as { __log: string[] }).__log.includes('close'));

  const pause = (ms: number): Promise<void> => page.evaluate((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)), ms);

  /** Presses on the text of the sheet and drags down by `dy`. Does not release. */
  async function dragDown(dy: number): Promise<void> {
    const b = await box();
    const x = b.left + b.width / 2;
    const y = b.top + 20;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + dy, { steps: 12 });
  }

  // Regular width: the centred card

  test('regular width: a centred card of the expected size, all four corners round, one shadow, no grabber', async () => {
    await mount();
    await open();
    expect(await centred()).toBe(true);
    const expected = {
      width: Math.min(spec.card.width, 1024 - 2 * GAP),
      height: Math.min(spec.card.height, 768 - 2 * GAP),
    };
    const b = await box();
    expect(b.width).toBeCloseTo(expected.width, 0);
    expect(b.height).toBeCloseTo(expected.height, 0);
    expect(b.left).toBeCloseTo((1024 - expected.width) / 2, 0);
    expect(b.top).toBeCloseTo((768 - expected.height) / 2, 0);
    expect(1024 - b.right).toBeCloseTo(b.left, 0);
    const look = await onSheet((el) => {
      const style = getComputedStyle(el.shadowRoot!.querySelector('dialog')!);
      const surface = getComputedStyle(el.shadowRoot!.querySelector('glass-surface')!);
      return {
        corners: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius],
        shadow: style.boxShadow,
        surfaceCorners: [surface.borderTopLeftRadius, surface.borderBottomLeftRadius],
        grabber: el.shadowRoot!.querySelector('[part~="grabber"]') !== null,
        hasGrabber: el.matches(':state(has-grabber)'),
      };
    });
    expect(new Set(look.corners).size).toBe(1);
    expect(parseFloat(look.corners[0]!)).toBeGreaterThan(0);
    expect(look.surfaceCorners[0]).toBe(look.surfaceCorners[1]);
    // The shadow is the sheet's.
    await openPage(COMPACT);
    await mount();
    await open();
    expect(await onSheet((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!).boxShadow)).toBe(look.shadow);
    expect(look.grabber).toBe(false);
    expect(look.hasGrabber).toBe(false);
  });

  test('regular width: detents and detent do not apply, no detent event, the solid look is whole', async () => {
    await mount(markup('detents="40% large" detent="40%" undimmed-detent="40%"'));
    await record();
    await open();
    const b = await box();
    expect(b.height).toBeCloseTo(Math.min(spec.card.height, 768 - 2 * GAP), 0);
    expect(await onSheet((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).opacity))).toBeCloseTo(1, 1);
    // The page behind stays modal: undimmed-detent is not used by the card.
    expect(await onSheet((el) => el.matches(':state(non-modal)'))).toBe(false);
    await dragDown(30);
    // A pause before the release: a fast flick would dismiss (by speed).
    await pause(300);
    await page.mouse.up();
    await rest();
    expect(await log()).toEqual([]);
    expect(await isOpen()).toBe(true);
  });

  test('regular width, light, glass-level clear: the text on the solid card has the normal colour and readable contrast', async () => {
    await mount(markup('glass-level="clear"', '<p id="text">Readable</p>'));
    await open();
    const result = await onSheet((el) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--glass-color-label)';
      document.body.append(probe);
      const label = getComputedStyle(probe).color;
      probe.remove();
      const luminance = (color: string): number => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map(Number).map((part) => {
          const value = color.startsWith('color(') ? part : part / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const text = getComputedStyle(el.querySelector('#text')!).color;
      const background = getComputedStyle(el.shadowRoot!.querySelector('.opaque')!).backgroundColor;
      const [high, low] = [luminance(text), luminance(background)].sort((a, b) => b - a);
      return {
        dimmed: el.shadowRoot!.querySelector('glass-surface')!.matches(':state(glass-dimmed)'),
        text: luminance(text),
        label: luminance(label),
        contrast: (high! + 0.05) / (low! + 0.05),
      };
    });
    expect(result.dimmed).toBe(true);
    expect(result.text).toBeCloseTo(result.label, 2);
    expect(result.contrast).toBeGreaterThan(4.5);
  });

  // Every glass level, colour scheme and large-glass look of the card. The background behind the text is composed from the computed
  // colours, from the page upwards: page, scrim, tint and dim of the glass, then the overlay of the large look (blur changes nothing on a
  // plain page). Over the page colour of its scheme, which is the lightest (light) or darkest (dark) the kit draws by itself.
  bunTest('regular width: readable text on the card at every glass level, in light and dark, with every large-glass look', async () => {
    await mount(markup('', '<p id="text">Readable</p>'));
    await open();
    const results: Array<{ name: string; contrast: number }> = [];
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      // The colour of the page behind (the colour tokens live on the kit's elements, not on `body`).
      await page.evaluate((color) => {
        document.body.style.background = color;
      }, scheme === 'light' ? 'white' : 'black');
      for (const level of ['frosted', 'thick', 'regular', 'thin', 'clear']) {
        for (const large of ['solid', 'frosted', 'same']) {
          const contrast = await onSheet(
            async (el, { level, large }) => {
              el.setAttribute('glass-level', level);
              el.setAttribute('large-glass', large);
              await el.updateComplete;
              for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
              // A canvas turns any computed colour into sRGB bytes.
              const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
              const rgba = (color: string): number[] => {
                context.clearRect(0, 0, 1, 1);
                context.fillStyle = color;
                context.fillRect(0, 0, 1, 1);
                const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
                return [r!, g!, b!, a! / 255];
              };
              const over = (below: number[], color: string, opacity = 1): number[] => {
                const top = rgba(color);
                const alpha = top[3]! * opacity;
                return [0, 1, 2].map((i) => top[i]! * alpha + below[i]! * (1 - alpha));
              };
              const luminance = (color: number[]): number => {
                const [r, g, b] = color.map((part) => {
                  const value = part / 255;
                  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
                });
                return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
              };
              const dialog = el.shadowRoot!.querySelector('dialog')!;
              const glass = el.shadowRoot!.querySelector('glass-surface')!.shadowRoot!;
              const scrim = getComputedStyle(dialog, '::backdrop');
              let background = over([255, 255, 255], getComputedStyle(document.body).backgroundColor);
              background = over(background, scrim.backgroundColor, Number(scrim.opacity));
              for (const layer of ['.lens', '.dim']) background = over(background, getComputedStyle(glass.querySelector(layer)!).backgroundColor);
              const overlay = getComputedStyle(el.shadowRoot!.querySelector('.opaque')!);
              if (overlay.display !== 'none') background = over(background, overlay.backgroundColor, Number(overlay.opacity));
              const text = over(background, getComputedStyle(el.querySelector('#text')!).color);
              const [high, low] = [luminance(text), luminance(background)].sort((a, b) => b - a);
              return (high! + 0.05) / (low! + 0.05);
            },
            { level, large },
          );
          results.push({ name: `${scheme} ${level} ${large}`, contrast: Math.round(contrast * 100) / 100 });
        }
      }
    }
    expect(results).toHaveLength(30);
    // One combination is under 4.5:1 by decision, not by a fault of the card: in light mode, `clear` glass without an overlay has white
    // text on the 35% dim (G8b-d, G24b-t), which over a white page is the same level as on a `clear` alert. It is held to 3:1.
    const floor = (name: string): number => (name === 'light clear same' ? 3 : 4.5);
    expect(results.filter((result) => !(result.contrast >= floor(result.name)))).toEqual([]);
  }, 90_000);

  test('regular width: the large-glass look applies fully (frosted keeps a tint, same shows none)', async () => {
    const overlay = async (value: string): Promise<{ display: string; opacity: number; blur: string }> => {
      await openPage();
      await mount(markup(`large-glass="${value}"`));
      await open();
      return onSheet((el) => {
        const style = getComputedStyle(el.shadowRoot!.querySelector('.opaque')!);
        return { display: style.display, opacity: parseFloat(style.opacity), blur: style.backdropFilter };
      });
    };
    const solid = await overlay('solid');
    expect(solid.opacity).toBeCloseTo(1, 1);
    const frosted = await overlay('frosted');
    expect(frosted.opacity).toBeCloseTo(1, 1);
    expect(frosted.blur).not.toBe('none');
    expect((await overlay('same')).display).toBe('none');
  });

  test('regular width: the size can be changed with the custom properties, clamped to the window', async () => {
    await mount();
    const name = spec.tag.replace('glass-', '--glass-');
    await page.evaluate(
      ([name]) => {
        const el = document.getElementById('s')!;
        el.style.setProperty(`${name}-inline-size`, '400px');
        el.style.setProperty(`${name}-block-size`, '300px');
      },
      [name],
    );
    await open();
    const b = await box();
    expect(b.width).toBeCloseTo(400, 0);
    expect(b.height).toBeCloseTo(300, 0);
    await onSheet((el) => el.requestClose());
    await page.waitForFunction(() => !document.getElementById('s')!.hasAttribute('open'));
    await page.evaluate(
      ([name]) => {
        const el = document.getElementById('s')!;
        el.style.setProperty(`${name}-inline-size`, '5000px');
        el.style.setProperty(`${name}-block-size`, '5000px');
      },
      [name],
    );
    await open();
    const clamped = await box();
    expect(clamped.width).toBeCloseTo(1024 - 2 * GAP, 0);
    expect(clamped.height).toBeCloseTo(768 - 2 * GAP, 0);
  });

  test('regular width: enter slides up from below the window and settles in the middle', async () => {
    await mount();
    await page.evaluate(() => {
      const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
      const tops: number[] = [];
      (window as unknown as { __tops: number[] }).__tops = tops;
      const step = () => {
        tops.push(dialog.getBoundingClientRect().top);
        if (tops.length < 240) requestAnimationFrame(step);
      };
      step();
    });
    await onSheet((el) => el.show());
    await rest();
    await pause(100);
    const tops = (await page.evaluate(() => (window as unknown as { __tops: number[] }).__tops)).filter((top) => top !== 0);
    const rested = (await box()).top;
    expect(Math.max(...tops)).toBeGreaterThan(rested + 100);
    expect(Math.abs(rested - (768 - Math.min(spec.card.height, 768 - 2 * GAP)) / 2)).toBeLessThan(1);
  });

  test('regular width: drag down dismisses through cancel; preventDefault on cancel keeps it open; closedby="none" only stretches', async () => {
    await mount();
    await record();
    await open();
    const height = (await box()).height;
    await dragDown(height * 0.9);
    await pause(150);
    await page.mouse.up();
    await closed();
    expect(await log()).toEqual(['cancel', 'close']);

    await openPage();
    await mount();
    await record(true);
    await open();
    await dragDown(height * 0.9);
    await pause(150);
    await page.mouse.up();
    await rest();
    expect(await log()).toEqual(['cancel']);
    expect(await isOpen()).toBe(true);
    // It springs back to the middle.
    expect((await box()).top).toBeCloseTo((768 - height) / 2, 0);

    await openPage();
    await mount(markup('closedby="none"'));
    await record();
    await open();
    await dragDown(height * 0.9);
    await pause(150);
    const stretched = await box();
    expect(stretched.top - (768 - height) / 2).toBeGreaterThan(0);
    // Only stretched: far less than the pull.
    expect(stretched.top - (768 - height) / 2).toBeLessThan(height * 0.9);
    await page.mouse.up();
    await rest();
    expect(await isOpen()).toBe(true);
    expect(await log()).toEqual([]);
  });

  // Compact width: the bottom sheet

  test('compact width: it is the bottom sheet (detents, grabber, floating inset, detent events)', async () => {
    await openPage(COMPACT);
    await mount();
    await record();
    await open();
    expect(await centred()).toBe(false);
    const b = await box();
    expect(b.height).toBeCloseTo(MEDIUM, 0);
    expect(b.left).toBeCloseTo(6, 0);
    expect(b.bottom).toBeCloseTo(844 - 6, 0);
    expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]') !== null)).toBe(true);
    await onSheet((el) => (el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement).click());
    await page.waitForFunction(() => (document.getElementById('s') as Sheet).detent === 'large');
    await rest();
    expect((await box()).height).toBeCloseTo(844 - GAP, 0);
    expect(await log()).toEqual(['change', 'settle']);
  });

  // Resize across the breakpoint

  test('resizing across 640px while open changes the layout and keeps the sheet open', async () => {
    await mount();
    await open();
    expect(await centred()).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => !(document.getElementById('s') as Sheet).matches(':state(centred)'));
    await rest();
    expect(await isOpen()).toBe(true);
    const compact = await box();
    expect(compact.height).toBeCloseTo(MEDIUM, 0);
    expect(compact.bottom).toBeCloseTo(844 - 6, 0);
    expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]') !== null)).toBe(true);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForFunction(() => (document.getElementById('s') as Sheet).matches(':state(centred)'));
    await rest();
    expect(await isOpen()).toBe(true);
    const back = await box();
    expect(back.width).toBeCloseTo(Math.min(spec.card.width, 1024 - 2 * GAP), 0);
    expect(back.left).toBeCloseTo((1024 - back.width) / 2, 0);
    expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]') === null)).toBe(true);
  });

  test('a change to the card during a drag drops the drag: a small move after it does not dismiss', async () => {
    await openPage(COMPACT);
    await mount();
    await record();
    await open();
    const b = await box();
    const x = b.left + b.width / 2;
    const y = b.top + 20;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 80, { steps: 4 });
    expect(await onSheet((el) => el.matches(':state(dragging)'))).toBe(true);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForFunction(() => (document.getElementById('s') as Sheet).matches(':state(centred)'));
    await page.mouse.move(x, y + 95, { steps: 4 });
    await pause(300);
    await page.mouse.up();
    await rest();
    expect(await log()).toEqual([]);
    expect(await isOpen()).toBe(true);
    expect((await box()).top).toBeCloseTo((768 - (await box()).height) / 2, 0);
  });

  test('a glass-layout container that crosses 640px while open changes the layout, without a window resize', async () => {
    await mount(`<div id="layout" style="container: glass-layout / inline-size; inline-size: 900px">${markup()}</div>`);
    await open();
    expect(await centred()).toBe(true);
    const resize = (width: number): Promise<void> => page.evaluate((width) => void (document.getElementById('layout')!.style.inlineSize = `${width}px`), width);
    await resize(400);
    await page.waitForFunction(() => !(document.getElementById('s') as Sheet).matches(':state(centred)'));
    await rest();
    expect((await box()).bottom).toBeCloseTo(768 - 6, 0);
    expect(await onSheet((el) => el.shadowRoot!.querySelector('[part~="grabber"]') !== null)).toBe(true);
    await resize(900);
    await page.waitForFunction(() => (document.getElementById('s') as Sheet).matches(':state(centred)'));
    await rest();
    const back = await box();
    expect(back.top).toBeCloseTo((768 - back.height) / 2, 0);
  });

  test('a focused grabber that goes away with the card gives the focus to the dialog', async () => {
    await openPage(COMPACT);
    await mount();
    await open();
    await onSheet((el) => (el.shadowRoot!.querySelector('[part~="grabber"]') as HTMLElement).focus());
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForFunction(() => (document.getElementById('s') as Sheet).matches(':state(centred)'));
    await rest();
    expect(await onSheet((el) => el.shadowRoot!.activeElement?.tagName ?? document.activeElement?.tagName)).toBe('DIALOG');
  });

  test('the on-screen keyboard: the card keeps the whole top gap above itself', async () => {
    await page.evaluate(() => {
      const viewport = Object.assign(new EventTarget(), { height: 768, offsetTop: 0 });
      Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
      (window as unknown as { __viewport: typeof viewport }).__viewport = viewport;
    });
    // As high as the window allows, so the keyboard squeezes it.
    await mount();
    await page.evaluate((tag) => document.getElementById('s')!.style.setProperty(`--${tag}-block-size`, '5000px'), spec.tag);
    await open();
    await page.evaluate(() => {
      const viewport = (window as unknown as { __viewport: EventTarget & { height: number } }).__viewport;
      viewport.height = 768 - 300;
      viewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(() => document.getElementById('s')!.style.getPropertyValue('--glass-env-keyboard-inset') === '300px');
    await rest();
    const lifted = await box();
    expect(lifted.top).toBeCloseTo(GAP, 0);
    expect(lifted.bottom).toBeCloseTo(768 - 300 - GAP, 0);
  });

  // Esc, focus, scroll lock

  test('Esc is a close request through the cancel guard in both widths', async () => {
    for (const options of [REGULAR, COMPACT]) {
      await openPage(options);
      await mount();
      await record(true);
      await open();
      await page.keyboard.press('Escape');
      await pause(100);
      expect(await log()).toEqual(['cancel']);
      expect(await isOpen()).toBe(true);
      await openPage(options);
      await mount();
      await record();
      await open();
      await page.keyboard.press('Escape');
      await closed();
      expect(await log()).toEqual(['cancel', 'close']);
    }
  });

  test('focus goes into the sheet, Tab never reaches the page behind, and the focus returns to the opener', async () => {
    await mount();
    await page.evaluate(() => document.getElementById('opener')!.focus());
    await open();
    expect(await onSheet((el) => el.contains(document.activeElement))).toBe(true);
    // Tab goes round the sheet (and the browser's own chrome): the page behind is never reached.
    const seen: Array<string | undefined> = [];
    for (let i = 0; i < 5; i++) {
      seen.push(await page.evaluate(() => document.activeElement?.id));
      await page.keyboard.press('Tab');
    }
    expect(seen).not.toContain('opener');
    expect(seen).toContain('inner');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.id === 'opener');
  });

  test('the page does not scroll while the sheet is open, and scrolls again after', async () => {
    await mount(markup().replace('<h1>Page</h1>', '<h1>Page</h1><div style="height:3000px"></div>'));
    await open();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
    await page.mouse.move(20, 20);
    await page.mouse.wheel(0, 400);
    await pause(100);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await onSheet((el) => el.requestClose());
    await page.waitForFunction(() => !document.getElementById('s')!.hasAttribute('open'));
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  });

  // Direction, motion, accessibility

  test('RTL: the card is centred and renders', async () => {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await mount();
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await open();
    expect(await centred()).toBe(true);
    const b = await box();
    expect(b.left).toBeCloseTo(1024 - b.right, 0);
    expect(b.width).toBeCloseTo(Math.min(spec.card.width, 1024 - 2 * GAP), 0);
  });

  test('Reduce Motion: enter fades and does not slide', async () => {
    await openPage({ ...REGULAR, reducedMotion: 'reduce' });
    await mount();
    await page.evaluate(() => {
      const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
      const frames: Array<[number, number]> = [];
      (window as unknown as { __frames: Array<[number, number]> }).__frames = frames;
      const step = () => {
        frames.push([dialog.getBoundingClientRect().top, parseFloat(getComputedStyle(dialog).opacity)]);
        if (frames.length < 90) requestAnimationFrame(step);
      };
      step();
    });
    await onSheet((el) => el.show());
    await pause(900);
    const seen = (await page.evaluate(() => (window as unknown as { __frames: Array<[number, number]> }).__frames)).filter(([top]) => top !== 0);
    const final = seen.at(-1)![0];
    expect(seen.every(([top]) => Math.abs(top - final) < 1)).toBe(true);
    expect(seen.some(([, opacity]) => opacity < 0.9)).toBe(true);
    expect(seen.at(-1)![1]).toBeGreaterThan(0.99);
  });

  test('axe finds nothing, in both widths', async () => {
    for (const options of [REGULAR, COMPACT]) {
      await openPage(options);
      await mount();
      await open();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    }
  });
}
