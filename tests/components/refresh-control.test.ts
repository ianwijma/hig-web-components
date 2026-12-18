// glass-refresh-control (S41): 1:1 pull, ticks, threshold, glass-refresh, waitUntil, guards, cleanup, Reduce Motion.
// Pointer input is synthetic (pointer events dispatched in the page), like the switch and sheet tests.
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
let errors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./refresh-control-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

/** Page helpers: a pointer event from a pointer kind, and where the content is. Test code only. */
const HELPERS = `
window.rc = () => document.querySelector('glass-refresh-control');
window.pt = (type, where, y, kind, x) => {
  const target = where === 'doc' ? document : document.querySelector(where);
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, composed: true, cancelable: true, pointerId: kind === 'mouse' ? 1 : 2, pointerType: kind, isPrimary: true,
    button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x ?? 50, clientY: y,
  }));
};
window.contentTop = () => {
  const host = window.rc();
  const pull = host.shadowRoot.querySelector('.pull');
  return Math.round((pull.getBoundingClientRect().top - host.getBoundingClientRect().top) * 10) / 10;
};
window.events = 0;
document.addEventListener('glass-refresh', (event) => {
  window.events++;
  window.lastEvent = event;
  if (window.onRefresh) window.onRefresh(event);
});
`;

async function fresh(options: Parameters<Browser['newContext']>[0] = {}): Promise<void> {
  context = await browser.newContext(options);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await page.addScriptTag({ content: HELPERS });
}

beforeEach(async () => {
  await fresh();
});

afterEach(async () => {
  await context.close();
});

type Rc = HTMLElement & { refreshing: boolean; disabled: boolean; updateComplete: Promise<unknown>; internals: ElementInternals };
type Win = Window & {
  rc(): Rc;
  pt(type: string, where: string, y: number, kind: string, x?: number): void;
  contentTop(): number;
  events: number;
  lastEvent: Event & { waitUntil(promise: unknown): void };
  onRefresh?: (event: Event & { waitUntil(promise: unknown): void }) => void;
  [key: string]: unknown;
};

const SCROLLER = `<glass-scroll-view id="sv" aria-label="Messages" style="display: block; block-size: 200px"><div style="block-size: 800px"><p id="text">Some text to select</p><input id="field" aria-label="Field"></div></glass-scroll-view>`;

async function mount(attributes = '', inner = SCROLLER): Promise<void> {
  await page.evaluate(
    async ([attrs, markup]) => {
      (window as unknown as Win).glassRefresh.defineAll();
      document.body.innerHTML = `<glass-refresh-control ${attrs}>${markup}</glass-refresh-control>`;
      const rc = (window as unknown as Win).rc();
      await rc.updateComplete;
      for (const view of document.querySelectorAll('glass-scroll-view')) await (view as Rc).updateComplete;
    },
    [attributes, inner] as const,
  );
}

/** Presses at y 100 (inside the content). */
function down(kind: 'touch' | 'mouse', where = '#text'): Promise<void> {
  return page.evaluate(([k, w]) => (window as unknown as Win).pt('pointerdown', w, 100, k), [kind, where] as const);
}

/** Moves the pointer to `dy` px below the press. */
function move(kind: 'touch' | 'mouse', dy: number, dx = 0): Promise<void> {
  return page.evaluate(([k, d, x]) => (window as unknown as Win).pt('pointermove', 'doc', 100 + d, k, 50 + x), [kind, dy, dx] as const);
}

function up(kind: 'touch' | 'mouse', dy: number): Promise<void> {
  return page.evaluate(([k, d]) => (window as unknown as Win).pt('pointerup', 'doc', 100 + d, k), [kind, dy] as const);
}

/** A whole gesture: press, a few moves, and (unless `hold`) the release. */
async function pull(kind: 'touch' | 'mouse', dy: number, options: { hold?: boolean; where?: string } = {}): Promise<void> {
  await down(kind, options.where);
  for (const step of [0.25, 0.5, 1]) await move(kind, dy * step);
  if (!options.hold) await up(kind, dy);
}

const top = (): Promise<number> => page.evaluate(() => (window as unknown as Win).contentTop());
const events = (): Promise<number> => page.evaluate(() => (window as unknown as Win).events);
const refreshing = (): Promise<boolean> => page.evaluate(() => (window as unknown as Win).rc().refreshing);
const ticks = (): Promise<number | null> =>
  page.evaluate(() => (document.querySelector('glass-refresh-control')!.shadowRoot!.querySelector('glass-spinner') as unknown as { ticks: number | null }).ticks);
const busy = (): Promise<string | null> => page.evaluate(() => (window as unknown as Win).rc().internals.ariaBusy);

/** Waits until the content is at `y` (a spring settles). */
async function settledAt(y: number): Promise<void> {
  await page.waitForFunction((target) => Math.abs((window as unknown as Win).contentTop() - target) < 0.5, y);
}

/** Lets a few animation frames run, for a "nothing happens" check. */
function frames(count = 4): Promise<void> {
  return page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );
}

test('the content follows the pointer 1:1', async () => {
  await mount();
  expect(await top()).toBe(0);
  await pull('touch', 30, { hold: true });
  expect(await top()).toBe(30);
  await move('touch', 50);
  expect(await top()).toBe(50);
  await move('touch', 12);
  expect(await top()).toBe(12);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(pulling)'))).toBe(true);
  await up('touch', 12);
});

test('the spokes of the indicator fill in with the pull', async () => {
  await mount();
  await pull('touch', 16, { hold: true });
  // Threshold 64, 8 spokes: 16 px is two spokes, 32 px four.
  expect(await ticks()).toBeCloseTo(2, 5);
  await move('touch', 32);
  expect(await ticks()).toBeCloseTo(4, 5);
  await move('touch', 200);
  expect(await ticks()).toBe(8);
  await up('touch', 200);
});

test('let go below the threshold: it springs back, no event, no refreshing', async () => {
  await mount();
  await pull('touch', 40);
  await settledAt(0);
  expect(await events()).toBe(0);
  expect(await refreshing()).toBe(false);
  expect(await busy()).toBe(null);
  await page.waitForFunction(() => document.querySelector('glass-refresh-control')!.shadowRoot!.querySelector<HTMLElement & { ticks: number | null }>('glass-spinner')!.ticks === 0);
});

test('let go past the threshold: refreshing, the content rests at the indicator, glass-refresh fires once', async () => {
  await mount();
  await pull('touch', 90);
  expect(await refreshing()).toBe(true);
  expect(await events()).toBe(1);
  await settledAt(64);
  await frames();
  expect(await events()).toBe(1);
  expect(await ticks()).toBe(null); // spinning
  expect(await busy()).toBe('true');
  expect(await page.evaluate(() => (window as unknown as Win).rc().hasAttribute('refreshing'))).toBe(true);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(refreshing)'))).toBe(true);
  const event = await page.evaluate(() => {
    const e = (window as unknown as Win).lastEvent;
    return { type: e.type, bubbles: e.bubbles, composed: e.composed, cancelable: e.cancelable, waitUntil: typeof e.waitUntil, name: e.constructor.name, custom: e instanceof CustomEvent };
  });
  expect(event).toEqual({ type: 'glass-refresh', bubbles: true, composed: true, cancelable: false, waitUntil: 'function', name: 'GlassRefreshEvent', custom: true });
});

test('while refreshing the whole content stays reachable and the focus ring is not clipped', async () => {
  await mount('refreshing');
  await settledAt(64);
  const measure = () =>
    page.evaluate(() => {
      const host = (window as unknown as Win).rc();
      const view = document.querySelector('#sv') as HTMLElement;
      view.scrollTop = view.scrollHeight;
      const style = getComputedStyle(host);
      return {
        viewBottom: Math.round(view.getBoundingClientRect().bottom),
        hostBottom: Math.round(host.getBoundingClientRect().bottom),
        overflow: style.overflow,
        clipPath: style.clipPath,
      };
    });
  const refreshingNow = await measure();
  // The scroll view (200 px high) rests below the indicator and ends inside the host: its last pixels can be scrolled to.
  expect(refreshingNow.viewBottom).toBeLessThanOrEqual(refreshingNow.hostBottom);
  expect(refreshingNow.overflow).toBe('visible');
  // The clip leaves room around the host for a focus ring drawn outside the scroller.
  expect(refreshingNow.clipPath).toMatch(/inset\(-\d/);
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = false;
    await rc.updateComplete;
  });
  await settledAt(0);
  const rest = await measure();
  expect(rest.viewBottom).toBeLessThanOrEqual(rest.hostBottom);
});

test('the threshold is read once per gesture, not on every pointer move', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win & { reads: number };
    w.reads = 0;
    const original = window.getComputedStyle.bind(window);
    window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
      if (element === w.rc()) w.reads++;
      return original(element, pseudo);
    }) as typeof window.getComputedStyle;
  });
  await down('touch');
  for (let step = 1; step <= 10; step++) await move('touch', step * 3);
  const reads = await page.evaluate(() => (window as unknown as { reads: number }).reads);
  await up('touch', 30);
  // One read to start the gesture; the ten moves read nothing of the host.
  expect(reads).toBeLessThan(5);
});

test('the indicator is hidden from assistive technology', async () => {
  await mount();
  const hidden = await page.evaluate(() => {
    const root = (window as unknown as Win).rc().shadowRoot!;
    return [root.querySelector('.indicator')!.getAttribute('aria-hidden'), root.querySelector('glass-spinner')!.getAttribute('aria-hidden')];
  });
  expect(hidden).toEqual(['true', 'true']);
});

test('waitUntil: refreshing ends when the promise resolves', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => event.waitUntil(new Promise((resolve) => (w.finish = resolve)));
  });
  await pull('touch', 90);
  await settledAt(64);
  await frames();
  expect(await refreshing()).toBe(true);
  await page.evaluate(() => (window as unknown as { finish(): void }).finish());
  await page.waitForFunction(() => !(window as unknown as Win).rc().refreshing);
  await settledAt(0);
  expect(await busy()).toBe(null);
  expect(await page.evaluate(() => (window as unknown as Win).rc().hasAttribute('refreshing'))).toBe(false);
  expect(errors).toEqual([]);
});

test('waitUntil: a rejected promise ends refreshing too, without an unhandled rejection', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.unhandled = 0;
    window.addEventListener('unhandledrejection', () => (w.unhandled = (w.unhandled as number) + 1));
    w.onRefresh = (event) => event.waitUntil(new Promise((_, reject) => (w.fail = reject)));
  });
  await pull('touch', 90);
  expect(await refreshing()).toBe(true);
  await page.evaluate(() => (window as unknown as { fail(error: Error): void }).fail(new Error('offline')));
  await page.waitForFunction(() => !(window as unknown as Win).rc().refreshing);
  await settledAt(0);
  await frames();
  expect(await page.evaluate(() => (window as unknown as Win).unhandled)).toBe(0);
});

test('several waitUntil promises: refreshing ends when all of them settled', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => {
      event.waitUntil(new Promise((resolve) => (w.first = resolve)));
      event.waitUntil(new Promise((_, reject) => (w.second = reject)));
    };
  });
  await pull('touch', 90);
  await page.evaluate(() => (window as unknown as { first(): void }).first());
  await frames();
  expect(await refreshing()).toBe(true);
  await page.evaluate(() => (window as unknown as { second(error: Error): void }).second(new Error('late')));
  await page.waitForFunction(() => !(window as unknown as Win).rc().refreshing);
});

test('a listener that clears refreshing at once ends it, content goes back', async () => {
  await mount();
  await page.evaluate(() => {
    (window as unknown as Win).onRefresh = () => ((window as unknown as Win).rc().refreshing = false);
  });
  await pull('touch', 90);
  expect(await refreshing()).toBe(false);
  await settledAt(0);
  expect(await events()).toBe(1);
});

test('clearing refreshing from code ends it; a promise that settles later does nothing', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => event.waitUntil(new Promise((resolve) => (w.finish = resolve)));
  });
  await pull('touch', 90);
  await settledAt(64);
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = false;
    await rc.updateComplete;
  });
  await settledAt(0);
  // The app starts a new refresh from code: the old promise must not end it.
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = true;
    await rc.updateComplete;
    (window as unknown as { finish(): void }).finish();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(await refreshing()).toBe(true);
  expect(await events()).toBe(1);
});

test('refreshing set from code shows the spinner and fires no event; clearing it goes back', async () => {
  await mount();
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = true;
    await rc.updateComplete;
  });
  await settledAt(64);
  expect(await ticks()).toBe(null);
  expect(await busy()).toBe('true');
  await frames();
  expect(await events()).toBe(0);
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = false;
    await rc.updateComplete;
  });
  await settledAt(0);
  expect(await busy()).toBe(null);
  expect(await events()).toBe(0);
});

test('refreshing in the markup: the content rests at the indicator from the first frame', async () => {
  await mount('refreshing');
  expect(await top()).toBe(64);
  expect(await ticks()).toBe(null);
  expect(await busy()).toBe('true');
  expect(await events()).toBe(0);
});

test('a pull does not start while refreshing', async () => {
  await mount('refreshing');
  await pull('touch', 120);
  await frames();
  expect(await top()).toBe(64);
  expect(await events()).toBe(0);
});

test('a scroller that is not at its top is not pulled', async () => {
  await mount();
  await page.evaluate(() => ((document.querySelector('#sv') as HTMLElement).scrollTop = 50));
  await frames();
  await pull('touch', 40, { hold: true });
  expect(await top()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(pulling)'))).toBe(false);
  await up('touch', 40);
  await frames();
  expect(await events()).toBe(0);
  // Back at the top it pulls again.
  await page.evaluate(() => ((document.querySelector('#sv') as HTMLElement).scrollTop = 0));
  await frames();
  await pull('touch', 40, { hold: true });
  expect(await top()).toBe(40);
  await up('touch', 40);
});

test('an upward drag is not a pull', async () => {
  await mount();
  await down('touch');
  await move('touch', -30);
  await move('touch', -60);
  expect(await top()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(pulling)'))).toBe(false);
  await up('touch', -60);
  await frames();
  expect(await events()).toBe(0);
  expect(await ticks()).toBe(0);
});

test('mouse: an upward drag past the slop at the top starts no pull and keeps the selection', async () => {
  await mount();
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await down('mouse');
  // A selection made after the press (the browser selects while dragging).
  await page.evaluate(() => getSelection()!.selectAllChildren(document.querySelector('#text')!));
  await move('mouse', -30);
  await move('mouse', -60);
  expect(await top()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(pulling)'))).toBe(false);
  expect(await page.evaluate(() => getSelection()!.toString())).not.toBe('');
  await up('mouse', -60);
  await frames();
  expect(await events()).toBe(0);
  expect(await page.evaluate(() => getSelection()!.toString())).not.toBe('');
});

test('a mostly sideways drag is not a pull and leaves the page alone', async () => {
  await mount();
  await down('mouse');
  await move('mouse', 5, 40);
  await move('mouse', 12, 80);
  expect(await top()).toBe(0);
  // The browser keeps text selection: nothing blocks `selectstart`.
  const prevented = await page.evaluate(() => {
    const event = new Event('selectstart', { bubbles: true, cancelable: true });
    document.querySelector('#text')!.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  await up('mouse', 12);
});

test('mouse: not from an editable field, and a pull from the text before it works', async () => {
  await mount();
  await pull('mouse', 40, { hold: true, where: '#field' });
  expect(await top()).toBe(0);
  await up('mouse', 40);
  await pull('mouse', 40, { hold: true });
  expect(await top()).toBe(40);
  await up('mouse', 40);
});

test('mouse: not from a contenteditable element, nor from a select or textarea', async () => {
  await mount('', `<glass-scroll-view id="sv" aria-label="x" style="display: block; block-size: 200px"><div style="block-size: 800px"><div id="ce" contenteditable="true">edit</div><textarea id="ta" aria-label="t"></textarea><select id="se" aria-label="s"><option>a</option></select></div></glass-scroll-view>`);
  for (const where of ['#ce', '#ta', '#se']) {
    await pull('mouse', 40, { hold: true, where });
    expect(await top()).toBe(0);
    await up('mouse', 40);
  }
});

test('touch: a field does not stop the pull', async () => {
  await mount();
  await pull('touch', 40, { hold: true, where: '#field' });
  expect(await top()).toBe(40);
  await up('touch', 40);
});

test('mouse: not while the page has a text selection', async () => {
  await mount();
  await page.evaluate(() => getSelection()!.selectAllChildren(document.querySelector('#text')!));
  await pull('mouse', 40, { hold: true });
  expect(await top()).toBe(0);
  await up('mouse', 40);
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await pull('mouse', 40, { hold: true });
  expect(await top()).toBe(40);
  await up('mouse', 40);
});

test('mouse: once a pull started, text selection is blocked', async () => {
  await mount();
  await pull('mouse', 40, { hold: true });
  const prevented = await page.evaluate(() => {
    const event = new Event('selectstart', { bubbles: true, cancelable: true });
    document.querySelector('#text')!.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await up('mouse', 40);
});

test('mouse: a pull past the threshold refreshes', async () => {
  await mount();
  await pull('mouse', 90);
  expect(await refreshing()).toBe(true);
  expect(await events()).toBe(1);
});

test('disabled: no pull; refreshing from code still shows', async () => {
  await mount('disabled');
  await pull('touch', 90);
  await frames();
  expect(await top()).toBe(0);
  expect(await events()).toBe(0);
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = true;
    await rc.updateComplete;
  });
  await settledAt(64);
});

test('gestures="off": no pull, and the scroller keeps its own touch-action', async () => {
  await mount('gestures="off"');
  await pull('touch', 90);
  await frames();
  expect(await top()).toBe(0);
  expect(await events()).toBe(0);
  expect(await page.evaluate(() => (document.querySelector('#sv') as HTMLElement).style.touchAction)).toBe('');
});

test('turned off in the middle of a pull: the content goes back', async () => {
  await mount();
  await pull('touch', 40, { hold: true });
  expect(await top()).toBe(40);
  await page.evaluate(() => ((window as unknown as Win).rc().disabled = true));
  await settledAt(0);
  expect(await page.evaluate(() => (window as unknown as Win).rc().matches(':state(pulling)'))).toBe(false);
  await up('touch', 40);
  await frames();
  expect(await events()).toBe(0);
  expect(errors).toEqual([]);
});

test('touch-action: pan-x pan-down at the top, pan-x pan-y scrolled, overscroll contained, all restored on removal', async () => {
  await mount('', SCROLLER.replace('style="', 'style="touch-action: pan-y; overscroll-behavior-y: auto; '));
  await page.evaluate(() => ((window as unknown as Win).view = document.querySelector('#sv')));
  const read = () =>
    page.evaluate(() => {
      const view = (window as unknown as Win).view as HTMLElement;
      return [view.style.touchAction, view.style.overscrollBehaviorY];
    });
  // Firefox and WebKit have no `pan-down`: the scroller keeps `pan-x pan-y` there.
  const atTop = (await page.evaluate(() => CSS.supports('touch-action', 'pan-x pan-down'))) ? 'pan-x pan-down' : 'pan-x pan-y';
  expect(await read()).toEqual([atTop, 'contain']);
  await page.evaluate(() => ((document.querySelector('#sv') as HTMLElement).scrollTop = 50));
  await page.waitForFunction(() => (document.querySelector('#sv') as HTMLElement).style.touchAction === 'pan-x pan-y');
  await page.evaluate(() => ((document.querySelector('#sv') as HTMLElement).scrollTop = 0));
  await page.waitForFunction(
    (value) => (document.querySelector('#sv') as HTMLElement).style.touchAction === value,
    atTop,
  );
  await page.evaluate(() => (window as unknown as Win).rc().remove());
  expect(await read()).toEqual(['pan-y', 'auto']);
});

/** Sends a cancelable one-finger `touchmove` 5 px down from the press and reports `defaultPrevented`. */
function touchMoveDown(): Promise<boolean | 'unsupported'> {
  return page.evaluate(() => {
    if (typeof Touch === 'undefined' || typeof TouchEvent === 'undefined') return 'unsupported' as const;
    const target = document.querySelector('#text') as HTMLElement;
    try {
      const touch = new Touch({ identifier: 1, target, clientX: 50, clientY: 105 });
      const event = new TouchEvent('touchmove', {
        bubbles: true, composed: true, cancelable: true, touches: [touch], targetTouches: [touch], changedTouches: [touch],
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    } catch {
      return 'unsupported' as const; // WebKit desktop: `Touch` cannot be constructed.
    }
  });
}

test('the handoff cancels a downward touchmove at scroll top, so a browser without pan-down never pans', async () => {
  await context.close();
  await fresh({ hasTouch: true });
  await mount();
  await down('touch');
  const result = await touchMoveDown();
  if (result === 'unsupported') return;
  expect(result).toBe(true);
  await up('touch', 5);
});

test('the handoff leaves a downward touchmove alone when the scroller is scrolled down', async () => {
  await context.close();
  await fresh({ hasTouch: true });
  await mount();
  await page.evaluate(() => ((document.querySelector('#sv') as HTMLElement).scrollTop = 50));
  await frames();
  await down('touch');
  const result = await touchMoveDown();
  if (result === 'unsupported') return;
  expect(result).toBe(false);
  await up('touch', 5);
});

test('the first slotted element is the scroller when there is no scroll view', async () => {
  await mount('', '<div id="plain" style="overflow: auto; block-size: 100px"><div style="block-size: 400px">x</div></div>');
  const atTop = (await page.evaluate(() => CSS.supports('touch-action', 'pan-x pan-down'))) ? 'pan-x pan-down' : 'pan-x pan-y';
  expect(await page.evaluate(() => (document.querySelector('#plain') as HTMLElement).style.touchAction)).toBe(atTop);
});

/** Records the listeners added to and removed from the document, the control and its scroller, to see that none stay. */
async function trackListeners(): Promise<void> {
  await page.evaluate(() => {
    const live = new Map<string, number>();
    const w = window as unknown as Win;
    w.live = live;
    const key = (target: EventTarget, type: string, capture: boolean) => {
      const name = target === document ? 'document' : target === window ? 'window' : (target as Element).localName ?? 'other';
      return `${name}:${type}:${capture}`;
    };
    const flag = (options: unknown) => (typeof options === 'boolean' ? options : !!(options as AddEventListenerOptions | undefined)?.capture);
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const seen = new WeakMap<object, Set<string>>();
    EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
      if (listener && /^(pointer|touch|scroll|selectstart|dragstart|lostpointer|click)/.test(type)) {
        const id = key(this, type, flag(options));
        const set = seen.get(listener as object) ?? new Set<string>();
        if (!set.has(id)) {
          set.add(id);
          seen.set(listener as object, set);
          live.set(id, (live.get(id) ?? 0) + 1);
        }
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (this: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
      if (listener) {
        const id = key(this, type, flag(options));
        const set = seen.get(listener as object);
        if (set?.delete(id)) live.set(id, (live.get(id) ?? 1) - 1);
      }
      return remove.call(this, type, listener, options);
    };
  });
}

const liveListeners = (): Promise<Record<string, number>> =>
  page.evaluate(() => Object.fromEntries([...((window as unknown as Win).live as Map<string, number>)].filter(([id, count]) => count > 0 && (id.startsWith('document:') || id.startsWith('glass-refresh-control:')))));

test('removed in the middle of a pull: no error, no listener left, the scroller is restored', async () => {
  await trackListeners();
  await mount();
  await pull('touch', 40, { hold: true });
  expect(Object.keys(await liveListeners()).length).toBeGreaterThan(0);
  await page.evaluate(() => (window as unknown as Win).rc().remove());
  // The rest of the gesture arrives at nobody.
  await move('touch', 80);
  await up('touch', 80);
  await frames();
  expect(await events()).toBe(0);
  expect(errors).toEqual([]);
  expect(await liveListeners()).toEqual({});
  expect(await page.evaluate(() => (document.querySelector('#sv') as HTMLElement | null)?.style.touchAction ?? '')).toBe('');
});

test('removed while a waitUntil promise is pending: no error, nothing happens when it settles', async () => {
  await trackListeners();
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => event.waitUntil(new Promise((resolve) => (w.finish = resolve)));
  });
  await pull('touch', 90);
  await settledAt(64);
  await page.evaluate(() => (window as unknown as Win).rc().remove());
  expect(await liveListeners()).toEqual({});
  await page.evaluate(async () => {
    (window as unknown as { finish(): void }).finish();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(errors).toEqual([]);
  // The app owns `refreshing`: removal does not clear it, and the late promise does not either.
  expect(await page.evaluate(() => (document.querySelector('glass-refresh-control') as Rc | null)?.refreshing ?? 'gone')).toBe('gone');
  expect(await events()).toBe(1);
});

test('moved in the DOM while a waitUntil promise is pending: the refresh still ends when it settles', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => event.waitUntil(new Promise((resolve) => (w.finish = resolve)));
  });
  await pull('touch', 90);
  await settledAt(64);
  // Moved: out and back in at once.
  await page.evaluate(() => {
    const rc = (window as unknown as Win).rc();
    const parent = rc.parentElement!;
    rc.remove();
    parent.append(rc);
  });
  await page.evaluate(async () => (window as unknown as Win).rc().updateComplete);
  expect(await refreshing()).toBe(true);
  await page.evaluate(() => (window as unknown as { finish(): void }).finish());
  await page.waitForFunction(() => !(window as unknown as Win).rc().refreshing);
  await settledAt(0);
  expect(errors).toEqual([]);
  expect(await events()).toBe(1);
});

test('a promise that settles while the control is out of the document ends the refresh when it is back', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as Win;
    w.onRefresh = (event) => event.waitUntil(new Promise((resolve) => (w.finish = resolve)));
  });
  await pull('touch', 90);
  await settledAt(64);
  await page.evaluate(async () => {
    const w = window as unknown as Win & { parked: HTMLElement; home: HTMLElement };
    w.parked = w.rc();
    w.home = w.parked.parentElement!;
    w.parked.remove();
    (w as unknown as { finish(): void }).finish();
    await new Promise((resolve) => setTimeout(resolve, 50));
    w.home.append(w.parked);
    await (w.parked as Rc).updateComplete;
  });
  expect(await refreshing()).toBe(false);
  await settledAt(0);
  expect(errors).toEqual([]);
});

test('a control that is removed and added again places its content from refreshing', async () => {
  await mount('refreshing');
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    const parent = rc.parentElement!;
    rc.remove();
    parent.append(rc);
    await rc.updateComplete;
  });
  await settledAt(64);
  await pull('touch', 40, { hold: true });
  expect(await top()).toBe(64);
  await up('touch', 40);
});

test('Reduce Motion: the drag still follows the pointer, the release jumps', async () => {
  await context.close();
  await fresh({ reducedMotion: 'reduce' });
  await mount();
  await pull('touch', 30, { hold: true });
  expect(await top()).toBe(30);
  // The release jumps back at once (no spring): the content is at 0 right after the pointer went up.
  await up('touch', 30);
  expect(await top()).toBe(0);
  await pull('touch', 90);
  expect(await top()).toBe(64);
  expect(await refreshing()).toBe(true);
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    rc.refreshing = false;
    await rc.updateComplete;
  });
  expect(await top()).toBe(0);
});

test('motion="none": the same jumps', async () => {
  await mount('motion="none"');
  await pull('touch', 30, { hold: true });
  expect(await top()).toBe(30);
  await up('touch', 30);
  expect(await top()).toBe(0);
});

test('attributes removed or set to null never crash an update', async () => {
  await mount('refreshing disabled gestures="off" motion="none"');
  await page.evaluate(async () => {
    const rc = (window as unknown as Win).rc();
    for (const name of ['refreshing', 'disabled', 'gestures', 'motion']) rc.removeAttribute(name);
    await rc.updateComplete;
    (rc as unknown as Record<string, unknown>).refreshing = null;
    (rc as unknown as Record<string, unknown>).disabled = null;
    await rc.updateComplete;
    for (const name of ['refreshing', 'disabled']) {
      rc.setAttribute(name, '');
      rc.removeAttribute(name);
    }
    await rc.updateComplete;
  });
  await settledAt(0);
  expect(await refreshing()).toBe(false);
  expect(await busy()).toBe(null);
  // And it still pulls.
  await pull('touch', 90);
  expect(await refreshing()).toBe(true);
  expect(errors).toEqual([]);
});

test('an empty control (nothing slotted) does not fail', async () => {
  await mount('', '');
  await pull('touch', 90, { where: 'glass-refresh-control' });
  expect(await events()).toBe(1);
  expect(errors).toEqual([]);
});
