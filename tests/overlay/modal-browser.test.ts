// Runs the modal layer (G15b) in a real browser: focus, dismissal and the cancel guard, scroll lock, the inert
// background, the one-modal rule, Reduce Motion and RTL. Needs the Playwright browser (see test:browser).
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine (browser floor, D: Q21). Every test gets a
// fresh page and context. D11 (Android Back) is a manual check on a device (D: G15b-b), S7 on a real iOS device too.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassModalTest } from './modal-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
/** Errors thrown in the page during one test. */
let pageErrors: string[] = [];
/** Whether the renderer crashed during one test. */
let crashed = false;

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
      lib: { entry: fileURLToPath(new URL('./modal-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

interface OpenOptions extends BrowserContextOptions {
  /** Take `requestClose()` and `closedby` away, as in a browser that lacks them (Safari 26.2). */
  withoutNative?: boolean;
  /** Make a dialog deaf to `beforetoggle` and `toggle` listeners, as in an engine that does not fire them: the layer must synthesise them. */
  withoutToggle?: boolean;
}

/** Opens a fresh page that counts the calls a side-effect-free import must not make. */
async function open({ withoutNative, withoutToggle, ...options }: OpenOptions = {}): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
  page = await context.newPage();
  pageErrors = [];
  crashed = false;
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('crash', () => (crashed = true));
  await page.addInitScript(([strip, noToggle]) => {
    if (noToggle) {
      const listen = HTMLDialogElement.prototype.addEventListener;
      HTMLDialogElement.prototype.addEventListener = function (this: HTMLDialogElement, ...args: Parameters<typeof listen>) {
        if (args[0] === 'beforetoggle' || args[0] === 'toggle') return;
        return listen.apply(this, args);
      };
    }
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    window.__dispatched = [];
    if (strip) {
      delete (HTMLDialogElement.prototype as { requestClose?: unknown }).requestClose;
      delete (HTMLDialogElement.prototype as { closedBy?: unknown }).closedBy;
    }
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
  }, [withoutNative === true, withoutToggle === true] as const);
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

const TEST_TIMEOUT_MS = 30_000;

/** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
const test = (name: string, run: () => Promise<void>, options: OpenOptions = {}): void => {
  bunTest(
    name,
    async () => {
      await open(options);
      try {
        await run();
        expect(pageErrors).toEqual([]);
        expect(crashed).toBe(false);
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

/** The same test with the browser features that Safari 26.2 lacks taken away, so the fallbacks run. */
const testBoth = (name: string, run: () => Promise<void>, options: OpenOptions = {}): void => {
  test(name, run, options);
  test(`${name} (without requestClose and closedby)`, run, { ...options, withoutNative: true });
};

// No afterAll that closes `browser`: Bun runs several test files in one process (see listbox.test.ts).

/** The page: an opener and a button behind at the top, a long filler, and the given markup. */
function pageMarkup(modals = '<glass-modal-test id="a"></glass-modal-test>'): string {
  return `<div><button id="opener" type="button">Open</button>
    <button id="behind" type="button" onclick="window.__behindClicks = (window.__behindClicks || 0) + 1">Behind</button></div>
    <div style="height:3000px"></div><button id="after" type="button">After</button>${modals}`;
}

/** Defines the elements and puts markup on the page. */
async function mount(markup = pageMarkup()): Promise<void> {
  await page.evaluate((html) => {
    window.glassModal.define();
    document.body.innerHTML = html;
  }, markup);
  await page.evaluate(() => Promise.all([...document.querySelectorAll<GlassModalTest>('glass-modal-test')].map((el) => el.updateComplete)));
}

const show = (id = 'a'): Promise<boolean> => page.evaluate((id) => (document.getElementById(id) as GlassModalTest).modal.show(), id);
const requestClose = (id = 'a', value?: string): Promise<boolean> =>
  page.evaluate(([id, value]) => (document.getElementById(id!) as GlassModalTest).modal.requestClose(value), [id, value]);
const isOpen = (id = 'a'): Promise<boolean> => page.evaluate((id) => (document.getElementById(id) as GlassModalTest).modal.open, id);
const dialogOpen = (id = 'a'): Promise<boolean> => page.evaluate((id) => (document.getElementById(id) as GlassModalTest).shadowRoot!.querySelector('dialog')!.open, id);
const events = (id = 'a'): Promise<string[]> => page.evaluate((id) => [...(document.getElementById(id) as GlassModalTest).events], id);

/** The id of the focused element, looking through shadow roots. `BODY` when nothing is focused. */
const activeId = (): Promise<string | null> =>
  page.evaluate(() => {
    let element: Element | null = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return element ? element.id || element.tagName : null;
  });

/** Waits until a modal has closed: the dialog is closed and its `close` event reached the host (the last event is a `close`). */
const closed = (id = 'a'): Promise<unknown> =>
  page.waitForFunction((id) => {
    const host = document.getElementById(id) as GlassModalTest;
    return !host.shadowRoot!.querySelector('dialog')!.open && (host.events.at(-1) ?? '').startsWith('close');
  }, id);

/** Opens modal `a` after the opener button got focus. */
async function openFromOpener(id = 'a'): Promise<void> {
  await page.focus('#opener');
  expect(await show(id)).toBe(true);
  expect(await dialogOpen(id)).toBe(true);
}

/** Waits until the enter motion is done, so the first toggle in a frame is over. */
const settled = (id = 'a'): Promise<unknown> =>
  page.waitForFunction((id) => {
    const dialog = (document.getElementById(id) as GlassModalTest).shadowRoot!.querySelector('dialog')!;
    return dialog.getAnimations().length === 0 && !dialog.hasAttribute('data-glass-instant');
  }, id);

const rootStyle = (): Promise<string | null> => page.evaluate(() => document.documentElement.getAttribute('style'));
const scrollY = (): Promise<number> => page.evaluate(() => window.scrollY);

// Q24 (T3)

test('importing the modal module registers, listens, queries, dispatches and styles nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    listeners: window.__listenerCalls,
    dispatched: window.__dispatched,
    rootStyle: document.documentElement.getAttribute('style'),
    bodyChildren: document.body.children.length,
    styleElements: document.querySelectorAll('style, link, dialog').length,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [], dispatched: [], rootStyle: null, bodyChildren: 0, styleElements: 0 });
  expect(await page.evaluate(() => customElements.get('glass-modal-test') === undefined)).toBe(true);
});

// Done 1: focus

test('F1: opening from a button puts focus on the first focusable element of the dialog', async () => {
  await mount();
  await openFromOpener();
  expect(await activeId()).toBe('first');
});

test('F2: autofocus on a slotted light DOM child wins', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"><button id="s1" type="button">One</button><button id="s2" type="button" autofocus>Two</button></glass-modal-test>'));
  await openFromOpener();
  expect(await activeId()).toBe('s2');
});

test('F2: autofocus inside a nested shadow root wins', async () => {
  await mount();
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).innerHTML = '<button id="n1" type="button">n1</button><button id="n2" type="button" autofocus>n2</button>';
    document.getElementById('a')!.append(host);
  });
  await openFromOpener();
  expect(await activeId()).toBe('n2');
});

test('F3: Tab and Shift+Tab many times never reach the page behind', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"><input id="field" /></glass-modal-test>'));
  await openFromOpener();
  const behind = new Set(['opener', 'behind', 'after']);
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(key);
      expect(behind.has((await activeId()) ?? '')).toBe(false);
    }
  }
});

test('F4 and I2: a click on the page behind leaves focus in the dialog and does not run its handler', async () => {
  await mount();
  await openFromOpener();
  const box = await page.evaluate(() => {
    const rect = document.getElementById('behind')!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
  expect(await page.evaluate(() => (window as unknown as { __behindClicks?: number }).__behindClicks ?? 0)).toBe(0);
  expect(['first', 'a', 'DIALOG']).toContain((await activeId()) ?? '');
  expect(await dialogOpen()).toBe(true);
});

test('F5: close by a button and by Esc returns focus to the opener, also inside a shadow root', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"></glass-modal-test><glass-modal-launcher id="l" target="a"></glass-modal-launcher>'));
  await openFromOpener();
  await page.click('glass-modal-test >> #dismiss');
  await closed();
  expect(await activeId()).toBe('opener');
  // The opener is a button in a shadow root.
  await page.focus('glass-modal-launcher >> #launch');
  await page.click('glass-modal-launcher >> #launch');
  await page.waitForFunction(() => (document.getElementById('a') as GlassModalTest).modal.open);
  await page.keyboard.press('Escape');
  await closed();
  expect(await activeId()).toBe('launch');
});

test('F6: the opener is removed while open: focus goes to returnFocus()', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" fallback="fb"></glass-modal-test><button id="fb" type="button">Fallback</button>'));
  await openFromOpener();
  await page.evaluate(() => document.getElementById('opener')!.remove());
  await page.keyboard.press('Escape');
  await closed();
  expect(await activeId()).toBe('fb');
});

test('F6: the opener is removed while open and there is no returnFocus(): no throw, focus is not in the closed dialog', async () => {
  await mount();
  await openFromOpener();
  await page.evaluate(() => document.getElementById('opener')!.remove());
  await page.keyboard.press('Escape');
  await closed();
  expect(await activeId()).toBe('BODY');
});

test('F7: a popover inside the modal opens and closes, focus returns into the dialog and the modal stays open', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a"><button id="pinv" type="button" commandfor="pop" command="toggle-popover">Pop</button>
      <glass-popover-test id="pop"><button id="pin" type="button">In popover</button></glass-popover-test></glass-modal-test>`),
  );
  await openFromOpener();
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await page.click('#pinv');
  await page.waitForFunction(() => !document.getElementById('pop')!.matches(':popover-open'));
  expect(await dialogOpen()).toBe(true);
  expect(await activeId()).toBe('pinv');
  expect(await events()).toEqual([]);
});

// Done 2: dismissal and the cancel guard

testBoth('D1: Esc without a guard: the host gets cancel, then close, and the modal is closed', async () => {
  await mount();
  await openFromOpener();
  await page.keyboard.press('Escape');
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
  expect(await isOpen()).toBe(false);
});

testBoth('D2: Esc with a guard that prevents cancel: the modal stays open', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openFromOpener();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect(await events()).toEqual(['cancel']);
  expect(await dialogOpen()).toBe(true);
  expect(await isOpen()).toBe(true);
});

testBoth('D3: Esc three times in a row with a guard fires cancel every time and the modal stays open', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openFromOpener();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect(await events()).toEqual(['cancel', 'cancel', 'cancel']);
  expect(await dialogOpen()).toBe(true);
});

testBoth('D4: requestClose respects the guard, and the return value is kept when it closes', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openFromOpener();
  expect(await requestClose('a', 'x')).toBe(false);
  expect(await dialogOpen()).toBe(true);
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('guard'));
  expect(await requestClose('a', 'x')).toBe(true);
  expect(await dialogOpen()).toBe(false);
  expect(await page.evaluate(() => (document.getElementById('a') as GlassModalTest).modal.returnValue)).toBe('x');
  expect(await events()).toEqual(['cancel', 'cancel', 'close:x:false:false']);
});

test('D5: close() closes a guarded modal without cancel', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openFromOpener();
  await page.click('glass-modal-test >> #done');
  await closed();
  expect(await events()).toEqual(['close:done:false:false']);
});

testBoth('D6: closedBy any: a click on the backdrop cancels and closes, a drag from inside to the backdrop does not', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" closed-by="any"></glass-modal-test>'));
  await openFromOpener();
  // Dialog is centred, 300 by 200.
  await page.mouse.move(512, 384);
  await page.mouse.down();
  await page.mouse.move(20, 20, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
  await page.mouse.click(20, 20);
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
});

testBoth('D7: closedBy closerequest: a click on the backdrop leaves the modal open', async () => {
  await mount();
  await openFromOpener();
  await page.mouse.click(20, 20);
  await page.waitForTimeout(300);
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
});

testBoth('D8: closedBy none: Esc and a backdrop click leave the modal open and silent, requestClose() still closes it', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" closed-by="none"></glass-modal-test>'));
  await openFromOpener();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.click(20, 20);
  await page.waitForTimeout(300);
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
  expect(await requestClose()).toBe(true);
  expect(await dialogOpen()).toBe(false);
});

test('D9: Esc with a popover open inside the modal closes the popover and the modal stays', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a"><button id="pinv" type="button" commandfor="pop" command="toggle-popover">Pop</button>
      <glass-popover-test id="pop"><button id="pin" type="button">In popover</button></glass-popover-test></glass-modal-test>`),
  );
  await openFromOpener();
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('pop')!.matches(':popover-open'));
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
  // The second Esc closes the modal.
  await page.keyboard.press('Escape');
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
});

test('D10: a child that prevents the Esc keydown (a combobox) keeps the modal open', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"><input id="combo" /></glass-modal-test>'));
  await page.evaluate(() =>
    document.getElementById('combo')!.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') event.preventDefault();
    }),
  );
  await openFromOpener();
  await page.focus('#combo');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
});

test('D12: the return value of an earlier close is gone after an Esc close', async () => {
  await mount();
  await openFromOpener();
  expect(await requestClose('a', 'x')).toBe(true);
  await page.waitForFunction(() => (document.getElementById('a') as GlassModalTest).events.length === 2);
  expect(await show()).toBe(true);
  await page.keyboard.press('Escape');
  await closed();
  await page.waitForFunction(() => (document.getElementById('a') as GlassModalTest).events.length === 4);
  expect((await events()).slice(2)).toEqual(['cancel', 'close::false:false']);
  expect(await page.evaluate(() => (document.getElementById('a') as GlassModalTest).modal.returnValue)).toBe('');
});

// Done 3: scroll lock

const TALL = '<div id="tall" style="height:900px">Tall</div>';

test('S1: a wheel over the backdrop does not scroll the page', async () => {
  await mount();
  await openFromOpener();
  await page.mouse.move(40, 600);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  expect(await scrollY()).toBe(0);
});

test('S2: a wheel inside the dialog at its end does not scroll the page', async () => {
  await mount(pageMarkup(`<glass-modal-test id="a">${TALL}</glass-modal-test>`));
  await openFromOpener();
  await page.mouse.move(512, 384);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 800);
  await page.waitForTimeout(300);
  expect(await scrollY()).toBe(0);
});

test('S3: a page scrolled to 800 stays at 800 while open and after close', async () => {
  await mount();
  await page.evaluate(() => window.scrollTo(0, 800));
  expect(await scrollY()).toBe(800);
  // The opener is off screen: open from the script.
  expect(await show()).toBe(true);
  expect(await scrollY()).toBe(800);
  await page.keyboard.press('Escape');
  await closed();
  expect(await scrollY()).toBe(800);
});

for (const dir of ['ltr', 'rtl']) {
  for (const scrollbar of [true, false]) {
    test(`S4: a fixed marker does not move when the lock starts (${dir}, ${scrollbar ? 'with' : 'without'} a page scrollbar)`, async () => {
      await mount(
        `<div id="marker" style="position:fixed;top:0;inset-inline-end:0;width:20px;height:20px"></div>
         <div style="height:${scrollbar ? 3000 : 100}px"></div><glass-modal-test id="a"></glass-modal-test>`,
      );
      await page.evaluate((dir) => (document.documentElement.dir = dir), dir);
      const rect = () => page.evaluate(() => {
        const { left, right } = document.getElementById('marker')!.getBoundingClientRect();
        return { left, right };
      });
      const before = await rect();
      expect(await show()).toBe(true);
      expect(await rect()).toEqual(before);
      await page.keyboard.press('Escape');
      await closed();
      expect(await rect()).toEqual(before);
    });
  }
}

test('S5: root inline styles of the app come back exactly after close', async () => {
  await mount();
  await page.evaluate(() => {
    document.documentElement.style.setProperty('overflow', 'scroll');
    document.documentElement.style.setProperty('scrollbar-gutter', 'both-edges', 'important');
    document.documentElement.style.setProperty('color', 'red');
  });
  const before = await rootStyle();
  expect(await show()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await page.keyboard.press('Escape');
  await closed();
  expect(await rootStyle()).toBe(before);
  // Without styles of its own the attribute has no value left.
  await page.evaluate(() => document.documentElement.removeAttribute('style'));
  expect(await show()).toBe(true);
  await page.keyboard.press('Escape');
  await closed();
  expect(await page.evaluate(() => document.documentElement.style.length)).toBe(0);
});

test('S6: two modals hold two locks: closing the top one keeps the page locked, closing the last unlocks it', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"></glass-modal-test><glass-modal-test id="b"></glass-modal-test>'));
  await openFromOpener('a');
  await page.focus('glass-modal-test#a >> #first');
  expect(await show('b')).toBe(true);
  expect(await isOpen('a')).toBe(true);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await page.keyboard.press('Escape');
  await closed('b');
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await page.keyboard.press('Escape');
  await closed('a');
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('S7: a touch scroll over the backdrop does not scroll the page', async () => {
  await mount();
  await openFromOpener();
  if (ENGINE_NAME === 'chromium') {
    const session = await context.newCDPSession(page);
    await session.send('Input.synthesizeScrollGesture', { x: 40, y: 600, yDistance: -500, gestureSourceType: 'touch' });
    await page.waitForTimeout(400);
  }
  // Other engines cannot send a touch scroll from Playwright: the lock itself is the proxy, and iOS is checked by hand.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehavior)).toBe('none');
  expect(await scrollY()).toBe(0);
}, { hasTouch: true });

test('S8: scrollLock false leaves the root alone', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" no-scroll-lock></glass-modal-test>'));
  await openFromOpener();
  expect(await rootStyle()).toBeNull();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
  // Not asserted: a wheel over the backdrop. The CSS containment of the backdrop (overscroll-behavior) already stops it in some engines.
});

// Done 4: the background

test('I1 and I4: the page behind cannot take focus and nothing got an inert attribute', async () => {
  await mount();
  await openFromOpener();
  expect(await page.evaluate(() => {
    const behind = document.getElementById('behind') as HTMLButtonElement;
    behind.focus();
    return behind.matches(':focus');
  })).toBe(false);
  expect(
    await page.evaluate(() => {
      const found = (root: Document | ShadowRoot): number =>
        root.querySelectorAll('[inert]').length + [...root.querySelectorAll('*')].reduce((sum, el) => sum + (el.shadowRoot ? found(el.shadowRoot) : 0), 0);
      return found(document);
    }),
  ).toBe(0);
});

test('I3: the accessibility tree has the dialog and not the page behind', async () => {
  await mount();
  await openFromOpener();
  if (ENGINE_NAME === 'chromium') {
    // The real accessibility tree of the browser. Playwright's `ariaSnapshot` reads the DOM and ignores inertness.
    const session = await context.newCDPSession(page);
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: Array<{ ignored?: boolean; name?: { value?: string } }> };
    const names = nodes.filter((node) => !node.ignored).map((node) => node.name?.value);
    expect(names).toContain('First');
    expect(names).not.toContain('Behind');
    expect(names).not.toContain('Open');
  } else {
    // Firefox and WebKit have no way to read their accessibility tree from Playwright: the dialog is in it, and the
    // page behind is shown unreachable by I1 and F4. Whether the tree drops it is the platform's job (checked by hand).
    expect(await page.locator('body').ariaSnapshot()).toContain('First');
  }
});

test('I5: announce() while a modal is open puts its region inside the dialog, and back in the body after', async () => {
  await mount();
  await openFromOpener();
  await page.evaluate(() => window.glassModal.announce('Saved'));
  await page.waitForFunction(() => document.getElementById('a')!.shadowRoot!.querySelector('[data-glass-announcer="polite"]')?.textContent === 'Saved');
  expect(await page.evaluate(() => document.body.querySelectorAll('[data-glass-announcer]').length)).toBe(0);
  await page.keyboard.press('Escape');
  await closed();
  await page.evaluate(() => window.glassModal.announce('Later'));
  await page.waitForFunction(() => document.body.querySelector('[data-glass-announcer="polite"]')?.textContent === 'Later');
});

test('I6: a popover outside the dialog that was open before show() is closed by it', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"></glass-modal-test><glass-popover-test id="out">Outside</glass-popover-test>'));
  await page.evaluate(() => document.getElementById('out')!.showPopover());
  expect(await page.evaluate(() => document.getElementById('out')!.matches(':popover-open'))).toBe(true);
  await openFromOpener();
  expect(await page.evaluate(() => document.getElementById('out')!.matches(':popover-open'))).toBe(false);
});

// Done 5: one modal at a time

const openTwo = '<glass-modal-test id="a"></glass-modal-test><glass-modal-test id="b"></glass-modal-test>';

test('M1: opening B from outside while A is open closes A through its guard, then opens B', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await show('b')).toBe(true);
  expect(await dialogOpen('a')).toBe(false);
  expect(await dialogOpen('b')).toBe(true);
  expect(await events('a')).toEqual(['cancel', 'close::false:false']);
});

test('M2: opening B from outside while A is open and guarded: B does not open and A stays', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test><glass-modal-test id="b"></glass-modal-test>'));
  await openFromOpener('a');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await show('b')).toBe(false);
  expect(await dialogOpen('a')).toBe(true);
  expect(await dialogOpen('b')).toBe(false);
  expect(await events('a')).toEqual(['cancel']);
});

test('M3: opening B from inside A stacks it, Esc closes only B and focus goes back into A', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  await page.focus('glass-modal-test#a >> #dismiss');
  expect(await show('b')).toBe(true);
  expect(await dialogOpen('a')).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
  expect(await activeId()).toBe('first');
  await page.keyboard.press('Escape');
  await closed('b');
  expect(await dialogOpen('a')).toBe(true);
  expect(await events('a')).toEqual([]);
  expect(await events('b')).toEqual(['cancel', 'close::false:false']);
  expect(await activeId()).toBe('dismiss');
  await page.keyboard.press('Escape');
  await closed('a');
});

test('M3: a modal whose host is inside the open modal stacks on it', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"><glass-modal-test id="b"></glass-modal-test></glass-modal-test>'));
  await openFromOpener('a');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await show('b')).toBe(true);
  expect(await dialogOpen('a')).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
  await page.keyboard.press('Escape');
  await closed('b');
  expect(await dialogOpen('a')).toBe(true);
});

test('M3: a modal opened from outside closes a whole stack top down', async () => {
  await mount(pageMarkup(`${openTwo}<glass-modal-test id="c"></glass-modal-test>`));
  await openFromOpener('a');
  await page.focus('glass-modal-test#a >> #first');
  expect(await show('b')).toBe(true);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await show('c')).toBe(true);
  expect(await dialogOpen('a')).toBe(false);
  expect(await dialogOpen('b')).toBe(false);
  expect(await dialogOpen('c')).toBe(true);
});

test('M4: a host removed while open gives back the lock and its slot, no event, and can open again', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  const host = await page.evaluate(() => {
    const a = document.getElementById('a')!;
    a.remove();
    return {
      overflow: document.documentElement.style.overflow,
      events: (a as GlassModalTest).events,
      open: (a as GlassModalTest).modal.open,
    };
  });
  expect(host).toEqual({ overflow: '', events: [], open: false });
  // The manager is empty: another modal opens at once, from anywhere, and an announcement goes to the body.
  expect(await show('b')).toBe(true);
  await page.keyboard.press('Escape');
  await closed('b');
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('M4: a removed host that is put back is closed, has no stale open attribute and opens again', async () => {
  await mount();
  await openFromOpener();
  await page.evaluate(() => {
    const a = document.getElementById('a')!;
    (window as unknown as { __a: HTMLElement }).__a = a;
    a.remove();
  });
  await page.evaluate(() => document.body.append((window as unknown as { __a: HTMLElement }).__a));
  expect(await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.hasAttribute('open'))).toBe(false);
  expect(await isOpen()).toBe(false);
  expect(await show()).toBe(true);
  expect(await dialogOpen()).toBe(true);
});

test('M5: open, close and open again in one frame does not crash and ends open', async () => {
  await mount();
  await page.focus('#opener');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const first = a.modal.show();
    const closing = a.modal.close();
    const second = a.modal.show();
    return { first: await first, second: await second, closing: await closing.then(() => 'done'), open: a.modal.open };
  });
  expect(result).toEqual({ first: true, second: true, closing: 'done', open: true });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.waitForTimeout(700);
  expect(await dialogOpen()).toBe(true);
  expect(await events()).toEqual([]);
  // And the same with a popover that is toggled twice in the same frame inside the modal.
  await page.keyboard.press('Escape');
  await closed();
});

// Motion

test('motion: the exit waits for the fade, and motion none closes at once', async () => {
  await mount(pageMarkup('<glass-modal-test id="a"></glass-modal-test><glass-modal-test id="n" motion="none"></glass-modal-test>'));
  await openFromOpener('a');
  await settled('a');
  const during = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const dialog = a.shadowRoot!.querySelector('dialog')!;
    const start = performance.now();
    const closing = a.modal.close();
    const state = { open: dialog.open, closing: dialog.hasAttribute('data-closing'), modalOpen: a.modal.open };
    await closing;
    return { ...state, ms: performance.now() - start, openAfter: dialog.open };
  });
  expect(during.open).toBe(true);
  expect(during.closing).toBe(true);
  expect(during.modalOpen).toBe(false);
  expect(during.openAfter).toBe(false);
  expect(during.ms).toBeGreaterThan(150);
  expect(await events()).toEqual(['close::false:false']);
  // motion="none"
  await page.focus('#opener');
  expect(await show('n')).toBe(true);
  await settled('n');
  const none = await page.evaluate(async () => {
    const n = document.getElementById('n') as GlassModalTest;
    const dialog = n.shadowRoot!.querySelector('dialog')!;
    const duration = getComputedStyle(dialog).transitionDuration;
    const start = performance.now();
    await n.modal.close();
    return { duration, ms: performance.now() - start };
  });
  expect(none.duration).toBe('0s');
  expect(none.ms).toBeLessThan(150);
});

test('Reduce Motion: only opacity transitions, on the dialog and on the backdrop, and the exit still waits', async () => {
  await mount();
  await openFromOpener();
  await settled();
  const state = await page.evaluate(() => {
    const dialog = document.getElementById('a')!.shadowRoot!.querySelector('dialog')!;
    return {
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      motion: dialog.getAttribute('data-glass-motion'),
      property: getComputedStyle(dialog).transitionProperty,
      backdrop: getComputedStyle(dialog, '::backdrop').transitionProperty,
    };
  });
  expect(state).toEqual({ reduced: true, motion: 'auto', property: 'opacity', backdrop: 'opacity' });
  const ms = await page.evaluate(async () => {
    const start = performance.now();
    await (document.getElementById('a') as GlassModalTest).modal.close();
    return performance.now() - start;
  });
  expect(ms).toBeGreaterThan(150);
}, { reducedMotion: 'reduce' });

// Review fixes: Esc at the document, reopen window, stacked close, IME, exit timeout

const POPOVER_IN_MODAL = (mode: string, guard = true): string =>
  `<glass-modal-test id="a"${guard ? ' guard' : ''}><button id="pinv" type="button" commandfor="pop" command="toggle-popover">Pop</button>
    <glass-popover-test id="pop" popover-mode="${mode}"><button id="pin" type="button">In popover</button></glass-popover-test></glass-modal-test>`;

const pressEscape = async (times: number): Promise<void> => {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(300);
};

test('E1: the focused button removes itself (focus drops to the body): Esc three times in a guarded modal fires cancel three times', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard><button id="gone" type="button">Gone</button></glass-modal-test>'));
  await openFromOpener();
  await page.focus('#gone');
  await page.evaluate(() => document.getElementById('gone')!.remove());
  expect(await activeId()).toBe('BODY');
  await pressEscape(3);
  expect(await events()).toEqual(['cancel', 'cancel', 'cancel']);
  expect(await dialogOpen()).toBe(true);
  expect(await isOpen()).toBe(true);
});

test('E2: a manual popover open inside a guarded modal does not take Esc: cancel three times, modal and popover stay open', async () => {
  await mount(pageMarkup(POPOVER_IN_MODAL('manual')));
  await openFromOpener();
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await pressEscape(3);
  expect(await events()).toEqual(['cancel', 'cancel', 'cancel']);
  expect(await dialogOpen()).toBe(true);
  expect(await page.evaluate(() => document.getElementById('pop')!.matches(':popover-open'))).toBe(true);
});

test('E3: an auto popover inside a guarded modal: the first Esc closes only the popover, the second asks the guard', async () => {
  await mount(pageMarkup(POPOVER_IN_MODAL('auto')));
  await openFromOpener();
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await pressEscape(1);
  expect(await page.evaluate(() => document.getElementById('pop')!.matches(':popover-open'))).toBe(false);
  expect(await events()).toEqual([]);
  await pressEscape(1);
  expect(await events()).toEqual(['cancel']);
  expect(await dialogOpen()).toBe(true);
});

test('E4: an auto popover outside the dialog, opened while the modal is open, takes the first Esc', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test><glass-popover-test id="out">Outside</glass-popover-test>'));
  await openFromOpener();
  await page.evaluate(() => document.getElementById('out')!.showPopover());
  expect(await page.evaluate(() => document.getElementById('out')!.matches(':popover-open'))).toBe(true);
  await pressEscape(1);
  expect(await page.evaluate(() => document.getElementById('out')!.matches(':popover-open'))).toBe(false);
  expect(await events()).toEqual([]);
  await pressEscape(1);
  expect(await events()).toEqual(['cancel']);
});

test('E5: B stacked on a guarded A: Esc is handled by B only, then by A', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard><glass-modal-test id="b"></glass-modal-test></glass-modal-test>'));
  await openFromOpener('a');
  expect(await show('b')).toBe(true);
  await pressEscape(1);
  await closed('b');
  expect(await events('b')).toEqual(['cancel', 'close::false:false']);
  expect(await events('a')).toEqual([]);
  expect(await dialogOpen('a')).toBe(true);
  await pressEscape(1);
  expect(await events('a')).toEqual(['cancel']);
});

test('E6: an Esc keydown that something else prevented (at the document, before the modal) does nothing', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await page.evaluate(() =>
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') event.preventDefault();
    }),
  );
  await openFromOpener();
  await pressEscape(2);
  expect(await events()).toEqual([]);
  expect(await dialogOpen()).toBe(true);
});

test(
  'E7: without closedby, after a refusal an Esc keydown with keyCode 229 (Safari IME) is ignored, a plain Esc keydown is taken',
  async () => {
    await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
    await openFromOpener();
    // The first Esc is the browser's: its `cancel` is refused, and from then on the controller takes Esc.
    await pressEscape(1);
    expect(await events()).toEqual(['cancel']);
    const sent = await page.evaluate(() => {
      const target = document.getElementById('a')!.shadowRoot!.activeElement ?? document.body;
      const fire = (keyCode: number): boolean => {
        const event = new KeyboardEvent('keydown', { key: 'Escape', keyCode, bubbles: true, composed: true, cancelable: true });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      return { ime: fire(229), plain: fire(27) };
    });
    expect(sent).toEqual({ ime: false, plain: true });
    expect(await events()).toEqual(['cancel', 'cancel']);
  },
  { withoutNative: true },
);

test('E7b: where closedby exists the controller never takes an Esc keydown (IME keyCode 229 included): the browser decides', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openFromOpener();
  const sent = await page.evaluate(() => {
    const target = document.getElementById('a')!.shadowRoot!.activeElement ?? document.body;
    const fire = (keyCode: number): boolean => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', keyCode, bubbles: true, composed: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return { ime: fire(229), plain: fire(27) };
  });
  expect(sent).toEqual({ ime: false, plain: false });
  expect(await events()).toEqual([]);
  expect(await dialogOpen()).toBe(true);
});

// Esc behaves like a plain dialog: the browser and the controls handle it first (review fix)

type EscStep = { value: string; open: boolean; cancels: number };

/** The same Esc presses on a plain `<dialog>` with a filled search input, in a page of its own: what the browser does. */
async function plainSearchEsc(times: number): Promise<EscStep[]> {
  const other = await context.newPage();
  try {
    await other.setContent('<button id="opener" type="button">Open</button><dialog id="d"><input id="q" type="search"></dialog>');
    await other.evaluate(() => {
      const dialog = document.getElementById('d') as HTMLDialogElement;
      dialog.dataset.cancels = '0';
      dialog.addEventListener('cancel', () => (dialog.dataset.cancels = String(Number(dialog.dataset.cancels) + 1)));
    });
    await other.click('#opener');
    await other.evaluate(() => (document.getElementById('d') as HTMLDialogElement).showModal());
    await other.fill('#q', 'abc');
    await other.focus('#q');
    const steps: EscStep[] = [];
    for (let i = 0; i < times; i++) {
      await other.keyboard.press('Escape');
      await other.waitForTimeout(200);
      steps.push(
        await other.evaluate(() => {
          const dialog = document.getElementById('d') as HTMLDialogElement;
          return { value: (document.getElementById('q') as HTMLInputElement).value, open: dialog.open, cancels: Number(dialog.dataset.cancels) };
        }),
      );
    }
    return steps;
  } finally {
    await other.close();
  }
}

/** Opens modal `a` after a real click on the opener (user activation, as in an app). */
async function openAfterClick(id = 'a'): Promise<void> {
  await page.click('#opener');
  expect(await show(id)).toBe(true);
  expect(await dialogOpen(id)).toBe(true);
}

const SEARCH_IN_MODAL = (guard: boolean): string => `<glass-modal-test id="a"${guard ? ' guard' : ''}><input id="q" type="search" /></glass-modal-test>`;

testBoth('E8: Esc in a filled search input does what a plain dialog does (clear the text and stay open, or ask to close)', async () => {
  const plain = await plainSearchEsc(2);
  await mount(pageMarkup(SEARCH_IN_MODAL(false)));
  await openAfterClick();
  await page.fill('#q', 'abc');
  await page.focus('#q');
  const steps: EscStep[] = [];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    steps.push({
      value: await page.inputValue('#q'),
      open: await dialogOpen(),
      cancels: (await events()).filter((event) => event === 'cancel').length,
    });
  }
  expect(steps).toEqual(plain);
});

testBoth('E10: a guarded modal with a filled search: the Esc the control takes fires no cancel, every other Esc fires one', async () => {
  const [first] = await plainSearchEsc(1);
  const consumed = first!.cancels === 0;
  await mount(pageMarkup(SEARCH_IN_MODAL(true)));
  await openAfterClick();
  await page.fill('#q', 'abc');
  await page.focus('#q');
  await pressEscape(5);
  expect(await events()).toEqual(new Array(consumed ? 4 : 5).fill('cancel'));
  expect(await page.inputValue('#q')).toBe(consumed ? '' : 'abc');
  expect(await dialogOpen()).toBe(true);
});

/** A `base-select` select (picker styled too) in a modal. */
const BASE_SELECT_IN_MODAL = (guard: boolean): string =>
  `<style>select, ::picker(select) { appearance: base-select; }</style>
  <glass-modal-test id="a"${guard ? ' guard' : ''}><select id="bsel"><option>A</option><option>B</option></select></glass-modal-test>`;

/** Whether the engine has a `base-select` picker that can be opened. */
const hasBaseSelect = (): Promise<boolean> => page.evaluate(() => CSS.supports('appearance', 'base-select'));

/** Clicks the select and waits until its picker is really open: `:open` and the picker is painted (an option has a box). */
async function openPicker(): Promise<void> {
  await page.click('#bsel');
  await page.waitForFunction(() => {
    const select = document.getElementById('bsel') as HTMLSelectElement;
    return select.matches(':open') && select.options[1]!.getBoundingClientRect().width > 0;
  });
}

const pickerOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('bsel')!.matches(':open'));

test('E9: Esc with an open base-select picker closes the picker, not the modal, also with a guard', async () => {
  if (!(await hasBaseSelect())) return;
  await mount(pageMarkup(BASE_SELECT_IN_MODAL(true)));
  await openAfterClick();
  await openPicker();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // Neither the picker nor the guard took a second Esc: the modal got no `cancel`, and the picker is closed.
  expect(await events()).toEqual([]);
  expect(await pickerOpen()).toBe(false);
  expect(await dialogOpen()).toBe(true);
  await pressEscape(1);
  expect(await events()).toEqual(['cancel']);
  expect(await dialogOpen()).toBe(true);
});

test('E9b: without closedby, after a refusal, Esc on an open base-select picker closes the picker and fires no cancel', async () => {
  if (!(await hasBaseSelect())) return;
  await mount(pageMarkup(BASE_SELECT_IN_MODAL(true)));
  await openAfterClick();
  // The first refusal makes the controller take Esc from now on.
  await page.focus('glass-modal-test#a >> #first');
  await pressEscape(1);
  expect(await events()).toEqual(['cancel']);
  await openPicker();
  // The Esc keydown of an open picker does reach the document (focus is on one of its options): the controller must leave it.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await pickerOpen()).toBe(false);
  expect(await events()).toEqual(['cancel']);
  expect(await dialogOpen()).toBe(true);
}, { withoutNative: true });

test('E11: a hint popover inside a guarded modal takes the first Esc, the modal the second', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard><button id="hb" type="button">B</button><div id="hint" popover="hint">Hint</div></glass-modal-test>'));
  if (!(await page.evaluate(() => (document.getElementById('hint') as HTMLElement).popover === 'hint'))) return;
  await openAfterClick();
  await page.evaluate(() => (document.getElementById('hint') as HTMLElement).showPopover());
  expect(await page.evaluate(() => document.getElementById('hint')!.matches(':popover-open'))).toBe(true);
  await pressEscape(1);
  expect(await page.evaluate(() => document.getElementById('hint')!.matches(':popover-open'))).toBe(false);
  expect(await events()).toEqual([]);
  await pressEscape(1);
  expect(await events()).toEqual(['cancel']);
  expect(await dialogOpen()).toBe(true);
});

testBoth('E12: Esc six times with focus on the body in a guarded modal fires cancel every time, and once the guard lets go the next Esc closes', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" guard></glass-modal-test>'));
  await openAfterClick();
  await page.evaluate(() => (document.getElementById('a')!.shadowRoot!.activeElement as HTMLElement | null)?.blur());
  expect(await activeId()).toBe('BODY');
  await pressEscape(6);
  expect(await events()).toEqual(new Array(6).fill('cancel'));
  expect(await dialogOpen()).toBe(true);
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('guard'));
  await page.keyboard.press('Escape');
  await closed();
  expect(await events()).toEqual([...new Array(7).fill('cancel'), 'close::false:false']);
  expect(await isOpen()).toBe(false);
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
});

test('R1: show() between dialog.close() and its native close event reopens the modal, with one close event', async () => {
  await mount();
  await openFromOpener();
  await settled();
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const dialog = a.shadowRoot!.querySelector('dialog')!;
    let reopened: Promise<boolean> | undefined;
    // Mutation records are delivered as a microtask: after `dialog.close()` and before its `close` event task.
    const observer = new MutationObserver(() => {
      if (!dialog.open && !reopened) reopened = a.modal.show();
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    await a.modal.close();
    const shown = reopened ? await reopened : null;
    await new Promise((resolve) => setTimeout(resolve, 600));
    observer.disconnect();
    return { shown, modal: dialog.matches(':modal'), open: a.modal.open, closes: a.events.filter((event) => event.startsWith('close')).length };
  });
  expect(result).toEqual({ shown: true, modal: true, open: true, closes: 1 });
  await pressEscape(1);
  await page.waitForFunction(() => (document.getElementById('a') as GlassModalTest).events.length === 3);
  expect(await isOpen()).toBe(false);
});

/** The state that must be back to normal when every modal has closed. */
async function expectAllGone(...ids: string[]): Promise<void> {
  for (const id of ids) {
    expect(await page.evaluate((id) => (document.getElementById(id) as GlassModalTest).shadowRoot!.querySelector('dialog')!.matches(':modal'), id)).toBe(false);
    expect(await isOpen(id)).toBe(false);
  }
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  // Not inert: the page behind takes focus again.
  expect(
    await page.evaluate(() => {
      const behind = document.getElementById('behind') as HTMLButtonElement;
      behind.focus();
      return behind.matches(':focus');
    }),
  ).toBe(true);
}

async function openStack(markup: string): Promise<void> {
  await mount(pageMarkup(markup));
  await openFromOpener('a');
  await page.focus('glass-modal-test#a >> #first');
  expect(await show('b')).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
}

test('N1: close() on A while B is open closes B first, without cancel, and leaves nothing behind', async () => {
  await openStack('<glass-modal-test id="a" guard></glass-modal-test><glass-modal-test id="b" guard></glass-modal-test>');
  await page.evaluate(() => (document.getElementById('a') as GlassModalTest).modal.close());
  await closed('a');
  await closed('b');
  expect(await events('b')).toEqual(['close::false:false']);
  expect(await events('a')).toEqual(['close::false:false']);
  await expectAllGone('a', 'b');
});

test('N2: requestClose() on A while B is open asks B first, then A, and closes both', async () => {
  await openStack(openTwo);
  expect(await requestClose('a')).toBe(true);
  await expectAllGone('a', 'b');
  expect(await events('b')).toEqual(['cancel', 'close::false:false']);
  expect(await events('a')).toEqual(['cancel', 'close::false:false']);
});

test('N3: requestClose() on A stops at the first refusal: a guarded B stays, A stays', async () => {
  await openStack('<glass-modal-test id="a"></glass-modal-test><glass-modal-test id="b" guard></glass-modal-test>');
  expect(await requestClose('a')).toBe(false);
  expect(await dialogOpen('a')).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
  expect(await events('b')).toEqual(['cancel']);
  expect(await events('a')).toEqual([]);
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(true);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
});

test('N4: removing the host of A while B is open closes B too', async () => {
  await openStack(openTwo);
  await page.evaluate(() => document.getElementById('a')!.remove());
  await closed('b');
  expect(await isOpen('b')).toBe(false);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  expect(await page.evaluate(() => (document.getElementById('b') as GlassModalTest).shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(false);
  expect(
    await page.evaluate(() => {
      const behind = document.getElementById('behind') as HTMLButtonElement;
      behind.focus();
      return behind.matches(':focus');
    }),
  ).toBe(true);
});

// A dialog that leaves a connected host (a re-render), and close requests that overtake each other (review fixes)

const NESTED = '<glass-modal-test id="a"><glass-modal-test id="b"></glass-modal-test></glass-modal-test>';

test('L1: the dialog of an open modal is removed while the host stays: the lock and the slot are given back, and another modal opens', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.remove());
  const shown = await page.evaluate(
    () =>
      Promise.race([
        (document.getElementById('b') as GlassModalTest).modal.show(),
        new Promise<string>((resolve) => setTimeout(() => resolve('hung'), 3000)),
      ]),
  );
  expect(shown).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
  expect(await isOpen('a')).toBe(false);
  expect(await events('a')).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  expect(await requestClose('b')).toBe(true);
  await closed('b');
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
});

test('L2: a removed dialog is noticed without another call, and the modal opens again when the dialog is put back', async () => {
  await mount();
  await openFromOpener();
  await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.remove());
  await page.waitForFunction(() => document.documentElement.style.overflow === '' && !(document.getElementById('a') as GlassModalTest).modal.open, null, {
    timeout: 3000,
  });
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  expect(await events()).toEqual([]);
  await page.evaluate(() => {
    const host = document.getElementById('a') as GlassModalTest;
    host.shadowRoot!.append(Object.assign(document.createElement('dialog'), { innerHTML: '<button id="first" type="button">New</button>' }));
  });
  expect(await show()).toBe(true);
  expect(await dialogOpen()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
});

test('L3: the dialog of an open modal is moved inside the shadow root (it loses :modal): the lock and the slot are given back', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  await page.evaluate(() => {
    const root = document.getElementById('a')!.shadowRoot!;
    root.append(root.querySelector('dialog')!);
  });
  // The mutation observer notices it without another call.
  await page.waitForFunction(() => !(document.getElementById('a') as GlassModalTest).modal.open, null, { timeout: 3000 });
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  expect(await events('a')).toEqual([]);
  expect(await show('b')).toBe(true);
  expect(await dialogOpen('b')).toBe(true);
  // The moved dialog does not stay on the page as a plain open dialog.
  expect(
    await page.evaluate(() => {
      const dialog = (document.getElementById('a') as GlassModalTest).shadowRoot!.querySelector('dialog')!;
      return { open: dialog.hasAttribute('open'), visible: dialog.getBoundingClientRect().width > 0 };
    }),
  ).toEqual({ open: false, visible: false });
  // And A opens again.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await requestClose('b')).toBe(true);
  await closed('b');
  expect(await show('a')).toBe(true);
  expect(await page.evaluate(() => (document.getElementById('a') as GlassModalTest).shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
});

/** Mounts the markup, opens modal `a` from the opener and waits for its enter motion. Focus is on the body after. */
async function openAOnly(markup: string): Promise<void> {
  await mount(pageMarkup(markup));
  await openFromOpener('a');
  await settled('a');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
}

test('T5: show() of B (host inside A) while A is in its exit motion does not stack on it: A closes, B stays closed, nothing is left', async () => {
  await openAOnly(NESTED);
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const closing = a.modal.close();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const shown = await Promise.race([b.modal.show(), new Promise<string>((resolve) => setTimeout(() => resolve('hung'), 3000))]);
    await closing;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      shown,
      a: a.modal.open,
      b: b.modal.open,
      aModal: a.shadowRoot!.querySelector('dialog')!.matches(':modal'),
      bModal: b.shadowRoot!.querySelector('dialog')!.matches(':modal'),
      overflow: document.documentElement.style.overflow,
    };
  });
  expect(result).toEqual({ shown: false, a: false, b: false, aModal: false, bModal: false, overflow: '' });
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  expect(await events('b')).toEqual([]);
  await expectAllGone('a', 'b');
});

test('N5: show() of a modal whose host is inside a dialog that is closed, or has no slot for it, resolves false and leaves nothing', async () => {
  // Found by the random sequences (seeds of MODAL_FUZZ_SEED): the modal was left :modal with no size and the page locked.
  await mount(pageMarkup('<glass-modal-test id="a"><glass-modal-test id="b"></glass-modal-test><glass-modal-test id="c"></glass-modal-test></glass-modal-test>'));
  expect(await show('b')).toBe(false);
  await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.remove());
  expect(await show('c')).toBe(false);
  expect(await isOpen('b')).toBe(false);
  expect(await isOpen('c')).toBe(false);
  await expectAllGone('b', 'c');
});

test('N6: a removed dialog that is put back is not left open as a plain dialog', async () => {
  // Found by the random sequences: the stale `open` attribute made it visible again, with no controller owning it.
  await mount();
  await openFromOpener();
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const root = a.shadowRoot!;
    const dialog = root.querySelector('dialog')!;
    dialog.remove();
    await Promise.resolve();
    root.append(dialog);
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { open: a.modal.open, attribute: dialog.hasAttribute('open'), visible: dialog.getBoundingClientRect().width > 0 };
  });
  expect(result).toEqual({ open: false, attribute: false, visible: false });
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('N7: show() of B while B closes under A, and A lost its dialog meanwhile, resolves false: B is not reopened inside nothing', async () => {
  // Found by the random sequences (Firefox and WebKit by timing): B was taken back into the exit and left :modal with no size.
  await openStack(NESTED);
  await settled('b');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const closing = b.modal.close();
    a.shadowRoot!.querySelector('dialog')!.remove();
    const shown = await b.modal.show();
    await closing;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { shown, a: a.modal.open, b: b.modal.open, bModal: b.shadowRoot!.querySelector('dialog')!.matches(':modal'), overflow: document.documentElement.style.overflow };
  });
  expect(result).toEqual({ shown: false, a: false, b: false, bModal: false, overflow: '' });
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
});

test('T5: A is opened again while it closes: B (host inside A) stacks on it', async () => {
  await openAOnly(NESTED);
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const closing = a.modal.close();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const shown = b.modal.show();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const reopened = await a.modal.show();
    const result = await Promise.race([shown, new Promise<string>((resolve) => setTimeout(() => resolve('hung'), 3000))]);
    await closing;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      reopened,
      shown: result,
      a: a.modal.open,
      b: b.modal.open,
      aModal: a.shadowRoot!.querySelector('dialog')!.matches(':modal'),
      bModal: b.shadowRoot!.querySelector('dialog')!.matches(':modal'),
      bVisible: b.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().width > 0,
    };
  });
  expect(result).toEqual({ reopened: true, shown: true, a: true, b: true, aModal: true, bModal: true, bVisible: true });
});

test('T1: close() on A while B is in its exit motion, then show() on A: show() is true and A stays open', async () => {
  await openStack(NESTED);
  await settled('b');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const closing = a.modal.close();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const shown = await a.modal.show();
    await closing;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return {
      shown,
      a: a.modal.open,
      aDialog: a.shadowRoot!.querySelector('dialog')!.open,
      b: b.modal.open,
      aEvents: [...a.events],
      overflow: document.documentElement.style.overflow,
      hasModal: window.glassModal.hasModal(),
    };
  });
  expect(result).toEqual({ shown: true, a: true, aDialog: true, b: false, aEvents: [], overflow: 'hidden', hasModal: true });
});

test('T2: B is opened again during its exit motion that A started: A stays open under B', async () => {
  await openStack(NESTED);
  await settled('b');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const closing = a.modal.close();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const shown = await b.modal.show();
    await closing;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return {
      shown,
      a: a.modal.open,
      aDialog: a.shadowRoot!.querySelector('dialog')!.open,
      b: b.modal.open,
      bDialog: b.shadowRoot!.querySelector('dialog')!.open,
      aEvents: [...a.events],
      overflow: document.documentElement.style.overflow,
    };
  });
  expect(result).toEqual({ shown: true, a: true, aDialog: true, b: true, bDialog: true, aEvents: [], overflow: 'hidden' });
});

test('T3: show() of B waits for the exit of A, and close() on B meanwhile wins: show() is false and B stays closed', async () => {
  await mount(pageMarkup(openTwo));
  await openFromOpener('a');
  await settled('a');
  // Opened from outside A: A has to close first.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const b = document.getElementById('b') as GlassModalTest;
    const shown = b.modal.show();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await b.modal.close();
    const result = await shown;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { result, a: a.modal.open, b: b.modal.open, bDialog: b.shadowRoot!.querySelector('dialog')!.open, overflow: document.documentElement.style.overflow };
  });
  expect(result).toEqual({ result: false, a: false, b: false, bDialog: false, overflow: '' });
});

test('T4: requestClose() on A waits for the exit of B, and show() on A meanwhile wins: requestClose() is false and A stays open', async () => {
  await openStack(NESTED);
  await settled('b');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const closing = a.modal.requestClose();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const shown = await a.modal.show();
    const closed = await closing;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { shown, closed, a: a.modal.open, aDialog: a.shadowRoot!.querySelector('dialog')!.open, overflow: document.documentElement.style.overflow };
  });
  expect(result).toEqual({ shown: true, closed: false, a: true, aDialog: true, overflow: 'hidden' });
});

test('X1: an exit animation that does not finish in time still closes after about 2 seconds', async () => {
  await mount();
  await openFromOpener();
  await settled();
  const ms = await page.evaluate(async () => {
    const a = document.getElementById('a') as GlassModalTest;
    const dialog = a.shadowRoot!.querySelector('dialog')!;
    dialog.style.transition = 'opacity 60s linear';
    const start = performance.now();
    await a.modal.close();
    return { ms: performance.now() - start, open: dialog.open };
  });
  expect(ms.open).toBe(false);
  expect(ms.ms).toBeGreaterThan(1800);
  expect(ms.ms).toBeLessThan(2500);
  expect(await events()).toEqual(['close::false:false']);
});

// Random sequences

/** The result of one random sequence. */
interface FuzzResult {
  failures: string[];
  /** The layout and the steps that ran. They can be passed back as `layout` and `script` to run the same sequence again. */
  layout: string;
  script: string[];
}

interface FuzzInput {
  seed: number;
  base: string;
  exitMs: number;
  /** Replay: the layout and the steps of an earlier result (the seed is not used for them). */
  layout?: string;
  script?: string[];
}

/**
 * One seeded random sequence on 2 or 3 modals (nested, separate or mixed): show, close, requestClose, the guard on and
 * off, reopen, dialog removed, restored and moved, host removed, restored and moved, focus changes, and waits of 0, one
 * frame, half the exit and the whole exit. After it settles, the invariants are checked. Runs in the page, so it uses
 * nothing from this file.
 */
async function fuzzSequence({ seed, base, exitMs, layout: replayLayout, script: replayScript }: FuzzInput): Promise<FuzzResult> {
  let state = seed >>> 0;
  const random = (): number => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(random() * n);
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  const tag = (id: string, inner = ''): string => `<glass-modal-test id="${id}" style="--glass-motion-fade-duration: ${exitMs}ms">${inner}</glass-modal-test>`;
  const layouts = [
    ['a,b', tag('a') + tag('b')],
    ['a>b', tag('a', tag('b'))],
    ['a,b,c', tag('a') + tag('b') + tag('c')],
    ['a>b>c', tag('a', tag('b', tag('c')))],
    ['a>(b,c)', tag('a', tag('b') + tag('c'))],
    ['a>b,c', tag('a', tag('b')) + tag('c')],
  ] as const;
  const [layoutName, markup] = layouts.find(([name]) => name === replayLayout) ?? layouts[int(layouts.length)]!;
  const ids = layoutName.includes('c') ? ['a', 'b', 'c'] : ['a', 'b'];

  window.glassModal.define();
  document.body.innerHTML = base + markup;
  document.documentElement.removeAttribute('style');
  const hosts = ids.map((id) => document.getElementById(id) as GlassModalTest);
  await Promise.all(hosts.map((host) => host.updateComplete));
  const dialogs = hosts.map((host) => host.shadowRoot!.querySelector('dialog')!);
  const parents = hosts.map((host) => ids.indexOf(host.parentElement?.id ?? ''));
  const removedDialogs = new Set<number>();
  const removedHosts = new Map<number, { parent: Node; next: Node | null }>();
  const pending: Array<{ label: string; done: boolean }> = [];
  const failures: string[] = [];

  const track = (label: string, promise: Promise<unknown>): void => {
    const entry = { label, done: false };
    pending.push(entry);
    promise.then(
      () => (entry.done = true),
      (error) => {
        entry.done = true;
        failures.push(`${label} rejected: ${String(error)}`);
      },
    );
  };

  const ops: Array<[string, (i: number) => void]> = [
    ['show', (i) => track(`show ${ids[i]}`, hosts[i]!.modal.show())],
    ['close', (i) => track(`close ${ids[i]}`, hosts[i]!.modal.close('x'))],
    ['requestClose', (i) => track(`requestClose ${ids[i]}`, hosts[i]!.modal.requestClose())],
    ['guard', (i) => hosts[i]!.toggleAttribute('guard')],
    [
      'reopen',
      (i) => {
        track(`close ${ids[i]}`, hosts[i]!.modal.close());
        track(`show ${ids[i]}`, hosts[i]!.modal.show());
      },
    ],
    [
      'removeDialog',
      (i) => {
        if (dialogs[i]!.parentNode !== hosts[i]!.shadowRoot) return;
        dialogs[i]!.remove();
        removedDialogs.add(i);
      },
    ],
    [
      'restoreDialog',
      (i) => {
        if (!removedDialogs.delete(i)) return;
        hosts[i]!.shadowRoot!.append(dialogs[i]!);
      },
    ],
    [
      'moveDialog',
      (i) => {
        if (dialogs[i]!.parentNode === hosts[i]!.shadowRoot) hosts[i]!.shadowRoot!.append(dialogs[i]!);
      },
    ],
    [
      'removeHost',
      (i) => {
        const host = hosts[i]!;
        if (!host.isConnected || removedHosts.has(i)) return;
        removedHosts.set(i, { parent: host.parentNode!, next: host.nextSibling });
        host.remove();
      },
    ],
    [
      'restoreHost',
      (i) => {
        const place = removedHosts.get(i);
        if (!place) return;
        removedHosts.delete(i);
        place.parent.insertBefore(hosts[i]!, place.next?.parentNode === place.parent ? place.next : null);
      },
    ],
    [
      'moveHost',
      (i) => {
        const host = hosts[i]!;
        if (host.isConnected) host.parentNode!.append(host);
      },
    ],
    ['focus', (i) => hosts[i]!.shadowRoot!.querySelector<HTMLElement>('#first')?.focus()],
    ['blur', () => (document.activeElement as HTMLElement | null)?.blur()],
  ];
  const waits = ['0', 'frame', 'half', 'full'];

  // The steps: `name id` or `wait kind`. A generated sequence is the same list a replay passes in.
  const script: string[] = replayScript ?? [];
  if (!replayScript) {
    const steps = 8 + int(18);
    for (let step = 0; step < steps; step++) {
      script.push(`${ops[int(ops.length)]![0]} ${ids[int(ids.length)]}`);
      if (random() < 0.7) script.push(`wait ${waits[int(4)]}`);
    }
  }
  for (const entry of script) {
    const [name, argument] = entry.split(' ') as [string, string];
    if (name === 'wait') {
      if (argument === '0') await Promise.resolve();
      else if (argument === 'frame') await new Promise((resolve) => requestAnimationFrame(resolve));
      else await sleep(argument === 'half' ? exitMs / 2 : exitMs);
      continue;
    }
    try {
      ops.find(([candidate]) => candidate === name)![1](ids.indexOf(argument));
    } catch (error) {
      failures.push(`${entry} threw: ${String(error)}`);
    }
  }

  // Settle: every promise resolves, then the exit motion is long over.
  const start = performance.now();
  while (pending.some((entry) => !entry.done) && performance.now() - start < 3000) await sleep(20);
  await sleep(exitMs * 2 + 100);
  for (const entry of pending) if (!entry.done) failures.push(`${entry.label} is still pending`);

  const contains = (outer: Node, inner: Node | null): boolean => {
    for (let node = inner; node; ) {
      if (node === outer) return true;
      node = node instanceof Element && node.assignedSlot ? node.assignedSlot : node instanceof ShadowRoot ? node.host : node.parentNode;
    }
    return false;
  };
  const open = hosts.map((host) => host.modal.open);
  const modal = dialogs.map((dialog) => dialog.matches(':modal'));
  const visible = dialogs.map((dialog) => dialog.getBoundingClientRect().width > 0);
  const anyOpen = open.some(Boolean);
  const summary = ids
    .map((id, i) => `${id}:${open[i] ? 'open' : 'closed'}/${modal[i] ? 'modal' : 'plain'}/${visible[i] ? 'visible' : 'hidden'} [${hosts[i]!.events.join(',')}]`)
    .join(' ');
  ids.forEach((id, i) => {
    if (open[i] !== modal[i] || open[i] !== visible[i]) failures.push(`state of ${id} differs (controller / :modal / visible): ${summary}`);
  });
  const stack = window.glassModal.stackIds();
  const openIds = ids.filter((_, i) => open[i]);
  if (new Set(stack).size !== stack.length || stack.length !== openIds.length || openIds.some((id) => !stack.includes(id))) {
    failures.push(`stack [${stack.join(',')}] differs from the open modals [${openIds.join(',')}]`);
  }
  // A modal in another one (its host is inside that dialog) is never below it, and never open without it.
  hosts.forEach((_, i) => {
    const parent = parents[i]!;
    if (parent < 0 || !open[i]) return;
    if (!open[parent]) failures.push(`${ids[i]} is open in the closed dialog of ${ids[parent]}: ${summary}`);
    else if (stack.indexOf(ids[parent]!) > stack.indexOf(ids[i]!)) failures.push(`${ids[i]} is below its parent ${ids[parent]} on the stack`);
  });
  const locked = document.documentElement.style.overflow === 'hidden';
  if (locked !== anyOpen) failures.push(`scroll lock is ${locked ? 'held' : 'free'} with ${anyOpen ? 'an open' : 'no open'} modal`);
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  dialogs.forEach((dialog, i) => {
    if (!modal[i] && active && active !== document.body && contains(dialog, active)) failures.push(`focus is inside the closed dialog of ${ids[i]}`);
  });
  const behind = document.getElementById('behind') as HTMLElement;
  behind.focus();
  const behindFocused = document.activeElement === behind;
  if (behindFocused === anyOpen) failures.push(anyOpen ? 'the page behind took focus under an open modal' : 'the page is inert with no open modal');

  // Teardown: leaves nothing behind for the next sequence.
  for (const host of hosts) host.remove();
  if (window.glassModal.stackIds().length > 0) failures.push('the stack is not empty after the hosts were removed');
  if (document.documentElement.style.overflow === 'hidden') failures.push('scroll lock is held after the hosts were removed');
  return { failures, layout: layoutName, script };
}

const FUZZ_RUNS = Number(process.env.MODAL_FUZZ_RUNS ?? 8);
const FUZZ_SEED = Number(process.env.MODAL_FUZZ_SEED ?? 1);

bunTest(
  `fuzz: ${FUZZ_RUNS} seeded random sequences of modal calls and DOM changes keep the invariants`,
  async () => {
    await open();
    try {
      const reports: string[] = [];
      const base = pageMarkup('');
      // A failed sequence can leave the page in a state that is not clean: the next one runs on a fresh page.
      const run = async (input: Omit<FuzzInput, 'base' | 'exitMs'>): Promise<FuzzResult> => {
        const result = await page.evaluate(fuzzSequence, { ...input, base, exitMs: 60 });
        if (result.failures.length > 0) await open();
        return result;
      };
      // Debugging: MODAL_FUZZ_SHRINK=1 cuts a failing sequence down step by step, MODAL_FUZZ_REPLAY='{"layout":..,"script":[..]}' runs one again.
      const shrink = async (failed: FuzzResult): Promise<FuzzResult> => {
        let best = failed;
        for (let index = 0; index < best.script.length; ) {
          const script = best.script.filter((_, at) => at !== index);
          const result = await run({ seed: 0, layout: best.layout, script });
          if (result.failures.length > 0) best = result;
          else index++;
        }
        return best;
      };
      const replay = process.env.MODAL_FUZZ_REPLAY ? (JSON.parse(process.env.MODAL_FUZZ_REPLAY) as { layout: string; script: string[] }) : null;
      for (let count = 0; count < (replay ? 1 : FUZZ_RUNS); count++) {
        const seed = FUZZ_SEED + count;
        let result = await run(replay ? { seed, ...replay } : { seed });
        if (result.failures.length > 0 && process.env.MODAL_FUZZ_SHRINK) result = await shrink(result);
        if (result.failures.length > 0) {
          reports.push(`seed ${seed}: ${result.failures.join('; ')}\n  ${JSON.stringify({ layout: result.layout, script: result.script })}`);
        }
      }
      expect(reports).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(crashed).toBe(false);
    } finally {
      await context.close();
    }
  },
  TEST_TIMEOUT_MS + FUZZ_RUNS * (process.env.MODAL_FUZZ_SHRINK ? 120_000 : 4000),
);

// S11: toggle events on the host, and the exit motion of the component

/** The same test with native toggle events, and with an engine that has none, so the controller synthesises them. */
const testToggle = (name: string, run: () => Promise<void>): void => {
  test(name, run);
  test(`${name} (synthesised, engine without toggle events)`, run, { withoutToggle: true });
};

const toggles = (id = 'a'): Promise<string[]> => page.evaluate((id) => [...(document.getElementById(id) as GlassModalTest).toggles], id);
const waitForToggles = (count: number, id = 'a'): Promise<unknown> =>
  page.waitForFunction(([id, count]) => (document.getElementById(id as string) as GlassModalTest).toggles.length >= (count as number), [id, count]);

testToggle('T1: beforetoggle and toggle reach the host as ToggleEvents on open and on close, once each, in order', async () => {
  await mount();
  await openFromOpener();
  await waitForToggles(2);
  expect(await toggles()).toEqual(['beforetoggle:closed>open:true:false:true', 'toggle:closed>open:false:false:true']);
  await requestClose('a', 'x');
  await closed();
  await waitForToggles(4);
  // Nothing doubled later (a native event and a synthesised one).
  await page.waitForTimeout(150);
  expect(await toggles()).toEqual([
    'beforetoggle:closed>open:true:false:true',
    'toggle:closed>open:false:false:true',
    'beforetoggle:open>closed:false:false:true',
    'toggle:open>closed:false:false:true',
  ]);
  // The close of the browser comes before the host `close`: `beforetoggle` of the close is the first of its events.
  expect(await events()).toEqual(['cancel', 'close:x:false:false']);
});

testToggle('T2: beforetoggle of an open is cancelable; preventing it makes show() resolve false and nothing opens', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" refuse-open></glass-modal-test>'));
  await page.focus('#opener');
  expect(await show()).toBe(false);
  expect(await dialogOpen()).toBe(false);
  expect(await isOpen()).toBe(false);
  expect(await page.evaluate(() => window.glassModal.hasModal())).toBe(false);
  expect(await rootStyle()).toBe(null);
  await page.waitForTimeout(150);
  // The refused open has no `toggle` and no `close`.
  expect(await toggles()).toEqual(['beforetoggle:closed>open:true:false:true']);
  expect(await events()).toEqual([]);
  // It can be opened afterwards, and the page behind is still reachable until then.
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('refuse-open'));
  expect(await show()).toBe(true);
  expect(await dialogOpen()).toBe(true);
});

testToggle('T3: an ancestor that prevents the toggle events (capture) breaks nothing: the modal opens, closes, and returns focus', async () => {
  await mount();
  await page.evaluate(() => {
    for (const type of ['beforetoggle', 'toggle']) {
      // Only the `beforetoggle` of an open is cancelable; the rest ignore `preventDefault()`.
      document.addEventListener(type, (event) => ((event as ToggleEvent).newState === 'open' && type === 'beforetoggle' ? undefined : event.preventDefault()), true);
    }
  });
  await openFromOpener();
  await waitForToggles(2);
  await requestClose('a', 'y');
  await closed();
  await waitForToggles(4);
  expect(await events()).toEqual(['cancel', 'close:y:false:false']);
  expect(await dialogOpen()).toBe(false);
  expect(await activeId()).toBe('opener');
});

testToggle('T4: a close by Esc (the browser started it) is announced with beforetoggle before the host close event, and toggle after', async () => {
  await mount();
  await openFromOpener();
  await settled();
  await page.keyboard.press('Escape');
  await closed();
  await waitForToggles(4);
  expect((await toggles()).slice(2)).toEqual(['beforetoggle:open>closed:false:false:true', 'toggle:open>closed:false:false:true']);
});

test('T5: toggle events of a popover inside the modal are not forwarded as the modal ones', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a"><button id="pinv" type="button" commandfor="pop" command="toggle-popover">Pop</button>
      <glass-popover-test id="pop"><button id="pin" type="button">In popover</button></glass-popover-test></glass-modal-test>`),
  );
  await openFromOpener();
  await waitForToggles(2);
  await settled();
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await page.waitForTimeout(150);
  expect(await toggles()).toEqual(['beforetoggle:closed>open:true:false:true', 'toggle:closed>open:false:false:true']);
});

test('X1: the exit waits for exitMotion of the component, then closes', async () => {
  await mount();
  await page.evaluate(() => {
    const host = document.getElementById('a') as GlassModalTest;
    host.exitMotionTest = () => new Promise<void>((resolve) => ((window as unknown as { __release: () => void }).__release = resolve));
  });
  await openFromOpener();
  await settled();
  await page.evaluate(() => void (document.getElementById('a') as GlassModalTest).modal.requestClose());
  // The fade (0.3 s) is long over, the dialog still waits.
  await page.waitForTimeout(700);
  expect(await dialogOpen()).toBe(true);
  expect(await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.hasAttribute('data-closing'))).toBe(true);
  expect(await events()).toEqual(['cancel']);
  await page.evaluate(() => (window as unknown as { __release: () => void }).__release());
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
});

test('X2: exitMotion that never settles is cut off after 2 s; one that rejects does not hold the close', async () => {
  await mount();
  await page.evaluate(() => {
    (document.getElementById('a') as GlassModalTest).exitMotionTest = () => new Promise<void>(() => undefined);
  });
  await openFromOpener();
  await settled();
  const started = Date.now();
  await page.evaluate(() => void (document.getElementById('a') as GlassModalTest).modal.close());
  await page.waitForTimeout(1500);
  expect(await dialogOpen()).toBe(true);
  await closed();
  const waited = Date.now() - started;
  expect(waited).toBeGreaterThanOrEqual(1900);
  expect(waited).toBeLessThan(4500);
  await page.evaluate(() => {
    (document.getElementById('a') as GlassModalTest).exitMotionTest = () => Promise.reject(new Error('spring cancelled'));
  });
  await page.evaluate(() => ((document.getElementById('a') as GlassModalTest).events.length = 0));
  expect(await show()).toBe(true);
  await settled();
  await page.evaluate(() => (document.getElementById('a') as GlassModalTest).modal.close());
  await closed();
  expect(await dialogOpen()).toBe(false);
});

test('X3: the scrim is the --glass-color-scrim token (black at 20%), --glass-modal-scrim still overrides it', async () => {
  await mount();
  await openFromOpener();
  await settled();
  const scrim = (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.getElementById('a')!.shadowRoot!.querySelector('dialog')!, '::backdrop').backgroundColor);
  expect(await scrim()).toBe('rgba(0, 0, 0, 0.2)');
  await page.evaluate(() => document.getElementById('a')!.style.setProperty('--glass-modal-scrim', 'rgb(255 0 0)'));
  expect(await scrim()).toBe('rgb(255, 0, 0)');
});

// RTL

test('RTL: focus, Tab, Esc and focus return work with dir rtl, and a popover inside the modal opens at the inline start side', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a"><button id="pinv" type="button" commandfor="pop" command="toggle-popover">Pop</button>
      <glass-popover-test id="pop" placement="start"><button id="pin" type="button">In popover</button></glass-popover-test></glass-modal-test>`),
  );
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  await openFromOpener();
  expect(await activeId()).toBe('first');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(['opener', 'behind', 'after']).not.toContain(await activeId());
  }
  await page.click('#pinv');
  await page.waitForFunction(() => document.getElementById('pop')!.matches(':popover-open'));
  await page.waitForFunction(() => document.getElementById('pop')!.getAnimations().length === 0);
  const placed = await page.evaluate(() => {
    const popover = document.getElementById('pop')!.getBoundingClientRect();
    const anchor = document.getElementById('pinv')!.getBoundingClientRect();
    return { rightOfAnchor: popover.left >= anchor.right - 1, inView: popover.left >= 0 && popover.right <= innerWidth };
  });
  expect(placed).toEqual({ rightOfAnchor: true, inView: true });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('pop')!.matches(':popover-open'));
  await page.keyboard.press('Escape');
  await closed();
  expect(await activeId()).toBe('opener');
});

// setModal: an open dialog that is not modal (the page behind stays usable), and back

const SWAP_MARKUP = pageMarkup(`<div id="fx" style="position:fixed;z-index:2147483647;left:440px;top:330px;width:140px;height:100px;background:red"></div>
  <glass-modal-test id="a" switchable><div id="sc" style="height:60px;overflow:auto"><div style="height:1000px"></div></div><input id="in">
  <iframe id="fr" style="width:80px;height:30px" srcdoc="<script>parent.__loads=(parent.__loads||0)+1<\\/script>"></iframe></glass-modal-test>
  <glass-modal-test id="b"></glass-modal-test>`);

const setModal = (modal: boolean, id = 'a'): Promise<void> =>
  page.evaluate(([id, modal]) => (document.getElementById(id as string) as GlassModalTest).modal.setModal(modal as boolean), [id, modal] as const);
/** Whether the dialog blocks the page now (the layer's word: a switchable dialog is never `:modal` to the browser). */
const isModal = (id = 'a'): Promise<boolean> => page.evaluate((id) => (document.getElementById(id) as GlassModalTest).modal.modal, id);
const frames = (count = 8): Promise<void> =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let left = count;
        const step = (): void => (--left > 0 ? void requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );
const rootLocked = (): Promise<boolean> => page.evaluate(() => document.documentElement.style.overflow === 'hidden');
const behindClicks = (): Promise<number> => page.evaluate(() => (window as unknown as { __behindClicks?: number }).__behindClicks ?? 0);
/** What the user would hit at the middle of the dialog: the host of the dialog when it is above the red box, else the box. */
const topAtDialog = (): Promise<string> =>
  page.evaluate(() => {
    const dialog = document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    const hit = document.elementFromPoint(dialog.left + dialog.width / 2, dialog.top + dialog.height / 2);
    return hit?.closest('glass-modal-test')?.id ?? hit?.id ?? '';
  });

/** Opens `a` from the opener, puts state into it (input value and selection, scroll position) and waits for the quiet. */
async function openWithState(): Promise<void> {
  await mount(SWAP_MARKUP);
  await openFromOpener();
  await page.focus('#in');
  await page.keyboard.type('hello');
  await page.evaluate(() => {
    (document.getElementById('in') as HTMLInputElement).setSelectionRange(1, 3);
    document.getElementById('sc')!.scrollTop = 123;
  });
  await frames();
}

const state = (): Promise<{ value: string; selection: [number | null, number | null]; scroll: number; loads: number; active: string | null }> =>
  page.evaluate(() => {
    const input = document.getElementById('in') as HTMLInputElement;
    let element: Element | null = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return {
      value: input.value,
      selection: [input.selectionStart, input.selectionEnd],
      scroll: document.getElementById('sc')!.scrollTop,
      loads: (window as unknown as { __loads?: number }).__loads ?? 0,
      active: element ? element.id || element.tagName : null,
    };
  });

testBoth('setModal(false): no cancel, close, beforetoggle or toggle on the host; focus, input, scroll position and iframe stay', async () => {
  await openWithState();
  const before = await state();
  expect(before).toMatchObject({ value: 'hello', selection: [1, 3], scroll: 123, active: 'in' });
  const eventsBefore = await events();
  const togglesBefore = await toggles();
  await setModal(false);
  await frames();
  expect(await isModal()).toBe(false);
  expect(await page.evaluate(() => (document.getElementById('a') as GlassModalTest).modal.modal)).toBe(false);
  expect(await dialogOpen()).toBe(true);
  expect(await isOpen()).toBe(true);
  expect(await state()).toEqual(before);
  expect(await events()).toEqual(eventsBefore);
  expect(await toggles()).toEqual(togglesBefore);
  await setModal(true);
  await frames();
  expect(await isModal()).toBe(true);
  expect(await state()).toEqual(before);
  expect(await events()).toEqual(eventsBefore);
  expect(await toggles()).toEqual(togglesBefore);
});

testBoth('a switchable dialog: Esc closes it through the guard while it is modal (focus inside or nowhere) and while it is not modal (focus inside)', async () => {
  await openWithState();
  await page.evaluate(() => document.getElementById('a')!.setAttribute('guard', ''));
  // Modal, focus inside: the guard refuses, the dialog stays.
  await page.keyboard.press('Escape');
  await frames();
  expect(await events()).toEqual(['cancel']);
  expect(await isOpen()).toBe(true);
  // Modal, focus nowhere (the body): Esc still asks.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Escape');
  await frames();
  expect(await events()).toEqual(['cancel', 'cancel']);
  expect(await isOpen()).toBe(true);
  // Not modal, focus inside: asks too, and without the guard it closes.
  await setModal(false);
  await frames();
  await page.focus('#in');
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('guard'));
  await page.keyboard.press('Escape');
  await closed();
  expect(await events()).toEqual(['cancel', 'cancel', 'cancel', 'close::false:false']);
});

test('the inert page has several holders: a layer that lets go leaves the page inert while another layer holds it', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a" switchable><button id="ina" type="button">In a</button>
      <glass-modal-test id="c" switchable><input id="inc"></glass-modal-test></glass-modal-test>`),
  );
  const inertBehind = (): Promise<boolean> => page.evaluate(() => document.getElementById('behind')!.closest('[inert]') !== null);
  await openFromOpener();
  await page.focus('#ina');
  expect(await show('c')).toBe(true);
  await frames();
  expect(await inertBehind()).toBe(true);
  // The outer one is not modal any more, the inner one still is: the page stays out of reach.
  await setModal(false, 'a');
  await frames();
  expect(await inertBehind()).toBe(true);
  await setModal(false, 'c');
  await frames();
  expect(await inertBehind()).toBe(false);
  await setModal(true, 'c');
  await frames();
  expect(await inertBehind()).toBe(true);
  await requestClose('c');
  await closed('c');
  await requestClose('a');
  await closed('a');
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
});

test('a switchable dialog above another one stays reachable when the one below becomes modal (two sheets side by side)', async () => {
  await mount(pageMarkup('<glass-modal-test id="a" switchable><input id="ina"></glass-modal-test><glass-modal-test id="b" switchable><input id="inb"></glass-modal-test>'));
  await openFromOpener('a');
  await setModal(false, 'a');
  await page.focus('#behind');
  expect(await show('b')).toBe(true);
  await setModal(false, 'b');
  await frames();
  // The one below goes modal while the one above is not: the one above is above it and stays alive.
  await setModal(true, 'a');
  await frames();
  expect(await isModal('a')).toBe(true);
  expect(await page.evaluate(() => document.getElementById('b')!.closest('[inert]') !== null)).toBe(false);
  expect(await page.evaluate(() => document.getElementById('behind')!.closest('[inert]') !== null)).toBe(true);
  await page.click('#inb');
  expect(await activeId()).toBe('inb');
});

test('a switchable dialog opened from inside a modal one is reachable although it sits elsewhere in the page (a portal)', async () => {
  await mount(
    pageMarkup(`<glass-modal-test id="a" switchable><button id="ina" type="button">In a</button></glass-modal-test>
      <glass-modal-test id="p" switchable><input id="inp"></glass-modal-test>`),
  );
  await openFromOpener();
  await page.focus('#ina');
  // The portal host was swept when `a` opened: it is inert now, and the open from inside `a` lets it through.
  expect(await page.evaluate(() => document.getElementById('p')!.hasAttribute('inert'))).toBe(true);
  expect(await show('p')).toBe(true);
  await frames();
  expect(await page.evaluate(() => document.getElementById('p')!.hasAttribute('inert'))).toBe(false);
  await page.click('#inp');
  expect(await activeId()).toBe('inp');
  // And it is held again when the layer above is gone.
  await requestClose('p');
  await closed('p');
  await frames();
  expect(await page.evaluate(() => document.getElementById('p')!.hasAttribute('inert'))).toBe(true);
});

test('inert: an element the app made inert before stays inert, an element added while the page is held is made inert too, and a sheet in a shadow root holds the shadow tree', async () => {
  await mount(`${pageMarkup('<div id="wrap"><glass-modal-test id="a" switchable><input id="in"></glass-modal-test></div>')}<p id="pre" inert>App</p>`);
  await page.evaluate(() => {
    const root = document.getElementById('wrap')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<button id="shadowbtn" type="button">In shadow</button><slot></slot>';
  });
  const has = (selector: string): Promise<boolean> => page.evaluate((selector) => document.querySelector(selector)!.closest('[inert]') !== null, selector);
  await openFromOpener();
  await frames();
  expect(await page.evaluate(() => document.getElementById('wrap')!.shadowRoot!.getElementById('shadowbtn')!.hasAttribute('inert'))).toBe(true);
  expect(await has('#behind')).toBe(true);
  expect(await page.evaluate(() => document.getElementById('wrap')!.hasAttribute('inert'))).toBe(false);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="late" type="button">Late</button>'));
  await frames();
  expect(await has('#late')).toBe(true);
  await setModal(false);
  await frames();
  expect(await has('#late')).toBe(false);
  expect(await has('#behind')).toBe(false);
  expect(await has('#pre')).toBe(true);
  await requestClose();
  await closed();
  expect(await has('#pre')).toBe(true);
  expect(await page.evaluate(() => document.getElementById('wrap')!.shadowRoot!.getElementById('shadowbtn')!.hasAttribute('inert'))).toBe(false);
});

testBoth('setModal: no blur, focus, focusin, focusout or change anywhere, either way; the page is inert only while the dialog is modal', async () => {
  await openWithState();
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { __focus: string[] }).__focus = log;
    for (const [name, target] of [['in', document.getElementById('in')!], ['opener', document.getElementById('opener')!], ['document', document]] as const) {
      for (const type of ['focus', 'blur', 'focusin', 'focusout', 'change']) target.addEventListener(type, () => log.push(`${name}:${type}`), true);
    }
  });
  const inertBehind = (): Promise<boolean> => page.evaluate(() => document.getElementById('behind')!.hasAttribute('inert') || document.getElementById('behind')!.closest('[inert]') !== null);
  expect(await inertBehind()).toBe(true);
  await setModal(false);
  await frames();
  expect(await inertBehind()).toBe(false);
  await setModal(true);
  await frames();
  expect(await inertBehind()).toBe(true);
  await setModal(false);
  await setModal(true);
  await frames();
  expect(await page.evaluate(() => (window as unknown as { __focus: string[] }).__focus)).toEqual([]);
  expect((await state()).active).toBe('in');
  // Closed: nothing stays inert, and nothing the app had inert is touched.
  await requestClose();
  await closed();
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
});

test('setModal(false): the page behind can be clicked and scrolled, the scroll lock is off, the dialog stays above the page', async () => {
  await openWithState();
  expect(await rootLocked()).toBe(true);
  await setModal(false);
  await frames();
  expect(await rootLocked()).toBe(false);
  // Above a fixed element with the highest z-index: it is in the top layer.
  expect(await topAtDialog()).toBe('a');
  await page.click('#behind');
  expect(await behindClicks()).toBe(1);
  await page.mouse.move(40, 600);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => window.scrollY > 100);
  expect(await events()).toEqual([]);
});

test('setModal(true): the page is out of reach again, the scroll is locked again, Esc goes through cancel', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  await setModal(true);
  await frames();
  expect(await rootLocked()).toBe(true);
  expect(await isModal()).toBe(true);
  expect(await topAtDialog()).toBe('a');
  // Where would a real click on the button behind go?
  const hit = await page.evaluate(() => {
    const r = document.getElementById('behind')!.getBoundingClientRect();
    return document.elementFromPoint(r.left + 2, r.top + 2)?.id ?? '';
  });
  expect(hit).not.toBe('behind');
  await page.keyboard.press('Escape');
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
  expect(await rootLocked()).toBe(false);
});

testBoth('setModal(false): Esc is a close request only while focus is inside the dialog, and the guard can refuse it', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  // Focus on the page: Esc is the page's.
  await page.focus('#behind');
  await page.keyboard.press('Escape');
  await frames();
  expect(await isOpen()).toBe(true);
  expect(await events()).toEqual([]);
  // Focus inside, a guard that refuses: cancel, still open, and a second Esc asks again.
  await page.evaluate(() => document.getElementById('a')!.setAttribute('guard', ''));
  await page.focus('#in');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await frames();
  expect(await events()).toEqual(['cancel', 'cancel', 'cancel']);
  expect(await isOpen()).toBe(true);
  expect(await dialogOpen()).toBe(true);
  // Without the guard it closes.
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('guard'));
  await page.keyboard.press('Escape');
  await closed();
  expect(await isOpen()).toBe(false);
});

test('setModal(false) with closedby any: a tap on the page goes to the page and never closes the dialog', async () => {
  await mount(SWAP_MARKUP.replace('<glass-modal-test id="a" switchable>', '<glass-modal-test id="a" switchable closed-by="any">'));
  await openFromOpener();
  // Modal: a click on the backdrop closes (the control of this test).
  await setModal(false);
  await frames();
  await page.click('#behind');
  await page.mouse.click(900, 700);
  await frames();
  expect(await behindClicks()).toBe(1);
  expect(await events()).toEqual([]);
  expect(await isOpen()).toBe(true);
  // Back to modal: a click on the backdrop closes through cancel again.
  await setModal(true);
  await frames();
  await page.mouse.click(900, 700);
  await closed();
  expect(await events()).toEqual(['cancel', 'close::false:false']);
});

test('setModal(false): close() ends it like a modal one, the host sees one beforetoggle, one toggle and one close, and focus returns', async () => {
  await openWithState();
  await page.evaluate(() => (document.getElementById('a') as GlassModalTest).toggles.splice(0));
  await setModal(false);
  await frames();
  await page.evaluate(() => void (document.getElementById('a') as GlassModalTest).modal.close('x'));
  await closed();
  await frames();
  expect(await toggles()).toEqual(['beforetoggle:open>closed:false:false:true', 'toggle:open>closed:false:false:true']);
  expect(await events()).toEqual(['close:x:false:false']);
  expect(await dialogOpen()).toBe(false);
  expect(await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.hasAttribute('popover'))).toBe(false);
  expect(await rootLocked()).toBe(false);
  expect(await activeId()).toBe('opener');
});

test('setModal(false) in the task of show(): the host still sees one beforetoggle and one toggle of the open', async () => {
  await mount(SWAP_MARKUP);
  await page.focus('#opener');
  await page.evaluate(async () => {
    const modal = (document.getElementById('a') as GlassModalTest).modal;
    const opened = modal.show();
    await opened;
    modal.setModal(false);
  });
  await frames(10);
  expect(await toggles()).toEqual(['beforetoggle:closed>open:true:false:true', 'toggle:closed>open:false:false:true']);
  expect(await isModal()).toBe(false);
  expect(await rootLocked()).toBe(false);
});

test('a modal that opens from the page while the dialog is not modal stacks above it and does not close it', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  await page.focus('#behind');
  expect(await show('b')).toBe(true);
  await frames();
  expect(await isOpen('a')).toBe(true);
  expect(await isOpen('b')).toBe(true);
  expect(await events('a')).toEqual([]);
  expect(await isModal('b')).toBe(true);
  // `a` asks to be modal while `b` is open: it waits.
  await setModal(true);
  await frames();
  expect(await isModal('a')).toBe(false);
  expect(await rootLocked()).toBe(true);
  // `b` is on top: the one Esc closes `b`, `a` stays.
  await requestClose('b');
  await closed('b');
  await frames();
  // `b` is gone: `a` is modal now, without events.
  expect(await isModal('a')).toBe(true);
  expect(await isOpen('a')).toBe(true);
  expect(await events('a')).toEqual([]);
  expect(await rootLocked()).toBe(true);
  // And it is back on the stack: a modal from the page closes it through its guard.
  // (Focus is inside `a`, so a modal opened now would count as opened from inside it: leave the dialog first.)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  expect(await show('b')).toBe(true);
  await closed('a');
  expect(await isOpen('a')).toBe(false);
  expect(await isOpen('b')).toBe(true);
});

test('setModal does nothing while the dialog is closed, and a closed dialog is modal again at the next open', async () => {
  await mount(SWAP_MARKUP);
  await setModal(false);
  await openFromOpener();
  expect(await isModal()).toBe(true);
  await setModal(false);
  await frames();
  await requestClose();
  await closed();
  await openFromOpener();
  await frames();
  expect(await isModal()).toBe(true);
  expect(await rootLocked()).toBe(true);
});

test('setModal: a dialog that is removed while it is not modal lets go of everything, without events', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  await page.evaluate(() => document.getElementById('a')!.remove());
  await frames();
  expect(await rootLocked()).toBe(false);
  // The page works and a new modal opens.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<glass-modal-test id="c"></glass-modal-test>');
  });
  await page.evaluate(() => (document.getElementById('c') as GlassModalTest).updateComplete);
  expect(await show('c')).toBe(true);
  expect(await isModal('c')).toBe(true);
});

/**
 * Closes `a` from its non-modal state, and calls `show()` in the very task in which the layer drops the `popover`
 * attribute (when a quick reopen meets the frames in which the layer swallows the events of that drop). Resolves with
 * what `show()` resolved with.
 */
const closeAndReopenAtDrop = (): Promise<boolean> =>
  page.evaluate(async () => {
    const host = document.getElementById('a') as GlassModalTest;
    const dialog = host.shadowRoot!.querySelector('dialog')!;
    const dropped = new Promise<boolean>((resolve) => {
      const observer = new MutationObserver(() => {
        if (dialog.hasAttribute('popover')) return;
        observer.disconnect();
        resolve(host.modal.show());
      });
      observer.observe(dialog, { attributes: true, attributeFilter: ['popover'] });
    });
    await host.modal.close();
    return dropped;
  });

test('setModal: a reopen right after a close from the non-modal state: the host sees beforetoggle, can refuse it, and gets each event once', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  await page.evaluate(() => {
    const host = document.getElementById('a') as GlassModalTest;
    host.toggles.splice(0);
    host.events.splice(0);
    host.setAttribute('refuse-open', '');
  });
  // The host refuses: the open does not happen, because the host saw the event.
  expect(await closeAndReopenAtDrop()).toBe(false);
  expect(await dialogOpen()).toBe(false);
  await frames();
  expect(await toggles()).toEqual(['beforetoggle:open>closed:false:false:true', 'toggle:open>closed:false:false:true', 'beforetoggle:closed>open:true:false:true']);
  expect(await events()).toEqual(['close::false:false']);
  // The same quick reopen without the refusal: open and modal, one beforetoggle and one toggle of the open, nothing else.
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('refuse-open'));
  expect(await show()).toBe(true);
  await setModal(false);
  await frames();
  await page.evaluate(() => {
    const host = document.getElementById('a') as GlassModalTest;
    host.toggles.splice(0);
    host.events.splice(0);
  });
  expect(await closeAndReopenAtDrop()).toBe(true);
  await frames(10);
  expect(await isModal()).toBe(true);
  expect(await rootLocked()).toBe(true);
  expect(await toggles()).toEqual([
    'beforetoggle:open>closed:false:false:true',
    'toggle:open>closed:false:false:true',
    'beforetoggle:closed>open:true:false:true',
    'toggle:closed>open:false:false:true',
  ]);
  expect(await events()).toEqual(['close::false:false']);
  // Quicker still: the reopen in the task in which the close resolved, before the layer dropped the attribute itself.
  await setModal(false);
  await frames();
  await page.evaluate(() => {
    const host = document.getElementById('a') as GlassModalTest;
    host.toggles.splice(0);
    host.events.splice(0);
  });
  expect(
    await page.evaluate(async () => {
      const host = document.getElementById('a') as GlassModalTest;
      await host.modal.close();
      return host.modal.show();
    }),
  ).toBe(true);
  await frames(10);
  expect(await isModal()).toBe(true);
  // Both `beforetoggle`s; the `toggle`s of a close and an open in one task fold into one, like on a native dialog, and the host's last word is "open".
  const seen = await toggles();
  expect(seen.filter((entry) => entry.startsWith('beforetoggle'))).toEqual(['beforetoggle:open>closed:false:false:true', 'beforetoggle:closed>open:true:false:true']);
  expect(seen.at(-1)).toMatch(/^toggle:(closed|open)>open:false:false:true$/);
  expect(seen.filter((entry) => entry.startsWith('toggle:')).length).toBeLessThanOrEqual(2);
  expect(await events()).toEqual(['close::false:false']);
});

/** `a` (closedby any) with a child `c` in its content. `a` is opened from the opener, `c` from inside `a`, and `c` goes non-modal. */
async function openChildNonModal(): Promise<void> {
  await mount(
    pageMarkup(`<glass-modal-test id="a" closed-by="any"><button id="ina" type="button">In a</button>
      <glass-modal-test id="c" switchable><input id="inc"></glass-modal-test></glass-modal-test>`),
  );
  await openFromOpener();
  await page.focus('#ina');
  expect(await show('c')).toBe(true);
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual(['a', 'c']);
  await setModal(false, 'c');
  await frames();
  expect(await isModal('c')).toBe(false);
}

test('setModal: a child that is not modal keeps its place on the stack and becomes modal again at once (the parent below does not block it)', async () => {
  await openChildNonModal();
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual(['a', 'c']);
  expect(await isModal('a')).toBe(true);
  await setModal(true, 'c');
  await frames();
  expect(await isModal('c')).toBe(true);
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual(['a', 'c']);
  expect(await events('c')).toEqual([]);
  // Esc goes to the top modal, `c`, and closes it; `a` stays.
  await page.focus('#inc');
  await page.keyboard.press('Escape');
  await closed('c');
  expect(await isOpen('a')).toBe(true);
});

testBoth('setModal: a tap on the backdrop of the parent asks the child that is not modal first, and closes both; a refusal of the child keeps both', async () => {
  await openChildNonModal();
  await page.evaluate(() => document.getElementById('c')!.setAttribute('guard', ''));
  await page.mouse.click(900, 700);
  await frames();
  expect(await events('c')).toEqual(['cancel']);
  expect(await events('a')).toEqual([]);
  expect(await isOpen('a')).toBe(true);
  expect(await isOpen('c')).toBe(true);
  await page.evaluate(() => document.getElementById('c')!.removeAttribute('guard'));
  await page.mouse.click(900, 700);
  await closed('a');
  await frames();
  expect(await events('c')).toEqual(['cancel', 'cancel', 'close::false:false']);
  expect(await events('a')).toEqual(['cancel', 'close::false:false']);
  expect(await dialogOpen('c')).toBe(false);
  expect(await isOpen('c')).toBe(false);
  // Nothing is left that blocks the page.
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-modal-test')].some((host) => host.shadowRoot!.querySelector('dialog')!.matches(':modal, :popover-open')))).toBe(false);
  expect(await rootLocked()).toBe(false);
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual([]);
});

testBoth('setModal: Esc in the parent asks the child that is not modal first, then the parent', async () => {
  await openChildNonModal();
  await page.focus('#ina');
  await page.keyboard.press('Escape');
  await closed('a');
  await frames();
  expect(await events('c')).toEqual(['cancel', 'close::false:false']);
  expect(await events('a')).toEqual(['cancel', 'close::false:false']);
  expect(await dialogOpen('c')).toBe(false);
});

test('setModal: a parent that the browser closes without asking (a dialog close of its own) closes the child that is not modal too', async () => {
  await openChildNonModal();
  await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.close());
  await closed('a');
  await closed('c');
  expect(await events('c')).toEqual(['close::false:false']);
  // The popover of a closed dialog is dropped after its `close` and `toggle` (see `#dropPopover`), so wait for it.
  await page.waitForFunction(() => !document.getElementById('c')!.shadowRoot!.querySelector('dialog')!.matches(':popover-open'));
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual([]);
});

test('setModal: a modal opened from the page above a page-level dialog that is not modal is not its child: closing that dialog leaves the modal open', async () => {
  await openWithState();
  await setModal(false);
  await frames();
  await page.focus('#behind');
  expect(await show('b')).toBe(true);
  expect(await page.evaluate(() => window.glassModal.stackIds())).toEqual(['a', 'b']);
  await page.evaluate(() => void (document.getElementById('a') as GlassModalTest).modal.close());
  await closed('a');
  expect(await isOpen('b')).toBe(true);
  expect(await events('b')).toEqual([]);
});
