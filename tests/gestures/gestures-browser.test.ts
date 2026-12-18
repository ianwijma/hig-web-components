// Runs the drag tracker and the drag test element in real Chromium, with real mouse input.
// Needs the Playwright browser (see test:browser). Every test gets a fresh page.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { rubberBand } from '../../packages/core/src/gestures/rubber-band';
import type { GlassAxisTest, GlassDragTest } from './fixture';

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
  page = await browser.newPage({ hasTouch: true }); // touch input through CDP needs it, the mouse is not affected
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
      x: el.motionController.current('x', el.knob),
      running: el.motionController.isRunning(),
      dragRunning: el.motionController.isRunning('drag'),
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
        const tick = () => (el.motionController.isRunning() ? requestAnimationFrame(tick) : resolve(el.motionController.current('x', el.knob)));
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
      (window as unknown as Record<string, number>).__v = el.motionController.velocity('x', el.knob);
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
          max = Math.max(max, el.motionController.current('x', el.knob) ?? 0);
          if (el.motionController.isRunning()) requestAnimationFrame(tick);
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
    return { events: [...el.events], x: el.motionController.current('x', knob), touchAction: knob.style.touchAction, dragging: el.drag.dragging };
  });
  expect(after.events).toEqual(['start']);
  expect(after.x).toBeCloseTo(60, 6);
  expect(after.touchAction).toBe('');
  expect(after.dragging).toBe(false);
  expect(pageErrors).toEqual([]);
});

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

/** Left edge of the knob and of the track, to see where the knob really is. */
async function rects(): Promise<{ knob: { left: number; right: number }; track: { left: number; right: number } }> {
  return page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const knob = el.knob.getBoundingClientRect();
    const track = el.renderRoot.querySelector('.track')!.getBoundingClientRect();
    return { knob: { left: knob.left, right: knob.right }, track: { left: track.left, right: track.right } };
  });
}

const position = () => page.evaluate(() => (document.getElementById('el') as El).position);

test('touch drag: the child that took the touch does not cancel the drag, the knob follows 1:1 and settles with the velocity', async () => {
  await mount(DRAG);
  expect((await snapshot()).touchAction).toBe('pan-y');
  const c = await center();
  const { send } = await touchSession();
  await send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (const dx of [4, 12, 25, 40, 60]) {
    await send('touchMove', [{ x: c.x + dx, y: c.y, id: 1 }]);
    await page.waitForTimeout(8);
  }
  await page.waitForTimeout(50); // touch moves are delivered once per frame
  const during = await snapshot();
  expect(during.events).toEqual(['start']);
  expect(during.x).toBeCloseTo(60, 6);
  expect(during.running).toBe(false);
  for (const dx of [75, 90, 105, 120]) {
    await send('touchMove', [{ x: c.x + dx, y: c.y, id: 1 }]);
    await page.waitForTimeout(8);
  }
  await send('touchEnd', []);
  const after = await snapshot();
  expect(after.events).toEqual(['start', 'end']);
  expect(after.lastRelease!.velocity).toBeGreaterThan(300);
  expect(await settle()).toBe(200);
});

test('RTL: a drag to the left moves the knob to the left 1:1 and commits to the inline-end', async () => {
  for (const markup of [
    '<div dir="rtl"><glass-drag-test id="el"></glass-drag-test></div>',
    '<glass-config dir="rtl"><glass-drag-test id="el"></glass-drag-test></glass-config>',
  ]) {
    await page.evaluate(() => {
      document.body.innerHTML = '';
    });
    await mount(markup);
    const start = await rects();
    expect(start.knob.right).toBeCloseTo(start.track.right, 6); // at the inline-start edge, on the right
    const c = await center();
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 20, c.y, { steps: 2 });
    for (const dx of [50, 90, 130]) {
      await page.mouse.move(c.x - dx, c.y, { steps: 3 });
      const now = await rects();
      expect(now.knob.left).toBeCloseTo(start.knob.left - dx, 6);
      expect(now.knob.left).toBeGreaterThanOrEqual(now.track.left);
      expect(now.knob.right).toBeLessThanOrEqual(now.track.right + 1e-6);
      expect(await position()).toBeCloseTo(dx, 6);
    }
    await page.waitForTimeout(160);
    await page.mouse.up();
    expect((await snapshot()).lastRelease?.to).toBe(-200);
    expect(await settle()).toBe(-200);
    expect(await position()).toBe(200);
    expect((await rects()).knob.left).toBeCloseTo((await rects()).track.left, 6);
    expect(await page.evaluate(() => (document.getElementById('el') as El).knob.getAttribute('aria-valuenow'))).toBe('200');
  }
});

test('RTL: a fast swipe to the left goes to page 1 and the arrows follow the inline direction', async () => {
  await mount('<div dir="rtl"><glass-drag-test id="el" gesture="swipe"></glass-drag-test></div>');
  const c = await center();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x - 60, c.y, { steps: 2 });
  await page.mouse.up();
  const swiped = await snapshot();
  expect(swiped.lastSwipe).toBe('left');
  expect(swiped.page).toBe(1);
  expect(swiped.lastRelease?.to).toBe(-100);
  expect(await settle()).toBe(-100);

  // Keys: ArrowRight goes back (toward the inline-start), ArrowLeft forward.
  await page.evaluate(() => (document.getElementById('el') as El).knob.focus());
  await page.keyboard.press('ArrowRight');
  expect((await snapshot()).page).toBe(0);
  expect(await settle()).toBe(0);
  await page.keyboard.press('ArrowLeft');
  expect([(await snapshot()).page, (await snapshot()).lastSwipe]).toEqual([1, 'left']);
  expect(await settle()).toBe(-100);

  await page.evaluate(() => {
    document.body.innerHTML = '<div dir="rtl"><glass-drag-test id="el"></glass-drag-test></div>';
  });
  await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    await el.updateComplete;
    el.knob.focus();
  });
  const before = await rects();
  await page.keyboard.press('ArrowLeft');
  expect(await settle()).toBe(-10);
  expect(await position()).toBe(10);
  expect((await rects()).knob.left).toBeCloseTo(before.knob.left - 10, 6);
  await page.keyboard.press('ArrowRight');
  expect(await settle()).toBe(0);
});

interface AxisSnapshot {
  kinds: string[];
  dx: number;
  dy: number;
  axis: string;
}

async function axisSnapshot(): Promise<AxisSnapshot> {
  return page.evaluate(() => {
    const el = document.getElementById('el') as unknown as GlassAxisTest;
    const last = el.states.at(-1)!.state;
    return { kinds: el.states.map((entry) => entry.kind), dx: last.dx, dy: last.dy, axis: last.axis };
  });
}

async function padCenter(): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const rect = (document.getElementById('el') as unknown as GlassAxisTest).renderRoot.querySelector('.pad')!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
}

test('lockAxis: the dominant axis at the start wins, the other stays at 0; without it both change', async () => {
  const c0 = async (markup: string) => {
    await page.evaluate(() => {
      document.body.innerHTML = '';
    });
    await mount(markup);
    return padCenter();
  };

  // Mostly horizontal first.
  let c = await c0('<glass-axis-test id="el" lock></glass-axis-test>');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 20, c.y + 5);
  await page.mouse.move(c.x + 20, c.y + 60);
  let state = await axisSnapshot();
  expect([state.axis, state.dx, state.dy]).toEqual(['x', 20, 0]);
  await page.mouse.up();

  // Mostly vertical first.
  c = await c0('<glass-axis-test id="el" lock></glass-axis-test>');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 5, c.y + 20);
  await page.mouse.move(c.x + 60, c.y + 20);
  state = await axisSnapshot();
  expect([state.axis, state.dx, state.dy]).toEqual(['y', 0, 20]);
  await page.mouse.up();

  // No lock: both follow.
  c = await c0('<glass-axis-test id="el"></glass-axis-test>');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 20, c.y + 5);
  await page.mouse.move(c.x + 20, c.y + 60);
  state = await axisSnapshot();
  expect([state.axis, state.dx, state.dy]).toEqual(['both', 20, 60]);
  await page.mouse.up();
});

test('a second pointer during a drag does not restart, move or end it', async () => {
  await mount(DRAG);
  const c = await pressAndMove(60);
  await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const init = { pointerId: 77, isPrimary: false, pointerType: 'touch', bubbles: true, composed: true, button: 0 };
    el.knob.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 10 }));
    document.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 400, clientY: 10 }));
    document.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 400, clientY: 10 }));
    document.dispatchEvent(new PointerEvent('pointercancel', { ...init }));
  });
  const during = await snapshot();
  expect(during.events).toEqual(['start']);
  expect(during.x).toBeCloseTo(60, 6);
  expect(await page.evaluate(() => (document.getElementById('el') as El).drag.dragging)).toBe(true);
  await page.mouse.move(c.x + 100, c.y);
  expect((await snapshot()).x).toBeCloseTo(100, 6);
  await page.mouse.up();
  expect((await snapshot()).events).toEqual(['start', 'end']);
});

test('a second touch point during a touch drag does not restart, move or end it', async () => {
  await mount(DRAG);
  const c = await center();
  const { send } = await touchSession();
  await send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (const dx of [5, 20, 40]) {
    await send('touchMove', [{ x: c.x + dx, y: c.y, id: 1 }]);
    await page.waitForTimeout(8);
  }
  const first = { x: c.x + 40, y: c.y, id: 1 };
  await send('touchStart', [first, { x: c.x + 100, y: c.y + 100, id: 2 }]);
  await send('touchMove', [first, { x: c.x + 220, y: c.y + 100, id: 2 }]);
  await send('touchMove', [first, { x: c.x + 230, y: c.y + 100, id: 2 }]);
  await page.waitForTimeout(50);
  const during = await snapshot();
  expect(during.events).toEqual(['start']);
  expect(during.x).toBeCloseTo(40, 6);
  await send('touchMove', [{ x: c.x + 70, y: c.y, id: 1 }, { x: c.x + 230, y: c.y + 100, id: 2 }]);
  await page.waitForTimeout(50);
  expect((await snapshot()).x).toBeCloseTo(70, 6);
  await send('touchEnd', []);
  expect((await snapshot()).events).toEqual(['start', 'end']);
});

test('gestures off globally: the mouse does nothing, touch-action is left alone, the keyboard works; on again it is live', async () => {
  await page.evaluate(() => window.glassGestures.configure({ gestures: false }));
  await mount(DRAG);
  expect((await snapshot()).touchAction).toBe('');
  await pressAndMove(80);
  await page.mouse.up();
  const off = await snapshot();
  expect(off.events).toEqual([]);
  expect(off.x ?? 0).toBe(0);
  await page.evaluate(() => (document.getElementById('el') as El).knob.focus());
  await page.keyboard.press('ArrowRight');
  expect(await settle()).toBe(10);

  await page.evaluate(() => window.glassGestures.configure({ gestures: true }));
  expect((await snapshot()).touchAction).toBe('pan-y');
  await page.evaluate(() => window.glassGestures.configure({ gestures: false }));
  expect((await snapshot()).touchAction).toBe('');
  await page.evaluate(() => window.glassGestures.resetConfig());
  expect((await snapshot()).touchAction).toBe('pan-y');
  await pressAndMove(80);
  expect((await snapshot()).events).toEqual(['start']);
  await page.mouse.up();
  await settle();
});

const HOST = '<glass-host-test id="el"></glass-host-test>';
const RICH = '<glass-rich-test id="el"></glass-rich-test>';

type Rich = { events: string[]; second: boolean; updateComplete: Promise<boolean>; renderRoot: ShadowRoot };

/** Centre of an element inside the rich fixture. */
function richPoint(selector: string): Promise<{ x: number; y: number; left: number }> {
  return page.evaluate((sel) => {
    const rect = (document.getElementById('el') as unknown as Rich).renderRoot.querySelector(sel)!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, left: rect.x + 2 };
  }, selector);
}

const richEvents = () => page.evaluate(() => [...(document.getElementById('el') as unknown as Rich).events]);

test('touch drag with the host as the target: the child that took the touch does not cancel it', async () => {
  await mount(HOST);
  const c = await page.evaluate(() => {
    const rect = document.getElementById('el')!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  const { send } = await touchSession();
  await send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (const dx of [4, 12, 25, 40, 60]) {
    await send('touchMove', [{ x: c.x + dx, y: c.y, id: 1 }]);
    await page.waitForTimeout(8);
  }
  await page.waitForTimeout(50);
  const during = await page.evaluate(() => [...(document.getElementById('el') as unknown as Rich).events]);
  expect(during).toEqual(['start']);
  await send('touchEnd', []);
  const after = await page.evaluate(() => [...(document.getElementById('el') as unknown as Rich).events]);
  expect(after).toEqual(['start', 'end']);
});

test('a mouse drag that begins on an image or a link is not turned into a native drag', async () => {
  for (const selector of ['.first img', '.first a']) {
    await page.evaluate(() => {
      document.body.innerHTML = '';
    });
    await mount(RICH);
    const p = await richPoint(selector);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 80, p.y, { steps: 10 });
    await page.mouse.up();
    expect(await richEvents()).toEqual(['start', 'end']);
  }
});

test('a drag leaves no text selection behind, a tap on a link still clicks', async () => {
  await mount(RICH);
  const text = await richPoint('.first p');
  await page.mouse.move(text.left, text.y);
  await page.mouse.down();
  await page.mouse.move(text.left + 80, text.y, { steps: 10 });
  expect(await richEvents()).toEqual(['start']);
  const during = await page.evaluate(() => {
    const el = document.getElementById('el') as unknown as Rich;
    return (el.renderRoot as unknown as { getSelection?: () => Selection }).getSelection?.().toString() ?? getSelection()!.toString();
  });
  expect(during).toBe('');
  await page.mouse.up();
  await settle2();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');

  // A tap on the link (no slop passed) clicks and navigates.
  const link = await richPoint('.first a');
  await page.mouse.move(link.x, link.y);
  await page.mouse.down();
  await page.mouse.up();
  expect(await richEvents()).toEqual(['start', 'end', 'click']);
  expect(await page.evaluate(() => location.hash)).toBe('#x');
});

test('shouldBegin false: no start, no capture, the selection and user-select are left alone; true is a normal drag', async () => {
  await mount(RICH);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<p id="outside">Selected text</p>');
    (document.getElementById('el') as unknown as { allowBegin: boolean }).allowBegin = false;
  });
  const p = await richPoint('.first p');
  await page.mouse.move(p.left, p.y);
  await page.mouse.down();
  await page.evaluate(() => getSelection()!.selectAllChildren(document.getElementById('outside')!));
  await page.mouse.move(p.left + 80, p.y, { steps: 10 });
  const state = await page.evaluate(() => {
    const el = document.getElementById('el') as unknown as Rich;
    const first = el.renderRoot.querySelector<HTMLElement>('.first')!;
    return { selection: getSelection()!.toString(), userSelect: first.style.userSelect, captured: first.hasPointerCapture(1) };
  });
  expect(await richEvents()).toEqual([]);
  expect(state).toEqual({ selection: 'Selected text', userSelect: '', captured: false });
  await page.mouse.up();
  await settle2();
  expect(await richEvents()).toEqual([]);

  // Asking true again is a normal drag.
  await page.evaluate(() => ((document.getElementById('el') as unknown as { allowBegin: boolean }).allowBegin = true));
  await page.mouse.move(p.left, p.y);
  await page.mouse.down();
  await page.mouse.move(p.left + 80, p.y, { steps: 10 });
  await page.mouse.up();
  expect(await richEvents()).toEqual(['start', 'end']);
});

/** Waits for the click guard of a finished drag to be gone. */
async function settle2(): Promise<void> {
  await page.waitForTimeout(30);
}

test('dragstart on the target is prevented while a gesture is pending, and left alone with gestures off or no pointer', async () => {
  const probe = () =>
    page.evaluate(() => {
      const img = (document.getElementById('el') as unknown as Rich).renderRoot.querySelector('.first img')!;
      const event = new DragEvent('dragstart', { bubbles: true, composed: true, cancelable: true });
      img.dispatchEvent(event);
      return event.defaultPrevented;
    });
  await mount(RICH);
  expect(await probe()).toBe(false); // no pointer down
  const p = await richPoint('.first img');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  expect(await probe()).toBe(true); // pending
  await page.mouse.up();
  expect(await probe()).toBe(false); // listener removed again

  await page.evaluate(() => {
    document.body.innerHTML = '';
  });
  await mount('<glass-rich-test id="el" gestures="false"></glass-rich-test>');
  const q = await richPoint('.first img');
  await page.mouse.move(q.x, q.y);
  await page.mouse.down();
  expect(await probe()).toBe(false); // gestures off: no listeners at all
  await page.mouse.up();
});

test('a target swapped by a re-render during a drag ends the drag through onCancel and the knob settles back', async () => {
  await mount(RICH);
  const p = await richPoint('.first');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 60, p.y, { steps: 5 });
  expect(await richEvents()).toEqual(['start']);
  await page.evaluate(async () => {
    const el = document.getElementById('el') as unknown as Rich;
    el.second = true;
    await el.updateComplete;
  });
  expect(await richEvents()).toEqual(['start', 'cancel']);
  const settled = await page.evaluate(
    () =>
      new Promise<{ running: boolean; x: number | undefined }>((resolve) => {
        const el = document.getElementById('el') as unknown as Rich & {
          motion: { isRunning(): boolean; current(channel: string, target: HTMLElement): number | undefined };
        };
        const first = el.renderRoot.querySelector<HTMLElement>('.first')!;
        const tick = () =>
          el.motion.isRunning() ? requestAnimationFrame(tick) : resolve({ running: false, x: el.motion.current('x', first) });
        tick();
      }),
  );
  expect(settled.running).toBe(false);
  expect(settled.x).toBe(0);
  await page.mouse.up();
  expect(await richEvents()).toEqual(['start', 'cancel']);
});
