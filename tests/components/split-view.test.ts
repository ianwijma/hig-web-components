// glass-split-view, glass-split-pane and glass-inspector (S36): registration, native elements, the divider (aria values, keys,
// pointer drag, clamping, right-to-left, the inspector edge, fixed, gestures off), compact width as a navigation stack, the
// inspector (toggle event, Reduce Motion, compact overlay, Escape) and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

setDefaultTimeout(30_000);

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let warnings: string[];
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./split-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

/** Opens a fresh context and page with the fixture loaded. */
async function start(options: { hasTouch?: boolean } = {}) {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext({ viewport: { width: 1000, height: 700 }, ...options });
  page = await context.newPage();
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  // A page with a real URL: the navigation stack of the compact view writes history entries, which about:blank cannot take.
  await context.route('https://glass.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto('https://glass.test/');
  await page.addScriptTag({ content: code });
  await page.addStyleTag({ content: 'body { margin: 0; }' });
}

beforeEach(async () => {
  await start();
});

afterEach(async () => {
  await context.close();
});

type PaneEl = HTMLElement & { updateComplete: Promise<unknown>; width: number | null; minWidth: number | null; maxWidth: number | null; fixed: boolean; label: string; name: string; resolvedWidth: number; open: boolean };
type ViewEl = HTMLElement & { updateComplete: Promise<unknown>; compactPane: string };

const THREE =
  '<glass-split-view id="v" style="block-size: 300px">' +
  '<glass-split-pane id="a" name="sidebar" label="Sidebar">Sidebar</glass-split-pane>' +
  '<glass-split-pane id="b" name="content" label="Content">Content</glass-split-pane>' +
  '<glass-split-pane id="c" name="detail" label="Detail">Detail</glass-split-pane>' +
  '</glass-split-view>';
// The first two panes are 200 px wide, so the row (1000 px) has room for all minimums and the inspector keeps its width.
const WITH_INSPECTOR = THREE.replace('id="a"', 'id="a" width="200"').replace('id="b"', 'id="b" width="200"').replace('</glass-split-view>', '<glass-inspector id="i" label="Inspector">Inspector</glass-inspector></glass-split-view>');

/** Defines the tags (through the view and its dependencies), sets the markup and waits until everything has rendered. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSplit.defineAll();
    document.body.innerHTML = m;
    await settle();
    async function settle() {
      const all = [...document.querySelectorAll('glass-split-view, glass-split-pane, glass-inspector')] as ViewEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  }, markup);
}

/** Waits a little for the rendering and the motion to settle. */
function settled(ms = 400) {
  return page.evaluate(async (wait) => {
    const all = [...document.querySelectorAll('glass-split-view, glass-split-pane, glass-inspector')] as ViewEl[];
    await new Promise((resolve) => setTimeout(resolve, wait));
    await Promise.all(all.map((el) => el.updateComplete));
  }, ms);
}

/** The width of a pane as the property and the divider report it. */
function paneState(id: string) {
  return page.evaluate((paneId) => {
    const pane = document.getElementById(paneId) as PaneEl;
    const divider = pane.shadowRoot!.querySelector('[part="divider"]');
    return {
      width: pane.width,
      resolved: pane.resolvedWidth,
      box: Math.round(pane.getBoundingClientRect().width),
      attribute: pane.getAttribute('width'),
      now: divider?.getAttribute('aria-valuenow') ?? null,
    };
  }, id);
}

function focusDivider(id: string) {
  return page.evaluate((paneId) => (document.getElementById(paneId) as PaneEl).shadowRoot!.querySelector<HTMLElement>('[part="divider"]')!.focus(), id);
}

/** The centre of the divider of a pane. */
function dividerCentre(id: string) {
  return page.evaluate((paneId) => {
    const rect = (document.getElementById(paneId) as PaneEl).shadowRoot!.querySelector('[part="divider"]')!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, id);
}

async function drag(id: string, dx: number) {
  const { x, y } = await dividerCentre(id);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 4 });
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
  await settled(50);
}

/** Per pane: whether it is shown (rendered) and inert. */
function visibility() {
  return page.evaluate(() =>
    [...document.querySelectorAll('glass-split-pane')].map((pane) => ({
      id: pane.id,
      shown: getComputedStyle(pane).display !== 'none',
      inert: (pane as HTMLElement).inert,
    })),
  );
}

// S36-1: registration and native elements.
test('S36-1 the view registers the pane and the inspector as dependencies; the tags are not defined before', async () => {
  const before = await page.evaluate(() => ['glass-split-view', 'glass-split-pane', 'glass-inspector'].map((tag) => customElements.get(tag) !== undefined));
  expect(before).toEqual([false, false, false]);
  await page.evaluate(() => window.glassSplit.defineAll());
  const after = await page.evaluate(() => ['glass-split-view', 'glass-split-pane', 'glass-inspector'].map((tag) => customElements.get(tag) !== undefined));
  expect(after).toEqual([true, true, true]);
});

test('S36-2 the pane renders a section, the inspector an aside, named by the label', async () => {
  await mount(WITH_INSPECTOR);
  const result = await page.evaluate(() => {
    const base = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('[part="base"]')!;
    return {
      pane: base('a').localName,
      paneName: base('a').getAttribute('aria-label'),
      inspector: base('i').localName,
      inspectorName: base('i').getAttribute('aria-label'),
      dividerName: document.getElementById('a')!.shadowRoot!.querySelector('[part="divider"]')!.getAttribute('aria-label'),
    };
  });
  expect(result).toEqual({ pane: 'section', paneName: 'Sidebar', inspector: 'aside', inspectorName: 'Inspector', dividerName: 'Sidebar' });
});

// S36-3: layout.
test('S36-3 regular width: the panes sit side by side, the last one fills the rest, the default widths are the tokens', async () => {
  await mount(THREE);
  const boxes = await page.evaluate(() => {
    const view = document.getElementById('v')!.getBoundingClientRect();
    return ['a', 'b', 'c'].map((id) => {
      const rect = document.getElementById(id)!.getBoundingClientRect();
      return { left: Math.round(rect.left - view.left), width: Math.round(rect.width) };
    });
  });
  expect(boxes[0]).toEqual({ left: 0, width: 320 });
  expect(boxes[1]).toEqual({ left: 320, width: 320 });
  expect(boxes[2]!.left).toBe(640);
  expect(boxes[2]!.width).toBe(await page.evaluate(() => Math.round(document.getElementById('v')!.getBoundingClientRect().width)) - 640);
});

// S36-4: the divider.
test('S36-4 the divider carries the window splitter aria values; the last pane and a fixed pane have none', async () => {
  // Wide enough that the room (what the other panes leave) does not cut the maximum of the inspector.
  await page.setViewportSize({ width: 1300, height: 700 });
  await mount(WITH_INSPECTOR.replace('id="a" width="200"', 'id="a"').replace('id="b" width="200"', 'id="b" fixed'));
  const result = await page.evaluate(() => {
    const divider = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('[part="divider"]');
    const first = divider('a')!;
    return {
      role: first.getAttribute('role'),
      orientation: first.getAttribute('aria-orientation'),
      tabindex: first.getAttribute('tabindex'),
      now: first.getAttribute('aria-valuenow'),
      min: first.getAttribute('aria-valuemin'),
      max: first.getAttribute('aria-valuemax'),
      fixed: divider('b'),
      last: divider('c'),
      inspector: divider('i')?.getAttribute('aria-valuenow'),
      inspectorMin: divider('i')?.getAttribute('aria-valuemin'),
      inspectorMax: divider('i')?.getAttribute('aria-valuemax'),
    };
  });
  expect(result).toEqual({
    role: 'separator',
    orientation: 'vertical',
    tabindex: '0',
    now: '320',
    min: '200',
    max: '480',
    fixed: null,
    last: null,
    inspector: '320',
    inspectorMin: '240',
    inspectorMax: '420',
  });
});

test('S36-5 arrow keys change the width by 10 (Shift 50), Home and End jump, and the width clamps', async () => {
  await mount(THREE);
  await focusDivider('a');
  await page.keyboard.press('ArrowRight');
  expect(await paneState('a')).toMatchObject({ width: 330, box: 330, attribute: '330', now: '330' });
  await page.keyboard.press('Shift+ArrowRight');
  expect((await paneState('a')).width).toBe(380);
  await page.keyboard.press('ArrowLeft');
  expect((await paneState('a')).width).toBe(370);
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await paneState('a')).width).toBe(320);
  await page.keyboard.press('Home');
  expect((await paneState('a')).width).toBe(200);
  await page.keyboard.press('ArrowLeft');
  expect((await paneState('a')).width).toBe(200);
  await page.keyboard.press('End');
  expect((await paneState('a')).width).toBe(480);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await paneState('a')).width).toBe(480);
  // The next pane moved with it.
  expect(await page.evaluate(() => Math.round(document.getElementById('b')!.getBoundingClientRect().left - document.getElementById('v')!.getBoundingClientRect().left))).toBe(480);
});

test('S36-6 right-to-left flips the keys and the drag', async () => {
  await mount('<div dir="rtl">' + THREE + '</div>');
  await focusDivider('a');
  await page.keyboard.press('ArrowLeft');
  expect((await paneState('a')).width).toBe(330);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await paneState('a')).width).toBe(310);
  await drag('a', -40);
  expect((await paneState('a')).width).toBe(350);
});

test('S36-7 the inspector divider is on its leading edge: the keys and the drag are inverted', async () => {
  await mount(WITH_INSPECTOR.replace('id="i"', 'id="i" open'));
  await focusDivider('i');
  await page.keyboard.press('ArrowLeft');
  expect((await paneState('i')).width).toBe(330);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await paneState('i')).width).toBe(310);
  await drag('i', -60);
  expect((await paneState('i')).width).toBe(370);
  const edge = await page.evaluate(() => {
    const pane = document.getElementById('i')!;
    const divider = pane.shadowRoot!.querySelector('[part="divider"]')!.getBoundingClientRect();
    const box = pane.getBoundingClientRect();
    return { dividerCentre: divider.x + divider.width / 2, left: box.left, hit: divider.width };
  });
  // The hit area is centred on the 1px line, which is the first px of the inspector.
  expect(edge.hit).toBeGreaterThanOrEqual(8);
  expect(Math.abs(edge.dividerCentre - (edge.left + 0.5))).toBeLessThan(0.1);
});

test('S36-8 a pointer drag follows the pointer and clamps to the minimum and the maximum', async () => {
  await mount(THREE);
  await drag('a', 60);
  expect(await paneState('a')).toMatchObject({ width: 380, box: 380 });
  await drag('a', 500);
  expect((await paneState('a')).width).toBe(480);
  await drag('a', -450);
  expect((await paneState('a')).width).toBe(200);
  await page.evaluate(() => {
    const pane = document.getElementById('b') as PaneEl;
    pane.minWidth = 250;
    pane.maxWidth = 300;
  });
  await settled(50);
  expect((await paneState('b')).width).toBe(null);
  expect((await paneState('b')).resolved).toBe(300);
});

test('S36-9 gestures off: no pointer drag, the keys still work (P11)', async () => {
  await mount(THREE);
  await page.evaluate(() => window.glassSplit.configure({ gestures: false }));
  await settled(50);
  await drag('a', 60);
  expect((await paneState('a')).width).toBe(null);
  await focusDivider('a');
  await page.keyboard.press('ArrowRight');
  expect((await paneState('a')).width).toBe(330);
});

test('S36-10 a minimum above the maximum warns and uses the minimum', async () => {
  await mount(THREE.replace('id="a"', 'id="a" min-width="400" max-width="300"'));
  expect((await paneState('a')).resolved).toBe(400);
  expect(warnings.some((text) => text.includes('min-width'))).toBe(true);
});

test('S36-11 a view with one pane warns and still renders', async () => {
  await mount('<glass-split-view><glass-split-pane name="only">Only</glass-split-pane></glass-split-view>');
  expect(warnings.some((text) => text.includes('two or three'))).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-split-pane')!.getBoundingClientRect().width)).toBeGreaterThan(0);
});

// S36-12: compact width.
test('S36-12 compact width: one pane is shown at full width, the others are hidden and inert, there are no dividers', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(WITH_INSPECTOR);
  await settled(100);
  expect(await visibility()).toEqual([
    { id: 'a', shown: false, inert: true },
    { id: 'b', shown: false, inert: true },
    { id: 'c', shown: true, inert: false },
  ]);
  const shown = await page.evaluate(() => ({
    pane: Math.round(document.getElementById('c')!.getBoundingClientRect().width),
    view: Math.round(document.getElementById('v')!.getBoundingClientRect().width),
    dividers: [...document.querySelectorAll('glass-split-pane, glass-inspector')].filter((pane) => pane.shadowRoot!.querySelector('[part="divider"]')).length,
  }));
  expect(shown).toEqual({ pane: 600, view: 600, dividers: 0 });
});

test('S33 lang="ar" without a dir: the layout runs left to right, and so does the back swipe of the compact view', async () => {
  await page.setViewportSize({ width: 400, height: 700 });
  await mount(THREE.replace('id="v"', 'id="v" lang="ar"'));
  // The view puts its stack in place in two steps on load, each in a view transition, and the browser ignores the pointer during one.
  await page.evaluate(async () => {
    for (let quiet = 0; quiet < 10; ) {
      await new Promise(requestAnimationFrame);
      quiet = document.documentElement.dataset.glassNav ? 0 : quiet + 1;
    }
  });
  const left = () => page.evaluate(() => Math.round(document.getElementById('c')!.getBoundingClientRect().left));
  expect(await left()).toBe(0);
  await page.mouse.move(5, 150);
  await page.mouse.down();
  await page.mouse.move(60, 150);
  await page.mouse.move(105, 150);
  expect(await left()).toBe(100);
  await page.mouse.up();
});

test('S36-13 compact-pane picks the pane by name; an unknown name shows the last pane', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(THREE.replace('id="v"', 'id="v" compact-pane="sidebar"'));
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([true, false, false]);
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'content'));
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, true, false]);
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'nothing'));
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, false, true]);
});

test('S36-14 Alt+ArrowLeft goes back to the previous pane and updates compact-pane', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(THREE.replace('>Sidebar<', '><button id="go-a">Go</button><').replace('>Content<', '><button id="go-b">Go</button><').replace('>Detail<', '><button id="go-c">Go</button><'));
  await settled(500);
  await page.evaluate(() => document.getElementById('go-c')!.focus());
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForFunction(() => document.getElementById('v')!.getAttribute('compact-pane') === 'content');
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, true, false]);
  // The pane that had the focus is hidden: the focus is in the pane that is shown now, not on the page.
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('go-b');
  // No new focus() here: the key must work from where the view left the focus.
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForFunction(() => document.getElementById('v')!.getAttribute('compact-pane') === 'sidebar');
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([true, false, false]);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('go-a');
});

test('S36-15 back to regular width: every pane shows again with the width it had', async () => {
  await mount(THREE);
  await focusDivider('a');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  expect((await paneState('a')).width).toBe(420);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(500);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, false, true]);
  await page.setViewportSize({ width: 1000, height: 700 });
  await settled(500);
  expect(await visibility()).toEqual([
    { id: 'a', shown: true, inert: false },
    { id: 'b', shown: true, inert: false },
    { id: 'c', shown: true, inert: false },
  ]);
  expect(await paneState('a')).toMatchObject({ width: 420, box: 420 });
  // The dividers are back.
  expect(await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('[part="divider"]') !== null)).toBe(true);
});

// S36-16: the inspector.
test('S36-16 the inspector is hidden until it opens, and opens and closes with a toggle event', async () => {
  await mount(WITH_INSPECTOR);
  const state = () =>
    page.evaluate(() => {
      const inspector = document.getElementById('i') as PaneEl;
      return { shown: getComputedStyle(inspector).display !== 'none', inert: inspector.inert, open: inspector.open, width: Math.round(inspector.getBoundingClientRect().width) };
    });
  expect(await state()).toEqual({ shown: false, inert: true, open: false, width: 0 });
  await page.evaluate(() => {
    const events: string[] = [];
    (window as unknown as { toggles: string[] }).toggles = events;
    document.getElementById('i')!.addEventListener('toggle', (event) => {
      const toggle = event as ToggleEvent;
      events.push(`${toggle.oldState}>${toggle.newState}`);
    });
    (document.getElementById('i') as PaneEl).open = true;
  });
  await page.waitForFunction(() => Math.round(document.getElementById('i')!.getBoundingClientRect().width) === 320, undefined, { timeout: 5000 });
  expect(await state()).toEqual({ shown: true, inert: false, open: true, width: 320 });
  await page.evaluate(() => document.getElementById('i')!.removeAttribute('open'));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  expect(await state()).toEqual({ shown: false, inert: true, open: false, width: 0 });
  expect(await page.evaluate(() => (window as unknown as { toggles: string[] }).toggles)).toEqual(['closed>open', 'open>closed']);
});

test('S36-17 an inspector that is open at the start shows at once and fires nothing', async () => {
  // The listener is on the element before it connects, so it would see an event of the first render.
  await page.evaluate(async (markup) => {
    window.glassSplit.defineAll();
    const events: string[] = [];
    (window as unknown as { toggles: string[] }).toggles = events;
    const holder = document.createElement('div');
    holder.innerHTML = markup;
    holder.querySelector('#i')!.addEventListener('toggle', () => events.push('toggle'));
    document.body.append(holder);
    await Promise.all([...holder.querySelectorAll('glass-split-view, glass-split-pane, glass-inspector')].map((el) => (el as ViewEl).updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 100));
  }, WITH_INSPECTOR.replace('id="i"', 'id="i" open'));
  expect(await page.evaluate(() => Math.round(document.getElementById('i')!.getBoundingClientRect().width))).toBe(320);
  expect(await page.evaluate(() => (window as unknown as { toggles: string[] }).toggles)).toEqual([]);
});

test('S36-18 Reduce Motion: the room appears at once and the inspector only fades', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(WITH_INSPECTOR);
  const sample = await page.evaluate(async () => {
    const inspector = document.getElementById('i') as PaneEl;
    inspector.open = true;
    await inspector.updateComplete;
    // Samples every frame for 300 ms: the lowest opacity (a fade ran) and the furthest the column sat from its place (no slide).
    let lowest = 1;
    let offset = 0;
    const start = performance.now();
    while (performance.now() - start < 300) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      lowest = Math.min(lowest, Number(getComputedStyle(inspector).opacity));
      offset = Math.max(offset, Math.abs(Math.round(inspector.getBoundingClientRect().right) - 1000));
    }
    return { width: Math.round(inspector.getBoundingClientRect().width), lowest, offset };
  });
  expect(sample.width).toBe(320);
  expect(sample.offset).toBe(0);
  expect(sample.lowest).toBeLessThan(1);
  await settled(600);
  expect(await page.evaluate(() => Number(getComputedStyle(document.getElementById('i')!).opacity))).toBe(1);
});

/** An inspector with a button in it, open from the start. */
const WITH_OPEN_INSPECTOR_BUTTON = WITH_INSPECTOR.replace('id="i"', 'id="i" open').replace('>Inspector<', '><button id="in-btn">Inside</button><');

test('S36-19 compact width: an open inspector is an overlay from the bottom of the view; Escape closes it', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(WITH_OPEN_INSPECTOR_BUTTON);
  await settled(300);
  const overlay = await page.evaluate(() => {
    const rect = document.getElementById('i')!.getBoundingClientRect();
    return { position: getComputedStyle(document.getElementById('i')!).position, width: Math.round(rect.width), bottom: Math.round(rect.bottom) };
  });
  // The view is 300 px high at the top of the page: the overlay sits at the bottom of the view, not of the window.
  expect(overlay).toEqual({ position: 'absolute', width: 600, bottom: 300 });
  await page.evaluate(() => {
    (window as unknown as { toggles: string[] }).toggles = [];
    document.getElementById('i')!.addEventListener('toggle', (event) => (window as unknown as { toggles: string[] }).toggles.push((event as ToggleEvent).newState));
    document.getElementById('in-btn')!.focus();
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  expect(await page.evaluate(() => ({ open: (document.getElementById('i') as PaneEl).open, attribute: document.getElementById('i')!.hasAttribute('open'), display: getComputedStyle(document.getElementById('i')!).display }))).toEqual({
    open: false,
    attribute: false,
    display: 'none',
  });
  expect(await page.evaluate(() => (window as unknown as { toggles: string[] }).toggles)).toEqual(['closed']);
});

test('S36-20 Escape does nothing to an inspector in regular width', async () => {
  await mount(WITH_INSPECTOR.replace('id="i"', 'id="i" open'));
  await page.keyboard.press('Escape');
  await settled(300);
  expect(await page.evaluate(() => (document.getElementById('i') as PaneEl).open)).toBe(true);
});

// S36-21: accessibility.
const A11Y_PAGE = (inspector: string) =>
  '<div id="storybook-root"><main><h1>Split view</h1>' + WITH_INSPECTOR.replace('id="i"', `id="i" ${inspector}`) + '</main></div>';

test('S36-21 axe: regular, compact and with the inspector open', async () => {
  await mount(A11Y_PAGE(''));
  expect(await axeViolations(page)).toEqual([]);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(600);
  expect(await axeViolations(page)).toEqual([]);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(600);
  expect(await axeViolations(page)).toEqual([]);
});

// S36-22: the inspector after the size class changed between runs.
/** Opens or closes the inspector and waits until its motion has ended. */
async function setInspector(open: boolean) {
  await page.evaluate((value) => ((document.getElementById('i') as PaneEl).open = value), open);
  if (open) await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).opacity === '1', undefined, { timeout: 5000 });
  else await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  await settled(100);
}

const inspectorBox = () =>
  page.evaluate(() => {
    const rect = document.getElementById('i')!.getBoundingClientRect();
    return { left: Math.round(rect.left), right: Math.round(rect.right), bottom: Math.round(rect.bottom), width: Math.round(rect.width) };
  });

test('S36-22 an inspector opened in compact width, then in regular width, sits in place (and the other way round)', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(WITH_INSPECTOR);
  await settled(100);
  await setInspector(true);
  await setInspector(false);
  await page.setViewportSize({ width: 1000, height: 700 });
  await settled(300);
  await setInspector(true);
  expect(await inspectorBox()).toMatchObject({ right: 1000, width: 320 });
  await setInspector(false);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(300);
  await setInspector(true);
  // At the bottom of the view (300 px high), not of the window.
  expect(await inspectorBox()).toMatchObject({ bottom: 300, width: 600, left: 0 });
});

// S36-23: narrow regular width.
test('S36-23 at 700 px with three panes the first two shrink and the last pane is fully visible', async () => {
  await page.setViewportSize({ width: 700, height: 700 });
  await mount(THREE);
  await settled(100);
  const boxes = await page.evaluate(() =>
    ['a', 'b', 'c'].map((id) => {
      const rect = document.getElementById(id)!.getBoundingClientRect();
      return { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) };
    }),
  );
  expect(boxes[2]!.right).toBeLessThanOrEqual(700);
  expect(boxes[2]!.width).toBeGreaterThanOrEqual(200);
  expect(boxes[0]!.width).toBeGreaterThanOrEqual(200);
  expect(boxes[1]!.width).toBeGreaterThanOrEqual(200);
  expect(boxes[0]!.width).toBeLessThan(320);
});

// S36-24: back to a pane without a name.
test('S36-24 going back to an unnamed pane keeps it shown and warns; setting compact-pane again, also to the same value, applies it', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(
    THREE.replace(' name="content"', '')
      .replace('>Sidebar<', '><button id="go-a">Go</button><')
      .replace('>Content<', '><button id="go-b">Go</button><')
      .replace('>Detail<', '><button id="go-c">Go</button><'),
  );
  await settled(500);
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'detail'));
  await settled(500);
  await page.evaluate(() => document.getElementById('go-c')!.focus());
  await page.keyboard.press('Alt+ArrowLeft');
  await settled(600);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, true, false]);
  expect(warnings.some((text) => text.includes('without a name'))).toBe(true);
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'detail'));
  await settled(600);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, false, true]);
});

// S36-25: the hit area of the divider is centred on the line.
test('S36-25 the divider hit area is centred on the 1px line of the pane and at least 8px wide', async () => {
  await mount(THREE);
  const result = await page.evaluate(() => {
    const pane = document.getElementById('a')!;
    const divider = pane.shadowRoot!.querySelector('[part="divider"]')!.getBoundingClientRect();
    const line = pane.getBoundingClientRect().right - 0.5;
    return { hit: divider.width, off: Math.abs(divider.x + divider.width / 2 - line) };
  });
  expect(result.hit).toBeGreaterThanOrEqual(8);
  expect(result.off).toBeLessThan(0.1);
});

// S36-26: forced colours.
test('S36-26 forced colours: hover, focus and drag of the divider each look different', async () => {
  // WebKit does not emulate forced colours in Playwright.
  if (engineName === 'webkit') return;
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(THREE);
  const look = () =>
    page.evaluate(() => {
      const pane = document.getElementById('a') as PaneEl;
      const divider = pane.shadowRoot!.querySelector('[part="divider"]')!;
      const line = getComputedStyle(divider, '::before');
      return { outline: getComputedStyle(divider).outlineStyle, lineWidth: line.width, line: line.backgroundColor, resizing: pane.matches(':state(resizing)') };
    });
  const rest = await look();
  // Hover.
  const { x, y } = await dividerCentre('a');
  await page.mouse.move(x, y);
  const hover = await look();
  // Focus (the pointer is away).
  await page.mouse.move(x + 200, y + 100);
  await focusDivider('a');
  await page.keyboard.press('ArrowRight');
  const focus = await look();
  // Drag.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const centre = await dividerCentre('a');
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.down();
  await page.mouse.move(centre.x + 30, centre.y, { steps: 4 });
  const dragging = await look();
  await page.mouse.up();
  expect(dragging.resizing).toBe(true);
  expect(hover.line).not.toBe(rest.line);
  expect(focus.outline).not.toBe(hover.outline);
  expect(dragging.lineWidth).not.toBe(hover.lineWidth);
  expect(dragging.lineWidth).not.toBe(focus.lineWidth);
});

// S36-27: removed attributes and odd values.
test('S36-27 removing attributes or setting odd values never throws', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount(WITH_INSPECTOR.replace('id="a"', 'id="a" width="400" min-width="250" max-width="450"').replace('id="v"', 'id="v" compact-pane="detail"'));
  await page.evaluate(async () => {
    for (const id of ['a', 'b', 'c', 'i']) {
      const el = document.getElementById(id)!;
      for (const name of ['label', 'width', 'min-width', 'max-width', 'fixed', 'name', 'open']) el.removeAttribute(name);
      el.setAttribute('width', 'abc');
      el.setAttribute('min-width', '');
      (el as PaneEl).label = null as unknown as string;
      (el as PaneEl).name = null as unknown as string;
    }
    const view = document.getElementById('v') as ViewEl;
    view.removeAttribute('compact-pane');
    view.compactPane = null as unknown as string;
    await Promise.all([...document.querySelectorAll('glass-split-view, glass-split-pane, glass-inspector')].map((el) => (el as ViewEl).updateComplete));
  });
  await settled(100);
  expect(errors).toEqual([]);
  expect((await paneState('a')).resolved).toBeGreaterThan(0);
});

// S36-28: values set after connect and before the first render.
test('S36-28 width, open and compact-pane set right after connect, before the first render, are kept', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await page.evaluate(async (markup) => {
    window.glassSplit.defineAll();
    document.body.innerHTML = markup;
    const get = (id: string) => document.getElementById(id) as PaneEl;
    get('a').width = 260;
    get('i').open = true;
    (document.getElementById('v') as ViewEl).compactPane = 'content';
    await Promise.all([...document.querySelectorAll('glass-split-view, glass-split-pane, glass-inspector')].map((el) => (el as ViewEl).updateComplete));
  }, WITH_INSPECTOR);
  await settled(500);
  expect((await paneState('a')).width).toBe(260);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, true, false]);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('i')!).display)).not.toBe('none');
  await page.setViewportSize({ width: 1000, height: 700 });
  await settled(500);
  // The open inspector takes room, so the first pane may shrink; its width value stays.
  expect(await paneState('a')).toMatchObject({ width: 260, attribute: '260' });
  expect((await visibility()).map((pane) => pane.shown)).toEqual([true, true, true]);
});

// S36-29: elements removed during a drag or an animation.
test('S36-29 a pane removed during a drag does not stay in the resizing state', async () => {
  await mount(THREE);
  const { x, y } = await dividerCentre('a');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 4 });
  expect(await page.evaluate(() => document.getElementById('a')!.matches(':state(resizing)'))).toBe(true);
  await page.evaluate(() => {
    const pane = document.getElementById('a')!;
    (window as unknown as { held: Element }).held = pane;
    pane.remove();
  });
  await page.mouse.up();
  expect(await page.evaluate(() => (window as unknown as { held: Element }).held.matches(':state(resizing)'))).toBe(false);
  expect(await page.evaluate(() => document.getElementById('v')!.children.length)).toBe(2);
});

test('S36-30 an inspector removed while it opens and added again ends open, in place and not revealing', async () => {
  await mount(WITH_INSPECTOR);
  await page.evaluate(async () => {
    const inspector = document.getElementById('i') as PaneEl;
    const view = document.getElementById('v')!;
    inspector.open = true;
    await inspector.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 40));
    inspector.remove();
    await new Promise((resolve) => setTimeout(resolve, 40));
    view.append(inspector);
  });
  await settled(800);
  expect(await page.evaluate(() => document.getElementById('i')!.matches(':state(revealing)'))).toBe(false);
  expect(await inspectorBox()).toMatchObject({ right: 1000, width: 320 });
  expect(await page.evaluate(() => Number(getComputedStyle(document.getElementById('i')!).opacity))).toBe(1);
});

// S36-31: a size class change during a drag.
test('S36-31 the view turning compact during a drag ends the drag and keeps the width', async () => {
  await mount(THREE);
  const { x, y } = await dividerCentre('a');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  expect((await paneState('a')).width).toBe(360);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(300);
  expect(await page.evaluate(() => document.getElementById('a')!.matches(':state(resizing)'))).toBe(false);
  await page.mouse.move(x + 100, y, { steps: 4 });
  await page.mouse.up();
  expect((await paneState('a')).width).toBe(360);
});

// S36-32: review round 1.
const withInspectorBody = (body: string, attributes = 'open') => WITH_INSPECTOR.replace('id="i"', `id="i" ${attributes}`).replace('>Inspector<', `>${body}<`);

test('S36-32 compact overlay: long content scrolls inside the overlay and stays within the view', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount(withInspectorBody('<div id="long" style="block-size: 2000px">Long</div>'));
  await settled(300);
  const result = await page.evaluate(async () => {
    const host = document.getElementById('i')!;
    const base = host.shadowRoot!.querySelector<HTMLElement>('[part="base"]')!;
    const view = document.getElementById('v')!.getBoundingClientRect();
    const before = { host: host.getBoundingClientRect().height, client: base.clientHeight, scroll: base.scrollHeight, view: view.height };
    base.scrollTop = 100000;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return { ...before, top: base.scrollTop, bottomReached: base.scrollTop + base.clientHeight >= base.scrollHeight - 1 };
  });
  expect(result.host).toBeLessThan(result.view);
  expect(result.scroll).toBeGreaterThan(result.client);
  expect(result.top).toBeGreaterThan(1000);
  expect(result.bottomReached).toBe(true);
});

test('S36-33 compact overlay is positioned in the split view, not in the window', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount('<div style="margin: 40px 0 0 20px; inline-size: 400px">' + WITH_INSPECTOR.replace('id="i"', 'id="i" open') + '</div>');
  await settled(300);
  const result = await page.evaluate(() => {
    const view = document.getElementById('v')!.getBoundingClientRect();
    const overlay = document.getElementById('i')!.getBoundingClientRect();
    return {
      position: getComputedStyle(document.getElementById('i')!).position,
      left: Math.round(overlay.left - view.left),
      right: Math.round(overlay.right - view.right),
      bottom: Math.round(overlay.bottom - view.bottom),
      viewLeft: Math.round(view.left),
      viewBottom: Math.round(view.bottom),
    };
  });
  expect(result).toEqual({ position: 'absolute', left: 0, right: 0, bottom: 0, viewLeft: 20, viewBottom: 340 });
});

test('S36-34 Escape closes the compact overlay only while the focus is inside it and nothing handled the key', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount('<button id="out">Outside</button>' + WITH_OPEN_INSPECTOR_BUTTON);
  await settled(300);
  const open = () => page.evaluate(() => (document.getElementById('i') as PaneEl).open);
  await page.evaluate(() => {
    (window as unknown as { seen: boolean[] }).seen = [];
    document.addEventListener('keydown', (event) => event.key === 'Escape' && (window as unknown as { seen: boolean[] }).seen.push(event.defaultPrevented));
    document.getElementById('out')!.focus();
  });
  // Focus outside: the key is not touched.
  await page.keyboard.press('Escape');
  await settled(100);
  expect(await open()).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { seen: boolean[] }).seen)).toEqual([false]);
  // Focus inside, but the content handles the key.
  await page.evaluate(() => {
    const button = document.getElementById('in-btn')!;
    button.addEventListener('keydown', (event) => event.key === 'Escape' && event.preventDefault(), { once: true });
    button.focus();
  });
  await page.keyboard.press('Escape');
  await settled(100);
  expect(await open()).toBe(true);
  // Focus inside, nothing handles it.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !(document.getElementById('i') as PaneEl).open);
});

test('S36-35 panes that shrank: the divider values, the keys and the drag use the size on screen and the room that is left', async () => {
  await page.setViewportSize({ width: 700, height: 700 });
  await mount(THREE);
  await settled(300);
  // a and b share the 140 px that are too much: 320 - 70 each.
  expect(await paneState('a')).toMatchObject({ width: null, resolved: 320, box: 250, now: '250' });
  const max = () => page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('[part="divider"]')!.getAttribute('aria-valuemax'));
  expect(await max()).toBe('300');
  await focusDivider('a');
  await page.keyboard.press('ArrowRight');
  expect(await paneState('a')).toMatchObject({ width: 260, box: 260, now: '260' });
  await page.keyboard.press('End');
  expect(await paneState('a')).toMatchObject({ width: 300, box: 300, now: '300' });
  await page.keyboard.press('ArrowLeft');
  expect(await paneState('a')).toMatchObject({ width: 290, box: 290 });
  // The drag starts from the size on screen and follows the pointer.
  await mount(THREE);
  await settled(300);
  expect((await paneState('a')).box).toBe(250);
  await drag('a', 20);
  expect(await paneState('a')).toMatchObject({ width: 270, box: 270 });
});

test('S36-36 no history entry and no glass-push or glass-pop on load or when the width changes; one when the user moves to another pane', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await page.evaluate(() => {
    const events: string[] = [];
    (window as unknown as { navEvents: string[]; length0: number }).navEvents = events;
    (window as unknown as { length0: number }).length0 = history.length;
    for (const name of ['glass-push', 'glass-pop']) document.addEventListener(name, () => events.push(name));
  });
  const entries = () => page.evaluate(() => history.length - (window as unknown as { length0: number }).length0);
  await mount(THREE.replace('id="v"', 'id="v" compact-pane="detail"'));
  await settled(500);
  expect(await entries()).toBe(0);
  await page.setViewportSize({ width: 1000, height: 700 });
  await settled(500);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(500);
  expect(await entries()).toBe(0);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, false, true]);
  // The user goes to another pane (a push) and back (a pop of a step that has an entry).
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'sidebar'));
  await settled(500);
  await page.evaluate(() => ((document.getElementById('v') as ViewEl).compactPane = 'content'));
  await settled(600);
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, true, false]);
  expect(await entries()).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { navEvents: string[] }).navEvents)).toEqual([]);
});

test('S36-37 the divider controls the section or the aside of its own shadow root', async () => {
  await mount(WITH_INSPECTOR.replace('id="i"', 'id="i" open'));
  const result = await page.evaluate(() =>
    ['a', 'i'].map((id) => {
      const root = document.getElementById(id)!.shadowRoot!;
      const controls = root.querySelector('[part="divider"]')!.getAttribute('aria-controls');
      return { controls, target: controls ? root.getElementById(controls)?.localName : null, base: root.querySelector('[part="base"]')?.id };
    }),
  );
  expect(result).toEqual([
    { controls: 'pane', target: 'section', base: 'pane' },
    { controls: 'pane', target: 'aside', base: 'pane' },
  ]);
});

test('S36-38 focus: hiding the pane that has it moves it to the pane that is shown', async () => {
  await mount(THREE.replace('>Sidebar<', '><button id="go-a">Go</button><').replace('>Detail<', '><button id="go-c">Go</button><'));
  await page.evaluate(() => document.getElementById('go-a')!.focus());
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('go-c');
  // A pane without a control takes the focus itself.
  await page.setViewportSize({ width: 1000, height: 700 });
  await mount(THREE.replace('id="v"', 'id="v" compact-pane="content"').replace('>Sidebar<', '><button id="go-a">Go</button><'));
  await page.evaluate(() => document.getElementById('go-a')!.focus());
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('b');
});

test('S36-39 focus: closing an inspector that has the focus returns it to where it was; in compact width opening moves it in', async () => {
  await mount('<button id="inv">Invoker</button>' + WITH_INSPECTOR.replace('>Inspector<', '><button id="in-btn">Inside</button><'));
  // Regular width: opening leaves the focus; closing with the focus inside returns it.
  await page.evaluate(() => document.getElementById('inv')!.focus());
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('inv');
  await page.evaluate(() => document.getElementById('in-btn')!.focus());
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = false));
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('inv');
  // Compact width: the overlay takes the focus when it opens, and Escape gives it back.
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(300);
  await page.evaluate(() => document.getElementById('inv')!.focus());
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('in-btn');
  await page.keyboard.press('Escape');
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('inv');
});

test('S36-46 compact overlay: when the control that opened it is gone, closing moves the focus to a pane, not the page', async () => {
  await page.setViewportSize({ width: 600, height: 700 });
  await mount('<button id="inv">Invoker</button>' + WITH_INSPECTOR.replace('>Inspector<', '><button id="in-btn">Inside</button><').replace('>Detail<', '><button id="go-c">Go</button><'));
  await settled(300);
  await page.evaluate(() => document.getElementById('inv')!.focus());
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('in-btn');
  await page.evaluate(() => {
    document.getElementById('inv')!.remove();
    (document.getElementById('i') as PaneEl).open = false;
  });
  await settled(500);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('go-c');
});

test('S36-47 two panes and an open inspector at 680 px: nothing is clipped, the inspector shrinks toward its minimum', async () => {
  await page.setViewportSize({ width: 680, height: 700 });
  await mount(
    '<glass-split-view id="v" style="block-size: 300px"><glass-split-pane id="a" label="A">A</glass-split-pane><glass-split-pane id="c" label="C">C</glass-split-pane>' +
      '<glass-inspector id="i" label="Inspector" open>Inspector</glass-inspector></glass-split-view>',
  );
  await settled(500);
  const edges = await page.evaluate(() => {
    const right = (id: string) => document.getElementById(id)!.getBoundingClientRect().right;
    return { view: right('v'), pane: right('c'), inspector: right('i'), width: document.getElementById('i')!.getBoundingClientRect().width, compact: (document.getElementById('v') as HTMLElement & { matches(s: string): boolean }).matches(':state(size-class-horizontal-compact)') };
  });
  expect(edges.compact).toBe(false);
  expect(edges.pane).toBeLessThanOrEqual(edges.view + 0.5);
  expect(edges.inspector).toBeLessThanOrEqual(edges.view + 0.5);
  expect(edges.width).toBeGreaterThanOrEqual(239.5);
});

test('S36-48 three panes and an open inspector below the sum of the minimums (840 px) stack like compact width; closing it goes back', async () => {
  await page.setViewportSize({ width: 800, height: 700 });
  await mount(WITH_INSPECTOR.replace('<glass-inspector', '<glass-inspector open'));
  await settled(500);
  const state = () => page.evaluate(() => ({ compact: document.getElementById('v')!.matches(':state(size-class-horizontal-compact)'), stacked: document.getElementById('i')!.matches(':state(stacked)') }));
  expect(await state()).toEqual({ compact: true, stacked: true });
  expect((await visibility()).map((pane) => pane.shown)).toEqual([false, false, true]);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = false));
  // The view is regular at once; the inspector keeps its overlay until it has slid out.
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  await settled(100);
  expect(await state()).toEqual({ compact: false, stacked: false });
  expect((await visibility()).map((pane) => pane.shown)).toEqual([true, true, true]);
});

test('S36-49 an inspector that stacks the view because of the width: opening moves the focus in, Escape closes and gives it back', async () => {
  await page.setViewportSize({ width: 800, height: 700 });
  await mount('<button id="inv">Invoker</button>' + WITH_INSPECTOR.replace('>Sidebar<', '><button id="go-a">Go</button><').replace('>Inspector<', '><button id="in-btn">Inside</button><'));
  await settled(300);
  const view = () => page.evaluate(() => ({ compact: document.getElementById('v')!.matches(':state(size-class-horizontal-compact)'), stacked: document.getElementById('i')!.matches(':state(stacked)') }));
  expect(await view()).toEqual({ compact: false, stacked: false });
  await page.evaluate(() => document.getElementById('go-a')!.focus());
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect(await view()).toEqual({ compact: true, stacked: true });
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('in-btn');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  await settled(100);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('go-a');
  expect(await view()).toEqual({ compact: false, stacked: false });
});

test('S36-50 closing a stacked inspector keeps the overlay (y, stacked) until the exit motion ends, also when the view un-stacks at once', async () => {
  await page.setViewportSize({ width: 800, height: 700 });
  await mount(WITH_INSPECTOR.replace('<glass-inspector', '<glass-inspector open'));
  await settled(500);
  expect(await page.evaluate(() => document.getElementById('i')!.matches(':state(stacked)'))).toBe(true);
  const seen = await page.evaluate(async () => {
    const inspector = document.getElementById('i') as PaneEl;
    inspector.open = false;
    const samples: { stacked: boolean; compact: boolean; transform: string }[] = [];
    const view = document.getElementById('v')!;
    for (let frame = 0; frame < 40 && getComputedStyle(inspector).display !== 'none'; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      samples.push({ stacked: inspector.matches(':state(stacked)'), compact: view.matches(':state(size-class-horizontal-compact)'), transform: getComputedStyle(inspector).transform });
    }
    return samples;
  });
  // The view is regular again at once, the inspector stays an overlay while it slides: no sideways movement.
  expect(seen.length).toBeGreaterThan(1);
  expect(seen[0]!.compact).toBe(false);
  expect(seen[0]!.stacked).toBe(true);
  for (const sample of seen) {
    if (sample.transform === 'none') continue;
    const matrix = new DOMMatrix(sample.transform);
    expect(matrix.m41).toBe(0);
  }
  await settled(300);
  expect(await page.evaluate(() => document.getElementById('i')!.matches(':state(stacked)'))).toBe(false);
});

test('S36-51 a pane the user resized counts with its width: an inspector that would clip stacks the view', async () => {
  await page.setViewportSize({ width: 700, height: 700 });
  await mount(
    '<glass-split-view id="v" style="block-size: 300px"><glass-split-pane id="a" label="A">A</glass-split-pane><glass-split-pane id="c" label="C">C</glass-split-pane>' +
      '<glass-inspector id="i" label="Inspector">Inspector</glass-inspector></glass-split-view>',
  );
  await settled(300);
  const compact = () => page.evaluate(() => document.getElementById('v')!.matches(':state(size-class-horizontal-compact)'));
  // Not resized: the minimums fit with the inspector, so it only shrinks the panes.
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(400);
  expect(await compact()).toBe(false);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = false));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  // The user widens the first pane; it cannot shrink back, so the inspector would clip.
  await focusDivider('a');
  await page.keyboard.press('End');
  const wide = (await paneState('a')).width!;
  expect(wide).toBeGreaterThan(300);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect(await compact()).toBe(true);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = false));
  await settled(500);
  expect(await compact()).toBe(false);
  expect((await paneState('a')).width).toBe(wide);
});

test('S36-52 a cancelled touch press clears the first tap: tap, cancel, tap does not reset the width', async () => {
  await mount(THREE);
  await focusDivider('a');
  await page.keyboard.press('Shift+ArrowRight');
  expect((await paneState('a')).width).toBe(370);
  await page.evaluate(async () => {
    const divider = document.getElementById('a')!.shadowRoot!.querySelector('[part="divider"]')!;
    const rect = divider.getBoundingClientRect();
    const fire = (type: string) =>
      divider.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: rect.x + rect.width / 2, clientY: rect.y + 20, bubbles: true, composed: true, cancelable: true }));
    fire('pointerdown');
    fire('pointerup');
    await new Promise((resolve) => setTimeout(resolve, 20));
    fire('pointerdown');
    fire('pointercancel');
    await new Promise((resolve) => setTimeout(resolve, 20));
    fire('pointerdown');
    fire('pointerup');
  });
  await settled(50);
  expect((await paneState('a')).width).toBe(370);
});

test('S36-40 an inert the app set is kept: on a pane the view hides and shows, and on an inspector that closes and opens', async () => {
  await mount(THREE.replace('id="b"', 'id="b" inert').replace('</glass-split-view>', '<glass-inspector id="i" label="Inspector" inert open>Inspector</glass-inspector></glass-split-view>'));
  const inerts = () => page.evaluate(() => ['a', 'b', 'c', 'i'].map((id) => (document.getElementById(id) as HTMLElement).inert));
  expect(await inerts()).toEqual([false, true, false, true]);
  await page.setViewportSize({ width: 600, height: 700 });
  await settled(500);
  expect(await inerts()).toEqual([true, true, false, true]);
  await page.setViewportSize({ width: 1000, height: 700 });
  await settled(500);
  expect(await inerts()).toEqual([false, true, false, true]);
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = false));
  await page.waitForFunction(() => getComputedStyle(document.getElementById('i')!).display === 'none', undefined, { timeout: 5000 });
  await page.evaluate(() => ((document.getElementById('i') as PaneEl).open = true));
  await settled(500);
  expect((await inerts())[3]).toBe(true);
});

test('S36-41 on a touch screen the divider hit area is 44 px, centred on the line', async () => {
  // The pointer media feature is emulated by the touch context of Chromium only.
  if (engineName !== 'chromium') return;
  await context.close();
  await start({ hasTouch: true });
  await mount(THREE);
  const result = await page.evaluate(() => {
    const pane = document.getElementById('a')!;
    const divider = pane.shadowRoot!.querySelector('[part="divider"]')!.getBoundingClientRect();
    const line = pane.getBoundingClientRect().right - 0.5;
    return { coarse: matchMedia('(pointer: coarse)').matches, hit: divider.width, off: Math.abs(divider.x + divider.width / 2 - line) };
  });
  expect(result.coarse).toBe(true);
  expect(result.hit).toBe(44);
  expect(result.off).toBeLessThan(0.1);
});

/** Two quick touch taps on the divider of a pane (synthetic pointer events: they work in every engine). */
function doubleTap(id: string, options: { gapMs?: number; moveBetween?: number } = {}) {
  return page.evaluate(
    async ({ paneId, gapMs, moveBetween }) => {
      const divider = (document.getElementById(paneId) as PaneEl).shadowRoot!.querySelector('[part="divider"]')!;
      const rect = divider.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      const fire = (type: string, dx = 0) =>
        divider.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y, bubbles: true, composed: true, cancelable: true }));
      for (let tap = 0; tap < 2; tap++) {
        fire('pointerdown');
        fire('pointerup', tap === 0 ? 0 : moveBetween);
        if (tap === 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
      }
    },
    { paneId: id, gapMs: options.gapMs ?? 20, moveBetween: options.moveBetween ?? 0 },
  );
}

test('S36-42 a double click on the divider resets the pane to its default width and updates aria-valuenow (S36-g)', async () => {
  await mount(THREE);
  await drag('a', 60);
  expect(await paneState('a')).toMatchObject({ width: 380, now: '380' });
  // A double click right after a drag ends belongs to that drag (S36-44); this one comes later.
  await settled(700);
  const { x, y } = await dividerCentre('a');
  await page.mouse.dblclick(x, y);
  await settled(50);
  expect(await paneState('a')).toMatchObject({ width: 320, box: 320, now: '320' });
  // The reset is clamped to the minimum and maximum of the pane.
  await page.evaluate(() => ((document.getElementById('b') as PaneEl).minWidth = 400));
  await settled(50);
  const b = await dividerCentre('b');
  await page.mouse.dblclick(b.x, b.y);
  await settled(50);
  expect(await paneState('b')).toMatchObject({ width: 400, now: '400' });
});

test('S36-43 a double tap on the divider resets the width; slow or spread taps do not', async () => {
  await mount(THREE);
  await focusDivider('a');
  await page.keyboard.press('Shift+ArrowRight');
  expect((await paneState('a')).width).toBe(370);
  await doubleTap('a', { gapMs: 450 });
  expect((await paneState('a')).width).toBe(370);
  await settled(400);
  await doubleTap('a', { moveBetween: 60 });
  expect((await paneState('a')).width).toBe(370);
  await doubleTap('a');
  await settled(50);
  expect(await paneState('a')).toMatchObject({ width: 320, now: '320' });
});

test('S36-44 a drag does not reset the width, also not when it follows a click', async () => {
  await mount(THREE);
  // A click and then a drag: the browser may count the press as the second click of a double click.
  const { x, y } = await dividerCentre('a');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 4 });
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.up();
  await settled(50);
  expect((await paneState('a')).width).toBe(380);
  // A double click right after a drag ends is part of that gesture, not a reset.
  await page.mouse.dblclick(x + 60, y);
  await settled(50);
  expect((await paneState('a')).width).toBe(380);
  // A touch tap that moved past the slop is a drag, not a tap: two of them never reset.
  await doubleTap('a', { moveBetween: 15 });
  expect((await paneState('a')).width).toBe(380);
});

test('S36-45 a fixed pane ignores a double click and a double tap; the reset works with gestures off', async () => {
  await mount(THREE.replace('id="a"', 'id="a" fixed width="400"'));
  expect((await paneState('a')).width).toBe(400);
  expect(await page.evaluate(() => (document.getElementById('a') as PaneEl).shadowRoot!.querySelector('[part="divider"]'))).toBe(null);
  await page.mouse.dblclick(400, 100);
  await settled(50);
  expect((await paneState('a')).width).toBe(400);
  await page.evaluate(() => window.glassSplit.configure({ gestures: false }));
  await page.evaluate(() => ((document.getElementById('b') as PaneEl).width = 380));
  await settled(50);
  const { x, y } = await dividerCentre('b');
  await page.mouse.dblclick(x, y);
  await settled(50);
  expect((await paneState('b')).width).toBe(320);
  await page.evaluate(() => ((document.getElementById('b') as PaneEl).width = 380));
  await settled(50);
  await doubleTap('b');
  await settled(50);
  expect((await paneState('b')).width).toBe(320);
});
