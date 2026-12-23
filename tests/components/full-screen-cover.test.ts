// glass-full-screen-cover (S20, C4-15): fills the window, Esc and the cancel guard, closedby, focus (initial, trap, return), scroll lock,
// motion (slide, Reduce Motion fade), RTL, light and dark colours from tokens, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium. Run with Bun 1.4.5.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassFullScreenCover } from '../../packages/core/src/index';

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
      lib: { entry: fileURLToPath(new URL('./full-screen-cover-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(engineName === 'chromium' ? { args: ['--disable-gpu-rasterization'] } : {});
});

afterAll(async () => {
  await browser?.close();
});

const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };

async function openPage(options: BrowserContextOptions = PHONE): Promise<void> {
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

function coverMarkup(attributes = ''): string {
  return `<button id="opener" type="button">Open</button><div id="filler" style="height:3000px">Page</div><glass-full-screen-cover id="c" aria-label="Camera" ${attributes}><button id="first" type="button">First</button><button id="last" type="button">Last</button></glass-full-screen-cover>`;
}

async function mount(markup = coverMarkup()): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassCover.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<GlassFullScreenCover>('glass-full-screen-cover')].map((el) => el.updateComplete));
  }, markup);
}

function onCover<T, A = undefined>(fn: (el: GlassFullScreenCover, arg: A) => T, arg?: A): Promise<Awaited<T>> {
  return page.evaluate(
    `(async () => { const el = document.getElementById('c'); return (${fn.toString()})(el, ${JSON.stringify(arg ?? null)}); })()`,
  ) as Promise<Awaited<T>>;
}

/** Waits until the dialog stands still: the same box and opacity for a few frames. */
async function rest(): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const dialog = document.getElementById('c')!.shadowRoot!.querySelector('dialog')!;
        let last = '';
        let same = 0;
        const step = (): void => {
          const r = dialog.getBoundingClientRect();
          const now = `${r.top.toFixed(2)}|${r.height.toFixed(2)}|${getComputedStyle(dialog).opacity}`;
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
  expect(await onCover((el) => el.show())).toBe(true);
  await rest();
}

const closed = (): Promise<unknown> =>
  page.waitForFunction(() => {
    const host = document.getElementById('c') as GlassFullScreenCover;
    return !host.shadowRoot!.querySelector('dialog')!.open && !host.hasAttribute('open');
  });

const isOpen = (): Promise<boolean> => onCover((el) => el.shadowRoot!.querySelector('dialog')!.open);

async function record(): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById('c')!;
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    for (const name of ['cancel', 'close']) el.addEventListener(name, () => log.push(name));
  });
}

const log = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]);

const active = (): Promise<string> =>
  page.evaluate(() => {
    const host = document.activeElement as HTMLElement | null;
    return host?.id || host?.localName || '';
  });

// Look

test('it fills the window with no radius and no shadow, and has the dialog role and its name', async () => {
  await mount();
  await open();
  const result = await onCover((el) => {
    const dialog = el.shadowRoot!.querySelector('dialog')!;
    const r = dialog.getBoundingClientRect();
    const style = getComputedStyle(dialog);
    return {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      radius: style.borderTopLeftRadius,
      shadow: style.boxShadow,
      role: dialog.getAttribute('role'),
      label: dialog.getAttribute('aria-label'),
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    };
  });
  expect(result.left).toBe(0);
  expect(result.top).toBe(0);
  expect(result.width).toBe(result.innerWidth);
  expect(result.height).toBe(result.innerHeight);
  expect(result.radius).toBe('0px');
  expect(result.shadow).toBe('none');
  expect(result.role).toBeNull();
  expect(result.label).toBe('Camera');
});

test('the background is the system background token and the text the label token, in light and in dark', async () => {
  for (const scheme of ['light', 'dark'] as const) {
    await openPage({ ...PHONE, colorScheme: scheme });
    await mount();
    await open();
    const result = await onCover((el) => {
      const probe = document.createElement('div');
      probe.style.background = 'var(--glass-color-background)';
      probe.style.color = 'var(--glass-color-label)';
      // The tokens are defined for the elements of the kit: ask from inside the cover.
      el.append(probe);
      const expected = { background: getComputedStyle(probe).backgroundColor, color: getComputedStyle(probe).color };
      probe.remove();
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      return { expected, background: getComputedStyle(dialog).backgroundColor, color: getComputedStyle(dialog).color };
    });
    expect(result.background).toBe(result.expected.background);
    expect(result.color).toBe(result.expected.color);
    // Opaque.
    expect(result.background).not.toContain('rgba');
  }
});

test('the backdrop is transparent: nothing is dimmed behind the cover', async () => {
  await mount();
  await open();
  const backdrop = await onCover((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!, '::backdrop').backgroundColor);
  expect(['rgba(0, 0, 0, 0)', 'transparent']).toContain(backdrop);
});

test('the content scrolls and holds the safe-area padding; a custom property changes a side', async () => {
  await mount(coverMarkup('style="--glass-full-screen-cover-padding-block-start: 40px"'));
  await onCover((el) => {
    const tall = document.createElement('div');
    tall.style.height = '2000px';
    el.append(tall);
  });
  await open();
  const result = await onCover((el) => {
    const content = el.shadowRoot!.querySelector('[part~="content"]') as HTMLElement;
    const before = content.scrollTop;
    content.scrollTop = 300;
    return { before, after: content.scrollTop, overflowY: getComputedStyle(content).overflowY, top: getComputedStyle(content).paddingTop };
  });
  expect(result.before).toBe(0);
  expect(result.after).toBeGreaterThan(0);
  expect(result.overflowY).toBe('auto');
  expect(result.top).toBe('40px');
});

test('RTL: the cover still fills the window and the content flows from the right', async () => {
  await mount(coverMarkup('dir="rtl"'));
  await open();
  const result = await onCover((el) => {
    const r = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    const first = el.querySelector('#first')!.getBoundingClientRect();
    return { left: r.left, width: r.width, innerWidth: window.innerWidth, firstRight: first.right };
  });
  expect(result.left).toBe(0);
  expect(result.width).toBe(result.innerWidth);
  // A button laid out in an RTL block sits at the right edge.
  expect(result.firstRight).toBeGreaterThan(result.innerWidth / 2);
});

// Close requests

test('Esc fires cancel, then close, and the cover closes', async () => {
  await mount();
  await record();
  await page.focus('#opener');
  await open();
  await page.keyboard.press('Escape');
  await closed();
  expect(await log()).toEqual(['cancel', 'close']);
});

test('preventDefault on cancel keeps the cover open (the guard)', async () => {
  await mount();
  await page.evaluate(() => document.getElementById('c')!.addEventListener('cancel', (event) => event.preventDefault()));
  await open();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await isOpen()).toBe(true);
  expect(await onCover((el) => el.open)).toBe(true);
});

test('requestClose() goes through the cancel guard too', async () => {
  await mount();
  await page.evaluate(() => document.getElementById('c')!.addEventListener('cancel', (event) => event.preventDefault()));
  await open();
  expect(await onCover((el) => el.requestClose())).toBe(false);
  expect(await isOpen()).toBe(true);
});

test('closedby="none" stops Esc, and close() still closes', async () => {
  await mount(coverMarkup('closedby="none"'));
  await record();
  await open();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await isOpen()).toBe(true);
  expect(await log()).not.toContain('close');
  await onCover((el) => el.close());
  await closed();
});

test('closedby defaults to closerequest, and a button with command="--close" closes it', async () => {
  await mount(coverMarkup().replace('</glass-full-screen-cover>', '<button id="x" type="button" commandfor="c" command="--close">Close</button></glass-full-screen-cover>'));
  expect(await onCover((el) => el.closedBy)).toBe('closerequest');
  await record();
  await open();
  await page.click('#x');
  await closed();
  expect(await log()).toEqual(['close']);
});

test('initial focus sees a control inside a shadow root: it keeps autofocus, and a lone one gets the focus', async () => {
  const focused = (): Promise<string> => page.evaluate(() => document.activeElement?.id ?? '');
  const cover = (content: string): string => `<glass-full-screen-cover id="c" aria-label="Camera">${content}</glass-full-screen-cover>`;
  await mount(cover('<button id="first" type="button">First</button><glass-text-field id="wanted" aria-label="Name" autofocus></glass-text-field>'));
  await open();
  expect(await focused()).toBe('wanted');
  await onCover((el) => el.close());
  await closed();
  await mount(cover('<p>Text</p><glass-button id="only">Only</glass-button>'));
  await open();
  expect(await focused()).toBe('only');
});

test('a click or a drag never dismisses it: there is no backdrop to press', async () => {
  await mount();
  await open();
  await page.mouse.click(5, 5);
  await page.mouse.move(200, 100);
  await page.mouse.down();
  await page.mouse.move(200, 700, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await isOpen()).toBe(true);
  expect(await onCover((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().top)).toBe(0);
});

// Focus

test('initial focus: autofocus, else the first control of the content, else the dialog', async () => {
  await mount(coverMarkup());
  await open();
  expect(await active()).toBe('first');
  await onCover((el) => el.close());
  await closed();
  await mount(`<button id="opener" type="button">Open</button><glass-full-screen-cover id="c" aria-label="Camera"><button id="a" type="button">A</button><button id="b" type="button" autofocus>B</button></glass-full-screen-cover>`);
  await open();
  expect(await active()).toBe('b');
  await onCover((el) => el.close());
  await closed();
  await mount(`<button id="opener" type="button">Open</button><glass-full-screen-cover id="c" aria-label="Camera"><p>Nothing to press</p></glass-full-screen-cover>`);
  await open();
  expect(await onCover((el) => el.shadowRoot!.activeElement?.localName ?? '')).toBe('dialog');
});

test('Tab stays inside the cover, the page is out of reach, and focus returns to the opener', async () => {
  await mount();
  await page.focus('#opener');
  await open();
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    seen.add(await active());
    await page.keyboard.press('Tab');
  }
  for (let i = 0; i < 3; i++) {
    seen.add(await active());
    await page.keyboard.press('Shift+Tab');
  }
  expect(seen.has('opener')).toBe(false);
  expect(seen.has('first') && seen.has('last')).toBe(true);
  // The page behind is out of reach: the dialog is a native modal (the rest of the document is inert).
  expect(await onCover((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
  await page.keyboard.press('Escape');
  await closed();
  await page.waitForFunction(() => document.activeElement?.id === 'opener');
});

// Scroll lock

test('the page cannot scroll while the cover is open, and can after it closed', async () => {
  await mount();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  await open();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await onCover((el) => el.close());
  await closed();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  await page.evaluate(() => window.scrollTo(0, 400));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

// Motion

test('enter slides up from below the window and exit slides down', async () => {
  await mount();
  const trace = await page.evaluate(async () => {
    const el = document.getElementById('c') as GlassFullScreenCover;
    const dialog = (): HTMLElement => el.shadowRoot!.querySelector('dialog')!;
    const tops: number[] = [];
    const sample = (): void => {
      const d = el.shadowRoot!.querySelector('dialog');
      if (d) tops.push(d.getBoundingClientRect().top);
    };
    const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    void el.show();
    for (let i = 0; i < 6; i++) {
      await frame();
      sample();
    }
    const enterTops = [...tops];
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const rested = dialog().getBoundingClientRect().top;
    tops.length = 0;
    void el.close();
    for (let i = 0; i < 6; i++) {
      await frame();
      sample();
    }
    return { enterTops, rested, exitTops: [...tops], height: innerHeight };
  });
  expect(Math.max(...trace.enterTops)).toBeGreaterThan(0);
  expect(trace.rested).toBe(0);
  expect(Math.max(...trace.exitTops)).toBeGreaterThan(0);
  expect(Math.min(...trace.exitTops)).toBeGreaterThanOrEqual(0);
});

test('Reduce Motion: enter and exit fade and do not slide', async () => {
  await openPage({ ...PHONE, reducedMotion: 'reduce' });
  await mount();
  const trace = await page.evaluate(async () => {
    const el = document.getElementById('c') as GlassFullScreenCover;
    const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const sample = (list: Array<{ top: number; opacity: number }>): void => {
      const d = el.shadowRoot!.querySelector('dialog');
      if (d) list.push({ top: d.getBoundingClientRect().top, opacity: Number(getComputedStyle(d).opacity) });
    };
    const entering: Array<{ top: number; opacity: number }> = [];
    void el.show();
    for (let i = 0; i < 8; i++) {
      await frame();
      sample(entering);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    const leaving: Array<{ top: number; opacity: number }> = [];
    void el.close();
    for (let i = 0; i < 8; i++) {
      await frame();
      sample(leaving);
    }
    return { entering, leaving };
  });
  for (const sample of [...trace.entering, ...trace.leaving]) expect(sample.top).toBe(0);
  expect(trace.entering.some((sample) => sample.opacity < 1)).toBe(true);
  expect(trace.leaving.some((sample) => sample.opacity < 1)).toBe(true);
});

test('motion="none" jumps: no transition, at rest at once', async () => {
  await mount(coverMarkup('motion="none"'));
  await onCover((el) => el.show());
  await page.waitForFunction(() => document.getElementById('c')!.shadowRoot!.querySelector('dialog')!.open);
  expect(await onCover((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().top)).toBe(0);
});

// Events

test('only native events reach the host: no custom event', async () => {
  await mount();
  const names = await page.evaluate(async () => {
    const el = document.getElementById('c') as GlassFullScreenCover;
    // Every dispatch on the host or in its shadow tree, so no event name has to be guessed.
    const seen: string[] = [];
    const dispatch = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, event: Event): boolean {
      if (this === el || (this instanceof Node && el.shadowRoot!.contains(this))) seen.push(event.type);
      return dispatch.call(this, event);
    };
    try {
      await el.show();
      await new Promise((resolve) => setTimeout(resolve, 600));
      await el.close();
      await new Promise((resolve) => setTimeout(resolve, 100));
    } finally {
      EventTarget.prototype.dispatchEvent = dispatch;
    }
    // `close` proves that the spy sees the events of the host.
    return { glass: seen.filter((type) => type.startsWith('glass-')), sawClose: seen.includes('close') };
  });
  expect(names.glass).toEqual([]);
  expect(names.sawClose).toBe(true);
});

// A sheet from inside the cover

test('a glass-sheet opened inside an open cover has a dimmed backdrop', async () => {
  await mount(coverMarkup().replace('</glass-full-screen-cover>', '<glass-sheet id="s" aria-label="Inner" grabber-label="Resize sheet"><p>Inner</p></glass-sheet></glass-full-screen-cover>'));
  await open();
  const backdrop = await page.evaluate(async () => {
    const sheet = document.getElementById('s') as HTMLElement & { show(): Promise<boolean> };
    await sheet.show();
    await new Promise((resolve) => setTimeout(resolve, 600));
    return getComputedStyle(sheet.shadowRoot!.querySelector('dialog')!, '::backdrop').backgroundColor;
  });
  expect(['rgba(0, 0, 0, 0)', 'transparent']).not.toContain(backdrop);
});

// On-screen keyboard (a fake visual viewport: no engine has a keyboard in a test)

test('the on-screen keyboard: the bottom padding grows by it, a focused control stays in view, and close releases it', async () => {
  await openPage(PHONE);
  await page.evaluate(() => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    (window as unknown as { __viewport: typeof viewport }).__viewport = viewport;
  });
  await mount(coverMarkup().replace('<button id="last"', '<div style="height:1500px"></div><input id="field" aria-label="Field"><button id="last"'));
  await open();
  const setKeyboard = (inset: number): Promise<void> =>
    page.evaluate((inset) => {
      const viewport = (window as unknown as { __viewport: EventTarget & { height: number } }).__viewport;
      viewport.height = 844 - inset;
      viewport.dispatchEvent(new Event('resize'));
    }, inset);
  const state = (): Promise<{ inset: string; padding: string }> =>
    onCover((el) => ({
      inset: el.style.getPropertyValue('--glass-env-keyboard-inset'),
      padding: getComputedStyle(el.shadowRoot!.querySelector('[part~="content"]')!).paddingBottom,
    }));
  expect(await state()).toEqual({ inset: '0px', padding: '0px' });
  await onCover((el) => (el.querySelector('#field') as HTMLElement).focus({ preventScroll: true }));
  await setKeyboard(300);
  expect(await state()).toEqual({ inset: '300px', padding: '300px' });
  expect(await onCover((el) => el.querySelector('#field')!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(844 - 300 + 0.5);
  await setKeyboard(0);
  expect(await state()).toEqual({ inset: '0px', padding: '0px' });
  await onCover((el) => el.close());
  await closed();
  await page.waitForFunction(() => document.getElementById('c')!.style.getPropertyValue('--glass-env-keyboard-inset') === '');
});

const fakeViewport = (): Promise<void> =>
  page.evaluate(() => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    (window as unknown as { __viewport: typeof viewport }).__viewport = viewport;
  });

const resizeViewport = (inset: number): Promise<void> =>
  page.evaluate((inset) => {
    const viewport = (window as unknown as { __viewport: EventTarget & { height: number } }).__viewport;
    viewport.height = 844 - inset;
    viewport.dispatchEvent(new Event('resize'));
  }, inset);

test('the on-screen keyboard: a focused glass-text-field (its input is in a shadow root) is scrolled into view', async () => {
  await fakeViewport();
  await mount(coverMarkup().replace('<button id="last"', '<div style="height:1500px"></div><glass-text-field id="field" aria-label="Name"></glass-text-field><button id="last"'));
  await open();
  await onCover((el) => (el.querySelector('#field') as HTMLElement).shadowRoot!.querySelector('input')!.focus({ preventScroll: true }));
  await resizeViewport(300);
  expect(await onCover((el) => el.querySelector('#field')!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(844 - 300 + 0.5);
});

test('removing an open cover releases the keyboard tracking', async () => {
  await fakeViewport();
  await mount();
  await open();
  const inset = await onCover(async (el) => {
    el.remove();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const viewport = (window as unknown as { __viewport: EventTarget & { height: number } }).__viewport;
    viewport.height = 544;
    viewport.dispatchEvent(new Event('resize'));
    return el.style.getPropertyValue('--glass-env-keyboard-inset');
  });
  expect(inset).toBe('');
});

// Accessibility

test('axe finds nothing', async () => {
  await mount(`<main><h1>Test</h1>${coverMarkup()}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'cover test';
  });
  await open();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
