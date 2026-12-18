// Runs the scroll handoff (S11) in real Chromium with real touch input (CDP touch events), the mouse and the wheel.
// Chromium only: touch input goes through the DevTools protocol. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page. Run with Bun 1.4.5.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type CDPSession, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassHandoffTest } from './scroll-handoff-fixture';

let browser: Browser;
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
      lib: { entry: fileURLToPath(new URL('./scroll-handoff-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage({ hasTouch: true });
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await page.close();
});

type El = GlassHandoffTest;

/** Defines the element, puts it on the page (with its attributes) and waits for the first render. */
async function mount(attributes = ''): Promise<void> {
  await page.evaluate(async (attributes) => {
    window.glassHandoff.define();
    document.body.style.margin = '0';
    document.body.innerHTML = `<glass-handoff-test id="el" ${attributes}></glass-handoff-test>`;
    await (document.getElementById('el') as El).updateComplete;
  }, attributes);
}

const state = (): Promise<{ decisions: string[]; drag: string[]; scrollTop: number }> =>
  page.evaluate(() => {
    const el = document.getElementById('el') as El;
    return { decisions: [...el.decisions], drag: [...el.drag], scrollTop: el.scroller.scrollTop };
  });

const scrollTo = (top: number): Promise<void> =>
  page.evaluate((top) => {
    (document.getElementById('el') as El).scroller.scrollTop = top;
  }, top);

/** Real touch input through the DevTools protocol: press at `y`, move in steps to `toY` (and `toX`), optionally hold, release. */
async function swipe(session: CDPSession, options: { y: number; toY: number; x?: number; toX?: number; end?: boolean }): Promise<void> {
  const x = options.x ?? 150;
  const toX = options.toX ?? x;
  const steps = 10;
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: options.y, id: 1 }] });
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (toX - x) * t, y: options.y + (options.toY - options.y) * t, id: 1 }],
    });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(50);
  if (options.end !== false) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(50);
}

const touch = (): Promise<CDPSession> => page.context().newCDPSession(page);

/** The finger moves up by 120 px (the content moves up: scrolls down) from a point in the scroller. */
const UP = { y: 180, toY: 60 };
/** The finger moves down by 120 px (the content moves down: scrolls up) from a point in the scroller. */
const DOWN = { y: 60, toY: 180 };

test('touch down with the scroller at its top: the panel drags, the tracker starts, the scroller does not move', async () => {
  await mount();
  await swipe(await touch(), DOWN);
  const after = await state();
  expect(after.decisions).toEqual(['drag']);
  expect(after.drag).toEqual(['start', 'end']);
  expect(after.scrollTop).toBe(0);
});

test('touch up with the panel at its largest (cannot expand): the content scrolls natively, the panel does nothing', async () => {
  await mount();
  await swipe(await touch(), UP);
  const after = await state();
  expect(after.decisions).toEqual(['scroll']);
  expect(after.scrollTop).toBeGreaterThan(50);
  // The browser took the touch for its pan: the tracker never started a drag.
  expect(after.drag).not.toContain('start');
});

test('touch up with the panel below its largest detent: the panel drags (expands) and the scroller stays still (Q14)', async () => {
  await mount('can-expand');
  await swipe(await touch(), UP);
  const after = await state();
  expect(after.decisions).toEqual(['drag']);
  expect(after.drag).toEqual(['start', 'end']);
  // Without the cancelled touchmove the browser would have scrolled the content by about 120 px.
  expect(after.scrollTop).toBe(0);
});

test('touch down in a scroller that is scrolled (mid-scroll): the content scrolls back natively, the panel does nothing', async () => {
  await mount('can-expand');
  await scrollTo(400);
  await swipe(await touch(), DOWN);
  const after = await state();
  expect(after.decisions).toEqual(['scroll']);
  expect(after.scrollTop).toBeLessThan(400 - 50);
  expect(after.drag).not.toContain('start');
});

test('the same press, the same gesture: once decided it stays, also when the finger turns around', async () => {
  await mount('can-expand');
  const session = await touch();
  await swipe(session, { ...DOWN, end: false });
  await swipe(session, { y: 180, toY: 40, end: true });
  const after = await state();
  // One decision for the whole gesture (the reverse move does not decide again), and the scroller never scrolled.
  expect(after.decisions).toEqual(['drag']);
  expect(after.scrollTop).toBe(0);
});

test('a press on the strip without a scroller: the panel drags in both directions', async () => {
  await mount();
  const session = await touch();
  await swipe(session, { y: 280, toY: 240 });
  await swipe(session, { y: 240, toY: 290 });
  const after = await state();
  expect(after.decisions).toEqual(['drag', 'drag']);
  expect(after.drag).toEqual(['start', 'end', 'start', 'end']);
});

test('a mostly horizontal touch is not the panel\'s', async () => {
  await mount();
  await swipe(await touch(), { y: 250, toY: 255, x: 60, toX: 240 });
  const after = await state();
  expect(after.decisions).toEqual(['scroll']);
  expect(after.drag).not.toContain('start');
});

test('a mouse drag is the panel\'s: a mouse cannot pan a scroller', async () => {
  await mount();
  await scrollTo(400);
  await page.mouse.move(150, 60);
  await page.mouse.down();
  await page.mouse.move(150, 120, { steps: 6 });
  await page.mouse.move(150, 180, { steps: 6 });
  await page.mouse.up();
  const after = await state();
  expect(after.decisions).toEqual(['drag']);
  expect(after.drag).toEqual(['start', 'end']);
  expect(after.scrollTop).toBe(400);
});

test('wheel and trackpad scrolling never reach the panel: the content scrolls, nothing is decided', async () => {
  await mount('can-expand');
  await page.mouse.move(150, 100);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(200);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(200);
  const after = await state();
  expect(after.decisions).toEqual([]);
  expect(after.drag).toEqual([]);
  expect(after.scrollTop).toBeGreaterThan(100);
});

test('a short scroller (nothing to scroll) is no scroller: a touch up on it drags the panel at its largest too', async () => {
  await mount();
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const short = document.createElement('div');
    short.className = 'short';
    short.innerHTML = '<div style="block-size:20px"></div>';
    el.renderRoot.querySelector('.plain')!.append(short);
  });
  await swipe(await touch(), { y: 270, toY: 230 });
  const after = await state();
  expect(after.decisions).toEqual(['drag']);
});

test('the gestures setting off (enabled() is false): every gesture is the content\'s, also a mouse drag', async () => {
  await mount('off');
  await swipe(await touch(), DOWN);
  expect((await state()).decisions).toEqual(['scroll']);
  await page.mouse.move(150, 250);
  await page.mouse.down();
  await page.mouse.move(150, 290, { steps: 5 });
  await page.mouse.up();
  const after = await state();
  expect(after.decisions).toEqual(['scroll', 'scroll']);
  expect(after.drag).not.toContain('start');
});

test('an ancestor that prevents pointerdown, pointermove and touchmove (capture) does not change the decision', async () => {
  await mount('can-expand');
  await page.evaluate(() => {
    for (const type of ['pointerdown', 'pointermove', 'touchstart', 'touchmove']) {
      document.addEventListener(type, (event) => event.cancelable && event.preventDefault(), { capture: true, passive: false });
    }
  });
  await swipe(await touch(), UP);
  const up = await state();
  expect(up.decisions).toEqual(['drag']);
  expect(up.drag).toEqual(['start', 'end']);
  // With the sheet at its largest the answer is `scroll`, and an ancestor that prevented the touchmove only stops the pan.
  await page.evaluate(() => (document.getElementById('el') as El).removeAttribute('can-expand'));
  await swipe(await touch(), { y: 180, toY: 60 });
  expect((await state()).decisions).toEqual(['drag', 'scroll']);
});

test('a second finger before the decision makes the gesture the content\'s (pinch), and the panel does not drag', async () => {
  await mount('can-expand');
  const session = await touch();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 180, id: 1 }] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 100, y: 180, id: 1 },
      { x: 200, y: 180, id: 2 },
    ],
  });
  for (let step = 1; step <= 6; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 100, y: 180 - step * 20, id: 1 },
        { x: 200, y: 180 - step * 20, id: 2 },
      ],
    });
    await page.waitForTimeout(16);
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const after = await state();
  expect(after.decisions).toEqual(['scroll']);
  expect(after.drag).not.toContain('start');
});

test('disconnecting the host removes the listeners: a gesture after it decides nothing and throws nothing', async () => {
  await mount('can-expand');
  const hostGone = await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    el.remove();
    document.body.append(document.createElement('div'));
    return el.handoff.decision;
  });
  expect(hostGone).toBe('pending');
  await page.mouse.move(150, 100);
  await page.mouse.down();
  await page.mouse.move(150, 200, { steps: 5 });
  await page.mouse.up();
});
