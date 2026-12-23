// Runs the popover layer (G15a) in a real browser: focus, dismissal, anchor positioning, the sheet and the events.
// Needs the Playwright browser (see test:browser). BROWSER=webkit or BROWSER=firefox runs the same tests in that engine
// (browser floor, D: Q21). Every test gets a fresh page and context, so each one runs on its own.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassPopoverTest } from './popover-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

let ready: Promise<void> | undefined;
const setup = (): Promise<void> => (ready ??= launch());

async function launch(): Promise<void> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./popover-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

/** Opens a fresh page that counts the calls a side-effect-free import must not make, and the events the code dispatches. */
async function open(options: BrowserContextOptions = {}): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    window.__dispatched = [];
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
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
    const dispatch = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, event: Event) {
      window.__dispatched.push(`${event.type}${event instanceof CustomEvent ? ':custom' : ''}`);
      return dispatch.call(this, event);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

const TEST_TIMEOUT_MS = 30_000;

/** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
const test = (name: string, run: () => Promise<void>, options: BrowserContextOptions = {}): void => {
  bunTest(
    name,
    async () => {
      await open(options);
      try {
        await run();
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

// No afterAll that closes `browser`: Bun runs several test files in one process (see listbox.test.ts).

/** Defines the fixture elements and puts markup on the page. */
async function mount(markup: string): Promise<void> {
  await page.evaluate((html) => {
    window.glassPopover.define();
    document.body.innerHTML = html;
  }, markup);
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest | null)?.updateComplete);
}

/** An invoker, a popover with one button, and something outside and after. */
function basic(attrs = '', inner = '<button id="in">Inside</button>'): string {
  return `<div style="padding:60px 60px 200px">
    <button id="inv" commandfor="p" command="toggle-popover">Open</button>
    <glass-popover-test id="p" ${attrs}><span>Content</span> ${inner}</glass-popover-test>
    <div id="outside" style="margin-top:300px;width:200px;height:50px">Outside</div>
    <button id="after">After</button>
  </div>`;
}

const isOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('p')!.matches(':popover-open'));
const activeId = (): Promise<string | null> => page.evaluate(() => document.activeElement?.id ?? null);

/** Waits until the popover has no running transition, so its box is final. */
const settled = (): Promise<unknown> =>
  page.waitForFunction(() => document.getElementById('p')!.getAnimations().length === 0 && document.getElementById('p')!.getBoundingClientRect().width > 0);

/** Focuses the invoker and clicks it. The click opens the popover and the invoker keeps focus. */
async function openByClick(): Promise<void> {
  await page.focus('#inv');
  await page.click('#inv');
  await page.waitForFunction(() => document.getElementById('p')!.matches(':popover-open'));
}

// Q24

test('importing the popover module registers, listens, queries and dispatches nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    listeners: window.__listenerCalls,
    dispatched: window.__dispatched,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [], dispatched: [] });
  expect(await page.evaluate(() => customElements.get('glass-popover-test') === undefined)).toBe(true);
});

// Focus

test('focus: click opens, Tab goes into the popover, Shift+Tab goes back, Esc closes and returns focus to the invoker', async () => {
  await mount(basic());
  await openByClick();
  expect(await activeId()).toBe('inv');
  await page.keyboard.press('Tab');
  expect(await activeId()).toBe('in');
  await page.keyboard.press('Shift+Tab');
  expect(await activeId()).toBe('inv');
  await page.keyboard.press('Tab');
  expect(await activeId()).toBe('in');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  expect(await activeId()).toBe('inv');
});

test('focus: an autofocus child gets focus on open and Esc returns focus to the invoker', async () => {
  await mount(basic('', '<button id="first">First</button><button id="af" autofocus>Auto</button>'));
  await openByClick();
  expect(await activeId()).toBe('af');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  expect(await activeId()).toBe('inv');
});

// Dismissal

test('dismissal: Esc and a click outside close, a click inside does not', async () => {
  await mount(basic());
  await openByClick();
  await settled();
  await page.click('#in');
  expect(await isOpen()).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await openByClick();
  await settled();
  await page.click('#outside');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  expect(await isOpen()).toBe(false);
});

test('dismissal: a manual popover is not light dismissed', async () => {
  await mount(basic('popover-mode="manual"'));
  expect(await page.evaluate(() => document.getElementById('p')!.getAttribute('popover'))).toBe('manual');
  await openByClick();
  await settled();
  await page.click('#outside');
  await page.keyboard.press('Escape');
  expect(await isOpen()).toBe(true);
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.hide());
  expect(await isOpen()).toBe(false);
});

test('dismissal: an app-set popover attribute wins over the mode', async () => {
  await mount(basic('popover="manual"'));
  expect(await page.evaluate(() => document.getElementById('p')!.getAttribute('popover'))).toBe('manual');
});

// Anchor

/** The `anchor-name` list of an element and the `position-anchor` of the popover. */
const names = (): Promise<{ anchorName: string; positionAnchor: string }> =>
  page.evaluate(() => ({
    anchorName: getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name'),
    positionAnchor: getComputedStyle(document.getElementById('p')!).getPropertyValue('position-anchor'),
  }));

test('anchor: position-anchor is the name on the invoker, the popover sits below it and the name goes on close', async () => {
  await mount(basic());
  expect(await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.presentation)).toBe('popover');
  await openByClick();
  await settled();
  const now = await names();
  expect(now.positionAnchor).toMatch(/^--glass-popover-anchor-\d+$/);
  expect(now.anchorName).toBe(now.positionAnchor);
  const state = await page.evaluate(() => {
    const popover = document.getElementById('p') as GlassPopoverTest;
    const anchor = document.getElementById('inv')!.getBoundingClientRect();
    const box = popover.getBoundingClientRect();
    return {
      isInvoker: popover.layer.anchor === document.getElementById('inv'),
      open: popover.layer.open,
      below: box.top >= anchor.bottom - 0.5,
      centred: Math.abs(box.left + box.width / 2 - (anchor.left + anchor.width / 2)) < 2,
    };
  });
  expect(state).toEqual({ isInvoker: true, open: true, below: true, centred: true });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // The `toggle` event that releases the name comes a task after the popover closed.
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === 'none');
  expect((await names()).anchorName).toBe('none');
  expect((await names()).positionAnchor).toMatch(/^--glass-popover-anchor-\d+$/);
});

test('anchor: placement top puts the popover above the anchor', async () => {
  await mount(
    `<div style="padding:400px 60px 60px"><button id="inv" commandfor="p" command="toggle-popover">Open</button>
     <glass-popover-test id="p" placement="top"><span>Content</span></glass-popover-test></div>`,
  );
  await openByClick();
  await settled();
  expect(
    await page.evaluate(() => document.getElementById('p')!.getBoundingClientRect().bottom <= document.getElementById('inv')!.getBoundingClientRect().top + 0.5),
  ).toBe(true);
});

// S19 point anchor: show({ at }) opens at a viewport point or rectangle. The window is 1024 x 768, the box 200 x 100, the margin 8.

const POINT_BOX = '<glass-popover-test id="p" style="width:200px;height:100px;box-sizing:border-box"><span>Content</span></glass-popover-test>';

/** Opens the popover at `at` (a point or a rectangle) and waits for the motion to end. */
async function openAt(at: { x: number; y: number } | { left: number; top: number; width: number; height: number }): Promise<void> {
  await page.evaluate((target) => {
    const where = 'x' in target ? target : new DOMRect(target.left, target.top, target.width, target.height);
    (document.getElementById('p') as GlassPopoverTest).layer.show({ at: where });
  }, at);
  await settled();
}

const boxOf = (): Promise<{ left: number; top: number; right: number; bottom: number; anchored: boolean; point: boolean; origin: string }> =>
  page.evaluate(() => {
    const el = document.getElementById('p')!;
    const box = el.getBoundingClientRect();
    return {
      left: box.left,
      top: box.top,
      right: box.right,
      bottom: box.bottom,
      anchored: el.hasAttribute('data-glass-anchored'),
      point: el.hasAttribute('data-glass-point'),
      // Firefox writes the origin back with its third (z) value.
      origin: el.style.transformOrigin.split(' ').slice(0, 2).join(' '),
    };
  });

test('point: opens below the point with its inline-start edge on it, with no anchor', async () => {
  await mount(POINT_BOX);
  await openAt({ x: 300, y: 200 });
  const box = await boxOf();
  expect(box.left).toBeCloseTo(300, 0);
  expect(box.top).toBeCloseTo(200, 0);
  expect(box.anchored).toBe(false);
  expect(box.point).toBe(true);
  // The open motion grows from the point: the corner of the box.
  expect(box.origin).toBe('0px 0px');
  expect(await isOpen()).toBe(true);
});

test('point: flips left and up when the box does not fit at the right and bottom edge', async () => {
  await mount(POINT_BOX);
  await openAt({ x: 1000, y: 750 });
  const box = await boxOf();
  expect(box.right).toBeCloseTo(1000, 0);
  expect(box.bottom).toBeCloseTo(750, 0);
  expect(box.left).toBeCloseTo(800, 0);
  expect(box.top).toBeCloseTo(650, 0);
  // The origin is still the point: the bottom right corner of the box.
  expect(box.origin).toBe('200px 100px');
});

test('point: flips on one axis only, and keeps the window margin when neither side fits', async () => {
  await mount(`<glass-popover-test id="p" style="width:200px;height:100px;box-sizing:border-box"><span>Content</span></glass-popover-test>`);
  await openAt({ x: 1000, y: 100 });
  const sideways = await boxOf();
  expect(sideways.right).toBeCloseTo(1000, 0);
  expect(sideways.top).toBeCloseTo(100, 0);
  await page.evaluate(() => document.getElementById('p')!.hidePopover());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // A point at the very edge of the window: the box is kept 8 px inside it.
  await openAt({ x: 1023, y: 767 });
  const edge = await boxOf();
  expect(edge.right).toBeLessThanOrEqual(1024 - 8 + 0.5);
  expect(edge.bottom).toBeLessThanOrEqual(768 - 8 + 0.5);
});

test('point: a rectangle (a selection) opens below it, and above it with placement top, flipping when needed', async () => {
  await mount(POINT_BOX);
  await openAt({ left: 300, top: 200, width: 100, height: 20 });
  const below = await boxOf();
  expect(below.left).toBeCloseTo(300, 0);
  expect(below.top).toBeCloseTo(220, 0);
  await page.evaluate(() => document.getElementById('p')!.hidePopover());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // No room below the rectangle: the box goes above it.
  await openAt({ left: 300, top: 700, width: 100, height: 20 });
  const flipped = await boxOf();
  expect(flipped.bottom).toBeCloseTo(700, 0);
  await page.evaluate(() => document.getElementById('p')!.hidePopover());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('p')!.setAttribute('placement', 'top'));
  await openAt({ left: 300, top: 400, width: 100, height: 20 });
  const above = await boxOf();
  expect(above.bottom).toBeCloseTo(400, 0);
});

test('point: in right-to-left text the box opens toward inline-start of the point and flips to the right at the left edge', async () => {
  await mount(`<div dir="rtl">${POINT_BOX}</div>`);
  await openAt({ x: 500, y: 200 });
  const start = await boxOf();
  expect(start.right).toBeCloseTo(500, 0);
  expect(start.left).toBeCloseTo(300, 0);
  expect(start.origin).toBe('200px 0px');
  await page.evaluate(() => document.getElementById('p')!.hidePopover());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await openAt({ x: 50, y: 200 });
  const flipped = await boxOf();
  expect(flipped.left).toBeCloseTo(50, 0);
});

test('point: the position is fixed in the window, a scroll does not move it', async () => {
  await mount(`<div style="height:3000px">${POINT_BOX}</div>`);
  await page.evaluate(() => scrollTo(0, 400));
  await openAt({ x: 300, y: 200 });
  await page.evaluate(() => scrollTo(0, 900));
  const box = await boxOf();
  expect(box.left).toBeCloseTo(300, 0);
  expect(box.top).toBeCloseTo(200, 0);
});

test('point: a later open next to an element drops the point position, and the invoker `source` is kept', async () => {
  await mount(`<button id="inv" style="margin:100px">Open</button>${POINT_BOX}`);
  await page.evaluate(() => {
    const invoker = document.getElementById('inv')!;
    (document.getElementById('p') as GlassPopoverTest).layer.show({ at: { x: 700, y: 300 }, source: invoker });
  });
  await settled();
  expect((await boxOf()).left).toBeCloseTo(700, 0);
  await page.evaluate(() => document.getElementById('p')!.hidePopover());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.show(document.getElementById('inv')!));
  await settled();
  const box = await boxOf();
  expect(box.point).toBe(false);
  expect(box.anchored).toBe(true);
  expect(await page.evaluate(() => document.getElementById('p')!.style.left)).toBe('');
  expect(box.top).toBeGreaterThanOrEqual(100);
});

test('anchor: the name is added to an existing anchor-name list and the list comes back after close', async () => {
  await mount(basic());
  await page.evaluate(() => {
    document.getElementById('inv')!.style.setProperty('anchor-name', '--mine');
  });
  await openByClick();
  expect((await names()).anchorName).toMatch(/^--mine, --glass-popover-anchor-\d+$/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === '--mine');
  expect((await names()).anchorName).toBe('--mine');
});

test('anchor: the anchor option and show(anchor) pick the anchor', async () => {
  await mount(
    `<div style="padding:60px">
       <button id="inv" commandfor="p" command="toggle-popover">Invoker</button>
       <div id="explicit" style="margin-top:20px">Explicit</div>
       <div id="other" style="margin-top:20px">Other</div>
       <glass-popover-explicit id="p"><span>Content</span></glass-popover-explicit>
       <glass-popover-test id="q"><span>Content</span></glass-popover-test>
     </div>`,
  );
  const result = await page.evaluate(async () => {
    const explicit = document.getElementById('p') as unknown as GlassPopoverTest;
    const shown = document.getElementById('q') as GlassPopoverTest;
    await Promise.all([explicit.updateComplete, shown.updateComplete]);
    // The option wins over the invoker and over show().
    explicit.layer.show(document.getElementById('other')!);
    const explicitAnchor = explicit.layer.anchor === document.getElementById('explicit');
    const explicitName = getComputedStyle(document.getElementById('explicit')!).getPropertyValue('anchor-name');
    explicit.layer.hide();
    // The `toggle` event that releases the anchor comes a task later.
    await new Promise((resolve) => setTimeout(resolve, 100));
    // show(anchor) is used once.
    shown.layer.show(document.getElementById('other')!);
    const shownAnchor = shown.layer.anchor === document.getElementById('other');
    const shownName = getComputedStyle(document.getElementById('other')!).getPropertyValue('anchor-name');
    const position = getComputedStyle(shown).getPropertyValue('position-anchor');
    shown.layer.hide();
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { explicitAnchor, explicitName: explicitName.startsWith('--glass-popover-anchor-'), shownAnchor, shownName, position, shownAfter: shown.layer.anchor };
  });
  expect(result.explicitAnchor).toBe(true);
  expect(result.explicitName).toBe(true);
  expect(result.shownAnchor).toBe(true);
  expect(result.shownName).toBe(result.position);
  expect(result.shownAfter).toBe(null);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('other')!).getPropertyValue('anchor-name'))).toBe('none');
});

test('anchor: without an anchor position-anchor is still set and the popover is centred', async () => {
  await mount(`<glass-popover-test id="p"><span>Content</span></glass-popover-test>`);
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.show());
  await settled();
  const result = await page.evaluate(() => {
    const el = document.getElementById('p')!;
    const box = el.getBoundingClientRect();
    return {
      position: getComputedStyle(el).getPropertyValue('position-anchor'),
      centred: Math.abs(box.left + box.width / 2 - innerWidth / 2) < 2 && Math.abs(box.top + box.height / 2 - innerHeight / 2) < 2,
    };
  });
  expect(result.position).toMatch(/^--glass-popover-anchor-\d+$/);
  expect(result.centred).toBe(true);
});

test('anchor: two popovers on one anchor keep their names when they close in the order they opened', async () => {
  await mount(
    `<div style="padding:60px"><button id="inv">Anchor</button>
     <glass-popover-test id="p" popover-mode="manual"><span>One</span></glass-popover-test>
     <glass-popover-test id="q" popover-mode="manual"><span>Two</span></glass-popover-test></div>`,
  );
  await page.evaluate(async () => {
    const q = document.getElementById('q') as GlassPopoverTest;
    await q.updateComplete;
    (document.getElementById('inv')!.style as CSSStyleDeclaration).setProperty('anchor-name', '--mine');
  });
  const read = (): Promise<{ list: string[]; p: string; q: string }> =>
    page.evaluate(() => ({
      list: getComputedStyle(document.getElementById('inv')!)
        .getPropertyValue('anchor-name')
        .split(',')
        .map((name) => name.trim()),
      p: getComputedStyle(document.getElementById('p')!).getPropertyValue('position-anchor'),
      q: getComputedStyle(document.getElementById('q')!).getPropertyValue('position-anchor'),
    }));
  await page.evaluate(() => {
    const inv = document.getElementById('inv')!;
    (document.getElementById('p') as GlassPopoverTest).layer.show(inv);
    (document.getElementById('q') as GlassPopoverTest).layer.show(inv);
  });
  const both = await read();
  expect(both.list).toEqual(['--mine', both.p, both.q]);
  // The first one closes first. Its `toggle` event comes a task later; the second keeps its name.
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => !getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name').includes(getComputedStyle(document.getElementById('p')!).getPropertyValue('position-anchor')));
  const afterFirst = await read();
  expect(afterFirst.list).toEqual(['--mine', afterFirst.q]);
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === '--mine');
  // Closing in the opposite order works the same.
  await page.evaluate(() => {
    const inv = document.getElementById('inv')!;
    (document.getElementById('p') as GlassPopoverTest).layer.show(inv);
    (document.getElementById('q') as GlassPopoverTest).layer.show(inv);
    (document.getElementById('q') as GlassPopoverTest).layer.hide();
  });
  await page.waitForFunction(() => {
    const list = getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name').split(',');
    return list.length === 2;
  });
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === '--mine');
});

test('anchor: a cancelled open or a custom command does not leave the old invoker for the next show()', async () => {
  await mount(`<div style="padding:60px">
    <button id="inv" commandfor="p" command="toggle-popover">Open</button>
    <button id="custom" commandfor="p" command="--custom">Custom</button>
    <glass-popover-test id="p"><span>Content</span></glass-popover-test></div>`);
  const plainShow = (): Promise<{ anchor: boolean; invName: string; customName: string; open: boolean }> =>
    page.evaluate(async () => {
      const popover = document.getElementById('p') as GlassPopoverTest;
      popover.layer.show();
      const state = {
        anchor: popover.layer.anchor !== null,
        invName: getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name'),
        customName: getComputedStyle(document.getElementById('custom')!).getPropertyValue('anchor-name'),
        open: popover.layer.open,
      };
      popover.layer.hide();
      await new Promise((resolve) => setTimeout(resolve, 100));
      return state;
    });
  // A `beforetoggle` listener of the app cancels the open that the button asked for.
  await page.evaluate(() => {
    const popover = document.getElementById('p')!;
    (window as unknown as { __cancel: boolean }).__cancel = true;
    popover.addEventListener('beforetoggle', (event) => {
      if ((window as unknown as { __cancel: boolean }).__cancel && (event as ToggleEvent).newState === 'open') event.preventDefault();
    });
  });
  await page.click('#inv');
  expect(await isOpen()).toBe(false);
  await page.evaluate(() => ((window as unknown as { __cancel: boolean }).__cancel = false));
  expect(await plainShow()).toEqual({ anchor: false, invName: 'none', customName: 'none', open: true });
  // A custom command that targets the host does not open it, and the button is not an anchor later.
  await page.click('#custom');
  expect(await isOpen()).toBe(false);
  expect(await plainShow()).toEqual({ anchor: false, invName: 'none', customName: 'none', open: true });
  // show(anchor) is for one open: a cancelled one does not keep it either.
  await page.evaluate(() => ((window as unknown as { __cancel: boolean }).__cancel = true));
  await page.evaluate(() => {
    try {
      (document.getElementById('p') as GlassPopoverTest).layer.show(document.getElementById('inv')!);
    } catch {}
  });
  await page.evaluate(() => ((window as unknown as { __cancel: boolean }).__cancel = false));
  expect(await isOpen()).toBe(false);
  expect(await plainShow()).toEqual({ anchor: false, invName: 'none', customName: 'none', open: true });
});

test('anchor: names copied from a stylesheet leave the inline list when the last popover on the anchor closes', async () => {
  await mount(
    `<style>#inv { anchor-name: --sheet; }</style>
     <div style="padding:60px"><button id="inv">Anchor</button>
     <glass-popover-test id="p" popover-mode="manual"><span>One</span></glass-popover-test>
     <glass-popover-test id="q" popover-mode="manual"><span>Two</span></glass-popover-test></div>`,
  );
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).updateComplete);
  const state = (): Promise<{ inline: string; computed: string }> =>
    page.evaluate(() => {
      const inv = document.getElementById('inv')!;
      return { inline: inv.style.getPropertyValue('anchor-name'), computed: getComputedStyle(inv).getPropertyValue('anchor-name') };
    });
  for (const order of [['p', 'q'], ['q', 'p']] as const) {
    await page.evaluate(() => {
      const inv = document.getElementById('inv')!;
      (document.getElementById('p') as GlassPopoverTest).layer.show(inv);
      (document.getElementById('q') as GlassPopoverTest).layer.show(inv);
    });
    expect((await state()).computed.split(',').length).toBe(3);
    await page.evaluate((id) => (document.getElementById(id) as GlassPopoverTest).layer.hide(), order[0]);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name').split(',').length === 2);
    // One popover is left: the stylesheet name is still on the anchor.
    expect((await state()).computed).toContain('--sheet');
    await page.evaluate((id) => (document.getElementById(id) as GlassPopoverTest).layer.hide(), order[1]);
    await page.waitForFunction(() => document.getElementById('inv')!.style.getPropertyValue('anchor-name') === '');
    expect(await state()).toEqual({ inline: '', computed: '--sheet' });
  }
});

test('anchor: a cancelled command event does not leave the button for the next show()', async () => {
  await mount(basic());
  await page.evaluate(() => {
    document.getElementById('p')!.addEventListener('command', (event) => event.preventDefault());
  });
  await page.click('#inv');
  expect(await isOpen()).toBe(false);
  const result = await page.evaluate(() => {
    const popover = document.getElementById('p') as GlassPopoverTest;
    popover.layer.show();
    return { anchor: popover.layer.anchor, name: getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name'), open: popover.layer.open };
  });
  expect(result).toEqual({ anchor: null, name: 'none', open: true });
});

const CONTAINER = 'container: glass-layout / inline-size';

/** A popover in a container of the given width, with the attributes on the popover. */
const inContainer = (width: number, attrs = ''): string =>
  `<div style="${CONTAINER}; width:${width}px"><button id="inv" commandfor="p" command="toggle-popover">Open</button>
   <glass-popover-test id="p" ${attrs}><span>Content</span></glass-popover-test></div>`;

const presentation = (): Promise<{ live: string; attribute: string | null }> =>
  page.evaluate(() => {
    const popover = document.getElementById('p') as GlassPopoverTest;
    return { live: popover.layer.presentation, attribute: popover.getAttribute('data-glass-presentation') };
  });

test('sheetBy: a wide window with a narrow container is a popover by default and a sheet with container', async () => {
  await mount(inContainer(300));
  expect((await presentation()).live).toBe('popover');
  await openByClick();
  expect((await presentation()).attribute).toBe('popover');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // The attribute.
  await mount(inContainer(300, 'sheet-by="container"'));
  expect((await presentation()).live).toBe('sheet');
  await openByClick();
  expect((await presentation()).attribute).toBe('sheet');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // configure(), on every level but the component.
  await mount(inContainer(300));
  await page.evaluate(() => window.glassPopover.configure({ sheetBy: 'container' }));
  expect((await presentation()).live).toBe('sheet');
  await page.evaluate(() => document.getElementById('p')!.setAttribute('sheet-by', 'window'));
  expect((await presentation()).live).toBe('popover');
});

test(
  'sheetBy: a narrow window is a sheet by default, also in a wide container; container follows the container',
  async () => {
    await mount(inContainer(900));
    expect((await presentation()).live).toBe('sheet');
    await openByClick();
    expect((await presentation()).attribute).toBe('sheet');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
    await mount(inContainer(900, 'sheet-by="container"'));
    expect((await presentation()).live).toBe('popover');
  },
  { viewport: { width: 400, height: 700 } },
);

test('lifecycle: a popover that is removed gives its anchor name back and works again when it is added again', async () => {
  await mount(basic());
  await openByClick();
  await settled();
  expect((await names()).anchorName).toBe((await names()).positionAnchor);
  await page.evaluate(() => {
    const popover = document.getElementById('p')!;
    (window as unknown as { __popover: Element }).__popover = popover;
    popover.remove();
  });
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name'))).toBe('none');
  await page.evaluate(() => document.body.firstElementChild!.append((window as unknown as { __popover: Element }).__popover));
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).updateComplete);
  expect(await isOpen()).toBe(false);
  await openByClick();
  await settled();
  const now = await names();
  expect(now.anchorName).toBe(now.positionAnchor);
  // One listener set: a second click closes it and the name goes.
  await page.click('#inv');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === 'none');
});

test('nested: a popover opened from inside another one has its own anchor, and Esc closes the inner one first', async () => {
  await mount(`<div style="padding:60px">
    <button id="inv" commandfor="p" command="toggle-popover">Open</button>
    <glass-popover-test id="p"><button id="inner" commandfor="q" command="toggle-popover">More</button>
      <glass-popover-test id="q"><button id="deep">Deep</button></glass-popover-test>
    </glass-popover-test></div>`);
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).updateComplete);
  await openByClick();
  await settled();
  await page.click('#inner');
  await page.waitForFunction(() => document.getElementById('q')!.matches(':popover-open'));
  const state = await page.evaluate(() => {
    const name = (id: string) => getComputedStyle(document.getElementById(id)!).getPropertyValue('anchor-name');
    const position = (id: string) => getComputedStyle(document.getElementById(id)!).getPropertyValue('position-anchor');
    return {
      outerOpen: document.getElementById('p')!.matches(':popover-open'),
      invName: name('inv') === position('p'),
      innerName: name('inner') === position('q'),
      distinct: position('p') !== position('q'),
      anchors: [(document.getElementById('p') as GlassPopoverTest).layer.anchor?.id, (document.getElementById('q') as GlassPopoverTest).layer.anchor?.id],
    };
  });
  expect(state).toEqual({ outerOpen: true, invName: true, innerName: true, distinct: true, anchors: ['inv', 'inner'] });
  await settled();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('q')!.matches(':popover-open'));
  expect(await isOpen()).toBe(true);
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inner')!).getPropertyValue('anchor-name') === 'none');
  expect((await names()).anchorName).toBe((await names()).positionAnchor);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name') === 'none');
});

test('anchor: an invoker inside a shadow root anchors a popover in the same shadow root', async () => {
  await mount('<div id="host" style="padding:60px"></div>');
  await page.evaluate(async () => {
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
    root.innerHTML = `<button id="inv" commandfor="p" command="toggle-popover">Open</button>
      <glass-popover-test id="p"><span>Content</span></glass-popover-test>`;
    await (root.getElementById('p') as unknown as GlassPopoverTest).updateComplete;
  });
  await page.click('#host >> #inv');
  await page.waitForFunction(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.matches(':popover-open'));
  const result = await page.evaluate(() => {
    const root = document.getElementById('host')!.shadowRoot!;
    const popover = root.getElementById('p') as unknown as GlassPopoverTest;
    const inv = root.getElementById('inv')!;
    const anchor = getComputedStyle(inv).getPropertyValue('anchor-name');
    const position = getComputedStyle(popover).getPropertyValue('position-anchor');
    return {
      isInvoker: popover.layer.anchor === inv,
      named: anchor === position && position.startsWith('--glass-popover-anchor-'),
      below: popover.getBoundingClientRect().top >= inv.getBoundingClientRect().bottom - 0.5,
    };
  });
  expect(result).toEqual({ isInvoker: true, named: true, below: true });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('host')!.shadowRoot!.getElementById('inv')!).getPropertyValue('anchor-name') === 'none');
});

// Sheet

test(
  'sheet: at compact width the popover is a full-width sheet at the bottom and position-anchor stays set',
  async () => {
    await mount(basic());
    expect(await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.presentation)).toBe('sheet');
    await openByClick();
    await settled();
    const sheet = await page.evaluate(() => {
      const el = document.getElementById('p') as GlassPopoverTest;
      const box = el.getBoundingClientRect();
      return {
        width: box.width,
        left: box.left,
        bottom: box.bottom,
        innerWidth,
        innerHeight,
        presentation: el.layer.presentation,
        positionAnchor: getComputedStyle(el).getPropertyValue('position-anchor'),
      };
    });
    expect(sheet.width).toBe(sheet.innerWidth);
    expect(sheet.left).toBe(0);
    expect(sheet.bottom).toBe(sheet.innerHeight);
    expect(sheet.presentation).toBe('sheet');
    expect(sheet.positionAnchor).toMatch(/^--glass-popover-anchor-\d+$/);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForFunction(() => (document.getElementById('p') as GlassPopoverTest).layer.presentation === 'popover');
    await openByClick();
    await settled();
    const regular = await page.evaluate(() => {
      const box = document.getElementById('p')!.getBoundingClientRect();
      return { fullWidth: box.width === innerWidth, bottomEdge: box.bottom === innerHeight };
    });
    expect(regular).toEqual({ fullWidth: false, bottomEdge: false });
  },
  { viewport: { width: 400, height: 700 } },
);

// Native events only

test('events: opening and closing dispatch nothing from script and no custom event', async () => {
  await mount(basic());
  await page.evaluate(() => {
    window.__dispatched = [];
    const seen: string[] = [];
    for (const type of ['beforetoggle', 'toggle', 'command']) document.getElementById('p')!.addEventListener(type, () => seen.push(type));
    (window as unknown as { __seen: string[] }).__seen = seen;
  });
  await openByClick();
  await settled();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.toggle());
  await page.evaluate(() => (document.getElementById('p') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  const result = await page.evaluate(() => ({ dispatched: window.__dispatched, seen: (window as unknown as { __seen: string[] }).__seen }));
  expect(result.dispatched).toEqual([]);
  // The browser fired its own events: command, beforetoggle and toggle.
  expect(result.seen).toContain('command');
  expect(result.seen).toContain('beforetoggle');
  expect(result.seen).toContain('toggle');
});

// Reduce Motion

/** The properties the popover transitions, while open. */
const transitioned = (): Promise<string> => page.evaluate(() => getComputedStyle(document.getElementById('p')!).transitionProperty);

test('motion: full motion transitions scale and translate', async () => {
  await mount(basic());
  await openByClick();
  const list = await transitioned();
  expect(list).toContain('scale');
  expect(list).toContain('opacity');
});

test(
  'motion: Reduce Motion keeps the fade and drops the movement',
  async () => {
    await mount(basic());
    await openByClick();
    const list = await transitioned();
    expect(list).toContain('opacity');
    expect(list).not.toContain('scale');
    expect(list).not.toContain('translate');
    expect(list).not.toContain('transform');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  },
  { reducedMotion: 'reduce' },
);

test('motion: motion="reduced" on the host drops the movement', async () => {
  await mount(basic('motion="reduced"'));
  await openByClick();
  expect(await transitioned()).not.toContain('scale');
  expect(await transitioned()).toContain('opacity');
});

test('motion: motion="none" drops the transition', async () => {
  await mount(basic('motion="none"'));
  await openByClick();
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('p')!).transitionDuration)).toBe('0s');
});

test('motion: the global motion setting reaches the layer, and motion="full" wins over the OS preference', async () => {
  await mount(basic());
  await page.evaluate(() => window.glassPopover.configure({ motion: 'reduced' }));
  await openByClick();
  expect(await transitioned()).not.toContain('scale');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('p')!.setAttribute('motion', 'full'));
  await openByClick();
  expect(await transitioned()).toContain('scale');
}, { reducedMotion: 'reduce' });

// Script-opened popovers, cancelled commands

/** A popover `p` with a button `inner` in it, and a popover `q` and `r` next to it (not nested in its DOM). */
const submenu = (): string => `<div style="padding:60px">
  <button id="inv" commandfor="p" command="toggle-popover">Open</button>
  <glass-popover-test id="p"><button id="inner">More</button>
    <svg id="icon" width="20" height="20"><circle cx="10" cy="10" r="8"></circle></svg>
    <span id="explicit">Explicit</span></glass-popover-test>
  <glass-popover-test id="q"><button id="deep">Deep</button></glass-popover-test>
  <glass-popover-explicit id="r"><button id="deeper">Deeper</button></glass-popover-explicit>
</div>`;

const openState = (): Promise<{ p: boolean; q: boolean; r: boolean }> =>
  page.evaluate(() => ({
    p: document.getElementById('p')!.matches(':popover-open'),
    q: document.getElementById('q')!.matches(':popover-open'),
    r: document.getElementById('r')!.matches(':popover-open'),
  }));

test('script: show(anchor) and toggle(anchor) from inside another popover keep that popover open', async () => {
  await mount(submenu());
  await page.evaluate(() => Promise.all(['q', 'r'].map((id) => (document.getElementById(id) as GlassPopoverTest).updateComplete)));
  await openByClick();
  await settled();
  await page.click('#inner');
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.show(document.getElementById('inner')!));
  expect(await openState()).toEqual({ p: true, q: true, r: false });
  expect(await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.anchor?.id)).toBe('inner');
  // Closing the submenu returns focus to the button it was opened from.
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => !document.getElementById('q')!.matches(':popover-open'));
  expect(await activeId()).toBe('inner');
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.toggle(document.getElementById('inner')!));
  expect(await openState()).toEqual({ p: true, q: true, r: false });
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => !document.getElementById('q')!.matches(':popover-open'));
  // An anchor from setAnchor() counts too.
  await page.evaluate(() => {
    const q = document.getElementById('q') as GlassPopoverTest;
    q.layer.setAnchor(document.getElementById('inner'));
    q.layer.show();
  });
  expect(await openState()).toEqual({ p: true, q: true, r: false });
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.hide());
  // And so does the `anchor` option (`#explicit`, inside `p`).
  await page.evaluate(() => (document.getElementById('r') as GlassPopoverTest).layer.show());
  expect(await openState()).toEqual({ p: true, q: false, r: true });
});

test('script: an SVG anchor keeps the parent popover open, and the popover is anchored to the SVG element', async () => {
  await mount(submenu());
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).updateComplete);
  await openByClick();
  await settled();
  const result = await page.evaluate(() => {
    const q = document.getElementById('q') as GlassPopoverTest;
    q.layer.show(document.getElementById('icon')!);
    return { open: q.layer.open, anchor: q.layer.anchor?.id, name: getComputedStyle(document.getElementById('icon')!).getPropertyValue('anchor-name') === getComputedStyle(q).getPropertyValue('position-anchor') };
  });
  expect(result).toEqual({ open: true, anchor: 'icon', name: true });
  expect(await openState()).toEqual({ p: true, q: true, r: false });
  await page.evaluate(() => (document.getElementById('q') as GlassPopoverTest).layer.hide());
  await page.waitForFunction(() => !document.getElementById('q')!.matches(':popover-open'));
  // An SVG that is the direct child of a shadow root: the walk to an HTMLElement goes on at the shadow host.
  const shadow = await page.evaluate(() => {
    const holder = document.createElement('span');
    document.getElementById('p')!.append(holder);
    holder.attachShadow({ mode: 'open' }).innerHTML = '<svg width="10" height="10"></svg>';
    const q = document.getElementById('q') as GlassPopoverTest;
    const svg = holder.shadowRoot!.querySelector('svg')!;
    q.layer.show(svg);
    return { svg: q.layer.anchor === svg, q: q.layer.open, p: document.getElementById('p')!.matches(':popover-open') };
  });
  expect(shadow).toEqual({ svg: true, q: true, p: true });
});

for (const phase of ['bubble', 'capture'] as const) {
  test(`script: a cancelled command event (${phase} listener) does not anchor a later showPopover() to its button`, async () => {
    await mount(basic());
    await page.evaluate((capture) => {
      // The capture listener runs before the controller's, the bubble listener on the host after it.
      const target = capture ? document : document.getElementById('p')!;
      target.addEventListener('command', (event) => event.preventDefault(), capture);
    }, phase === 'capture');
    await page.click('#inv');
    expect(await isOpen()).toBe(false);
    const result = await page.evaluate(() => {
      const popover = document.getElementById('p') as GlassPopoverTest;
      // The native call, not `layer.show()`.
      popover.showPopover();
      return { anchor: popover.layer.anchor, name: getComputedStyle(document.getElementById('inv')!).getPropertyValue('anchor-name'), open: popover.layer.open };
    });
    expect(result).toEqual({ anchor: null, name: 'none', open: true });
  });
}

// Placement, direction, flip, area settings

const gap = (): Promise<{ left: number; right: number; top: number; bottom: number; aLeft: number; aRight: number; aTop: number; aBottom: number }> =>
  page.evaluate(() => {
    const box = document.getElementById('p')!.getBoundingClientRect();
    const anchor = document.getElementById('inv')!.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, aLeft: anchor.left, aRight: anchor.right, aTop: anchor.top, aBottom: anchor.bottom };
  });

const placed = (dir: 'ltr' | 'rtl', placement: string): string =>
  `<div dir="${dir}" style="padding:300px"><button id="inv" commandfor="p" command="toggle-popover">Open</button>
   <glass-popover-test id="p" placement="${placement}"><span>Content</span></glass-popover-test></div>`;

test('placement: start and end follow the writing direction', async () => {
  const sides = {} as Record<string, 'before' | 'after' | 'neither'>;
  for (const dir of ['ltr', 'rtl'] as const) {
    for (const placement of ['start', 'end']) {
      await mount(placed(dir, placement));
      await openByClick();
      await settled();
      const box = await gap();
      sides[`${dir}-${placement}`] = box.right <= box.aLeft + 0.5 ? 'before' : box.left >= box.aRight - 0.5 ? 'after' : 'neither';
      // Centred on the anchor in the block axis.
      expect(Math.abs((box.top + box.bottom) / 2 - (box.aTop + box.aBottom) / 2)).toBeLessThan(1);
    }
  }
  // `before` is the left of the anchor, `after` the right.
  expect(sides).toEqual({ 'ltr-start': 'before', 'ltr-end': 'after', 'rtl-start': 'after', 'rtl-end': 'before' });
});

test('placement: start and end flip to the other side at the viewport edge, in both directions', async () => {
  // The anchor sits at the left or the right edge, with no room on the side the placement asks for.
  const edge = (dir: 'ltr' | 'rtl', placement: string, side: 'left' | 'right'): string =>
    `<div dir="${dir}"><button id="inv" commandfor="p" command="toggle-popover" style="position:absolute; top:300px; ${side}:4px">Open</button>
     <glass-popover-test id="p" placement="${placement}"><div style="width:200px">Wide content</div></glass-popover-test></div>`;
  const cases = [
    { dir: 'ltr', placement: 'start', side: 'left', want: 'after' },
    { dir: 'ltr', placement: 'end', side: 'right', want: 'before' },
    { dir: 'rtl', placement: 'start', side: 'right', want: 'before' },
    { dir: 'rtl', placement: 'end', side: 'left', want: 'after' },
  ] as const;
  const got: string[] = [];
  for (const { dir, placement, side } of cases) {
    await mount(edge(dir, placement, side));
    await openByClick();
    await settled();
    const box = await gap();
    const where = box.right <= box.aLeft + 0.5 ? 'before' : box.left >= box.aRight - 0.5 ? 'after' : 'neither';
    got.push(`${dir}-${placement}: ${where}`);
    expect(Math.abs((box.top + box.bottom) / 2 - (box.aTop + box.aBottom) / 2)).toBeLessThan(1);
  }
  expect(got).toEqual(cases.map(({ dir, placement, want }) => `${dir}-${placement}: ${want}`));
});

// Guards a Firefox bug (anchor-center and position-area misplace a right-to-left top or bottom popover) and the CSS rule that works
// around it (`@supports (-moz-appearance: none)`, which Firefox may drop): the popover must be on screen and next to its anchor.
test('placement: a top or bottom popover in right-to-left text is on screen and next to its anchor, also a wide one near the left edge', async () => {
  const markup = (placement: string, left: number, width: number): string =>
    `<div dir="rtl"><button id="inv" commandfor="p" command="toggle-popover" style="position:absolute; top:300px; left:${left}px">Open</button>
     <glass-popover-test id="p" placement="${placement}"><div style="width:${width}px">Content</div></glass-popover-test></div>`;
  const cases = [
    { placement: 'bottom', left: 500, width: 120 },
    { placement: 'top', left: 500, width: 120 },
    { placement: 'bottom', left: 20, width: 400 },
    { placement: 'top', left: 20, width: 400 },
  ] as const;
  for (const { placement, left, width } of cases) {
    await mount(markup(placement, left, width));
    await openByClick();
    await settled();
    const box = await gap();
    const label = `${placement} at ${left} wide ${width}`;
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    expect({ label, onScreen: box.left >= -0.5 && box.right <= viewport + 0.5 }).toEqual({ label, onScreen: true });
    // Beside the anchor along the line of the anchor: some horizontal overlap, and touching its block side (within the gap).
    expect({ label, overlaps: box.left < box.aRight && box.right > box.aLeft }).toEqual({ label, overlaps: true });
    const distance = placement === 'bottom' ? box.top - box.aBottom : box.aTop - box.bottom;
    expect({ label, near: distance >= -0.5 && distance < 40 }).toEqual({ label, near: true });
  }
});

test('placement: a popover that does not fit below the anchor flips above it', async () => {
  const tall = (top: number): string =>
    `<div style="position:absolute; top:${top}px; left:60px"><button id="inv" commandfor="p" command="toggle-popover">Open</button>
     <glass-popover-test id="p"><div style="height:300px">Tall</div></glass-popover-test></div>`;
  await mount(tall(60));
  await openByClick();
  await settled();
  const room = await gap();
  expect(room.top).toBeGreaterThanOrEqual(room.aBottom - 0.5);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await mount(tall(600));
  await openByClick();
  await settled();
  const flipped = await gap();
  expect(flipped.bottom).toBeLessThanOrEqual(flipped.aTop + 0.5);
});

test('settings: sheetBy and motion on a <glass-config> area reach the popover', async () => {
  await mount(
    `<glass-config sheet-by="container" motion="reduced">${inContainer(300)}</glass-config>`,
  );
  expect((await presentation()).live).toBe('sheet');
  await openByClick();
  expect((await presentation()).attribute).toBe('sheet');
  expect(await page.evaluate(() => document.getElementById('p')!.getAttribute('data-glass-motion'))).toBe('reduced');
  expect(await transitioned()).not.toContain('scale');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  // The component wins over the area.
  await page.evaluate(() => {
    document.getElementById('p')!.setAttribute('sheet-by', 'window');
    document.getElementById('p')!.setAttribute('motion', 'full');
  });
  expect((await presentation()).live).toBe('popover');
  await openByClick();
  expect(await transitioned()).toContain('scale');
});

/** Runs `script` in the page and resolves to `crashed` when the renderer dies, so a crash fails the test, not hangs it. */
async function survives(script: () => Promise<unknown> | unknown): Promise<unknown> {
  const crash = new Promise<string>((resolve) => page.once('crash', () => resolve('crashed')));
  return Promise.race([page.evaluate(script).catch((error: unknown) => `error: ${String(error).split('\n')[0]}`), crash]);
}

// Chromium 160 crashed the renderer on these sequences: two `auto` popovers that close each other before a frame is
// rendered (see `#instantIfUnpainted` in popover.ts). Each one crashed 10 of 10 runs without the workaround.
const takingTurns: Record<string, () => Promise<void>> = {
  'show p, show q, hide q, show p, show q': async () => {
    const [p, q] = ['p', 'q'].map((id) => document.getElementById(id)) as [GlassPopoverTest, GlassPopoverTest];
    p.showPopover();
    q.showPopover();
    q.hidePopover();
    p.showPopover();
    q.showPopover();
  },
  'show p, show q, show p': async () => {
    const [p, q] = ['p', 'q'].map((id) => document.getElementById(id)) as [GlassPopoverTest, GlassPopoverTest];
    p.showPopover();
    q.showPopover();
    p.showPopover();
  },
  'three popovers through the layer': async () => {
    const [p, q, r] = ['p', 'q', 'r'].map((id) => document.getElementById(id)) as [GlassPopoverTest, GlassPopoverTest, GlassPopoverTest];
    p.layer.show();
    q.layer.show();
    r.layer.toggle();
    r.layer.toggle();
    q.layer.hide();
    p.layer.show();
    q.layer.show();
  },
  'p rendered open, then q and p take turns': async () => {
    const [p, q] = ['p', 'q'].map((id) => document.getElementById(id)) as [GlassPopoverTest, GlassPopoverTest];
    p.showPopover();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    q.showPopover();
    p.showPopover();
    q.showPopover();
  },
};

for (const [name, run] of Object.entries(takingTurns)) {
  test(`lifecycle: two popovers that take turns before a frame keep the page alive (${name})`, async () => {
    await mount('<glass-popover-test id="p">P</glass-popover-test><glass-popover-test id="q">Q</glass-popover-test><glass-popover-test id="r">R</glass-popover-test>');
    await page.waitForTimeout(100);
    // The renderer dies during the calls or at the next frame, so the second step waits two frames.
    const ran = await survives(run);
    const result = ran === undefined ? await survives(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve('alive'))))) : ran;
    expect(result).toBe('alive');
  });
}

test('motion: one toggle in a frame keeps its transition, a second one before the frame has none', async () => {
  await mount('<glass-popover-test id="p">P</glass-popover-test><glass-popover-test id="q">Q</glass-popover-test>');
  const result = await page.evaluate(async () => {
    const p = document.getElementById('p') as GlassPopoverTest;
    const q = document.getElementById('q') as GlassPopoverTest;
    const frames = (): Promise<unknown> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // The exit motion of a plain open and close, to compare with below.
    q.showPopover();
    await frames();
    q.hidePopover();
    await frames();
    const plainExit = q.getAnimations().length;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    p.showPopover();
    const instant = p.hasAttribute('data-glass-instant');
    await frames();
    const entry = p.getAnimations().length;
    // q opens (p closes), then p opens again before a frame: only that second toggle of p is instant.
    q.showPopover();
    p.showPopover();
    const second = { instant: p.hasAttribute('data-glass-instant'), transition: getComputedStyle(p).transitionProperty };
    await frames();
    const after = p.hasAttribute('data-glass-instant');
    p.hidePopover();
    await frames();
    return { instant, entry, second, after, exit: p.getAnimations().length, plainExit };
  });
  expect(result.instant).toBe(false);
  expect(result.entry).toBeGreaterThan(0);
  expect(result.second).toEqual({ instant: true, transition: 'none' });
  expect(result.after).toBe(false);
  // The next close has the same exit motion as a plain one. WebKit and Firefox (in the Playwright image) run no exit
  // transition for a popover at all, so there both are 0.
  expect(result.exit > 0).toBe(result.plainExit > 0);
  if (ENGINE_NAME === 'chromium') expect(result.exit).toBeGreaterThan(0);
});

test('a host drawn before its upgrade becomes a closed popover without any motion (no closing motion on load)', async () => {
  const animations = await page.evaluate(async () => {
    // In the page before the element is defined, without a popover attribute: drawn as plain inline content.
    document.body.innerHTML = '<glass-popover-test id="z">Never opened</glass-popover-test>';
    const z = document.getElementById('z')!;
    getComputedStyle(z).display;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.glassPopover.define();
    const seen: string[] = [];
    for (let frame = 0; frame < 4; frame++) {
      seen.push(...z.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return { seen, open: z.matches(':popover-open'), instant: z.hasAttribute('data-glass-instant') };
  });
  expect(animations).toEqual({ seen: [], open: false, instant: false });
});

// S09 options: placement function, no sheet, hint mode

test('options: a placement function is read at open, also when it changed in the same task', async () => {
  await mount('<glass-popover-options id="o">x</glass-popover-options>');
  const result = await page.evaluate(() => {
    const o = document.getElementById('o') as HTMLElement & { place: string };
    const before = o.getAttribute('data-glass-placement');
    o.place = 'top';
    o.showPopover(); // same task as the change: nothing rendered in between
    return { before, open: o.getAttribute('data-glass-placement') };
  });
  expect(result).toEqual({ before: 'bottom', open: 'top' });
});

test('options: sheet false keeps the popover presentation in a narrow window, the default is a sheet', async () => {
  await page.setViewportSize({ width: 400, height: 700 });
  await mount('<glass-popover-options id="o">x</glass-popover-options><glass-popover-plain id="q" popover="auto">y</glass-popover-plain>');
  const result = await page.evaluate(() => {
    const o = document.getElementById('o') as HTMLElement;
    const q = document.getElementById('q') as HTMLElement;
    o.showPopover();
    const withoutSheet = o.getAttribute('data-glass-presentation');
    o.hidePopover();
    q.showPopover();
    return { withoutSheet, withSheet: q.getAttribute('data-glass-presentation') };
  });
  expect(result).toEqual({ withoutSheet: 'popover', withSheet: 'sheet' });
});

test('options: the hint mode is written where the browser has it, forceMode beats the author, else the author wins', async () => {
  await mount('<glass-popover-options id="o" popover>x</glass-popover-options><glass-popover-plain id="q" popover>y</glass-popover-plain>');
  const result = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.popover = 'hint';
    return {
      supported: probe.popover === 'hint',
      forced: document.getElementById('o')!.getAttribute('popover'),
      authored: document.getElementById('q')!.getAttribute('popover'),
    };
  });
  expect(result.forced).toBe(result.supported ? 'hint' : 'manual');
  expect(result.authored).toBe('');
});

test('options: where the browser has no hint mode the host gets manual', async () => {
  await page.evaluate(() => {
    // A browser without `hint` reads an unknown value back as `manual`.
    const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'popover')!;
    Object.defineProperty(HTMLElement.prototype, 'popover', {
      configurable: true,
      get() {
        const value = own.get!.call(this);
        return value === 'hint' ? 'manual' : value;
      },
      set(value) {
        own.set!.call(this, value);
      },
    });
  });
  await mount('<glass-popover-options id="o">x</glass-popover-options><glass-popover-plain id="q">y</glass-popover-plain>');
  const result = await page.evaluate(() => ({
    forced: document.getElementById('o')!.getAttribute('popover'),
    plain: document.getElementById('q')!.getAttribute('popover'),
  }));
  expect(result).toEqual({ forced: 'manual', plain: 'manual' });
});
