// Runs the drag tracker and the drag test element in real Chromium, with real mouse input.
// Needs the Playwright browser (see test:browser). Every test gets a fresh page.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { rubberBand } from '../../packages/core/src/gestures/rubber-band';
import type { GlassDragTest } from './fixture';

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
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  page = await browser.newPage();
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  // Count the calls that a side-effect-free import must not make, from before the bundle loads.
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__rafCalls = 0;
    window.__registerCalls = 0;
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      window.__rafCalls++;
      return raf(callback);
    };
    const register = CSS.registerProperty.bind(CSS);
    CSS.registerProperty = (definition: PropertyDefinition) => {
      window.__registerCalls++;
      register(definition);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

type El = GlassDragTest;

/** Defines the fixture elements, puts markup on the page and waits for the first render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassGestures.define();
    document.body.innerHTML = html;
    await (document.getElementById('el') as El).updateComplete;
  }, markup);
}

const DRAG = '<glass-drag-test id="el"></glass-drag-test>';
const SWIPE = '<glass-drag-test id="el" gesture="swipe"></glass-drag-test>';

/** Centre of the knob at rest. */
async function center(): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const rect = (document.getElementById('el') as El).knob.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
}

interface Snapshot {
  x: number | undefined;
  running: boolean;
  dragRunning: boolean;
  events: string[];
  page: number;
  lastRelease: { to: number; velocity: number } | null;
  lastSwipe: string | null;
  touchAction: string;
}

async function snapshot(): Promise<Snapshot> {
  return page.evaluate(() => {
    const el = document.getElementById('el') as El;
    return {
      x: el.motion.current('x', el.knob),
      running: el.motion.isRunning(),
      dragRunning: el.motion.isRunning('drag'),
      events: [...el.events],
      page: el.page,
      lastRelease: el.lastRelease,
      lastSwipe: el.lastSwipe,
      touchAction: el.knob.style.touchAction,
    };
  });
}

/** Waits until nothing runs any more, and returns the knob position. */
async function settle(): Promise<number | undefined> {
  return page.evaluate(
    () =>
      new Promise<number | undefined>((resolve) => {
        const el = document.getElementById('el') as El;
        const tick = () => (el.motion.isRunning() ? requestAnimationFrame(tick) : resolve(el.motion.current('x', el.knob)));
        tick();
      }),
  );
}

/** Presses on the knob and moves right by `dx` (in a few steps) without releasing. */
async function pressAndMove(dx: number, steps = 4): Promise<{ x: number; y: number }> {
  const c = await center();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y, { steps });
  return c;
}

test('importing the gesture code registers, listens and animates nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    raf: window.__rafCalls,
    register: window.__registerCalls,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, raf: 0, register: 0 });
  await mount(DRAG);
  const mounted = await page.evaluate(() => ({ raf: window.__rafCalls, register: window.__registerCalls }));
  expect(mounted).toEqual({ raf: 0, register: 0 });
});

test('the knob follows the finger 1:1 after the slop, with no spring running', async () => {
  await mount(DRAG);
  const c = await center();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 5, c.y);
  const below = await snapshot();
  expect(below.events).toEqual([]);
  expect(below.x ?? 0).toBe(0);
  for (const dx of [30, 80, 150, 120, 60, 12]) {
    await page.mouse.move(c.x + dx, c.y, { steps: 3 });
    const now = await snapshot();
    expect(now.x).toBeCloseTo(dx, 6);
    expect(now.running).toBe(false);
  }
  expect((await snapshot()).events).toEqual(['start']);
  await page.mouse.up();
});

test('past the end the knob stretches with a rubber band', async () => {
  await mount(DRAG);
  await pressAndMove(300);
  const { x } = await snapshot();
  expect(x).toBeCloseTo(200 + rubberBand(100, 240), 6);
  expect(x!).toBeGreaterThan(200);
  expect(x!).toBeLessThan(300);
  await page.mouse.up();
});

test('thresholds: a vertical start gives up, slow and short returns, slow and long commits, a flick commits', async () => {
  await mount(DRAG);
  const c = await center();

  // Vertical first on an x drag: no drag at all.
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y + 30, { steps: 3 });
  await page.mouse.move(c.x + 60, c.y + 30, { steps: 3 });
  const vertical = await snapshot();
  expect(vertical.events).toEqual([]);
  expect(vertical.x ?? 0).toBe(0);
  await page.mouse.up();

  // Slow and short (60 px): back to 0.
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 60, c.y, { steps: 6 });
  await page.waitForTimeout(160);
  await page.mouse.up();
  expect((await snapshot()).lastRelease?.to).toBe(0);
  expect(await settle()).toBe(0);

  // Slow and long (150 px): commits to the far end.
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 150, c.y, { steps: 6 });
  await page.waitForTimeout(160);
  await page.mouse.up();
  expect((await snapshot()).lastRelease?.to).toBe(200);
  expect(await settle()).toBe(200);

  // A fast short flick back (40 px to the left) commits to 0.
  await page.mouse.move(c.x + 200, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 160, c.y, { steps: 2 });
  await page.mouse.up();
  const flick = await snapshot();
  expect(flick.lastRelease?.to).toBe(0);
  expect(flick.lastRelease!.velocity).toBeLessThan(0);
  expect(await settle()).toBe(0);
});

test('the release spring starts with the velocity of the finger and settles on the snap point', async () => {
  await mount(DRAG);
  const c = await pressAndMove(40, 2);
  // On the document like the tracker's listener, registered after it, so it sees the spring at the moment of release.
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    document.addEventListener('pointerup', () => {
      (window as unknown as Record<string, number>).__v = el.motion.velocity('x', el.knob);
    });
  });
  await page.mouse.up();
  const seen = await page.evaluate(() => (window as unknown as Record<string, number>).__v);
  const after = await snapshot();
  expect(after.lastRelease!.velocity).toBeGreaterThan(300);
  expect(seen).toBe(after.lastRelease!.velocity);
  expect(after.dragRunning).toBe(true);
  expect(await settle()).toBe(200);
  expect(c.x).toBeGreaterThan(0);
});

test('Reduce Motion: the drag still follows 1:1 and the release never crosses its target', async () => {
  await mount('<glass-drag-test id="el" motion="reduced"></glass-drag-test>');
  const c = await pressAndMove(60, 3);
  expect((await snapshot()).x).toBeCloseTo(60, 6);
  await page.mouse.move(c.x + 90, c.y, { steps: 2 }); // fast, so the release has a high velocity
  await page.mouse.up();
  const peak = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const el = document.getElementById('el') as El;
        let max = 0;
        const tick = () => {
          max = Math.max(max, el.motion.current('x', el.knob) ?? 0);
          if (el.motion.isRunning()) requestAnimationFrame(tick);
          else resolve(max);
        };
        tick();
      }),
  );
  expect(peak).toBeLessThanOrEqual(200 + 1e-9);
  expect(await settle()).toBe(200);
});

test('swipe: a fast swipe right goes to page 1, a slow short move changes nothing', async () => {
  await mount(SWIPE);
  const c = await center();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 60, c.y, { steps: 2 });
  await page.mouse.up();
  const swiped = await snapshot();
  expect(swiped.lastSwipe).toBe('right');
  expect(swiped.page).toBe(1);
  expect(swiped.lastRelease?.to).toBe(100);
  expect(await settle()).toBe(100);

  await page.mouse.move(c.x + 100, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 120, c.y, { steps: 4 });
  await page.waitForTimeout(160);
  await page.mouse.up();
  const slow = await snapshot();
  expect(slow.lastSwipe).toBeNull();
  expect(slow.page).toBe(1);
  expect(await settle()).toBe(100);
});

test('keyboard alternative: arrows move the knob in drag mode and change the page in swipe mode', async () => {
  await mount(DRAG);
  await page.evaluate(() => (document.getElementById('el') as El).knob.focus());
  await page.keyboard.press('ArrowRight');
  expect(await settle()).toBe(10);
  await page.keyboard.press('Shift+ArrowRight');
  expect(await settle()).toBe(60);
  await page.keyboard.press('ArrowLeft');
  expect(await settle()).toBe(50);
  await page.keyboard.press('Control+ArrowRight');
  expect((await snapshot()).running).toBe(false);
  expect(await settle()).toBe(50);

  await page.evaluate(() => {
    document.body.innerHTML = '<glass-drag-test id="el" gesture="swipe"></glass-drag-test>';
  });
  await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    await el.updateComplete;
    el.knob.focus();
  });
  await page.keyboard.press('ArrowRight');
  let state = await snapshot();
  expect([state.page, state.lastSwipe]).toEqual([1, 'right']);
  expect(await settle()).toBe(100);
  await page.keyboard.press('ArrowLeft');
  state = await snapshot();
  expect([state.page, state.lastSwipe]).toEqual([0, 'left']);
  expect(await settle()).toBe(0);
});

test('gestures off: the pointer does nothing, touch-action is left alone, the keyboard still works', async () => {
  for (const markup of [
    '<glass-config gestures="false"><glass-drag-test id="el"></glass-drag-test></glass-config>',
    '<glass-drag-test id="el" gestures="false"></glass-drag-test>',
  ]) {
    await page.evaluate(() => {
      document.body.innerHTML = '';
    });
    await mount(markup);
    expect((await snapshot()).touchAction).toBe('');
    await pressAndMove(80);
    await page.mouse.up();
    const off = await snapshot();
    expect(off.events).toEqual([]);
    expect(off.x ?? 0).toBe(0);
    expect(off.touchAction).toBe('');

    await page.evaluate(() => (document.getElementById('el') as El).knob.focus());
    await page.keyboard.press('ArrowRight');
    expect(await settle()).toBe(10);
  }

  // Turning it back on: the attribute is removed, touch-action is pan-y again and a drag works.
  await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    el.removeAttribute('gestures');
    await el.updateComplete;
  });
  expect((await snapshot()).touchAction).toBe('pan-y');
  await pressAndMove(80);
  expect((await snapshot()).events).toEqual(['start']);
  await page.mouse.up();
  await settle();

  // The same through an area: false, then removed.
  await page.evaluate(async () => {
    document.body.innerHTML = '<glass-config id="area" gestures="false"><glass-drag-test id="el"></glass-drag-test></glass-config>';
    await (document.getElementById('el') as El).updateComplete;
  });
  expect((await snapshot()).touchAction).toBe('');
  await page.evaluate(() => document.getElementById('area')!.removeAttribute('gestures'));
  expect((await snapshot()).touchAction).toBe('pan-y');
});

test('pointercancel during a drag is recorded and the knob returns to where it was', async () => {
  await mount(DRAG);
  const c = await center();
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    el.knob.addEventListener('pointerdown', (event) => {
      (window as unknown as Record<string, number>).__pointerId = event.pointerId;
    });
  });
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 70, c.y, { steps: 3 });
  expect((await snapshot()).x).toBeCloseTo(70, 6);
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const pointerId = (window as unknown as Record<string, number>).__pointerId ?? 1;
    el.knob.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true, composed: true }));
  });
  const cancelled = await snapshot();
  expect(cancelled.events).toEqual(['start', 'cancel']);
  expect(await settle()).toBe(0);
  await page.mouse.up();
  expect((await snapshot()).events).toEqual(['start', 'cancel']);
});

test('a drag swallows the click that follows it, a tap still clicks', async () => {
  await mount(DRAG);
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const counter = window as unknown as { __clicks: number };
    counter.__clicks = 0;
    el.knob.addEventListener('click', () => {
      counter.__clicks++;
    });
  });
  const clicks = () => page.evaluate(() => (window as unknown as Record<string, number>).__clicks);
  const c = await pressAndMove(60);
  await page.mouse.up();
  expect(await clicks()).toBe(0);
  await settle();

  // The guard is gone after the next task: a click that is not part of the drag goes through.
  await page.waitForTimeout(30);
  await page.evaluate(() => (document.getElementById('el') as El).knob.click());
  expect(await clicks()).toBe(1);

  // A tap that never passed the slop.
  const knob = await page.evaluate(() => {
    const rect = (document.getElementById('el') as El).knob.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  expect(knob.x).toBeGreaterThan(c.x - 1);
  await page.mouse.move(knob.x, knob.y);
  await page.mouse.down();
  await page.mouse.move(knob.x + 3, knob.y);
  await page.mouse.up();
  expect(await clicks()).toBe(2);
  expect((await snapshot()).events).toEqual(['start', 'end']); // the tap added no event
});

test('disconnecting during a drag removes the listeners and restores touch-action', async () => {
  await mount(DRAG);
  const c = await pressAndMove(60);
  expect((await snapshot()).touchAction).toBe('pan-y');
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    (window as unknown as Record<string, unknown>).__el = el;
    (window as unknown as Record<string, unknown>).__knob = el.knob;
    el.remove();
  });
  await page.mouse.move(c.x + 150, c.y, { steps: 4 });
  await page.mouse.up();
  const after = await page.evaluate(() => {
    const kept = window as unknown as { __el: El; __knob: HTMLElement };
    const el = kept.__el;
    const knob = kept.__knob;
    return { events: [...el.events], x: el.motion.current('x', knob), touchAction: knob.style.touchAction, dragging: el.drag.dragging };
  });
  expect(after.events).toEqual(['start']);
  expect(after.x).toBeCloseTo(60, 6);
  expect(after.touchAction).toBe('');
  expect(after.dragging).toBe(false);
  expect(pageErrors).toEqual([]);
});
