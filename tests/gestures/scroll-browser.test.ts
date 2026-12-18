// Runs the scroll controller and the scroll hooks in real Chromium, with real wheel and touch input.
// Needs the Playwright browser (see test:browser). Every test gets a fresh page.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { rubberBand } from '../../packages/core/src/gestures/rubber-band';
import type { GlassScrollTest } from './scroll-fixture';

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
      lib: { entry: fileURLToPath(new URL('./scroll-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type El = GlassScrollTest;

/** Defines the fixture elements, puts markup on the page and waits for the first render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassScroll.define();
    document.body.innerHTML = html;
    await (document.getElementById('el') as El).updateComplete;
  }, markup);
}

const EL = '<glass-scroll-test id="el"></glass-scroll-test>';
const IOS = '<glass-scroll-test id="el" scrolling="ios"></glass-scroll-test>';

const mode = () => page.evaluate(() => (document.getElementById('el') as El).bounce.mode);
const overscrollBehavior = () => page.evaluate(() => (document.getElementById('el') as El).scroller.style.overscrollBehavior);
const overscroll = () => page.evaluate(() => (document.getElementById('el') as El).bounce.overscroll);

/** Centre of the scroller. */
async function scrollerCenter(): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const rect = (document.getElementById('el') as El).scroller.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
}

/** The scroll position of the scroller, set at once. */
async function scrollTo(left: number, top: number): Promise<void> {
  await page.evaluate(
    ([x, y]) =>
      new Promise<void>((resolve) => {
        const scroller = (document.getElementById('el') as El).scroller;
        scroller.scrollTo({ left: x, top: y, behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
    [left, top] as const,
  );
}

/** Wheels over the scroller. */
async function wheel(dx: number, dy: number): Promise<void> {
  const c = await scrollerCenter();
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(dx, dy);
}

/** Polls until the overscroll of an axis satisfies the check, then returns it. */
async function waitOverscroll(axis: 'x' | 'y', check: (value: number) => boolean): Promise<number> {
  const end = Date.now() + 3000;
  for (;;) {
    const value = (await overscroll())[axis];
    if (check(value)) return value;
    if (Date.now() > end) throw new Error(`overscroll ${axis} stayed at ${value}`);
    await page.waitForTimeout(10);
  }
}

/** The largest overscroll seen on an axis while the wheel input is on and for a while after. */
async function sampleMax(axis: 'x' | 'y', ms: number): Promise<number> {
  let max = 0;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    max = Math.max(max, Math.abs((await overscroll())[axis]));
    await page.waitForTimeout(10);
  }
  return max;
}

test('importing the scroll code registers, listens and animates nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    raf: window.__rafCalls,
    register: window.__registerCalls,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, raf: 0, register: 0 });
  await mount(EL);
  const mounted = await page.evaluate(() => ({ raf: window.__rafCalls, register: window.__registerCalls }));
  expect(mounted).toEqual({ raf: 0, register: 0 }); // browser mode: nothing runs
});

test('scrolling resolves at four levels: default, global, area, component; a live switch re-syncs', async () => {
  await mount(EL);
  expect(await mode()).toBe('browser');
  expect(await overscrollBehavior()).toBe('');

  // Global.
  await page.evaluate(() => window.glassScroll.configure({ scrolling: 'ios' }));
  expect(await mode()).toBe('ios');
  expect(await overscrollBehavior()).toBe('none');
  await page.evaluate(() => window.glassScroll.resetConfig());
  expect(await mode()).toBe('browser');
  expect(await overscrollBehavior()).toBe('');

  // Area beats global.
  await page.evaluate(() => {
    document.body.innerHTML = '';
    window.glassScroll.configure({ scrolling: 'ios' });
  });
  await mount(`<glass-config scrolling="browser">${EL}</glass-config>`);
  expect(await mode()).toBe('browser');
  expect(await overscrollBehavior()).toBe('');
  await page.evaluate(() => document.getElementById('el')!.parentElement!.setAttribute('scrolling', 'ios'));
  expect(await mode()).toBe('ios');
  expect(await overscrollBehavior()).toBe('none');
  await page.evaluate(() => document.getElementById('el')!.parentElement!.setAttribute('scrolling', 'browser'));
  expect(await overscrollBehavior()).toBe('');

  // Component beats area.
  await page.evaluate(() => {
    document.body.innerHTML = '';
    window.glassScroll.resetConfig();
  });
  await mount(`<glass-config scrolling="ios"><glass-scroll-test id="el" scrolling="browser"></glass-scroll-test></glass-config>`);
  expect(await mode()).toBe('browser');
  await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    el.removeAttribute('scrolling');
    await el.updateComplete;
  });
  expect(await mode()).toBe('ios');
  expect(await overscrollBehavior()).toBe('none');
  await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    el.setAttribute('scrolling', 'browser');
    await el.updateComplete;
  });
  expect(await overscrollBehavior()).toBe('');
});

test('overscroll-behavior: the old inline value comes back when the mode goes back and when the host disconnects', async () => {
  await mount(EL);
  await page.evaluate(() => ((document.getElementById('el') as El).scroller.style.overscrollBehavior = 'contain'));
  await page.evaluate(() => window.glassScroll.configure({ scrolling: 'ios' }));
  expect(await overscrollBehavior()).toBe('none');
  await page.evaluate(() => window.glassScroll.resetConfig());
  expect(await overscrollBehavior()).toBe('contain');

  await page.evaluate(() => window.glassScroll.configure({ scrolling: 'ios' }));
  const kept = await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    (window as unknown as { __scroller: HTMLElement }).__scroller = el.scroller;
    el.remove();
    return (window as unknown as { __scroller: HTMLElement }).__scroller.style.overscrollBehavior;
  });
  expect(kept).toBe('contain');
  expect(pageErrors).toEqual([]);
});

test('ios: a wheel past the top edge moves the content with a rubber band, then it springs back to 0', async () => {
  await mount(IOS);
  expect(await overscroll()).toEqual({ x: 0, y: 0 });
  await wheel(0, -100);
  const pulled = await waitOverscroll('y', (value) => value > 0);
  expect(pulled).toBeGreaterThan(0);
  expect(pulled).toBeLessThan(100); // raw is 100, the band holds it back
  expect(pulled).toBeLessThanOrEqual(rubberBand(100, 150) + 1e-6);
  expect((await overscroll()).x).toBe(0);
  await waitOverscroll('y', (value) => value === 0);
  expect(await page.evaluate(() => (document.getElementById('el') as El).scroller.scrollTop)).toBe(0);
});

test('ios: a wheel past the bottom edge moves the content up, and past the left edge to the right', async () => {
  await mount(IOS);
  await scrollTo(0, 450); // the content is 600 px, the scroller 150 px
  await wheel(0, 100);
  expect(await waitOverscroll('y', (value) => value < 0)).toBeLessThan(0);
  await waitOverscroll('y', (value) => value === 0);

  await scrollTo(0, 0);
  await wheel(-100, 0);
  expect(await waitOverscroll('x', (value) => value > 0)).toBeGreaterThan(0);
  await waitOverscroll('x', (value) => value === 0);

  await scrollTo(400, 0); // 600 px content, 200 px scroller
  await wheel(100, 0);
  expect(await waitOverscroll('x', (value) => value < 0)).toBeLessThan(0);
  await waitOverscroll('x', (value) => value === 0);
});

test('ios: a wheel in the middle of the scroller scrolls natively and moves nothing', async () => {
  await mount(IOS);
  await scrollTo(0, 100);
  await wheel(0, 40);
  expect(await sampleMax('y', 150)).toBe(0);
  expect(await page.evaluate(() => (document.getElementById('el') as El).scroller.scrollTop)).toBeGreaterThan(100);
});

test('browser: the same wheel moves nothing', async () => {
  await mount(EL);
  await wheel(0, -100);
  expect(await sampleMax('y', 250)).toBe(0);
  await wheel(-100, 0);
  expect(await sampleMax('x', 250)).toBe(0);
  expect(await page.evaluate(() => (document.getElementById('el') as El).content.style.translate)).toBe('');
});

test('Reduce Motion: the wheel bounce does not move the content', async () => {
  // Global setting.
  await page.evaluate(() => window.glassScroll.configure({ motion: 'reduced' } as never));
  await mount(IOS);
  await wheel(0, -100);
  expect(await sampleMax('y', 250)).toBe(0);

  // Component attribute.
  await page.evaluate(() => {
    document.body.innerHTML = '';
    window.glassScroll.resetConfig();
  });
  await mount('<glass-scroll-test id="el" scrolling="ios" motion="reduced"></glass-scroll-test>');
  await wheel(0, -100);
  expect(await sampleMax('y', 250)).toBe(0);

  // The OS preference.
  await page.evaluate(() => {
    document.body.innerHTML = '';
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(IOS);
  await wheel(0, -100);
  expect(await sampleMax('y', 250)).toBe(0);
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

/** Puts a finger on the scroller and pulls it down (past the top edge) in steps. Does not lift it. */
async function pullDown(send: Awaited<ReturnType<typeof touchSession>>['send'], distance: number): Promise<void> {
  const c = await scrollerCenter();
  await send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (let dy = 10; dy <= distance; dy += 10) {
    await send('touchMove', [{ x: c.x, y: c.y + dy, id: 1 }]);
    await page.waitForTimeout(8);
  }
  await page.waitForTimeout(50); // touch moves are delivered once per frame
}

test('ios touch: the content follows the finger past the top edge with a rubber band and springs back on release', async () => {
  await mount(IOS);
  const { send } = await touchSession();
  await pullDown(send, 100);
  const held = (await overscroll()).y;
  expect(held).toBeGreaterThan(0);
  expect(held).toBeLessThan(100);
  await send('touchEnd', []);
  await waitOverscroll('y', (value) => value === 0);
  expect(await page.evaluate(() => (document.getElementById('el') as El).scroller.scrollTop)).toBe(0);
});

test('gestures off: no touch bounce, the wheel bounce stays', async () => {
  await mount('<glass-scroll-test id="el" scrolling="ios" gestures="false"></glass-scroll-test>');
  const { send } = await touchSession();
  await pullDown(send, 100);
  expect((await overscroll()).y).toBe(0);
  await send('touchEnd', []);
  await wheel(0, -100);
  expect(await waitOverscroll('y', (value) => value > 0)).toBeGreaterThan(0);
});

test('switching to browser mode in the middle of a bounce puts the content back at once', async () => {
  await page.evaluate(() => window.glassScroll.configure({ scrolling: 'ios' }));
  await mount(EL);
  const { send } = await touchSession();
  await pullDown(send, 100);
  expect((await overscroll()).y).toBeGreaterThan(0);
  // The real output: the resolved `translate` of the content, not only the state of the controller.
  const translate = () => page.evaluate(() => getComputedStyle((document.getElementById('el') as El).content).translate);
  expect(parseFloat((await translate()).split(' ')[1] ?? '')).toBeGreaterThan(0); // the content really is displaced
  await page.evaluate(() => window.glassScroll.resetConfig());
  expect(['none', '0px', '0px 0px']).toContain(await translate());
  expect(await overscrollBehavior()).toBe('');
  await send('touchEnd', []);
  expect(pageErrors).toEqual([]);
});

/** A plain scroller of 100 x 100 px with 300 x 300 px of content, in the page. `dir` is `ltr` or `rtl`. */
async function plainScroller(dir: 'ltr' | 'rtl'): Promise<void> {
  await page.evaluate((direction) => {
    document.body.innerHTML = `<div id="plain" dir="${direction}" style="overflow:auto;width:100px;height:100px"><div style="width:300px;height:300px"></div></div>`;
    (window as unknown as { __log: unknown[] }).__log = [];
  }, dir);
}

/** Sets the scroll position of the plain scroller and waits for the scroll event. */
async function plainScrollTo(left: number, top: number): Promise<void> {
  await page.evaluate(
    ([x, y]) =>
      new Promise<void>((resolve) => {
        const scroller = document.getElementById('plain')!;
        scroller.scrollTo({ left: x, top: y, behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
    [left, top] as const,
  );
}

type Edges = { top: boolean; bottom: boolean; start: boolean; end: boolean };
const edgeLog = () => page.evaluate(() => (window as unknown as { __log: Edges[] }).__log);

test('observeScrollEdges reports the hidden edges, only on change, and cleanup stops it', async () => {
  await plainScroller('ltr');
  await page.evaluate(() => {
    const log = (window as unknown as { __log: Edges[]; __stop: () => void });
    log.__stop = window.glassScroll.observeScrollEdges(document.getElementById('plain')!, (edges) => log.__log.push({ ...edges }));
  });
  expect(await edgeLog()).toEqual([{ top: false, bottom: true, start: false, end: true }]);

  await plainScrollTo(0, 200); // the bottom
  await plainScrollTo(0, 200); // the same again: no new call
  expect((await edgeLog()).at(-1)).toEqual({ top: true, bottom: false, start: false, end: true });
  await plainScrollTo(200, 200); // the end
  expect((await edgeLog()).at(-1)).toEqual({ top: true, bottom: false, start: true, end: false });
  await plainScrollTo(100, 100); // the middle
  expect((await edgeLog()).at(-1)).toEqual({ top: true, bottom: true, start: true, end: true });
  const calls = (await edgeLog()).length;
  expect(calls).toBe(4);

  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());
  await plainScrollTo(0, 0);
  expect((await edgeLog()).length).toBe(calls);
});

test('observeScrollEdges in right-to-left: start is the right edge', async () => {
  await plainScroller('rtl');
  await page.evaluate(() => {
    const log = (window as unknown as { __log: Edges[] });
    window.glassScroll.observeScrollEdges(document.getElementById('plain')!, (edges) => log.__log.push({ ...edges }));
  });
  expect((await edgeLog()).at(-1)).toEqual({ top: false, bottom: true, start: false, end: true });
  await plainScrollTo(-200, 0); // scrollLeft runs negative: the left edge, the inline-end
  expect((await edgeLog()).at(-1)).toEqual({ top: false, bottom: true, start: true, end: false });
  await plainScrollTo(-100, 0);
  expect((await edgeLog()).at(-1)).toEqual({ top: false, bottom: true, start: true, end: true });
});

test('observeScrollMinimise: scrolling down past the threshold minimises, back up restores, calls only on change', async () => {
  await plainScroller('ltr');
  await page.evaluate(() => {
    const log = (window as unknown as { __log: boolean[]; __stop: () => void });
    log.__stop = window.glassScroll.observeScrollMinimise(document.getElementById('plain')!, (minimised) => log.__log.push(minimised));
  });
  const log = () => page.evaluate(() => (window as unknown as { __log: boolean[] }).__log);
  expect(await log()).toEqual([]); // nothing at the start

  await plainScrollTo(0, 10); // below the threshold of 20
  expect(await log()).toEqual([]);
  await plainScrollTo(0, 40); // 30 px forward in all
  expect(await log()).toEqual([true]);
  await plainScrollTo(0, 80); // more of the same: no call
  expect(await log()).toEqual([true]);
  await plainScrollTo(0, 70); // a little back: not enough
  expect(await log()).toEqual([true]);
  await plainScrollTo(0, 40); // 40 px back in all
  expect(await log()).toEqual([true, false]);
  await plainScrollTo(0, 30);
  expect(await log()).toEqual([true, false]);

  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());
  await plainScrollTo(0, 150);
  expect(await log()).toEqual([true, false]);
});

test('observeScrollMinimise: with initial true, scrolling back up restores at once (a restart while minimised)', async () => {
  await plainScroller('ltr');
  await plainScrollTo(0, 200);
  await page.evaluate(() => {
    const log = (window as unknown as { __log: boolean[] });
    window.glassScroll.observeScrollMinimise(document.getElementById('plain')!, (minimised) => log.__log.push(minimised), { initial: true });
  });
  const log = () => page.evaluate(() => (window as unknown as { __log: boolean[] }).__log);
  expect(await log()).toEqual([]);
  await plainScrollTo(0, 150); // 50 px back
  expect(await log()).toEqual([false]);
});

test('observeScrollMinimise: a pull past the start (negative scrollTop, Safari) is no forward travel', async () => {
  await plainScroller('ltr');
  await page.evaluate(() => {
    const plain = document.getElementById('plain')!;
    let top = 0;
    Object.defineProperty(plain, 'scrollTop', { get: () => top, set: (value: number) => (top = value), configurable: true });
    const log = (window as unknown as { __log: boolean[] });
    window.glassScroll.observeScrollMinimise(plain, (minimised) => log.__log.push(minimised));
    for (const value of [-30, -80, -120]) {
      top = value;
      plain.dispatchEvent(new Event('scroll'));
    }
  });
  expect(await page.evaluate(() => (window as unknown as { __log: boolean[] }).__log)).toEqual([]);
});

test('observeScrollMinimise on the x axis in right-to-left: travelling to the left (negative scrollLeft) minimises', async () => {
  await plainScroller('rtl');
  await page.evaluate(() => {
    const log = (window as unknown as { __log: boolean[] });
    window.glassScroll.observeScrollMinimise(document.getElementById('plain')!, (minimised) => log.__log.push(minimised), { axis: 'x' });
  });
  await plainScrollTo(-40, 0);
  expect(await page.evaluate(() => (window as unknown as { __log: boolean[] }).__log)).toEqual([true]);
});

test('ios: momentum that keeps pushing does not carry the bounce towards the full height of the scroller', async () => {
  await mount(IOS);
  const c = await scrollerCenter();
  await page.mouse.move(c.x, c.y);
  let max = 0;
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, -200); // 2400 px of push in all, the scroller is 150 px high
    max = Math.max(max, (await overscroll()).y);
  }
  expect(max).toBeGreaterThan(0);
  expect(max).toBeLessThanOrEqual(rubberBand(150, 150) + 1e-6); // the band of one scroller height of pull
});

test('ios: a wheel in pages uses the width of the scroller on the x axis', async () => {
  await mount(IOS);
  const shown = await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    el.scroller.dispatchEvent(new WheelEvent('wheel', { deltaX: -1, deltaMode: 2, bubbles: true }));
    return { x: el.bounce.overscroll.x, width: el.scroller.clientWidth };
  });
  expect(shown.x).toBeCloseTo(rubberBand(shown.width, shown.width), 3);
});

test('ios: wheeling back out of the bounce does not scroll the scroller at the same time', async () => {
  await mount(IOS);
  await wheel(0, -100);
  await waitOverscroll('y', (value) => value > 0);
  await page.mouse.wheel(0, 30); // back out of the band
  let top = 0;
  const end = Date.now() + 100;
  while (Date.now() < end) {
    top = Math.max(top, await page.evaluate(() => (document.getElementById('el') as El).scroller.scrollTop));
    await page.waitForTimeout(5);
  }
  expect(top).toBe(0);
});

test('ios: an inner scroller that can still scroll takes the wheel, the outer one does not bounce', async () => {
  await mount(IOS);
  await page.evaluate(() => {
    const inner = document.createElement('div');
    inner.id = 'inner';
    inner.style.cssText = 'overflow:auto;width:150px;height:100px';
    inner.innerHTML = '<div style="width:100px;height:400px"></div>';
    (document.getElementById('el') as El).content.prepend(inner);
  });
  const wheelInner = async (dy: number): Promise<void> => {
    const c = await page.evaluate(() => {
      const rect = (document.getElementById('el') as El).content.querySelector('#inner')!.getBoundingClientRect();
      return { x: rect.x + 50, y: rect.y + 50 };
    });
    await page.mouse.move(c.x, c.y);
    await page.mouse.wheel(0, dy);
  };
  const innerTop = (top: number) =>
    page.evaluate((value) => (document.getElementById('el') as El).content.querySelector('#inner')!.scrollTo({ top: value, behavior: 'instant' }), top);
  await innerTop(100);
  await wheelInner(-30); // the inner list scrolls up, the outer content stays
  expect(await sampleMax('y', 400)).toBe(0);
  await innerTop(0);
  await wheelInner(-100); // the inner list is at its top: now the outer one bounces
  expect(await waitOverscroll('y', (value) => value > 0)).toBeGreaterThan(0);
});

/** Adds a non-passive listener for `type` on a target: `prevent` calls preventDefault, `stop` stops the propagation. */
async function guard(
  where: 'content' | 'body-capture' | 'body-bubble',
  type: 'wheel' | 'touchmove',
  options: { prevent: boolean; stop: boolean },
): Promise<void> {
  await page.evaluate(
    ([place, eventType, opts]) => {
      const target = place === 'content' ? (document.getElementById('el') as El).content : document.body;
      target.addEventListener(
        eventType,
        (event) => {
          if (opts.prevent) event.preventDefault();
          if (opts.stop) event.stopPropagation();
        },
        { capture: place === 'body-capture', passive: false },
      );
    },
    [where, type, options] as const,
  );
}

test('ios: a wheel that a descendant prevents does not bounce (an ancestor that stops it hides it from the window)', async () => {
  await mount(IOS);
  await guard('content', 'wheel', { prevent: true, stop: false });
  await guard('body-bubble', 'wheel', { prevent: false, stop: true });
  await wheel(0, -100);
  expect(await sampleMax('y', 300)).toBe(0);
});

test('ios: a wheel that a capture-phase ancestor prevents does not bounce', async () => {
  await mount(IOS);
  await guard('body-capture', 'wheel', { prevent: true, stop: false });
  await guard('body-bubble', 'wheel', { prevent: false, stop: true });
  await wheel(0, -100);
  expect(await sampleMax('y', 300)).toBe(0);
});

test('ios: a wheel that a bubble-phase ancestor prevents (after the scroller) is taken back, nothing bounces', async () => {
  await mount(IOS);
  await guard('body-bubble', 'wheel', { prevent: true, stop: false });
  await wheel(0, -100);
  expect(await sampleMax('y', 300)).toBe(0);
});

test('ios touch: a touchmove that a descendant prevents does not bounce', async () => {
  await mount(IOS);
  await guard('content', 'touchmove', { prevent: true, stop: false });
  await guard('body-bubble', 'touchmove', { prevent: false, stop: true });
  const { send } = await touchSession();
  await pullDown(send, 100);
  expect((await overscroll()).y).toBe(0);
  await send('touchEnd', []);
});

test('ios touch: a touchmove that a bubble-phase ancestor prevents (after the scroller) is taken back', async () => {
  await mount(IOS);
  await guard('body-bubble', 'touchmove', { prevent: true, stop: false });
  const { send } = await touchSession();
  await pullDown(send, 100);
  expect((await overscroll()).y).toBe(0);
  await send('touchEnd', []);
});

test('ios: an axis with overflow hidden never bounces, the other axis still does', async () => {
  await mount(IOS);
  await page.evaluate(() => {
    (document.getElementById('el') as El).scroller.style.overflowX = 'hidden';
  });
  await wheel(-100, 0); // past the left edge: the x axis is hidden
  expect(await sampleMax('x', 300)).toBe(0);
  await wheel(0, -100); // past the top edge: y still bounces
  expect(await waitOverscroll('y', (value) => value > 0)).toBeGreaterThan(0);
});

test('ios: a scroll by another input (keyboard, scrollbar) during the spring back is not pinned to the edge', async () => {
  await mount(IOS);
  await wheel(0, -100);
  await waitOverscroll('y', (value) => value > 0);
  await page.waitForTimeout(250); // past the wheel pause: the content springs back
  await scrollTo(0, 50);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => (document.getElementById('el') as El).scroller.scrollTop)).toBe(50);
});

test('observeScrollEdges: content that grows without a scroll is measured again', async () => {
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="plain" style="overflow:auto;scrollbar-width:none;width:100px;height:100px"><div id="grow" style="height:50px"></div></div>';
    const log = window as unknown as { __log: Edges[]; __stop: () => void };
    log.__log = [];
    log.__stop = window.glassScroll.observeScrollEdges(document.getElementById('plain')!, (edges) => log.__log.push({ ...edges }));
  });
  expect((await edgeLog()).at(-1)?.bottom).toBe(false);
  await page.evaluate(() => (document.getElementById('grow')!.style.height = '300px'));
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === true);
  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());
});

test('observeScrollEdges: a watched wrapper in the shadow tree sees text grow in place under a display: contents child', async () => {
  // The only light child has no box (`display: contents`), so nothing that is watched by default changes size.
  const setup = (watch: boolean): Promise<void> =>
    page.evaluate((useWatch) => {
      const host = document.createElement('div');
      host.id = 'host';
      host.setAttribute('style', 'display:block;overflow:auto;scrollbar-width:none;width:100px;height:100px');
      const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = '<div id="wrapper"><slot></slot></div>';
      host.innerHTML = '<span id="contents" style="display:contents">one</span>';
      document.body.replaceChildren(host);
      const log = window as unknown as { __log: Edges[]; __stop: () => void };
      log.__log = [];
      log.__stop = window.glassScroll.observeScrollEdges(host, (edges) => log.__log.push({ ...edges }), useWatch ? [root.getElementById('wrapper')!] : []);
    }, watch);
  const grow = (): Promise<void> =>
    page.evaluate(() => {
      document.getElementById('contents')!.innerHTML = 'line<br>'.repeat(30);
    });
  const bottom = (): Promise<boolean | undefined> => page.evaluate(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom);

  // A ResizeObserver reports once when it starts to observe, on the first frame, and that report measures the page as it is
  // then. Wait for it before the text grows, or on a slow runner the growth lands first and is "seen" without the wrapper.
  const settled = (): Promise<void> =>
    page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await setup(false);
  await settled();
  await grow();
  await settled();
  await page.waitForTimeout(150); // a negative check has nothing to wait for: the time only gives a wrong report room to show
  expect(await bottom()).toBe(false); // without the wrapper the growth is not seen

  await setup(true);
  expect(await bottom()).toBe(false);
  await grow();
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === true);
  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());
});

test('ios: an outer scroller that is still pulled springs back when an inner iOS scroller bounces for the next wheel', async () => {
  await mount(IOS);
  await page.evaluate(async () => {
    const outer = document.getElementById('el') as El;
    outer.content.style.position = 'relative';
    outer.content.insertAdjacentHTML('afterbegin', '<glass-scroll-test id="inner" scrolling="ios"></glass-scroll-test>');
    await (outer.content.querySelector('#inner') as El).updateComplete;
  });
  const innerOverscroll = () =>
    page.evaluate(() => ((document.getElementById('el') as El).content.querySelector('#inner') as El).bounce.overscroll.y);
  // Both wheel events in one task: the outer scroller is pulled, then the inner one takes the next event and bounces.
  await page.evaluate(() => {
    const outer = document.getElementById('el') as El;
    const inner = outer.content.querySelector('#inner') as El;
    const wheel = (target: Element) =>
      target.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, composed: true, cancelable: true }));
    wheel(outer.scroller);
    wheel(inner.scroller);
  });
  expect((await overscroll()).y).toBeGreaterThan(0);
  expect(await innerOverscroll()).toBeGreaterThan(0);
  expect(await waitOverscroll('y', (value) => value === 0)).toBe(0); // the outer one springs back as well
});

test('ios: a wheel after a keyboard scroll in the spring back does not bounce away from the edge', async () => {
  await mount(IOS);
  await wheel(0, -100);
  await waitOverscroll('y', (value) => value > 0);
  await page.waitForTimeout(150); // the content springs back
  await scrollTo(0, 50); // another input: the anchor is let go
  await wheel(0, -20); // up, away from the edge it was pulled at: native scrolling, no bounce
  await page.waitForFunction(() => (document.getElementById('el') as El).scroller.scrollTop < 50);
  expect((await overscroll()).y).toBe(0); // the content rests: it did not carry on from the spring back
  expect(await sampleMax('y', 200)).toBe(0);
});

test('observeScrollEdges: added children, slotted content and removed children', async () => {
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="plain" style="overflow:auto;scrollbar-width:none;width:100px;height:100px"><div style="height:50px"></div></div>';
    const log = window as unknown as { __log: Edges[]; __stop: () => void; __unobserved: Element[] };
    log.__log = [];
    log.__unobserved = [];
    const unobserve = ResizeObserver.prototype.unobserve;
    ResizeObserver.prototype.unobserve = function (this: ResizeObserver, target: Element) {
      log.__unobserved.push(target);
      return unobserve.call(this, target);
    };
    log.__stop = window.glassScroll.observeScrollEdges(document.getElementById('plain')!, (edges) => log.__log.push({ ...edges }));
  });
  const bottom = () => page.evaluate(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom);
  expect(await bottom()).toBe(false);
  // An added child grows the content, not the scroller.
  await page.evaluate(() => document.getElementById('plain')!.insertAdjacentHTML('beforeend', '<div id="row" style="height:300px"></div>'));
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === true);
  // A removed child is no longer observed.
  await page.evaluate(() => document.getElementById('row')!.remove());
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === false);
  expect(await page.evaluate(() => (window as unknown as { __unobserved: Element[] }).__unobserved.map((e) => e.id))).toContain('row');
  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());

  // Slotted content: the scroller is in a shadow root and its children come through a slot.
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'host';
    host.attachShadow({ mode: 'open' }).innerHTML = '<div id="inner-scroller" style="overflow:auto;scrollbar-width:none;width:100px;height:100px"><slot></slot></div>';
    host.innerHTML = '<div id="slotted" style="height:50px"></div>';
    document.body.replaceChildren(host);
    const log = window as unknown as { __log: Edges[]; __stop: () => void };
    log.__log = [];
    log.__stop = window.glassScroll.observeScrollEdges(host.shadowRoot!.getElementById('inner-scroller')!, (edges) => log.__log.push({ ...edges }));
  });
  expect(await bottom()).toBe(false);
  await page.evaluate(() => (document.getElementById('slotted')!.style.height = '300px')); // an assigned node grows
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === true);
  await page.evaluate(() => (document.getElementById('slotted')!.style.height = '50px'));
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === false);
  await page.evaluate(() => document.getElementById('host')!.insertAdjacentHTML('beforeend', '<div style="height:300px"></div>')); // a node is assigned
  await page.waitForFunction(() => (window as unknown as { __log: Edges[] }).__log.at(-1)?.bottom === true);
  await page.evaluate(() => (window as unknown as { __stop: () => void }).__stop());
});
