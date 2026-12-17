// glass-scroll-view with real touch input (S04): taps, native touch scrolling, the iOS rubber band, right-to-left,
// preventDefault, the gestures setting, and a hidden scrollbar. Taps run in every engine; the drags use the DevTools
// protocol and run in Chromium only (Playwright has no touch drag).
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./scroll-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // Touch emulation: a coarse pointer. Firefox has no `isMobile`.
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type View = HTMLElement & { updateComplete: Promise<unknown> };

const rows = (count = 40): string =>
  Array.from({ length: count }, (_, index) => `<div style="block-size:30px">Row ${index}</div>`).join('');
const WIDE = '<div style="inline-size:900px;block-size:900px;background:linear-gradient(90deg,#fa0,#08f)">Wide</div>';

/** A 300x200 view at the top left of the page, with an offset so a finger has room around it. */
const view = (content: string, attributes = ''): string =>
  `<glass-scroll-view id="v" aria-label="List" platform="ios" style="display:block;margin:40px;block-size:200px;inline-size:300px" ${attributes}>${content}</glass-scroll-view>`;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassScrollView.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-scroll-view')].map((e) => (e as View).updateComplete));
  }, markup);
}

const scrollTop = (): Promise<number> => page.evaluate(() => document.querySelector('glass-scroll-view')!.scrollTop);

async function center(): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const rect = document.querySelector('glass-scroll-view')!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
}

/** Skips a test where the engine reports no coarse pointer (no touch emulation). */
const coarse = (): Promise<boolean> => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

// ---------------------------------------------------------------------------------------------------------------------
// Taps, all engines

test('T-1 a real tap on a button inside an iOS-mode view gives one click, for a native and a glass button', async () => {
  await mount(
    view(`<button id="native" style="block-size:40px;inline-size:120px">Native</button><glass-button id="glass" type="button">Glass</glass-button>${rows()}`, 'scrolling="ios"'),
  );
  if (!(await coarse())) return console.warn(`${engineName}: no coarse pointer, skipped`);
  await page.evaluate(() => {
    (window as unknown as { clicks: Record<string, number> }).clicks = { native: 0, glass: 0 };
    for (const id of ['native', 'glass']) {
      document.getElementById(id)!.addEventListener('click', () => (window as unknown as { clicks: Record<string, number> }).clicks[id]!++);
    }
  });
  // Firefox sends a tap on the middle of a `glass-button` no click, with or without the scroll view (touch.test.ts taps its
  // enlarged hit area instead): the glass button is tapped in the other engines.
  const targets = engineName === 'firefox' ? ['native'] : ['native', 'glass'];
  for (const id of targets) {
    const box = (await page.locator(`#${id}`).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction((name) => (window as unknown as { clicks: Record<string, number> }).clicks[name]! >= 1, id);
  }
  // Nothing else follows: one click each, and the view did not move or bounce.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(await page.evaluate(() => (window as unknown as { clicks: unknown }).clicks)).toEqual({ native: 1, glass: engineName === 'firefox' ? 0 : 1 });
  expect(await scrollTop()).toBe(0);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content')!).translate)).toBe('none');
});

// ---------------------------------------------------------------------------------------------------------------------
// Drags, Chromium only

const dragTest = engineName === 'chromium' ? test : test.skip;

interface TouchPoint {
  x: number;
  y: number;
  id: number;
}

/** Real touch input through the DevTools protocol. */
async function touchSession() {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: TouchPoint[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints });
  return { send };
}

type Send = Awaited<ReturnType<typeof touchSession>>['send'];

/** A finger that goes down in the middle of the view and moves by (dx, dy) in steps. It is not lifted. */
async function drag(send: Send, dx: number, dy: number, steps = 10): Promise<void> {
  const c = await center();
  await send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (let step = 1; step <= steps; step++) {
    await send('touchMove', [{ x: c.x + (dx * step) / steps, y: c.y + (dy * step) / steps, id: 1 }]);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(50); // touch moves are delivered once per frame
}

/** The displacement of the content for the bounce, in px. */
const offset = (): Promise<[number, number]> =>
  page.evaluate(() => {
    const content = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content') as HTMLElement;
    const parts = getComputedStyle(content).translate.split(' ');
    return [parts[0] === 'none' ? 0 : parseFloat(parts[0]!), parts[1] ? parseFloat(parts[1]) : 0] as [number, number];
  });

const atRest = () =>
  page.waitForFunction(() => {
    const content = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content') as HTMLElement;
    const translate = getComputedStyle(content).translate;
    return translate === 'none' || /^0(px)?( 0(px)?)?$/.test(translate);
  });

dragTest('T-2 a touch drag in the middle scrolls natively and does not move the content', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  await page.evaluate(() => (document.querySelector('glass-scroll-view')!.scrollTop = 300));
  const { send } = await touchSession();
  await drag(send, 0, -100);
  await send('touchEnd', []);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollTop > 300);
  expect(await offset()).toEqual([0, 0]);
});

dragTest('T-3 a touch drag down at the top rubber-bands the content and it springs back; browser mode does not move it', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  let { send } = await touchSession();
  await drag(send, 0, 100);
  const held = (await offset())[1];
  expect(held).toBeGreaterThan(0);
  expect(held).toBeLessThan(100);
  expect(await scrollTop()).toBe(0);
  await send('touchEnd', []);
  await atRest();
  expect(await scrollTop()).toBe(0);

  await mount(view(rows()));
  ({ send } = await touchSession());
  await drag(send, 0, 100);
  expect(await offset()).toEqual([0, 0]);
  await send('touchEnd', []);
});

dragTest('T-4 in right-to-left text a drag at the start edge moves the content toward the inline end', async () => {
  await mount(view(WIDE, 'scrolling="ios" dir="rtl"'));
  const { send } = await touchSession();
  // The start edge is the right: the finger pulls to the left, and the content follows to the left.
  await drag(send, -100, 0);
  const [x] = await offset();
  expect(x).toBeLessThan(0);
  expect(x).toBeGreaterThan(-100);
  await send('touchEnd', []);
  await atRest();
  // And in left-to-right text the mirror image: the finger pulls to the right.
  await mount(view(WIDE, 'scrolling="ios"'));
  const next = await touchSession();
  await drag(next.send, 100, 0);
  expect((await offset())[0]).toBeGreaterThan(0);
  await next.send('touchEnd', []);
});

for (const where of ['child', 'bubble ancestor']) {
  dragTest(`T-5 preventDefault on touchmove in a ${where} stops the bounce`, async () => {
    await mount(view(`<div id="c">${rows()}</div>`, 'scrolling="ios"'));
    await page.evaluate((who) => {
      const stop = (event: Event) => event.cancelable && event.preventDefault();
      if (who === 'child') document.getElementById('c')!.addEventListener('touchmove', stop, { passive: false });
      else document.body.addEventListener('touchmove', stop, { passive: false });
    }, where);
    const { send } = await touchSession();
    await drag(send, 0, 100);
    expect(await offset()).toEqual([0, 0]);
    await send('touchEnd', []);
  });
}

dragTest('T-5c preventDefault on touchmove in a capture-phase ancestor stops the bounce', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  await page.evaluate(() => document.body.addEventListener('touchmove', (event) => event.cancelable && event.preventDefault(), { passive: false, capture: true }));
  const { send } = await touchSession();
  await drag(send, 0, 100);
  expect(await offset()).toEqual([0, 0]);
  await send('touchEnd', []);
});

dragTest('T-6 gestures off: no touch bounce, the wheel bounce stays', async () => {
  await mount(view(rows(), 'scrolling="ios" gestures="off"'));
  const { send } = await touchSession();
  await drag(send, 0, 100);
  expect(await offset()).toEqual([0, 0]);
  await send('touchEnd', []);
  // The wheel is no gesture: it still bounces.
  const c = await center();
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => {
    const content = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content') as HTMLElement;
    return getComputedStyle(content).translate !== 'none';
  });
});

dragTest('T-7 a hidden scrollbar still scrolls by touch', async () => {
  await mount(view(rows(), 'scrollbar="hidden"'));
  const { send } = await touchSession();
  await drag(send, 0, -100);
  await send('touchEnd', []);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollTop > 0);
});
