// glass-quick-actions in a real browser (S46 C7-12): opening by long press, contextmenu, Shift+F10 and the ContextMenu key,
// the swallowed click after a long press, focus on the first item and its return on Esc, the four item limit, and the PWA
// manifest `shortcuts` (a mocked fetch) behind `systemApis`.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, beforeAll, expect, test as bunTest } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext | undefined;
let page: Page;
let code: string;
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./quick-actions-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 30000);

afterAll(async () => {
  await context?.close();
  await browser?.close();
});

const APP = 'https://app.test';

/** Runs a test on a fresh page served from a fake origin (so `location.assign` has somewhere to go). */
function test(name: string, run: () => Promise<void>): void {
  bunTest(
    name,
    async () => {
      await context?.close();
      context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
      page = await context.newPage();
      warnings = [];
      page.on('console', (message) => {
        if (message.type() === 'warning') warnings.push(message.text());
      });
      await page.route(`${APP}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>App</title><body></body>' }));
      await page.goto(`${APP}/`);
      await page.addScriptTag({ content: code });
      await run();
    },
    30_000,
  );
}

const ITEMS = `
  <glass-menu-item id="note">New note</glass-menu-item>
  <glass-menu-item id="list">New checklist<span slot="subtitle">In Reminders</span></glass-menu-item>
  <glass-menu-item id="scan">Scan a document</glass-menu-item>`;

/** An app icon in a link, and the quick actions for the link. `extra` is more markup in the head or after the menu. */
function markup(items = ITEMS, attrs = ''): string {
  return `<div style="position:relative;block-size:700px;inline-size:900px">
    <a id="app" href="#launched" style="position:absolute;left:300px;top:200px;display:inline-block" aria-label="Notes">
      <glass-app-icon platform="ios" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></glass-app-icon>
    </a>
    <glass-quick-actions id="qa" for="app" label="Notes" platform="ios" ${attrs}>${items}</glass-quick-actions>
    <button id="other" style="position:absolute;left:600px;top:10px">Other</button>
  </div>`;
}

async function mount(html: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassQuickActions.defineAll();
    document.documentElement.lang = 'en';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-quick-actions')].map((e) => (e as unknown as { updateComplete: Promise<unknown> }).updateComplete));
  }, html);
}

const isOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('qa')!.matches(':popover-open'));
const waitOpen = (): Promise<unknown> => page.waitForFunction(() => document.getElementById('qa')!.matches(':popover-open'));
const waitClosed = (): Promise<unknown> => page.waitForFunction(() => !document.getElementById('qa')!.matches(':popover-open'));
const waitFocus = (id: string): Promise<unknown> => page.waitForFunction((x) => document.activeElement?.id === x, id);
const active = (): Promise<string> => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? '');

/** Counts the clicks that reach the document, and the hash of the page (the link launches by changing it). */
async function watchClicks(): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.addEventListener('click', () => void (window as unknown as { clicks: number }).clicks++);
  });
}
const clicks = (): Promise<number> => page.evaluate(() => (window as unknown as { clicks: number }).clicks);

async function center(selector: string): Promise<{ x: number; y: number }> {
  const box = (await page.locator(selector).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Holds the mouse on the trigger longer than the 500 ms. */
async function longPress(moveBy = 0): Promise<void> {
  const { x, y } = await center('#app');
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (moveBy) await page.mouse.move(x + moveBy, y, { steps: 3 });
  await page.waitForTimeout(700);
}

// Opening

test('a long press opens the menu, focuses the first item and swallows the click, so the app does not launch', async () => {
  await mount(markup());
  await watchClicks();
  await longPress();
  await waitOpen();
  await waitFocus('note');
  await page.mouse.up();
  await page.waitForTimeout(100);
  // The release of the press brought a click: the trigger never saw it, and the link did not navigate.
  expect(await page.evaluate(() => location.hash)).toBe('');
  expect(await isOpen()).toBe(true);
});

test('a long press anchors the menu to the trigger', async () => {
  await mount(markup());
  await longPress();
  await waitOpen();
  const [menu, trigger] = await page.evaluate(() => [document.getElementById('qa')!, document.getElementById('app')!].map((el) => el.getBoundingClientRect().toJSON()));
  // The menu sits next to the icon, not in a corner of the page.
  expect(Math.abs(menu!.x - trigger!.x)).toBeLessThan(400);
  expect(Math.abs(menu!.y - trigger!.y)).toBeLessThan(400);
  await page.mouse.up();
});

test('a short click launches the app and opens no menu', async () => {
  await mount(markup());
  await page.click('#app');
  expect(await page.evaluate(() => location.hash)).toBe('#launched');
  expect(await isOpen()).toBe(false);
});

test('moving more than 10 px during the hold cancels the long press', async () => {
  await mount(markup());
  await longPress(20);
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('long-press-duration on the element sets the hold time (S46-i)', async () => {
  await mount(markup(ITEMS, 'long-press-duration="2500"'));
  await longPress(); // 700 ms: not enough for 2500
  expect(await isOpen()).toBe(false);
  await page.mouse.up();

  await mount(markup(ITEMS, 'long-press-duration="150"'));
  const { x, y } = await center('#app');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await waitOpen(); // opens well before the 500 ms default
  await page.mouse.up();
});

test('long-press-movement on the element sets the movement tolerance (S46-i)', async () => {
  await mount(markup(ITEMS, 'long-press-movement="0"'));
  await longPress(2);
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('a tiny movement during the hold still opens', async () => {
  await mount(markup());
  // The 10 px edge is the unit test's. A real mouse over a link starts the browser's link drag after a few px.
  await longPress(2);
  await waitOpen();
  await page.mouse.up();
});

test('a right click (contextmenu) opens the menu and replaces the browser menu', async () => {
  await mount(markup());
  await page.evaluate(() => {
    (window as unknown as { prevented: boolean }).prevented = false;
    document.addEventListener('contextmenu', (event) => void ((window as unknown as { prevented: boolean }).prevented = event.defaultPrevented));
  });
  await page.click('#app', { button: 'right' });
  await waitOpen();
  expect(await page.evaluate(() => (window as unknown as { prevented: boolean }).prevented)).toBe(true);
  await waitFocus('note');
  // The menu stays open after the button is released.
  await page.waitForTimeout(100);
  expect(await isOpen()).toBe(true);
});

test('Shift+F10 on the focused trigger opens the menu and focuses the first item; Esc closes it and returns focus to the trigger', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  await waitFocus('note');
  await page.keyboard.press('Escape');
  await waitClosed();
  await waitFocus('app');
});

test('the ContextMenu key opens it the same way', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('ContextMenu');
  await waitOpen();
  await waitFocus('note');
  await page.keyboard.press('ArrowDown');
  expect(await active()).toBe('list');
  await page.keyboard.press('Escape');
  await waitClosed();
  await waitFocus('app');
});

test('Enter on the trigger still launches, and a key press after a long press is not swallowed', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => location.hash)).toBe('#launched');
  expect(await isOpen()).toBe(false);
});

test('after a long press that was released away from the trigger, Enter on the trigger still launches', async () => {
  await mount(markup());
  await longPress();
  await waitOpen();
  // The release lands elsewhere, so no click comes and the swallow flag stays until the next key.
  await page.mouse.move(700, 600);
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await waitClosed();
  await page.focus('#app');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => location.hash)).toBe('#launched');
});

test('a pointer that leaves the trigger before the hold time opens nothing', async () => {
  await mount(markup());
  await longPress(40);
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('a scroll during the hold ends the long press', async () => {
  await mount(markup());
  await page.evaluate(() => (document.body.style.minBlockSize = '3000px'));
  const { x, y } = await center('#app');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.evaluate(() => window.scrollTo(0, 40));
  await page.waitForTimeout(700);
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('the trigger removed during the hold opens nothing and throws nothing', async () => {
  await mount(markup());
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const { x, y } = await center('#app');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.evaluate(() => document.getElementById('app')!.remove());
  await page.waitForTimeout(700);
  expect(await isOpen()).toBe(false);
  expect(errors).toEqual([]);
  await page.mouse.up();
});

test('the quick actions removed during the hold open nothing, and a new one on the same trigger works', async () => {
  await mount(markup());
  const { x, y } = await center('#app');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.evaluate(() => {
    (window as unknown as { detached: Element }).detached = document.getElementById('qa')!;
    document.getElementById('qa')!.remove();
  });
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as { detached: Element }).detached.matches(':popover-open'))).toBe(false);
  await page.mouse.up();
});

test('a platform set on the quick actions after render reaches the items', async () => {
  await mount(markup());
  await page.evaluate(async () => {
    const qa = document.getElementById('qa') as HTMLElement & { updateComplete: Promise<unknown> };
    qa.setAttribute('platform', 'macos');
    await qa.updateComplete;
    await Promise.all([...qa.querySelectorAll('glass-menu-item')].map((item) => (item as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete));
  });
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-menu-item')].map((item) => item.matches(':state(platform-macos)')))).toEqual([true, true, true]);
});

test('choosing an item closes the menu and returns focus to the trigger', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitFocus('note');
  await watchClicks();
  await page.keyboard.press('Enter');
  await waitClosed();
  expect(await clicks()).toBe(1);
  await waitFocus('app');
});

test('the menu is named by its label, and the subtitle is shown', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  expect(await page.getByRole('menu', { name: 'Notes' }).count()).toBe(1);
  // The items take their role from the element internals, which the locator does not see: count the elements.
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-menu-item')].filter((item) => item.getBoundingClientRect().height > 0).length)).toBe(3);
  expect(await page.getByText('In Reminders').isVisible()).toBe(true);
});

test('another `for` moves the listeners: the old trigger no longer opens it', async () => {
  await mount(markup() + '<button id="second">Second</button>');
  await page.evaluate(async () => {
    const qa = document.getElementById('qa') as HTMLElement & { updateComplete: Promise<unknown> };
    qa.setAttribute('for', 'second');
    await qa.updateComplete;
  });
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  expect(await isOpen()).toBe(false);
  await page.focus('#second');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
});

test('a menu without items does not open and leaves the browser menu alone', async () => {
  await mount(markup('', 'data-empty'));
  await page.evaluate(() => {
    (window as unknown as { prevented: boolean }).prevented = true;
    document.addEventListener('contextmenu', (event) => void ((window as unknown as { prevented: boolean }).prevented = event.defaultPrevented));
  });
  await page.click('#app', { button: 'right' });
  expect(await isOpen()).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { prevented: boolean }).prevented)).toBe(false);
});

// Four items at most

test('at most four items are shown: the others are hidden, skipped by the keys, and a warning is logged', async () => {
  const six = ['one', 'two', 'three', 'four', 'five', 'six'].map((id) => `<glass-menu-item id="${id}">${id}</glass-menu-item>`).join('');
  await mount(markup(six));
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-menu-item')].map((item) => (item as HTMLElement).hidden))).toEqual([false, false, false, false, true, true]);
  expect(warnings.some((text) => text.includes('at most 4'))).toBe(true);
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitFocus('one');
  await page.keyboard.press('End');
  expect(await active()).toBe('four');
  await page.keyboard.press('ArrowDown');
  expect(await active()).toBe('one');
});

test('a hidden item is not in the Tab order and not found by type-ahead', async () => {
  const five = ['one', 'two', 'three', 'four', 'zebra'].map((id) => `<glass-menu-item id="${id}">${id}</glass-menu-item>`).join('');
  await mount(markup(five));
  expect(await page.evaluate(() => (document.getElementById('zebra') as HTMLElement).hidden)).toBe(true);
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitFocus('one');
  await page.keyboard.press('z');
  expect(await active()).toBe('one');
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-menu-item')].filter((item) => (item as HTMLElement).tabIndex === 0).map((item) => item.id))).toEqual(['one']);
});

test('items in a section count for the limit too, and an item the page hides does not count', async () => {
  const section = `<glass-menu-section label="Group">${['one', 'two', 'three', 'four', 'five'].map((id) => `<glass-menu-item id="${id}">${id}</glass-menu-item>`).join('')}</glass-menu-section>`;
  await mount(markup(section));
  const hiddenIds = () => page.evaluate(() => [...document.querySelectorAll('glass-menu-item')].filter((item) => (item as HTMLElement).hidden).map((item) => item.id));
  expect(await hiddenIds()).toEqual(['five']);
  // The page hides the first item: the fifth takes its place among the four shown.
  await page.evaluate(() => (document.getElementById('one') as HTMLElement).setAttribute('hidden', ''));
  await page.waitForFunction(() => !(document.getElementById('five') as HTMLElement).hidden);
  expect(await hiddenIds()).toEqual(['one']);
});

test('removing an item shows a hidden one again', async () => {
  const five = ['one', 'two', 'three', 'four', 'five'].map((id) => `<glass-menu-item id="${id}">${id}</glass-menu-item>`).join('');
  await mount(markup(five));
  expect(await page.evaluate(() => document.getElementById('five')!.hidden)).toBe(true);
  await page.evaluate(() => document.getElementById('one')!.remove());
  await page.waitForFunction(() => !document.getElementById('five')!.hidden);
});

// PWA manifest shortcuts

const MANIFEST = {
  name: 'Notes',
  shortcuts: [
    { name: 'New note', description: 'Start a blank note', url: '/new', icons: [{ src: '/icons/new.png', sizes: '96x96' }] },
    { short_name: 'Scan', url: '/scan' },
    { description: 'No name, so no item', url: '/skipped' },
    { name: 'Checklist', url: '/checklist' },
  ],
};

/** The page's manifest link and a mocked `fetch` that serves `manifest` and counts the calls. */
async function withManifest(manifest: unknown = MANIFEST, href = '/manifest.webmanifest'): Promise<void> {
  await page.evaluate(
    ({ m, address }) => {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = address;
      document.head.append(link);
      (window as unknown as { fetched: string[] }).fetched = [];
      window.fetch = (async (input: RequestInfo | URL) => {
        (window as unknown as { fetched: string[] }).fetched.push(String(input));
        return new Response(JSON.stringify(m), { headers: { 'content-type': 'application/manifest+json' } });
      }) as typeof window.fetch;
    },
    { m: manifest, address: href },
  );
}

const fetched = (): Promise<string[]> => page.evaluate(() => (window as unknown as { fetched: string[] }).fetched);
const itemLabels = (): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll('glass-quick-actions glass-menu-item')].map((item) => item.firstChild?.textContent ?? ''));

test('systemApis on, no items of its own: the shortcuts of the manifest become the items', async () => {
  await withManifest();
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length === 3);
  expect(await fetched()).toEqual([`${APP}/manifest.webmanifest`]);
  // A shortcut with no name is skipped; short_name is the label when there is no name.
  expect(await itemLabels()).toEqual(['New note', 'Scan', 'Checklist']);
  const first = await page.evaluate(() => {
    const item = document.querySelector('glass-quick-actions glass-menu-item')!;
    const subtitle = item.querySelector('[slot="subtitle"]');
    const icon = item.querySelector('img[slot="icon"]') as HTMLImageElement | null;
    return { subtitle: subtitle?.textContent, icon: icon?.src, alt: icon?.alt };
  });
  expect(first).toEqual({ subtitle: 'Start a blank note', icon: `${APP}/icons/new.png`, alt: '' });
});

test('choosing a shortcut navigates to its url, resolved against the manifest', async () => {
  await withManifest();
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length === 3);
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitFocus(await page.evaluate(() => (document.querySelector('glass-quick-actions glass-menu-item')!.id ||= 'first')));
  await Promise.all([page.waitForURL(`${APP}/new`), page.keyboard.press('Enter')]);
});

test('with systemApis off the manifest is not read', async () => {
  await withManifest();
  await page.evaluate(() => window.glassQuickActions.configure({ systemApis: false }));
  await mount(markup(''));
  await page.waitForTimeout(200);
  expect(await fetched()).toEqual([]);
  expect(await itemLabels()).toEqual([]);
});

test('items written in the markup win: the manifest is not read', async () => {
  await withManifest();
  await mount(markup());
  await page.waitForTimeout(200);
  expect(await fetched()).toEqual([]);
  expect(await itemLabels()).toEqual(['New note', 'New checklist', 'Scan a document']);
});

test('no manifest link, a failing fetch or a manifest without shortcuts leaves the menu empty and throws nothing', async () => {
  await mount(markup(''));
  await page.waitForTimeout(100);
  expect(await itemLabels()).toEqual([]);

  await withManifest({ name: 'Notes' });
  await mount(markup(''));
  await page.waitForTimeout(200);
  expect(await itemLabels()).toEqual([]);

  await page.evaluate(() => {
    window.fetch = (async () => {
      throw new Error('offline');
    }) as unknown as typeof window.fetch;
  });
  await mount(markup(''));
  await page.waitForTimeout(200);
  expect(await itemLabels()).toEqual([]);
});

/** A manifest link and a fetch that answers only when `release()` is called, and counts the calls. */
async function withSlowManifest(manifest: unknown = MANIFEST): Promise<void> {
  await page.evaluate((m) => {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    document.head.append(link);
    const w = window as unknown as { signal: AbortSignal | undefined; release: () => void; fetched: string[] };
    w.fetched = [];
    // A fetch that ignores an abort and answers late, like a slow network that the page does not wait for.
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      w.fetched.push(String(input));
      w.signal = init?.signal ?? undefined;
      return new Promise<Response>((resolve) => {
        w.release = () => resolve(new Response(JSON.stringify(m)));
      });
    }) as typeof window.fetch;
  }, manifest);
}

test('removing the element while the manifest loads adds nothing to it, and does not abort the shared request', async () => {
  await withSlowManifest();
  await mount(markup(''));
  await page.waitForFunction(() => (window as unknown as { fetched: string[] }).fetched.length === 1);
  await page.evaluate(() => {
    const qa = document.getElementById('qa')!;
    (window as unknown as { detached: Element }).detached = qa;
    qa.remove();
  });
  // The request has no signal at all: no element can abort what the others wait for.
  expect(await page.evaluate(() => (window as unknown as { signal: AbortSignal | undefined }).signal)).toBeUndefined();
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => (window as unknown as { detached: Element }).detached.querySelectorAll('glass-menu-item').length)).toBe(0);
});

test('many quick actions share one manifest request', async () => {
  await withManifest();
  const menus = [1, 2, 3, 4, 5].map((n) => `<glass-quick-actions id="qa${n}" for="app" platform="ios"></glass-quick-actions>`).join('');
  await mount(`<a id="app" href="#launched">Notes</a>${menus}`);
  await page.waitForFunction(() => [...document.querySelectorAll('glass-quick-actions')].every((qa) => qa.querySelectorAll('glass-menu-item').length === 3));
  expect(await fetched()).toEqual([`${APP}/manifest.webmanifest`]);
});

test('a failed manifest request is not kept: the next element asks again', async () => {
  await withManifest();
  await page.evaluate(() => {
    const w = window as unknown as { fetched: string[] };
    const working = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (w.fetched.length === 0) {
        w.fetched.push(String(input));
        throw new Error('offline');
      }
      return working(input, init);
    }) as typeof window.fetch;
  });
  await mount(markup(''));
  await page.waitForTimeout(100);
  expect(await itemLabels()).toEqual([]);
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length === 3);
  expect((await fetched()).length).toBe(2);
});

test('one element going away does not break the items of another that shares the request', async () => {
  await withSlowManifest();
  await mount(
    '<a id="app" href="#launched">Notes</a><glass-quick-actions id="qa" for="app" platform="ios"></glass-quick-actions><glass-quick-actions id="qb" for="app" platform="ios"></glass-quick-actions>',
  );
  await page.waitForFunction(() => (window as unknown as { fetched: string[] }).fetched.length === 1);
  await page.evaluate(() => document.getElementById('qa')!.remove());
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await page.waitForFunction(() => document.querySelectorAll('#qb glass-menu-item').length === 3);
  expect(await page.evaluate(() => (window as unknown as { fetched: string[] }).fetched.length)).toBe(1);
});

// Only http(s) on the page's origin, inside the manifest scope (S46-n)

const urlsOf = (): Promise<string[]> => itemLabels();

test('shortcut urls: javascript:, data:, other origins and other schemes are skipped, a valid one is kept and works', async () => {
  await withManifest({
    shortcuts: [
      { name: 'Script', url: 'javascript:alert(1)' },
      { name: 'Data', url: 'data:text/html,<b>x</b>' },
      { name: 'Foreign', url: 'https://evil.test/new' },
      { name: 'Protocol relative', url: '//evil.test/new' },
      { name: 'Insecure twin', url: 'http://app.test/new' },
      { name: 'Blob', url: 'blob:https://app.test/1' },
      { name: 'Valid', url: '/new' },
    ],
  });
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length >= 1);
  await page.waitForTimeout(100);
  expect(await urlsOf()).toEqual(['Valid']);
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitFocus(await page.evaluate(() => (document.querySelector('glass-quick-actions glass-menu-item')!.id ||= 'first')));
  await Promise.all([page.waitForURL(`${APP}/new`), page.keyboard.press('Enter')]);
});

test('shortcut urls: with a manifest scope, a url outside it is skipped', async () => {
  await withManifest({
    scope: '/app/',
    shortcuts: [
      { name: 'Inside', url: '/app/new' },
      { name: 'Relative inside', url: 'app/scan' },
      { name: 'Outside', url: '/other' },
      { name: 'Sibling', url: '/application' },
      { name: 'Foreign inside', url: 'https://evil.test/app/new' },
    ],
  });
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length >= 1);
  await page.waitForTimeout(100);
  expect(await urlsOf()).toEqual(['Inside', 'Relative inside']);
});

test('a manifest that is not what it should be gives no items and throws nothing', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  // Each manifest has its own address, as the request of an address is kept for the page.
  for (const [index, manifest] of [null, 5, 'text', [], { shortcuts: 'new' }, { shortcuts: { name: 'x', url: '/x' } }, { shortcuts: 7 }].entries()) {
    await page.evaluate(() => document.head.querySelector('link[rel=manifest]')?.remove());
    await withManifest(manifest, `/manifest-${index}.webmanifest`);
    await mount(markup(''));
    await page.waitForTimeout(100);
    expect(await itemLabels()).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('shortcut entries of the wrong type are skipped, the others stay', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await withManifest({
    shortcuts: [
      null,
      5,
      'text',
      [],
      { name: 1, url: '/a' },
      { name: 'No url' },
      { name: 'Url is a number', url: 7 },
      { name: 'Ok', url: '/ok', description: 5, icons: 'x' },
      { short_name: 'Short', name: 7, url: '/short', icons: [null] },
      { name: 'Icon', url: '/icon', description: 'Sub', icons: [{ src: 5 }] },
    ],
  });
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length >= 1);
  await page.waitForTimeout(100);
  expect(await itemLabels()).toEqual(['Ok', 'Short', 'Icon']);
  expect(await page.evaluate(() => document.querySelectorAll('glass-quick-actions [slot="subtitle"], glass-quick-actions img').length)).toBe(1);
  expect(errors).toEqual([]);
});

// The trigger is found again

const NOTHING_YET = '<glass-quick-actions id="qa" for="app" label="Notes" platform="ios">' + ITEMS + '</glass-quick-actions><button id="other">Other</button>';

test('a trigger that is rendered after the element is found when it arrives', async () => {
  await mount(NOTHING_YET);
  expect(await page.evaluate(() => (document.getElementById('qa') as unknown as { trigger: Element | null }).trigger)).toBeNull();
  await page.evaluate(() => {
    const link = document.createElement('a');
    link.id = 'app';
    link.href = '#launched';
    link.textContent = 'Notes';
    document.body.append(link);
  });
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
});

test('a trigger replaced under the same id is bound, and the old one is let go with its listeners and styles', async () => {
  await mount(markup());
  await page.evaluate(() => {
    const old = document.getElementById('app')!;
    const w = window as unknown as { removed: string[]; old: HTMLElement };
    w.old = old;
    w.removed = [];
    const remove = old.removeEventListener.bind(old);
    old.removeEventListener = ((type: string, ...rest: unknown[]) => {
      w.removed.push(type);
      (remove as (...args: unknown[]) => void)(type, ...rest);
    }) as typeof old.removeEventListener;
    const next = document.createElement('a');
    next.id = 'app';
    next.href = '#second';
    next.textContent = 'Notes';
    old.replaceWith(next);
  });
  // The observer runs on a microtask: the old trigger has let go when the page next looks.
  await page.waitForFunction(() => (window as unknown as { removed: string[] }).removed.length > 0);
  const state = await page.evaluate(() => {
    const w = window as unknown as { removed: string[]; old: HTMLElement };
    const qa = document.getElementById('qa') as unknown as { trigger: Element | null };
    return { removed: [...w.removed].sort(), oldSelect: w.old.style.userSelect, bound: qa.trigger === document.getElementById('app'), newSelect: document.getElementById('app')!.style.userSelect };
  });
  expect(state.removed).toEqual(expect.arrayContaining(['contextmenu', 'keydown']));
  expect(state.oldSelect).toBe('');
  expect(state.bound).toBe(true);
  expect(state.newSelect).toBe('none');
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
});

test('while bound the trigger blocks the callout and selection; the earlier inline values come back when it is let go', async () => {
  await mount(markup());
  const inline = (id: string): Promise<{ select: string }> => page.evaluate((x) => ({ select: document.getElementById(x)!.style.userSelect }), id);
  expect((await inline('app')).select).toBe('none');
  // `-webkit-touch-callout` itself is only known to iOS WebKit; the desktop engines drop it, so it cannot be read back here.
  await page.evaluate(() => {
    document.getElementById('other')!.style.userSelect = 'text';
    (document.getElementById('qa') as HTMLElement).setAttribute('for', 'other');
  });
  await page.waitForFunction(() => document.getElementById('other')!.style.userSelect === 'none');
  expect((await inline('app')).select).toBe('');
  await page.evaluate(() => document.getElementById('qa')!.setAttribute('for', 'app'));
  await page.waitForFunction(() => document.getElementById('other')!.style.userSelect === 'text');
  expect((await inline('app')).select).toBe('none');
});

test('more than four shortcuts: four are shown', async () => {
  await withManifest({ shortcuts: ['a', 'b', 'c', 'd', 'e'].map((name) => ({ name, url: `/${name}` })) });
  await mount(markup(''));
  await page.waitForFunction(() => document.querySelectorAll('glass-quick-actions glass-menu-item').length === 5);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-quick-actions glass-menu-item')].filter((item) => !(item as HTMLElement).hidden).length)).toBe(4);
});

// Accessibility

test('axe: the open menu has no violations', async () => {
  await mount(markup());
  await page.focus('#app');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  // The open motion has ended: axe reads the colours of a menu that is still fading in as washed out.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  // Colour contrast is checked in Chromium (the other engines draw the glass on the bare page differently, 2.9:1 measured in Firefox);
  // only the grey subtitle is left out (S46-s, 3.4:1 in light mode, like the story run in tests/visual).
  const result = await new AxeBuilder({ page })
    .disableRules(['landmark-one-main', 'page-has-heading-one', 'region', ...(engineName === 'chromium' ? [] : ['color-contrast'])])
    .exclude('glass-quick-actions > glass-menu-item > [slot="subtitle"]')
    .analyze();
  expect(result.violations).toEqual([]);
});
