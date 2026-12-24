// Runs the navigation stack in real Chromium: back swipe, keyboard back, restore hooks, the Navigation API path,
// the history fallback and the transitions. Needs the Playwright browser (see test:browser). Every test gets a fresh page.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassNavTest } from './fixture';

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
  page = await browser.newPage({ hasTouch: true });
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  // The Navigation API needs a real http page. The route answers it, so nothing goes to the network.
  await page.route('http://glass.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }),
  );
  // Count what a side-effect-free import must not do, from before the bundle loads.
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__rafCalls = 0;
    window.__navListeners = 0;
    window.__historyCalls = 0;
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
    const nav = (window as unknown as { navigation?: EventTarget }).navigation;
    if (nav) {
      const add = nav.addEventListener.bind(nav);
      nav.addEventListener = ((...args: Parameters<typeof add>) => {
        window.__navListeners++;
        add(...args);
      }) as typeof nav.addEventListener;
    }
    const add = window.addEventListener.bind(window);
    window.addEventListener = ((...args: Parameters<typeof add>) => {
      if (args[0] === 'popstate') window.__navListeners++;
      add(...args);
    }) as typeof window.addEventListener;
    for (const name of ['pushState', 'replaceState', 'back'] as const) {
      const original = history[name].bind(history) as (...args: unknown[]) => void;
      (history as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        window.__historyCalls++;
        original(...args);
      };
    }
  });
  await page.goto('http://glass.test/');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await page.close();
});

/** Defines the fixture element, puts it on the page and waits for the first render. */
async function mount(attributes = '', options: { api?: boolean } = {}): Promise<void> {
  await page.evaluate(
    async ([attrs, api]) => {
      // Hiding the API before the host connects is how a browser without it looks to the stack.
      if (!api) Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
      window.glassNav.define();
      document.body.innerHTML = `<glass-nav-test id="el" ${attrs}><button id="inner">Inside</button></glass-nav-test>`;
      await (document.getElementById('el') as GlassNavTest).updateComplete;
    },
    [attributes, options.api ?? true] as const,
  );
}

interface Snapshot {
  depth: number;
  keys: string[];
  changes: { direction: string; from: string; to: string; depth: number; trigger: string; transition: string }[];
  fired: { type: string; to: string; bubbles: boolean; composed: boolean }[];
  swipes: [number, string][];
  marks: (string | undefined)[];
  restored: string[];
  restoreMarks: (string | undefined)[];
  value: string;
  usesApi: boolean;
  historyLength: number;
  path: string;
}

async function snapshot(): Promise<Snapshot> {
  return page.evaluate(() => {
    const el = document.getElementById('el') as GlassNavTest;
    return {
      depth: el.nav.depth,
      keys: el.nav.entries.map((entry) => entry.key),
      changes: el.changes.map((c) => ({
        direction: c.direction,
        from: c.from.key,
        to: c.to.key,
        depth: c.depth,
        trigger: c.trigger,
        transition: c.transition,
      })),
      fired: el.fired.map((f) => ({ type: f.type, to: f.detail.to.key, bubbles: f.bubbles, composed: f.composed })),
      swipes: el.swipes,
      marks: el.marks,
      restored: el.restored,
      restoreMarks: el.restoreMarks,
      value: el.value,
      usesApi: el.nav.usesNavigationApi,
      historyLength: history.length,
      path: location.pathname,
    };
  });
}

/** Pushes an entry in the page and waits until the change is reported. */
async function push(key: string): Promise<void> {
  await page.evaluate((k) => (document.getElementById('el') as GlassNavTest).nav.push({ key: k, title: k, url: `/${k}` }), key);
}

/** Waits for the depth, and for the view transition of the change to finish (the stack changes before `onNavigate` runs). */
async function waitForDepth(depth: number): Promise<void> {
  await page.waitForFunction(
    (d) => (document.getElementById('el') as GlassNavTest).nav.depth === d && !document.documentElement.dataset.glassNav,
    depth,
  );
}

/** Drags the mouse across the host, starting `fromLeft` px from its left edge, `distance` px to the right (negative: left). */
async function swipe(fromLeft: number, distance: number): Promise<void> {
  const rect = await page.evaluate(() => {
    const r = document.getElementById('el')!.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const x = rect.x + fromLeft;
  const y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + distance, y, { steps: 10 });
  await page.mouse.up();
}

test('importing the navigation code registers, listens and animates nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    raf: window.__rafCalls,
    listeners: window.__navListeners,
    history: window.__historyCalls,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, raf: 0, listeners: 0, history: 0 });
});

test('a back swipe from the leading edge pops, one that starts elsewhere does nothing', async () => {
  await mount();
  await push('a');
  expect((await snapshot()).depth).toBe(2);

  await swipe(100, 250); // not at the edge
  let now = await snapshot();
  expect(now.depth).toBe(2);
  expect(now.swipes).toEqual([]);

  await swipe(5, 250); // at the edge, far enough
  await waitForDepth(1);
  now = await snapshot();
  expect(now.changes.map((c) => [c.direction, c.trigger])).toEqual([
    ['push', 'api'],
    ['pop', 'swipe'],
  ]);
  expect(now.swipes.at(0)![1]).toBe('move');
  expect(now.swipes.at(-1)).toEqual([1, 'end']);
  expect(now.swipes.every(([progress]) => progress >= 0 && progress <= 1)).toBe(true);
});

test('a short swipe from the edge cancels and the stack stays', async () => {
  await mount();
  await push('a');
  // Slow and short: 10 px per step with pauses keeps the release velocity low.
  const rect = await page.evaluate(() => {
    const r = document.getElementById('el')!.getBoundingClientRect();
    return { x: r.x, y: r.y + r.height / 2 };
  });
  await page.mouse.move(rect.x + 5, rect.y);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) {
    await page.mouse.move(rect.x + 5 + i * 8, rect.y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(300); // rest before the release: no flick
  await page.mouse.up();
  const now = await snapshot();
  expect(now.depth).toBe(2);
  expect(now.swipes.at(-1)).toEqual([0, 'cancel']);
});

test('in a right-to-left host the swipe starts at the right edge and goes left', async () => {
  await mount('dir="rtl"');
  await push('a');
  await swipe(5, 250); // the left edge is the trailing edge: nothing
  expect((await snapshot()).depth).toBe(2);
  await swipe(395, -250);
  await waitForDepth(1);
  expect((await snapshot()).changes.at(-1)!.trigger).toBe('swipe');
});

test('gestures off: the swipe does nothing, the keyboard still pops', async () => {
  await mount('gestures="false"');
  await push('a');
  await swipe(5, 250);
  let now = await snapshot();
  expect(now.depth).toBe(2);
  expect(now.swipes).toEqual([]);

  await page.focus('#inner'); // the host delegates focus to its first focusable child
  await page.keyboard.press('Alt+ArrowLeft');
  await waitForDepth(1);
  now = await snapshot();
  expect(now.changes.at(-1)).toMatchObject({ direction: 'pop', trigger: 'keyboard' });
});

test('Alt+ArrowLeft pops and prevents the browser back; at the root it does nothing', async () => {
  await mount();
  await push('a');
  const prevented = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassNavTest;
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await waitForDepth(1);
  const rootPrevented = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true });
    document.getElementById('el')!.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(rootPrevented).toBe(false);
});

test('Meta+[ pops', async () => {
  await mount();
  await push('a');
  await page.evaluate(() =>
    document.getElementById('el')!.dispatchEvent(new KeyboardEvent('keydown', { key: '[', metaKey: true, bubbles: true, cancelable: true })),
  );
  await waitForDepth(1);
  expect((await snapshot()).changes.at(-1)!.trigger).toBe('keyboard');
});

test('restore: the hook gets the value that was saved when the entry was left', async () => {
  await mount();
  await page.evaluate(() => {
    const el = document.getElementById('el') as GlassNavTest;
    el.value = 'first';
  });
  await push('a');
  await page.evaluate(() => {
    (document.getElementById('el') as GlassNavTest).value = 'second';
  });
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  const now = await snapshot();
  expect(now.restored).toEqual(['first']);
  expect(now.value).toBe('first');
  // Restored inside the view transition's update callback, not after it ended.
  expect(now.restoreMarks).toEqual(['pop-slide']);
});

/** Sets the value the restore hook saves. */
async function setValue(value: string): Promise<void> {
  await page.evaluate((v) => ((document.getElementById('el') as GlassNavTest).value = v), value);
}

test('restore across several levels, Navigation API path', async () => {
  await mount();
  await setValue('r');
  await push('a');
  await setValue('a-val');
  await push('b');
  await setValue('b-val');
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  expect((await snapshot()).restored).toEqual(['a-val']);
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  let now = await snapshot();
  expect(now.restored).toEqual(['a-val', 'r']);
  expect(now.value).toBe('r');

  // Two levels at once, by the browser: the root gets its own value back.
  await push('a');
  await setValue('a2');
  await push('b');
  await page.evaluate(() => history.go(-2));
  await waitForDepth(1);
  now = await snapshot();
  expect(now.restored.at(-1)).toBe('r');
});

test('restore on the fallback path, across several levels', async () => {
  await mount('', { api: false });
  await setValue('r');
  await push('a');
  await setValue('a-val');
  await push('b');
  await setValue('b-val');
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  const now = await snapshot();
  expect(now.usesApi).toBe(false);
  expect(now.restored).toEqual(['a-val', 'r']);
  expect(now.restoreMarks).toEqual(['pop-slide', 'pop-slide']);
});

test('a browser forward saves the snapshot of the entry it leaves', async () => {
  await mount();
  await setValue('one');
  await push('a');
  await page.evaluate(() => history.back());
  await waitForDepth(1);
  await setValue('two'); // changed after the way back
  await page.evaluate(() => history.forward());
  await waitForDepth(2);
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  expect((await snapshot()).restored.at(-1)).toBe('two');
});

test('browser back with duplicate keys goes one level, not to the first match', async () => {
  await mount();
  await page.evaluate(async () => {
    const nav = (document.getElementById('el') as GlassNavTest).nav;
    for (const n of [1, 2, 3]) await nav.push({ key: 'd', url: `/d${n}` });
  });
  expect((await snapshot()).depth).toBe(4);
  await page.evaluate(() => history.back());
  await waitForDepth(3);
  expect((await snapshot()).keys).toEqual(['root', 'd', 'd']);
  await page.evaluate(() => history.forward());
  await waitForDepth(4);
});

test('keyboard back is ignored in text fields and editable content', async () => {
  await mount();
  await push('a');
  const result = await page.evaluate(() => {
    const host = document.getElementById('el')!;
    const input = document.createElement('input');
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    host.append(input, editable);
    const send = (target: Element, init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return [
      send(input, { key: 'ArrowLeft', altKey: true }),
      send(editable, { key: 'ArrowLeft', altKey: true }),
      send(input, { key: '[', metaKey: true }),
    ];
  });
  expect(result).toEqual([false, false, false]);
  expect((await snapshot()).depth).toBe(2);
});

test('a horizontal drag that starts away from the edge is left to the content', async () => {
  await mount();
  await push('a');
  const rect = await page.evaluate(() => {
    const r = document.getElementById('el')!.getBoundingClientRect();
    return { x: r.x, y: r.y + r.height / 2 };
  });
  await page.mouse.move(rect.x + 150, rect.y);
  await page.mouse.down();
  await page.mouse.move(rect.x + 300, rect.y, { steps: 10 });
  // A tracked drag would capture the pointer and switch text selection off on the host.
  const during = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    return { userSelect: el.style.userSelect, captured: el.hasPointerCapture(1) };
  });
  await page.mouse.up();
  expect(during).toEqual({ userSelect: '', captured: false });
  const now = await snapshot();
  expect(now.depth).toBe(2);
  expect(now.swipes).toEqual([]);
});

/** Two stacks on one page: popping the first must still change the URL. */
async function twoStacks(api: boolean): Promise<void> {
  await mount('', { api });
  await page.evaluate(async () => {
    const second = document.createElement('glass-nav-test') as GlassNavTest;
    second.id = 'el2';
    document.body.append(second);
    await second.updateComplete;
  });
  await push('a');
  expect((await snapshot()).path).toBe('/a');
  const popped = await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  expect(popped).toBe(true);
  const now = await snapshot();
  expect(now.depth).toBe(1);
  expect(now.path).toBe('/'); // the URL moved back with the stack
  expect(now.changes.at(-1)).toMatchObject({ direction: 'pop', trigger: 'api' });
}

test('two stacks on one page keep their own history marks, Navigation API path', async () => {
  await twoStacks(true);
});

test('two stacks on one page keep their own history marks, fallback path', async () => {
  await twoStacks(false);
});

test('push and pop before connect or after disconnect do not fire the fallback events where the Navigation API exists', async () => {
  await mount();
  const before = (await snapshot()).historyLength;
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-nav-test') as GlassNavTest;
    const events: string[] = [];
    document.addEventListener('glass-push', (event) => events.push(event.type));
    document.addEventListener('glass-pop', (event) => events.push(event.type));
    el.addEventListener('glass-push', () => events.push('own-push'));
    el.addEventListener('glass-pop', () => events.push('own-pop'));
    await el.nav.push({ key: 'x', url: '/x' }); // before the host connects
    const depthAfterPush = el.nav.depth;
    await el.nav.pop();
    document.body.append(el);
    await el.updateComplete;
    await el.nav.push({ key: 'y', url: '/y' });
    el.remove();
    await el.nav.push({ key: 'z', url: '/z' }); // after it disconnected
    const depthAfterDisconnect = el.nav.depth;
    await el.nav.pop();
    return { events, depthAfterPush, depthAfterDisconnect, depth: el.nav.depth, path: location.pathname, length: history.length };
  });
  expect(result.events).toEqual([]);
  expect(result.depthAfterPush).toBe(2);
  expect(result.depthAfterDisconnect).toBe(3);
  expect(result.depth).toBe(2);
  expect(result.path).toBe('/y'); // only the connected push touched the URL
  expect(result.length).toBe(before + 1);
});

test('Navigation API path: push navigates without a document load, back pops, no glass-push fires', async () => {
  await mount();
  const before = await page.evaluate(() => ({
    entry: (window as unknown as { navigation: { currentEntry: { id: string } } }).navigation.currentEntry.id,
    length: history.length,
  }));
  await page.evaluate(() => {
    (window as unknown as { marker: string }).marker = 'same document';
  });
  await push('a');
  const after = await page.evaluate(() => ({
    entry: (window as unknown as { navigation: { currentEntry: { id: string } } }).navigation.currentEntry.id,
    length: history.length,
    marker: (window as unknown as { marker?: string }).marker,
  }));
  expect(after.entry).not.toBe(before.entry);
  expect(after.length).toBe(before.length + 1);
  expect(after.marker).toBe('same document');
  let now = await snapshot();
  expect(now.usesApi).toBe(true);
  expect(now.path).toBe('/a');
  expect(now.fired).toEqual([]);

  await page.evaluate(() => history.back()); // the browser back button
  await waitForDepth(1);
  now = await snapshot();
  expect(now.changes.at(-1)).toMatchObject({ direction: 'pop', trigger: 'browser', to: 'root', depth: 1 });
  expect(now.fired).toEqual([]);
  expect(now.path).toBe('/');

  await page.evaluate(() => history.forward()); // and forward again
  await waitForDepth(2);
  expect((await snapshot()).changes.at(-1)).toMatchObject({ direction: 'push', trigger: 'browser', to: 'a' });
});

test('Navigation API path: pop() goes back in the browser history too', async () => {
  await mount();
  await push('a');
  const popped = await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  expect(popped).toBe(true);
  const now = await snapshot();
  expect(now.depth).toBe(1);
  expect(now.path).toBe('/');
  expect(await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop())).toBe(false);
});

test('fallback path: without the Navigation API glass-push and glass-pop fire, and the browser back button pops', async () => {
  await mount('', { api: false });
  const before = (await snapshot()).historyLength;
  await push('a');
  let now = await snapshot();
  expect(now.usesApi).toBe(false);
  expect(now.historyLength).toBe(before + 1);
  expect(now.path).toBe('/a');
  expect(now.fired).toEqual([{ type: 'glass-push', to: 'a', bubbles: true, composed: true }]);
  const detail = await page.evaluate(() => {
    const d = (document.getElementById('el') as GlassNavTest).fired[0]!.detail;
    return { direction: d.direction, from: d.from.key, depth: d.depth, trigger: d.trigger };
  });
  expect(detail).toEqual({ direction: 'push', from: 'root', depth: 2, trigger: 'api' });

  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  now = await snapshot();
  expect(now.depth).toBe(1);
  expect(now.path).toBe('/');
  expect(now.fired.map((f) => f.type)).toEqual(['glass-push', 'glass-pop']);

  await push('b');
  await page.evaluate(() => history.back());
  await waitForDepth(1);
  now = await snapshot();
  expect(now.changes.at(-1)).toMatchObject({ direction: 'pop', trigger: 'browser' });
  expect(now.fired.map((f) => f.type)).toEqual(['glass-push', 'glass-pop', 'glass-push', 'glass-pop']);
});

test('fallback path: the event bubbles up to the document', async () => {
  await mount('', { api: false });
  const seen = await page.evaluate(async () => {
    const heard: string[] = [];
    document.addEventListener('glass-push', (event) => heard.push(event.type));
    await (document.getElementById('el') as GlassNavTest).nav.push({ key: 'a' });
    return heard;
  });
  expect(seen).toEqual(['glass-push']);
});

test('events: false, fallback path: push and pop report through onNavigate and fire no glass-push or glass-pop', async () => {
  await page.evaluate(() => {
    window.glassNavEventsOff = true;
  });
  await mount('', { api: false });
  const before = (await snapshot()).historyLength;
  await push('a');
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  const now = await snapshot();
  expect(now.usesApi).toBe(false);
  expect(now.fired).toEqual([]);
  expect(now.changes.map((c) => `${c.direction}:${c.to}`)).toEqual(['push:a', 'pop:root']);
  expect(now.historyLength).toBe(before + 1); // the history is still written
});

test('history: false: push and pop change the stack alone, Navigation API path', async () => {
  await mount();
  const before = (await snapshot()).historyLength;
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.push({ key: 'quiet', url: '/quiet' }, { history: false }));
  let now = await snapshot();
  expect(now.keys).toEqual(['root', 'quiet']);
  expect(now.path).toBe('/');
  expect(now.historyLength).toBe(before);
  expect(now.changes.at(-1)).toMatchObject({ direction: 'push', to: 'quiet', trigger: 'api' });

  // Popped alone too, even without the option.
  expect(await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop())).toBe(true);
  now = await snapshot();
  expect(now.keys).toEqual(['root']);
  expect(now.path).toBe('/');
  expect(now.historyLength).toBe(before);
  expect(now.changes.at(-1)).toMatchObject({ direction: 'pop', to: 'root', trigger: 'api' });
});

test('history: false: push and pop write no history entry, fallback path', async () => {
  await mount('', { api: false });
  const before = (await snapshot()).historyLength;
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.push({ key: 'quiet', url: '/quiet' }, { history: false }));
  let now = await snapshot();
  expect(now.keys).toEqual(['root', 'quiet']);
  expect(now.path).toBe('/');
  expect(now.historyLength).toBe(before);
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop({ history: false }));
  now = await snapshot();
  expect(now.keys).toEqual(['root']);
  expect(now.path).toBe('/');
  expect(now.historyLength).toBe(before);
});

test('concurrent push and pop run one after the other', async () => {
  await mount();
  await page.evaluate(async () => {
    const nav = (document.getElementById('el') as GlassNavTest).nav;
    await Promise.all([nav.push({ key: 'a', url: '/a' }), nav.push({ key: 'b', url: '/b' }), nav.pop()]);
  });
  const now = await snapshot();
  expect(now.keys).toEqual(['root', 'a']);
  expect(now.changes.map((c) => c.direction)).toEqual(['push', 'push', 'pop']);
});

test('motion: full slides, reduced fades, none does not use a view transition', async () => {
  await mount();
  await page.evaluate(() => {
    const w = window as unknown as { vtCalls: number };
    w.vtCalls = 0;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((callback: () => Promise<void>) => {
      w.vtCalls++;
      return start(callback);
    }) as typeof document.startViewTransition;
  });
  const setMotion = (value: string) =>
    page.evaluate((v) => document.getElementById('el')!.setAttribute('motion', v), value);

  await setMotion('full');
  await push('a');
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  await setMotion('reduced');
  await push('b');
  await setMotion('none');
  const callsBefore = await page.evaluate(() => (window as unknown as { vtCalls: number }).vtCalls);
  await page.evaluate(() => (document.getElementById('el') as GlassNavTest).nav.pop());
  const callsAfter = await page.evaluate(() => (window as unknown as { vtCalls: number }).vtCalls);

  const now = await snapshot();
  expect(now.changes.map((c) => [c.direction, c.transition])).toEqual([
    ['push', 'slide'],
    ['pop', 'slide'],
    ['push', 'fade'],
    ['pop', 'none'],
  ]);
  expect(now.marks).toEqual(['push-slide', 'pop-slide', 'push-fade', undefined]);
  expect(callsAfter).toBe(callsBefore);
  // The mark is gone once the transition has finished.
  expect(await page.evaluate(() => document.documentElement.dataset.glassNav)).toBeUndefined();
});

for (const api of [true, false]) {
  test(`history: false marks only an entry of this stack: the entry of the app's own router is left alone (${api ? 'Navigation API' : 'fallback'})`, async () => {
    await mount('', { api });
    const states = await page.evaluate(async (hasApi) => {
      const { nav } = document.getElementById('el') as GlassNavTest;
      const native = (window as unknown as { navigation?: { currentEntry: { getState(): unknown }; navigate(url: string, options: object): { finished: Promise<unknown> } } }).navigation;
      const read = () => JSON.parse(JSON.stringify((hasApi ? native!.currentEntry.getState() : history.state) ?? null)) as { route?: string; glassNavStacks?: Record<string, { key: string; depth: number }> } | null;
      const depths = (state: ReturnType<typeof read>) => Object.values(state?.glassNavStacks ?? {}).map((mark) => `${mark.key} ${mark.depth}`);
      await nav.push({ key: 'quiet' }, { history: false });
      const own = depths(read());
      // The router of the app moves on by itself.
      if (hasApi) await native!.navigate('#route', { state: { route: 'theirs' } }).finished;
      else history.pushState({ route: 'theirs' }, '', '#route');
      await nav.push({ key: 'more' }, { history: false });
      await nav.pop();
      return { own, foreign: read() };
    }, api);
    expect(states).toEqual({ own: ['quiet 2'], foreign: { route: 'theirs' } });
  });
}

test('viewTransition: a host that returns false gets its changes without a document view transition', async () => {
  await page.evaluate(() => (window.glassNavNoViewTransition = true));
  await mount('motion="full"');
  await push('a');
  const now = await snapshot();
  expect(now.changes.map((c) => c.transition)).toEqual(['slide']);
  expect(now.marks).toEqual([undefined]);
});

test('a pop with trigger button reports it, and settled waits for the steps that were asked for', async () => {
  await mount();
  const depths = await page.evaluate(async () => {
    const { nav } = document.getElementById('el') as GlassNavTest;
    void nav.push({ key: 'a' });
    void nav.push({ key: 'b' });
    void nav.pop({ trigger: 'button' });
    const before = nav.depth;
    await nav.settled;
    return [before, nav.depth];
  });
  expect(depths).toEqual([1, 2]);
  expect((await snapshot()).changes.map((c) => c.trigger)).toEqual(['api', 'api', 'button']);
});

test('a traversal without a state on its destination (WebKit), and one the browser drew itself', async () => {
  await page.evaluate(() => {
    // Added before the stack adds its own listener, so it runs first.
    (window as unknown as { navigation: EventTarget }).navigation.addEventListener('navigate', (event) => {
      const { destination } = event as unknown as { destination: object };
      Object.defineProperty(destination, 'getState', { value: () => undefined });
      Object.defineProperty(event, 'hasUAVisualTransition', { value: true });
    });
  });
  await mount('motion="full"');
  await push('a');
  await page.evaluate(() => history.back());
  await waitForDepth(1);
  expect((await snapshot()).changes.at(-1)).toMatchObject({ direction: 'pop', trigger: 'browser', transition: 'none' });
});

test('motion auto follows prefers-reduced-motion', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount();
  await push('a');
  expect((await snapshot()).changes[0]!.transition).toBe('fade');
});

test('after the host disconnects the stack stops listening', async () => {
  await mount();
  await push('a');
  await page.evaluate(() => {
    const el = document.getElementById('el')!;
    (window as unknown as { kept: Element }).kept = el;
    el.remove();
  });
  await page.evaluate(() => history.back());
  await page.waitForTimeout(100);
  const kept = await page.evaluate(() => {
    const el = (window as unknown as { kept: GlassNavTest }).kept;
    return { depth: el.nav.depth, changes: el.changes.length };
  });
  expect(kept).toEqual({ depth: 2, changes: 1 });
});
