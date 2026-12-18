// glass-tab-bar (S34): roles, the selection model, keyboard (automatic and manual, RTL), input and change, a bar of links,
// drag between tabs, minimise on scroll, platform sizes, Reduce Motion, live renderer switching, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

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
      lib: { entry: fileURLToPath(new URL('./tab-bar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type BarEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  value: string;
  activation: string;
  minimise: string;
  minimised: boolean;
  scrollTarget: Element | null;
  internals: ElementInternals;
};
type ItemEl = HTMLElement & { updateComplete: Promise<unknown>; selected: boolean; disabled: boolean; internals: ElementInternals };

/** Defines the tags, sets the page markup and waits until every element has rendered and the bar has found its items. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTabs.defineAll();
    document.body.innerHTML = m;
    await settle();
    // Records `input` and `change` of every bar, in order, with the flags that matter.
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const bar of document.querySelectorAll('glass-tab-bar')) {
      for (const type of ['input', 'change']) {
        bar.addEventListener(type, (event) => events.push(`${type}${event.bubbles ? ':bubbles' : ''}${event.composed ? ':composed' : ''}`));
      }
    }
    async function settle() {
      const all = [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-tab-accessory, glass-surface')] as ItemEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  }, markup);
}

/** Waits one tick for the elements to render after a change. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-tab-accessory')] as ItemEl[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
const clearEvents = () => page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));
const item = (index: number) => page.locator('glass-tab-bar-item').nth(index);
const value = () => page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).value);
/** Per item: whether it is selected (the property). */
const selection = () => page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => (el as ItemEl).selected));
/** The value attribute of the item that has DOM focus, or `null`. */
const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute('value') ?? null);
const tabindexes = () => page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => el.getAttribute('tabindex')));

const ITEM = (v: string, extra = '') => `<glass-tab-bar-item value="${v}" ${extra}>${v.toUpperCase()}</glass-tab-bar-item>`;
const ITEMS = (extra: string[] = ['', '', '']) => ['a', 'b', 'c'].map((v, i) => ITEM(v, extra[i])).join('');
const BAR = (attributes = '', items = ITEMS()) =>
  `<glass-tab-bar platform="ios" aria-label="Sections" style="inline-size: 360px" ${attributes}>${items}</glass-tab-bar>`;

// ---------------------------------------------------------------------------------------------------------------------
// Roles and the selection model

/** The role, orientation and name of the box of the items in the shadow root of the bar (it holds the role, not the host). */
const itemsBox = () =>
  page.evaluate(() => {
    const box = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.items')!;
    return { role: box.getAttribute('role'), orientation: box.getAttribute('aria-orientation'), label: box.getAttribute('aria-label') };
  });

test('T-1 a bar of tabs: the box of the items is a tablist, the items are tabs with aria-selected, the first enabled one is selected', async () => {
  await mount(BAR('', ITEMS(['disabled', '', 'disabled'])));
  expect(
    await page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      const items = [...document.querySelectorAll('glass-tab-bar-item')] as ItemEl[];
      return {
        hostRole: bar.internals.role,
        roles: items.map((el) => el.internals.role),
        selected: items.map((el) => el.internals.ariaSelected),
        disabled: items.map((el) => el.internals.ariaDisabled),
        value: bar.value,
        attribute: items.map((el) => el.hasAttribute('selected')),
        roleAttribute: bar.getAttribute('role'),
      };
    }),
  ).toEqual({
    hostRole: null,
    roles: ['tab', 'tab', 'tab'],
    selected: ['false', 'true', 'false'],
    disabled: ['true', null, 'true'],
    value: 'b',
    attribute: [false, true, false],
    roleAttribute: null,
  });
  // The tablist is the box of the items in the shadow root, named from the host's aria-label.
  expect(await itemsBox()).toEqual({ role: 'tablist', orientation: 'horizontal', label: 'Sections' });
});

test('T-2 value and selected: set from code they select without an event; an item without a value is known by its index', async () => {
  await mount(BAR('', '<glass-tab-bar-item>A</glass-tab-bar-item><glass-tab-bar-item>B</glass-tab-bar-item><glass-tab-bar-item>C</glass-tab-bar-item>'));
  expect(await value()).toBe('0');
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).value = '2'));
  await settled();
  expect(await selection()).toEqual([false, false, true]);
  expect(await value()).toBe('2');
  await page.evaluate(() => ((document.querySelectorAll('glass-tab-bar-item')[1] as ItemEl).selected = true));
  await settled();
  expect(await selection()).toEqual([false, true, false]);
  expect(await value()).toBe('1');
  expect(await events()).toEqual([]);
  // The `value` attribute works too.
  await mount(BAR('value="c"'));
  expect(await selection()).toEqual([false, false, true]);
  expect(await value()).toBe('c');
  expect(await events()).toEqual([]);
});

test('T-3 exactly one item is selected: two `selected` in the markup leave the first; unselecting the only one picks one again; a missing value waits for its item', async () => {
  await mount(BAR('', ITEMS(['selected', 'selected', ''])));
  expect(await selection()).toEqual([true, false, false]);
  await page.evaluate(() => ((document.querySelectorAll('glass-tab-bar-item')[0] as ItemEl).selected = false));
  await settled();
  expect((await selection()).filter(Boolean).length).toBe(1);
  // A value that matches no item changes nothing, and is applied when the item arrives.
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).value = 'z'));
  await settled();
  expect((await selection()).filter(Boolean).length).toBe(1);
  await page.evaluate(() => document.querySelector('glass-tab-bar')!.insertAdjacentHTML('beforeend', '<glass-tab-bar-item value="z">Z</glass-tab-bar-item>'));
  await settled();
  expect(await selection()).toEqual([false, false, false, true]);
  expect(await value()).toBe('z');
  // The selected item leaves: the first enabled one takes over, without an event.
  await page.evaluate(() => document.querySelector('glass-tab-bar-item[value="z"]')!.remove());
  await settled();
  expect((await selection()).filter(Boolean).length).toBe(1);
  expect(await events()).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Keyboard and events

test('T-4 automatic activation: Arrow keys, Home and End move focus and select; input then change fire once per change', async () => {
  await mount(BAR());
  expect(await tabindexes()).toEqual(['0', '-1', '-1']);
  await item(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('b');
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  expect(await tabindexes()).toEqual(['-1', '0', '-1']);
  await clearEvents();
  await page.keyboard.press('End');
  expect(await focused()).toBe('c');
  await page.keyboard.press('ArrowRight'); // wraps
  expect(await focused()).toBe('a');
  await page.keyboard.press('ArrowLeft'); // wraps back
  expect(await focused()).toBe('c');
  await page.keyboard.press('Home');
  expect(await focused()).toBe('a');
  expect(await selection()).toEqual([true, false, false]);
  expect((await events()).length).toBe(8); // four changes, input and change each
  // Space and Enter on the selected tab change nothing.
  await clearEvents();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  expect(await events()).toEqual([]);
});

test('T-5 disabled items are skipped by the keys and cannot be selected by a click', async () => {
  await mount(BAR('', ITEMS(['', 'disabled', ''])));
  await item(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('c');
  expect(await selection()).toEqual([false, false, true]);
  await clearEvents();
  await item(1).click({ force: true });
  expect(await selection()).toEqual([false, false, true]);
  expect(await events()).toEqual([]);
});

test('T-6 manual activation: the arrow keys only move focus; Space and Enter select', async () => {
  await mount(BAR('activation="manual"'));
  await item(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('b');
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  await page.keyboard.press('Space');
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await page.keyboard.press('ArrowRight');
  await clearEvents();
  await page.keyboard.press('Enter');
  expect(await selection()).toEqual([false, false, true]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
});

test('T-7 right-to-left: ArrowLeft is next and ArrowRight is previous, and the items run from the right', async () => {
  await mount('<div dir="rtl">' + BAR() + '</div>');
  const lefts = await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => el.getBoundingClientRect().left));
  expect(lefts[0]! > lefts[1]! && lefts[1]! > lefts[2]!).toBe(true);
  await item(0).focus();
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('b');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('a');
});

test('T-8 a click or tap selects and fires input then change once; a click on the selected item fires nothing', async () => {
  await mount(BAR());
  await item(2).click();
  expect(await selection()).toEqual([false, false, true]);
  expect(await value()).toBe('c');
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await clearEvents();
  await item(2).click();
  expect(await events()).toEqual([]);
});

test('T-9 the bar has no event of its own and is not form-associated', async () => {
  await mount('<form>' + BAR('name="nav"') + '</form>');
  await item(1).click();
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).has('nav'))).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as unknown as { form?: unknown }).form ?? null)).toBeNull();
  const types = await page.evaluate(async () => {
    const seen: string[] = [];
    const bar = document.querySelector('glass-tab-bar')!;
    for (const type of ['glass-change', 'glass-select', 'glass-tab-change']) bar.addEventListener(type, () => seen.push(type));
    (document.querySelectorAll('glass-tab-bar-item')[2] as HTMLElement).click();
    return seen;
  });
  expect(types).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// A bar of links

test('T-10 links mode: an item with href makes the bar a nav of native links; the selected one has aria-current; no roving focus', async () => {
  await mount(
    BAR(
      '',
      '<glass-tab-bar-item value="a" href="#a">A</glass-tab-bar-item><glass-tab-bar-item value="b" href="#b">B</glass-tab-bar-item><glass-tab-bar-item value="c" href="#c" disabled>C</glass-tab-bar-item>',
    ),
  );
  expect(
    await page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      const items = [...document.querySelectorAll('glass-tab-bar-item')] as ItemEl[];
      return {
        hostRole: bar.internals.role,
        roles: items.map((el) => el.internals.role),
        anchors: items.map((el) => el.shadowRoot!.querySelector('a')?.getAttribute('href') ?? null),
        current: items.map((el) => el.shadowRoot!.querySelector('a')?.getAttribute('aria-current') ?? null),
        disabled: items.map((el) => el.shadowRoot!.querySelector('a')?.getAttribute('aria-disabled') ?? null),
        tabindex: items.map((el) => el.getAttribute('tabindex')),
      };
    }),
  ).toEqual({
    hostRole: null,
    roles: ['none', 'none', 'none'],
    anchors: ['#a', '#b', null],
    current: ['page', null, null],
    disabled: [null, null, 'true'],
    tabindex: [null, null, null],
  });
  expect(await itemsBox()).toEqual({ role: 'navigation', orientation: null, label: 'Sections' });
  // Tab visits each link (no roving focus), and the arrow keys do not select.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('b');
  await page.keyboard.press('ArrowLeft');
  expect(await events()).toEqual([]);
  // A click selects (and the link is followed by the browser, here only the hash).
  await item(1).click();
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  expect(await page.evaluate(() => (document.querySelectorAll('glass-tab-bar-item')[1] as ItemEl).shadowRoot!.querySelector('a')!.getAttribute('aria-current'))).toBe('page');
  // Without any href the bar is a tablist again.
  await page.evaluate(() => document.querySelectorAll('glass-tab-bar-item').forEach((el) => el.removeAttribute('href')));
  await settled();
  expect((await itemsBox()).role).toBe('tablist');
  expect(await tabindexes()).toEqual(['-1', '0', '-1']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Drag between tabs

/** The centre of an item on the page. */
async function centre(index: number) {
  const box = (await item(index).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('T-11 drag across the bar: a lens follows the pointer, release selects the item under it (input then change, once)', async () => {
  await mount(BAR());
  const from = await centre(0);
  const to = await centre(2);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  const during = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    const lens = bar.shadowRoot!.querySelector('.lens') as HTMLElement;
    const items = [...document.querySelectorAll('glass-tab-bar-item')] as ItemEl[];
    const lensBox = lens.getBoundingClientRect();
    const target = items[2]!.getBoundingClientRect();
    return {
      dragging: bar.matches(':state(dragging)'),
      targeted: items.map((el) => el.matches(':state(targeted)')),
      lensCentre: Math.round(lensBox.left + lensBox.width / 2),
      targetCentre: Math.round(target.left + target.width / 2),
      selected: items.map((el) => el.selected),
    };
  });
  expect(during.dragging).toBe(true);
  expect(during.targeted).toEqual([false, false, true]);
  expect(Math.abs(during.lensCentre - during.targetCentre)).toBeLessThanOrEqual(3);
  // Nothing is selected until the pointer is released.
  expect(during.selected).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  await page.mouse.up();
  expect(await selection()).toEqual([false, false, true]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await page.waitForFunction(() => !document.querySelector('glass-tab-bar')!.matches(':state(dragging)'), undefined, { polling: 'raf' });
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].some((el) => el.matches(':state(targeted)')))).toBe(false);
});

test('T-12 a drag that ends on the selected item changes nothing; Reduce Motion keeps the lens under the finger and still selects', async () => {
  await mount(BAR());
  const from = await centre(0);
  const mid = await centre(1);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(mid.x, mid.y, { steps: 5 });
  await page.mouse.move(from.x, from.y, { steps: 5 });
  await page.mouse.up();
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  await page.evaluate(() => window.glassTabs.configure({ motion: 'reduced' }));
  const to = await centre(1);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  const lens = await page.evaluate(() => {
    const el = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.lens') as HTMLElement;
    const box = el.getBoundingClientRect();
    return Math.round(box.left + box.width / 2);
  });
  expect(Math.abs(lens - Math.round(to.x))).toBeLessThanOrEqual(3);
  await page.mouse.up();
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
});

test('T-13 gestures off: a drag does nothing (a click still selects); a bar of links has no drag', async () => {
  await page.evaluate(() => window.glassTabs.configure({ gestures: false }));
  await mount(BAR());
  const from = await centre(0);
  const to = await centre(2);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.matches(':state(dragging)'))).toBe(false);
  await page.mouse.up();
  expect(await selection()).not.toEqual([false, false, true]);
  await item(1).click();
  expect(await selection()).toEqual([false, true, false]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Minimise on scroll

const SCROLLER = '<div id="scroller" style="block-size: 200px; overflow: auto"><div style="block-size: 2000px"></div></div>';
/** Scrolls the scroller (or the page with `window`) and waits two frames, so the browser has sent the scroll event before the next step. */
const scrollTo = (top: number, id = 'scroller') =>
  page.evaluate(
    async ([t, target]) => {
      if (target === 'window') window.scrollTo(0, t as number);
      else (document.getElementById(target as string) as HTMLElement).scrollTop = t as number;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    },
    [top, id] as const,
  );
const minimised = () => page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised);
const untilMinimised = (expected: boolean) =>
  page.waitForFunction((e) => (document.querySelector('glass-tab-bar') as BarEl).minimised === e, expected, { polling: 'raf' });

test('T-14 minimise="scroll-down": scrolling down minimises, scrolling back up or to the top restores', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="scroller"'));
  expect(await minimised()).toBe(false);
  await scrollTo(120);
  await untilMinimised(true);
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.matches(':state(minimised)'))).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.hasAttribute('minimised'))).toBe(true);
  await scrollTo(60);
  await untilMinimised(false);
  await scrollTo(200);
  await untilMinimised(true);
  await scrollTo(0);
  await untilMinimised(false);
  expect(await events()).toEqual([]);
});

test('T-15 minimise="scroll-up": scrolling up minimises (not at the top); scrolling down and the top restore', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-up" scroll-target="scroller"'));
  await scrollTo(300);
  await page.waitForTimeout(100);
  expect(await minimised()).toBe(false);
  await scrollTo(200);
  await untilMinimised(true);
  await scrollTo(400);
  await untilMinimised(false);
  await scrollTo(300);
  await untilMinimised(true);
  await scrollTo(0);
  await untilMinimised(false);
});

test('T-16 the default is never; the scroller can be the scrollTarget property; the mode and the source can change; the page scrolls without a target', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('scroll-target="scroller"'));
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimise)).toBe('never');
  await scrollTo(150);
  await page.waitForTimeout(100);
  expect(await minimised()).toBe(false);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimise = 'scroll-down'));
  await settled();
  await scrollTo(0);
  await scrollTo(150);
  await untilMinimised(true);
  // Mode off again: the scroller no longer matters.
  await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    bar.minimised = false;
    bar.minimise = 'never';
  });
  await settled();
  await scrollTo(0);
  await scrollTo(150);
  expect(await minimised()).toBe(false);
  // The property wins over the attribute.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<div id="other" style="block-size: 100px; overflow: auto"><div style="block-size: 1000px"></div></div>');
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    bar.scrollTarget = document.getElementById('other');
    bar.minimise = 'scroll-down';
  });
  await settled();
  await scrollTo(0);
  await scrollTo(100);
  expect(await minimised()).toBe(false);
  await scrollTo(100, 'other');
  await untilMinimised(true);
  // Without a target the page scrolls the bar.
  await mount('<div style="block-size: 3000px"></div>' + BAR('minimise="scroll-down"'));
  await scrollTo(400, 'window');
  await untilMinimised(true);
  await scrollTo(100, 'window');
  await untilMinimised(false);
});

test('T-17 a minimised bar is a compact capsule with the selected icon only; a tap on it restores it and selects nothing', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(BAR('minimised', ITEMS(['', 'selected', ''])));
  const shape = () =>
    page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      const base = bar.shadowRoot!.querySelector('.bar') as HTMLElement;
      const box = base.getBoundingClientRect();
      const items = [...document.querySelectorAll('glass-tab-bar-item')] as HTMLElement[];
      return {
        width: Math.round(box.width),
        height: Math.round(box.height),
        shown: items.map((el) => el.checkVisibility()),
        compact: items.map((el) => el.matches(':state(compact)')),
        labelOpacity: getComputedStyle(items[1]!.shadowRoot!.querySelector('.label')!).opacity,
      };
    });
  expect(await shape()).toEqual({ width: 62, height: 62, shown: [false, true, false], compact: [true, true, true], labelOpacity: '0' });
  await item(1).click();
  await untilMinimised(false);
  expect(await events()).toEqual([]);
  expect((await shape()).width).toBe(360);
  expect((await shape()).shown).toEqual([true, true, true]);
  await item(2).click();
  expect(await selection()).toEqual([false, false, true]);
});

test('T-17b a minimised bar: Enter and Space on the compact tab restore it and select nothing; the arrow keys do nothing until then and move normally after (S34-o)', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(BAR('minimised', ITEMS(['', 'selected', ''])));
  for (const key of ['Enter', 'Space']) {
    await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
    await settled();
    await item(1).focus();
    expect(await focused()).toBe('b');
    // Arrows (and Home and End) do not wrap onto the same tab or select anything while compact.
    for (const arrow of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) await page.keyboard.press(arrow);
    expect(await minimised()).toBe(true);
    expect(await selection()).toEqual([false, true, false]);
    expect(await focused()).toBe('b');
    // The compact guard leaves the navigation keys alone: the bar does not take them (no preventDefault), from the compact
    // tab or from a hidden one. Roving already skips hidden tabs, so a move would land on the same tab: the guard shows
    // only in whether the key counts as handled.
    const notTaken = await page.evaluate(() => {
      const items = document.querySelectorAll('glass-tab-bar-item');
      return ([[1, 'ArrowRight'], [1, 'ArrowLeft'], [1, 'Home'], [1, 'End'], [0, 'ArrowRight'], [2, 'ArrowLeft']] as const).map(([index, key]) =>
        items[index]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true })),
      );
    });
    expect(notTaken).toEqual([true, true, true, true, true, true]);
    await settled();
    expect(await minimised()).toBe(true);
    expect(await selection()).toEqual([false, true, false]);
    expect(await events()).toEqual([]);
    await page.keyboard.press(key);
    await untilMinimised(false);
    expect(await events()).toEqual([]);
    expect(await selection()).toEqual([false, true, false]);
    expect(await focused()).toBe('b');
    // Restored: the arrows move and select as usual.
    await page.keyboard.press('ArrowRight');
    expect(await selection()).toEqual([false, false, true]);
    expect(await focused()).toBe('c');
    await clearEvents();
    await page.evaluate(() => {
      const [, b] = document.querySelectorAll('glass-tab-bar-item') as NodeListOf<ItemEl>;
      b!.selected = true;
    });
    await settled();
  }
});

test('T-17c scroll-down: after a tap restored the bar, scrolling further down minimises it again; scroll-up too (the hook starts again from the new state)', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="scroller"'));
  await scrollTo(120);
  await untilMinimised(true);
  await item(0).click();
  await untilMinimised(false);
  await scrollTo(260);
  await untilMinimised(true);
  await scrollTo(120);
  await untilMinimised(false);
  // The app sets minimised itself: scrolling back up restores it, scrolling down minimises it again after that.
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await settled();
  await scrollTo(60);
  await untilMinimised(false);

  await mount(SCROLLER + BAR('minimise="scroll-up" scroll-target="scroller"'));
  await scrollTo(300);
  await scrollTo(200);
  await untilMinimised(true);
  await item(0).click();
  await untilMinimised(false);
  await scrollTo(100);
  await untilMinimised(true);
});

test('T-17d setting minimise back to never restores a bar that the scroll made compact; an app-set minimised stays with never', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="scroller"'));
  await scrollTo(120);
  await untilMinimised(true);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimise = 'never'));
  await settled();
  expect(await minimised()).toBe(false);
  // The scroll mode is on, the app sets `minimised` from code (no scroll): setting the mode off restores it too.
  await mount(BAR('minimise="scroll-down"'));
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await settled();
  expect(await minimised()).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimise = 'never'));
  await settled();
  expect(await minimised()).toBe(false);
  // Mode was never off: an app-set minimised stays when it sets `never` again.
  await mount(BAR('minimised'));
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimise = 'never'));
  await settled();
  expect(await minimised()).toBe(true);
});

test('T-17e the listeners on the scroller and on the page are released on disconnect and added again on connect', async () => {
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="scroller"'));
  const count = (target: 'element' | 'page') =>
    page.evaluate(
      async (which) => {
        const bar = document.querySelector('glass-tab-bar') as BarEl;
        const holder: EventTarget = which === 'element' ? document.getElementById('scroller')! : document;
        if (which === 'page') bar.removeAttribute('scroll-target');
        await bar.updateComplete;
        const live = new Map<EventListenerOrEventListenerObject, string>();
        const add = holder.addEventListener.bind(holder);
        const remove = holder.removeEventListener.bind(holder);
        holder.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
          if (type === 'scroll' || type === 'scrollend') live.set(listener, type);
          add(type, listener, options as AddEventListenerOptions);
        }) as typeof holder.addEventListener;
        holder.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
          live.delete(listener);
          remove(type, listener, options as EventListenerOptions);
        }) as typeof holder.removeEventListener;
        // Start from a known state: off, then on again with the spies in place.
        const parent = bar.parentElement!;
        bar.remove();
        const afterRemove = live.size;
        parent.append(bar);
        await bar.updateComplete;
        const afterConnect = live.size;
        bar.remove();
        return { afterRemove, afterConnect, afterSecondRemove: live.size };
      },
      target,
    );
  // The spies see only what is added after they are installed: connect adds scroll and scrollend (the hook) and scroll (the top check).
  const element = await count('element');
  expect(element.afterConnect).toBeGreaterThan(0);
  expect(element.afterSecondRemove).toBe(0);
  await mount(SCROLLER + BAR('minimise="scroll-up"'));
  const viewport = await count('page');
  expect(viewport.afterConnect).toBeGreaterThan(0);
  expect(viewport.afterSecondRemove).toBe(0);
});

test('T-17f scroll-target: changing the attribute looks the element up again; an id that matches nothing yet uses the page and warns once the document is loaded', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="missing"'));
  expect(warnings.some((text) => text.includes('missing'))).toBe(true);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<div id="late" style="block-size: 100px; overflow: auto"><div style="block-size: 1000px"></div></div>');
    (document.querySelector('glass-tab-bar') as BarEl).setAttribute('scroll-target', 'late');
  });
  await settled();
  await scrollTo(120, 'scroller');
  await page.waitForTimeout(100);
  expect(await minimised()).toBe(false);
  await scrollTo(100, 'late');
  await untilMinimised(true);
});

test('T-17j manual activation: a bar that minimises while the focus is on an unselected tab stays reachable by keyboard (the visible tab takes the tabindex and the focus)', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(BAR('activation="manual"', ITEMS(['', 'selected', ''])));
  await item(1).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('c');
  expect(await selection()).toEqual([false, true, false]);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await settled();
  expect(await tabindexes()).toEqual(['-1', '0', '-1']);
  expect(await focused()).toBe('b');
  // Enter on the compact tab restores the bar.
  await page.keyboard.press('Enter');
  await untilMinimised(false);
});

test('T-17k scroll-target: a scroller replaced under the same id (a framework re-render) is looked up again and keeps minimising the bar', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(SCROLLER + BAR('minimise="scroll-down" scroll-target="scroller"'));
  // The same id, a new element: what a framework does when it renders the scroller again. Nothing else touches the bar.
  await page.evaluate(() => {
    document.getElementById('scroller')!.outerHTML = '<div id="scroller" style="block-size: 200px; overflow: auto"><div style="block-size: 2000px"></div></div>';
  });
  await settled();
  await scrollTo(120);
  await untilMinimised(true);
});

test('T-17g macOS compact bar: the 44 hit area of the compact tab fits the capsule and is centred in it', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  // A touch screen on a Mac: the coarse hit target (44) is wider than the 48 bar minus its two paddings.
  await mount(BAR('minimised', ITEMS(['', 'selected', ''])).replace('platform="ios"', 'platform="macos"').replace('style="', 'style="--glass-size-hit-target: 44px; '));
  const fit = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar')!;
    const box = bar.shadowRoot!.querySelector('.bar')!.getBoundingClientRect();
    const tab = document.querySelectorAll('glass-tab-bar-item')[1]!.getBoundingClientRect();
    const hit = parseFloat(getComputedStyle(bar).getPropertyValue('--glass-size-hit-target'));
    return { hit, tabWidth: tab.width, left: tab.left - box.left, right: box.right - tab.right, width: box.width, height: box.height };
  });
  expect(fit.tabWidth).toBeGreaterThanOrEqual(fit.hit);
  expect(fit.left).toBeGreaterThanOrEqual(0);
  expect(fit.right).toBeGreaterThanOrEqual(0);
  expect(Math.abs(fit.left - fit.right)).toBeLessThan(1);
  expect(fit.width).toBeGreaterThanOrEqual(fit.height);
});

test('T-17i href and selected set on one item in the same update: the bar switches to links', async () => {
  await mount(BAR());
  await page.evaluate(() => {
    const second = document.querySelectorAll('glass-tab-bar-item')[1] as HTMLElement & { href: string; selected: boolean };
    second.href = '#second';
    second.selected = true;
  });
  await settled();
  expect(
    await page.evaluate(() => ({
      links: document.querySelector('glass-tab-bar')!.matches(':state(links)'),
      role: document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.items')!.getAttribute('role'),
      current: [...document.querySelectorAll('glass-tab-bar-item')].map((el) => el.shadowRoot!.querySelector('a')?.getAttribute('aria-current') ?? null),
      // The other items are re-rendered as the actions of a bar of links (a native button), and have left the tab role.
      buttons: [...document.querySelectorAll('glass-tab-bar-item')].map((el) => el.shadowRoot!.querySelector('button') !== null),
      roles: [...document.querySelectorAll('glass-tab-bar-item')].map((el) => (el as ItemEl).internals.role),
    })),
  ).toEqual({ links: true, role: 'navigation', current: [null, 'page', null], buttons: [true, false, true], roles: ['none', 'none', 'none'] });
});

test('T-17h an accessory taken out of the bar (removed, or its slot removed) is no longer inline', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(BAR('minimised', ITEMS() + '<glass-tab-accessory slot="accessory" label="One">One</glass-tab-accessory><glass-tab-accessory slot="accessory" label="Two">Two</glass-tab-accessory>'));
  const inline = () => page.evaluate(() => [...document.querySelectorAll('glass-tab-accessory')].map((el) => el.matches(':state(inline)')));
  expect(await inline()).toEqual([true, true]);
  await page.evaluate(() => document.querySelectorAll('glass-tab-accessory')[0]!.remove());
  await page.evaluate(() => document.querySelectorAll('glass-tab-accessory')[0]!.removeAttribute('slot'));
  await settled();
  expect(await inline()).toEqual([false]);
  await page.evaluate(() => {
    const kept = document.querySelector('glass-tab-accessory')!;
    kept.setAttribute('slot', 'accessory');
  });
  await settled();
  expect(await inline()).toEqual([true]);
});

test('T-18 an app can set minimised; the animation moves the progress with the scroll motion key and ends in the new shape', async () => {
  await mount(BAR());
  const width = () => page.evaluate(() => Math.round((document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar') as HTMLElement).getBoundingClientRect().width));
  expect(await width()).toBe(360);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await page.waitForFunction(() => !document.querySelector('glass-tab-bar')!.matches(':state(animating)') && document.querySelector('glass-tab-bar')!.matches(':state(minimised)'), undefined, { polling: 'raf' });
  expect(await width()).toBe(62);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = false));
  await page.waitForFunction(() => !document.querySelector('glass-tab-bar')!.matches(':state(animating)') && !document.querySelector('glass-tab-bar')!.matches(':state(minimised)'), undefined, { polling: 'raf' });
  expect(await width()).toBe(360);
});

test('T-19 Reduce Motion: the width jumps and the bar fades instead', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'reduced' }));
  await mount(BAR());
  await page.evaluate(() => {
    (document.querySelector('glass-tab-bar') as BarEl).minimised = true;
    (window as unknown as { samples: number[] }).samples = [];
    const base = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar') as HTMLElement;
    const sample = () => {
      (window as unknown as { samples: number[] }).samples.push(Math.round(base.getBoundingClientRect().width));
      if ((window as unknown as { samples: number[] }).samples.length < 30) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.waitForFunction(() => (window as unknown as { samples: number[] }).samples.length >= 30, undefined, { polling: 'raf' });
  const samples = await page.evaluate(() => (window as unknown as { samples: number[] }).samples);
  // Only the two end widths are ever seen.
  expect([...new Set(samples)].every((w) => w === 360 || w === 62)).toBe(true);
  expect(samples.at(-1)).toBe(62);
});

// ---------------------------------------------------------------------------------------------------------------------
// Platform, glass, renderers

test('T-20 platform sizes: iOS 62 high, macOS 48 high; the items reach the hit target; the surface is glass', async () => {
  await mount(BAR() + BAR().replace('platform="ios"', 'platform="macos"'));
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('glass-tab-bar')].map((bar) => {
      const base = bar.shadowRoot!.querySelector('.bar') as HTMLElement;
      const items = [...bar.querySelectorAll('glass-tab-bar-item')] as HTMLElement[];
      const hit = parseFloat(getComputedStyle(bar).getPropertyValue('--glass-size-hit-target'));
      return {
        height: Math.round(base.getBoundingClientRect().height),
        itemHeight: Math.round(items[0]!.getBoundingClientRect().height),
        itemWidth: Math.round(items[0]!.getBoundingClientRect().width),
        hit,
        surface: bar.shadowRoot!.querySelector('glass-surface') !== null,
      };
    }),
  );
  expect(sizes[0]!.height).toBe(62);
  expect(sizes[1]!.height).toBe(48);
  for (const size of sizes) {
    expect(size.itemHeight).toBeGreaterThanOrEqual(size.hit);
    expect(size.itemWidth).toBeGreaterThanOrEqual(size.hit);
    expect(size.surface).toBe(true);
  }
});

test('T-21 live renderer switching keeps the selection and the focus', async () => {
  await mount(BAR());
  await item(1).click();
  for (const renderer of ['svg', 'css']) {
    await page.evaluate((r) => window.glassTabs.configure({ renderer: r as 'svg' | 'css' }), renderer);
    await settled();
    expect(await selection()).toEqual([false, true, false]);
    expect(await value()).toBe('b');
  }
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
});

test('T-22 hidden hides the bar; the bar does not set a position of its own', async () => {
  await mount(BAR().replace('style="inline-size: 360px"', ''));
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-tab-bar')!).position)).toBe('static');
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as HTMLElement).hidden = true));
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.checkVisibility())).toBe(false);
});

// ---------------------------------------------------------------------------------------------------------------------
// Accessibility

test('T-23 axe: a bar of tabs, a bar of links and a minimised bar are clean', async () => {
  await mount(
    '<main><h1>Tabs</h1>' +
      BAR('aria-label="Tabs"') +
      BAR('aria-label="Links"', '<glass-tab-bar-item value="a" href="#a">A</glass-tab-bar-item><glass-tab-bar-item value="b" href="#b">B</glass-tab-bar-item>') +
      BAR('aria-label="Compact" minimised') +
      '</main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'tab bar test';
  });
  // Colour contrast is checked in its own test below.
  const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('T-24 axe contrast of the labels in light and dark', async () => {
  const markup = '<div id="storybook-root"><main><h1>Tabs</h1>' + BAR('aria-label="Tabs"') + '</main></div>';
  await mount(markup);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'tab bar test';
  });
  const found = (await axeViolations(page)).filter((entry) => entry.startsWith('color-contrast') && !entry.endsWith(': h1'));
  expect(found).toEqual([]);
});

// T-24b..d: the contrast exceptions are narrow. S34-m (plain label and icon of an unselected item): light mode only.
// S34-n (red badge inside an item): both modes. Nothing else in the bar. Item a is the selected one.
const TAB_CONTRAST_PAGE = (labelA = 'A', labelB = 'B', accessory = '') =>
  '<div id="storybook-root"><main><h1>Tabs</h1>' +
  '<glass-tab-bar platform="ios" aria-label="Contrast" value="a" style="inline-size: 360px">' +
  `<glass-tab-bar-item value="a" badge="3">${labelA}</glass-tab-bar-item><glass-tab-bar-item value="b" badge="New">${labelB}</glass-tab-bar-item><glass-tab-bar-item value="c">C</glass-tab-bar-item>` +
  accessory +
  '</glass-tab-bar></main></div>';
const contrast = async (exceptions?: Parameters<typeof axeViolations>[1]) =>
  (await axeViolations(page, exceptions)).filter((entry) => entry.startsWith('color-contrast') && !entry.endsWith(': h1'));

async function contrastPage(markup: string, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await mount(markup);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'tab bar contrast';
    document.documentElement.style.colorScheme = 'light dark';
  });
  await settled();
}

test('T-24b light: the unselected label and the badge are excepted, and are found without the exceptions', async () => {
  await contrastPage(TAB_CONTRAST_PAGE(), 'light');
  expect(await contrast()).toEqual([]);
  const found = await contrast([]);
  expect(found.length).toBeGreaterThan(0);
  expect(found.some((entry) => entry.includes('glass-tab-bar-item'))).toBe(true);
}, 60_000);

test('T-24c light: a selected item, the accessory and a coloured slotted label are still reported', async () => {
  // The selected item (a) holds pale text: the unselected-only exception does not cover it.
  await contrastPage(TAB_CONTRAST_PAGE('<span style="color: #ccc">Pale</span>'), 'light');
  expect(await contrast()).toEqual(['color-contrast: span']);
  // Other bar content: pale text in the accessory.
  await contrastPage(TAB_CONTRAST_PAGE('A', 'B', '<glass-tab-accessory slot="accessory" label="Now"><span style="color: #ccc">Pale</span></glass-tab-accessory>'), 'light');
  expect(await contrast()).toEqual(['color-contrast: span']);
}, 120_000);

test('T-24d dark: the label exception is off, so pale unselected text is reported; the red badge passes in both modes', async () => {
  await contrastPage(TAB_CONTRAST_PAGE(), 'dark');
  expect(await contrast()).toEqual([]);
  await contrastPage(TAB_CONTRAST_PAGE('A', '<span style="color: #333">Dark</span>'), 'dark');
  expect(await contrast()).toEqual(['color-contrast: span']);
}, 60_000);

test('T-24e light: the label exception is for plain label text only: a pale coloured span or a pale link in an unselected label is reported', async () => {
  await contrastPage(TAB_CONTRAST_PAGE('A', '<span style="color: #ccc">Pale</span>'), 'light');
  expect(await contrast()).toEqual(['color-contrast: span']);
  await contrastPage(TAB_CONTRAST_PAGE('A', '<a href="#x" style="color: #ccc">Pale</a>'), 'light');
  expect(await contrast()).toEqual(['color-contrast: a']);
  // Plain text (even in a plain span without a colour of its own) is still excepted.
  await contrastPage(TAB_CONTRAST_PAGE('A', '<span>Plain</span>'), 'light');
  expect(await contrast()).toEqual([]);
}, 90_000);

// ---------------------------------------------------------------------------------------------------------------------
// Forced colours, text size, nulls, early values, nested controls, removal

test('T-25 forced colours: the selected item looks different from the others (the highlight pair)', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(BAR());
  const looks = await page.evaluate(() =>
    [...document.querySelectorAll('glass-tab-bar-item')].map((el) => {
      const style = getComputedStyle(el.shadowRoot!.querySelector('.base')!);
      return `${style.backgroundColor}|${style.color}`;
    }),
  );
  expect(looks[0]).not.toBe(looks[1]);
  expect(looks[1]).toBe(looks[2]);
});

test('T-25b forced colours: the focus ring of the selected tab is not the colour of its Highlight fill; an unselected tab keeps the Highlight ring', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.evaluate(() => window.glassTabs.configure({ focusRing: 'apple' }));
  await mount(BAR());
  await item(0).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = () =>
    page.evaluate(() => {
      const base = (document.activeElement as HTMLElement).shadowRoot!.querySelector('.base')!;
      const style = getComputedStyle(base);
      return { outline: style.outlineColor, style: style.outlineStyle, fill: style.backgroundColor };
    });
  const selected = await ring();
  expect(selected.style).toBe('solid');
  expect(selected.outline).not.toBe(selected.fill);
  // Manual activation: an unselected tab can have focus; its ring is the Highlight one.
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).activation = 'manual'));
  await page.keyboard.press('ArrowRight');
  const other = await ring();
  expect(other.style).toBe('solid');
  expect(other.outline).toBe(selected.fill);
});

test('T-26 the bar grows with its content (a minimum height, not a fixed one) and keeps 62 high by default', async () => {
  await mount(BAR());
  const height = () => page.evaluate(() => Math.round(document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar')!.getBoundingClientRect().height));
  expect(await height()).toBe(62);
  await page.evaluate(() => {
    const tall = document.createElement('div');
    tall.style.blockSize = '120px';
    document.querySelector('glass-tab-bar-item')!.append(tall);
  });
  await settled();
  expect(await height()).toBeGreaterThan(100);
});

test('T-27 removing attributes or setting properties to null or undefined does not throw or warn', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount(
    BAR('activation="manual" minimise="scroll-down" minimised', ITEMS(['href="#a" badge="3" label="A" disabled', 'selected', ''])) +
      '<glass-tab-bar id="t2">' + ITEMS() + '<glass-tab-accessory slot="accessory" label="x">x</glass-tab-accessory></glass-tab-bar>',
  );
  await page.evaluate(async () => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    for (const name of ['activation', 'minimise', 'scroll-target', 'minimised', 'aria-label', 'value']) bar.removeAttribute(name);
    for (const el of document.querySelectorAll('glass-tab-bar-item')) {
      for (const name of ['value', 'href', 'badge', 'label', 'selected', 'disabled']) el.removeAttribute(name);
    }
    for (const el of [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-tab-accessory')] as unknown as Record<string, unknown>[]) {
      for (const name of ['value', 'href', 'badge', 'label', 'icon', 'activation', 'minimise', 'scrollTarget', 'scrollTargetId']) {
        if (name in el) el[name] = null;
      }
      for (const name of ['value', 'href', 'badge', 'label', 'icon', 'scrollTarget']) {
        if (name in el) el[name] = undefined;
      }
    }
    document.querySelector('glass-tab-accessory')!.removeAttribute('label');
  });
  await settled();
  expect(errors).toEqual([]);
  expect(warnings.filter((text) => !text.startsWith('Lit is in dev mode'))).toEqual([]);
  // The bar still works.
  await item(2).click();
  expect((await selection()).slice(0, 3)).toEqual([false, false, true]);
});

test('T-27b a plain bar warns nothing while it renders and selects', async () => {
  await mount(BAR());
  await item(1).click();
  await settled();
  expect(warnings.filter((text) => !text.startsWith('Lit is in dev mode'))).toEqual([]);
});

test('T-28 value on the bar and selected on an item, set after connect but before the first render, are kept', async () => {
  await mount('<div id="host"></div>');
  const result = await page.evaluate(async () => {
    const host = document.getElementById('host')!;
    const make = (selectedIndex: number | null, barValue: string | null) => {
      const bar = document.createElement('glass-tab-bar') as BarEl;
      for (const v of ['a', 'b', 'c']) {
        const el = document.createElement('glass-tab-bar-item') as ItemEl;
        el.setAttribute('value', v);
        el.textContent = v;
        bar.append(el);
      }
      host.append(bar);
      // Connected, not rendered yet.
      if (barValue !== null) bar.value = barValue;
      if (selectedIndex !== null) (bar.children[selectedIndex] as ItemEl).selected = true;
      return bar;
    };
    const one = make(null, 'c');
    const two = make(1, null);
    await Promise.all([one, two, ...one.children, ...two.children].map((el) => (el as ItemEl).updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { one: one.value, two: two.value, twoSelected: [...two.children].map((el) => (el as ItemEl).selected) };
  });
  expect(result).toEqual({ one: 'c', two: 'b', twoSelected: [false, true, false] });
});

test('T-29 a click, a key or a drag on a control inside an item does not select the item', async () => {
  await mount(
    BAR(
      '',
      '<glass-tab-bar-item value="a">A</glass-tab-bar-item>' +
        '<glass-tab-bar-item value="b"><button id="inner" type="button">go</button><input id="field" style="inline-size: 8px"></glass-tab-bar-item>' +
        '<glass-tab-bar-item value="c">C</glass-tab-bar-item>',
    ),
  );
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.getElementById('inner')!.addEventListener('click', () => (window as unknown as { clicks: number }).clicks++);
  });
  await page.locator('#inner').click();
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  await page.locator('#inner').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  expect(await events()).toEqual([]);
  await page.locator('#field').focus();
  await page.keyboard.press('ArrowRight');
  expect(await events()).toEqual([]);
  // The arrow key did not move focus to another tab.
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
  expect(await selection()).toEqual([true, false, false]);
  // A drag that starts on the control does not start the lens.
  const box = (await page.locator('#inner').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 8 });
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.matches(':state(dragging)'))).toBe(false);
  await page.mouse.up();
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
});

test('T-30 a control in the accessory does not select an item or restore a minimised bar', async () => {
  await mount(
    '<glass-tab-bar platform="ios" aria-label="S" style="inline-size: 360px" minimised><glass-tab-accessory slot="accessory"><button id="play" type="button">play</button></glass-tab-accessory>' +
      ITEMS() +
      '</glass-tab-bar>',
  );
  await page.locator('#play').click();
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(true);
  expect(await events()).toEqual([]);
});

test('T-31 removing the bar in the middle of a drag leaves no targeted item, no dragging state and no error', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount(BAR());
  const from = await centre(0);
  const to = await centre(2);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  const result = await page.evaluate(async () => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    const items = [...bar.children] as HTMLElement[];
    bar.remove();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { dragging: bar.matches(':state(dragging)'), animating: bar.matches(':state(animating)'), targeted: items.map((el) => el.matches(':state(targeted)')) };
  });
  await page.mouse.up();
  expect(result).toEqual({ dragging: false, animating: false, targeted: [false, false, false] });
  expect(errors).toEqual([]);
});
