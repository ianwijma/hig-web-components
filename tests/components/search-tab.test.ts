// glass-search-tab (S35): roles, the search slot of the tab bar, keys (arrows never expand), expand and collapse with the
// focus moves, Esc on an empty and a filled field, IME, keep-tabs, standalone use, properties before define, Reduce Motion,
// cleanup and axe. The hook in the tab bar is checked on its own: a bar without a search tab keeps its DOM.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let warnings: string[];
let errors: string[];
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./search-tab-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext();
  page = await context.newPage();
  warnings = [];
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type TabEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  expanded: boolean;
  keepTabs: boolean;
  selected: boolean;
  disabled: boolean;
  icon: unknown;
  internals: ElementInternals;
  hasCustomState(name: string): boolean;
};
type BarEl = TabEl & { value: string; minimised: boolean; minimise: string; activation: string };
type FieldEl = TabEl & { value: string };

const SETTLE = `
  async function settle() {
    const all = [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-search-tab, glass-search-field, glass-surface')];
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
  }
`;

/** Defines the tags, sets the page markup and waits until everything has rendered. Records `input` and `change` of every bar. */
async function mount(markup: string) {
  await page.evaluate(
    async ([m, helper]) => {
      window.glassSearchTab.defineAll();
      document.body.innerHTML = m!;
      const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
      await settle();
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const bar of document.querySelectorAll('glass-tab-bar')) {
        // Only the events of the bar itself: the `input` and `change` of a field in the search tab bubble through the bar too.
        for (const type of ['input', 'change']) bar.addEventListener(type, (event) => event.target === bar && events.push(type));
      }
    },
    [markup, SETTLE],
  );
}

/** Waits for the elements to render and for the morph of the bar to end. */
async function settled() {
  await page.evaluate(async (helper) => {
    const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
    await settle();
  }, SETTLE);
  await page.waitForFunction(() => [...document.querySelectorAll('glass-tab-bar')].every((bar) => !(bar as BarEl).hasCustomState('search-morphing')), undefined, {
    polling: 'raf',
  });
  await page.evaluate(async (helper) => {
    const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
    await settle();
  }, SETTLE);
}

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
const clearEvents = () => page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));
const item = (value: string) => page.locator(`glass-tab-bar-item[value="${value}"]`);
const search = () => page.locator('glass-search-tab');
const value = () => page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).value);
const expanded = () => page.evaluate(() => (document.querySelector('glass-search-tab') as TabEl).expanded);
/** What has the focus: the value of a tab, `field`, or the tag name. */
const focused = () =>
  page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return null;
    if (active.localName === 'glass-search-field') return 'field';
    return active.getAttribute('value') ?? active.localName;
  });

const BAR = (barAttributes = '', searchAttributes = '', field = '') =>
  `<glass-tab-bar platform="ios" aria-label="Sections" style="inline-size: 360px" ${barAttributes}>` +
  '<glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-tab-bar-item value="b">B</glass-tab-bar-item>' +
  `<glass-search-tab slot="search" value="s" ${searchAttributes}>Search<glass-search-field slot="field" aria-label="Find" clear-label="Clear" ${field}></glass-search-field></glass-search-tab>` +
  '</glass-tab-bar>';

// ---------------------------------------------------------------------------------------------------------------------
// Roles, the slot and the hidden field

test('ST-1 the search tab is a tab of the tablist, slotted into the search circle; the field is hidden and not in the accessibility tree while collapsed', async () => {
  await mount(BAR());
  const info = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    const tab = document.querySelector('glass-search-tab') as TabEl;
    const tabs = bar.shadowRoot!.querySelector('.tabs')!;
    const slot = bar.shadowRoot!.querySelector('slot[name="search"]') as HTMLSlotElement;
    const field = tab.querySelector('glass-search-field') as HTMLElement;
    const box = tab.shadowRoot!.querySelector('search') as HTMLElement;
    return {
      role: tab.internals.role,
      selected: tab.internals.ariaSelected,
      tablist: tabs.getAttribute('role'),
      orientation: tabs.getAttribute('aria-orientation'),
      label: tabs.getAttribute('aria-label'),
      slotted: slot.assignedElements()[0] === tab,
      inTablist: tabs.contains(slot),
      searchHidden: box.hidden,
      searchElement: box.localName,
      fieldWidth: field.getBoundingClientRect().width,
      itemsRole: bar.shadowRoot!.querySelector('.items')!.getAttribute('role'),
    };
  });
  expect(info.role).toBe('tab');
  expect(info.selected).toBe('false');
  expect(info.tablist).toBe('tablist');
  expect(info.orientation).toBe('horizontal');
  expect(info.label).toBe('Sections');
  expect(info.slotted).toBe(true);
  expect(info.inTablist).toBe(true);
  expect(info.searchElement).toBe('search');
  expect(info.searchHidden).toBe(true);
  expect(info.fieldWidth).toBe(0);
  expect(info.itemsRole).toBeNull();
  expect(await page.getByRole('searchbox').count()).toBe(0);
  // The label names the tab although it is not drawn (clipped, not display none).
  expect(await page.evaluate(() => (document.querySelector('glass-search-tab') as HTMLElement).textContent!.trim().startsWith('Search'))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-search-tab')!.shadowRoot!.querySelector('.label')!).display)).not.toBe('none');
  // Expanded: the field is in the tree.
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await settled();
  expect(await page.getByRole('searchbox').count()).toBe(1);
});

test('ST-2 the default icon is the Tabler search icon; an icon of the app replaces it; no href (ignored, warned)', async () => {
  await mount(BAR('', 'href="#x"'));
  const icons = await page.evaluate(async () => {
    const tab = document.querySelector('glass-search-tab') as TabEl;
    const own = tab.icon;
    tab.icon = window.glassSearchTab.icons.tablerHome;
    await tab.updateComplete;
    const glyph = tab.shadowRoot!.querySelector('.glyph') as HTMLElement & { icon: unknown };
    return { defaulted: own !== undefined && own !== window.glassSearchTab.icons.tablerHome, replaced: glyph.icon === window.glassSearchTab.icons.tablerHome, href: (tab as unknown as { href: string }).href };
  });
  expect(icons.defaulted).toBe(true);
  expect(icons.replaced).toBe(true);
  expect(icons.href).toBe('');
  expect(warnings.some((text) => text.includes('glass-search-tab') && text.includes('href'))).toBe(true);
});

test('ST-3 a bar without a search tab keeps its DOM: no tabs box, no search circle, the role is on the items box', async () => {
  await mount('<glass-tab-bar platform="ios" aria-label="Plain"><glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-tab-bar-item value="b">B</glass-tab-bar-item></glass-tab-bar>');
  const dom = await page.evaluate(() => {
    const root = document.querySelector('glass-tab-bar')!.shadowRoot!;
    return { tabs: root.querySelector('.tabs'), search: root.querySelector('.search'), role: root.querySelector('.items')!.getAttribute('role'), classes: [...root.children].map((child) => child.className).filter(Boolean) };
  });
  expect(dom.tabs).toBeNull();
  expect(dom.search).toBeNull();
  expect(dom.role).toBe('tablist');
  expect(dom.classes).toEqual(['bar', 'accessory']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Keys: arrows move focus, Enter and Space select and expand

test('ST-4 arrow keys (automatic mode too) move focus onto the search tab and never select or expand it; it joins the roving focus', async () => {
  await mount(BAR());
  await item('a').focus();
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('b');
  await clearEvents();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('s');
  expect(await value()).toBe('b');
  expect(await expanded()).toBe(false);
  expect(await events()).toEqual([]);
  const tabindexes = await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar > *')].map((el) => el.getAttribute('tabindex')));
  expect(tabindexes).toEqual(['-1', '-1', '0']);
  // Arrows go on: wrap to the first tab (which is selected as usual).
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('a');
  expect(await value()).toBe('a');
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('End');
  expect(await focused()).toBe('s');
  expect(await value()).toBe('a');
  expect(await expanded()).toBe(false);
});

test('ST-5 Enter selects the search tab (input then change, once) and expands it; the field gets the focus; the previous tab is the compact capsule', async () => {
  await mount(BAR());
  await item('b').click();
  await clearEvents();
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('s');
  await page.keyboard.press('Enter');
  await settled();
  expect(await events()).toEqual(['input', 'change']);
  expect(await value()).toBe('s');
  expect(await expanded()).toBe(true);
  expect(await focused()).toBe('field');
  const state = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    const items = [...document.querySelectorAll('glass-tab-bar-item')] as TabEl[];
    const rect = (el: Element) => Math.round(el.getBoundingClientRect().width);
    return {
      expanded: bar.hasCustomState('search-expanded'),
      recall: items.map((el) => el.hasCustomState('recall')),
      compact: items.map((el) => el.hasCustomState('compact')),
      shown: items.map((el) => el.getBoundingClientRect().width > 0),
      barWidth: rect(bar.shadowRoot!.querySelector('.bar')!),
      searchWidth: rect(document.querySelector('glass-search-tab')!),
    };
  });
  expect(state.expanded).toBe(true);
  expect(state.recall).toEqual([false, true]);
  expect(state.shown).toEqual([false, true]);
  expect(state.barWidth).toBe(62);
  expect(state.searchWidth).toBeGreaterThan(200);
});

test('ST-6 a click or tap expands it; manual activation: Space expands; a click on the selected and collapsed search tab expands it without an event', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  expect(await events()).toEqual(['input', 'change']);
  expect(await expanded()).toBe(true);
  expect(await focused()).toBe('field');
  // Back to collapsed from code, then select it from code (collapsed and selected), then press it.
  await page.evaluate(() => {
    const tab = document.querySelector('glass-search-tab') as TabEl;
    tab.expanded = false;
  });
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).value = 's'));
  await settled();
  expect(await value()).toBe('s');
  expect(await expanded()).toBe(false);
  await clearEvents();
  await search().click();
  await settled();
  expect(await expanded()).toBe(true);
  expect(await events()).toEqual([]);
  // Manual activation.
  await page.evaluate(() => {
    (document.querySelector('glass-tab-bar') as BarEl).activation = 'manual';
    (document.querySelector('glass-search-tab') as TabEl).expanded = false;
  });
  await settled();
  await item('a').click();
  await clearEvents();
  await item('a').focus();
  await page.keyboard.press('End');
  expect(await focused()).toBe('s');
  expect(await expanded()).toBe(false);
  await page.keyboard.press(' ');
  await settled();
  expect(await expanded()).toBe(true);
  expect(await events()).toEqual(['input', 'change']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Collapse

test('ST-7 a click, Enter or Space on the compact previous tab collapses it and selects the previous tab (input then change, once)', async () => {
  await mount(BAR('value="b"'));
  await search().click();
  await settled();
  expect(await focused()).toBe('field');
  await clearEvents();
  await item('b').click();
  await settled();
  expect(await events()).toEqual(['input', 'change']);
  expect(await value()).toBe('b');
  expect(await expanded()).toBe(false);
  // The bar is whole again: every tab is shown and the field is hidden.
  const shown = await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => Math.round(el.getBoundingClientRect().width) > 40));
  expect(shown).toEqual([true, true]);
  expect(await page.getByRole('searchbox').count()).toBe(0);
  // From the keyboard: focus the compact tab, press Enter (and Space on a second round).
  for (const key of ['Enter', ' ']) {
    await search().click();
    await settled();
    await clearEvents();
    await item('b').focus();
    await page.keyboard.press(key);
    await settled();
    expect(await events()).toEqual(['input', 'change']);
    expect(await value()).toBe('b');
    expect(await expanded()).toBe(false);
    expect(await focused()).toBe('b');
  }
});

test('ST-8 Esc in the field: the first one clears the text, the second (field empty) collapses and selects the previous tab with events and focus', async () => {
  await mount(BAR('value="b"'));
  await search().click();
  await settled();
  await page.keyboard.type('swift');
  await clearEvents();
  await page.keyboard.press('Escape');
  await settled();
  expect(await expanded()).toBe(true);
  expect(await page.evaluate(() => (document.querySelector('glass-search-field') as FieldEl).value)).toBe('');
  expect(await events()).toEqual([]);
  await page.keyboard.press('Escape');
  await settled();
  expect(await expanded()).toBe(false);
  expect(await value()).toBe('b');
  expect(await events()).toEqual(['input', 'change']);
  expect(await focused()).toBe('b');
});

test('ST-9 Esc during an IME composition does nothing', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  await clearEvents();
  await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, composed: true, cancelable: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 229, bubbles: true, composed: true, cancelable: true }));
  });
  await settled();
  expect(await expanded()).toBe(true);
  expect(await events()).toEqual([]);
  expect(await focused()).toBe('field');
});

test('ST-10 from code: expanded = true selects it and focuses the field, expanded = false selects the previous tab again; no events either way', async () => {
  await mount(BAR('value="b"'));
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await settled();
  expect(await value()).toBe('s');
  expect(await focused()).toBe('field');
  expect(await item('b').evaluate((el) => (el as TabEl).hasCustomState('recall'))).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  expect(await value()).toBe('b');
  expect(await focused()).toBe('b');
  expect(await events()).toEqual([]);
});

test('ST-11 code collapse while the focus is elsewhere does not move the focus', async () => {
  await mount(BAR('value="b"') + '<button id="outside">x</button>');
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await settled();
  await page.locator('#outside').focus();
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  expect(await focused()).toBe('button');
});

test('ST-12 the previous tab is the one selected before it; a disabled previous tab falls back to the first enabled one', async () => {
  await mount(BAR('value="b"'));
  await search().click();
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-tab-bar-item[value="b"]') as TabEl).disabled = true));
  await settled();
  await page.keyboard.press('Escape');
  await settled();
  expect(await value()).toBe('a');
  expect(await expanded()).toBe(false);
});

// ---------------------------------------------------------------------------------------------------------------------
// keep-tabs, scroll, drag

test('ST-13 keep-tabs: the other tabs stay (none is compact), the search capsule takes the free space, the field is focused; another tab collapses it', async () => {
  await mount(BAR('', 'keep-tabs'));
  const before = await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => Math.round(el.getBoundingClientRect().width)));
  await search().click();
  await settled();
  expect(await focused()).toBe('field');
  const after = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    return {
      keep: bar.hasCustomState('search-keep'),
      compact: [...document.querySelectorAll('glass-tab-bar-item')].map((el) => (el as TabEl).hasCustomState('compact') || (el as TabEl).hasCustomState('recall')),
      widths: [...document.querySelectorAll('glass-tab-bar-item')].map((el) => Math.round(el.getBoundingClientRect().width)),
      search: Math.round(document.querySelector('glass-search-tab')!.getBoundingClientRect().width),
    };
  });
  expect(after.keep).toBe(true);
  expect(after.compact).toEqual([false, false]);
  // The tabs keep their own size (the width of their content, never wider than before) and are not squeezed to nothing.
  expect(after.widths.every((width) => width >= 28)).toBe(true);
  expect(after.widths[0]!).toBeLessThanOrEqual(before[0]!);
  expect(after.search).toBeGreaterThan(62);
  await clearEvents();
  await item('a').click();
  await settled();
  expect(await expanded()).toBe(false);
  expect(await value()).toBe('a');
  expect(await events()).toEqual(['input', 'change']);
});

test('ST-14 the scroll minimise does not act while it is expanded; expanding a minimised bar restores it first', async () => {
  await mount('<div style="block-size: 3000px"></div>' + BAR('minimise="scroll-down"'));
  await search().click();
  await settled();
  await page.evaluate(async () => {
    window.scrollTo(0, 400);
    await new Promise((resolve) => setTimeout(resolve, 100));
    window.scrollTo(0, 900);
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(false);
  // A minimised bar is restored by the expansion.
  await page.evaluate(() => {
    (document.querySelector('glass-search-tab') as TabEl).expanded = false;
    (document.querySelector('glass-tab-bar') as BarEl).minimised = true;
  });
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(false);
});

test('ST-15 a drag across the bar does not select or move over the search tab', async () => {
  await mount(BAR());
  const bar = await page.locator('glass-tab-bar').boundingBox();
  const a = (await item('a').boundingBox())!;
  const circle = (await search().boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(circle.x + circle.width / 2, circle.y + circle.height / 2, { steps: 8 });
  await page.mouse.up();
  await settled();
  expect(bar).not.toBeNull();
  expect(await expanded()).toBe(false);
  expect(await value()).not.toBe('s');
});

// ---------------------------------------------------------------------------------------------------------------------
// Place in the bar, sizes, RTL

test('ST-16 the search circle sits at the inline end, apart from the capsule, as high as the bar; macOS sizes follow the platform', async () => {
  await mount(BAR());
  const sizes = async () =>
    page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      const capsule = bar.shadowRoot!.querySelector('.bar')!.getBoundingClientRect();
      const circle = bar.shadowRoot!.querySelector('.search')!.getBoundingClientRect();
      return { gap: Math.round(circle.left - capsule.right), width: Math.round(circle.width), height: Math.round(circle.height), capsuleHeight: Math.round(capsule.height) };
    });
  const ios = await sizes();
  expect(ios.width).toBe(62);
  expect(ios.height).toBe(62);
  expect(ios.capsuleHeight).toBe(62);
  expect(ios.gap).toBeGreaterThan(0);
  await page.evaluate(async () => {
    (document.querySelector('glass-tab-bar') as BarEl).setAttribute('platform', 'macos');
    await (document.querySelector('glass-tab-bar') as BarEl).updateComplete;
  });
  await settled();
  const macos = await sizes();
  expect(macos.width).toBe(48);
  expect(macos.height).toBe(48);
});

test('ST-17 right-to-left: the circle is at the left (inline end), the arrows are swapped, and the tab still does not select on an arrow', async () => {
  await mount(`<div dir="rtl">${BAR()}</div>`);
  const place = await page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar')!;
    const capsule = bar.shadowRoot!.querySelector('.bar')!.getBoundingClientRect();
    const circle = bar.shadowRoot!.querySelector('.search')!.getBoundingClientRect();
    return circle.right <= capsule.left;
  });
  expect(place).toBe(true);
  await item('b').click();
  await clearEvents();
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('s');
  expect(await value()).toBe('b');
  expect(await events()).toEqual([]);
});

test('ST-18 a search tab in the default slot is a plain last item and warns once', async () => {
  await mount(
    '<glass-tab-bar platform="ios" aria-label="Plain"><glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-search-tab value="s">Search<glass-search-field slot="field" aria-label="Find"></glass-search-field></glass-search-tab></glass-tab-bar>',
  );
  expect(warnings.filter((text) => text.includes('glass-search-tab') && text.includes('slot="search"')).length).toBe(1);
  expect(await page.evaluate(() => (document.querySelector('glass-search-tab') as TabEl).internals.role)).toBe('tab');
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.tabs'))).toBeNull();
});

// ---------------------------------------------------------------------------------------------------------------------
// Standalone, properties before define, null values, cleanup

test('ST-19 standalone (no bar): no crash, it draws its own circle, expands in place on a click and collapses on Esc', async () => {
  await mount('<div style="inline-size: 320px"><glass-search-tab platform="ios">Search<glass-search-field slot="field" aria-label="Find"></glass-search-field></glass-search-tab></div>');
  const width = () => page.evaluate(() => Math.round(document.querySelector('glass-search-tab')!.getBoundingClientRect().width));
  expect(await width()).toBe(62);
  expect(await page.evaluate(() => !!document.querySelector('glass-search-tab')!.shadowRoot!.querySelector('glass-surface'))).toBe(true);
  await search().click();
  await settled();
  await page.waitForFunction(() => document.querySelector('glass-search-tab')!.getBoundingClientRect().width > 300, undefined, { polling: 'raf' });
  expect(await expanded()).toBe(true);
  expect(await focused()).toBe('field');
  await page.keyboard.press('Escape');
  await settled();
  expect(await expanded()).toBe(false);
  await page.waitForFunction(() => document.querySelector('glass-search-tab')!.getBoundingClientRect().width < 70, undefined, { polling: 'raf' });
  expect(errors).toEqual([]);
});

test('ST-20 properties set before define() are kept (expanded, keepTabs, icon); the first render does not take the focus', async () => {
  const info = await page.evaluate(async () => {
    const tab = document.createElement('glass-search-tab') as TabEl;
    tab.expanded = true;
    tab.keepTabs = true;
    tab.icon = window.glassSearchTab.icons.tablerHome;
    document.body.append(tab);
    window.glassSearchTab.defineAll();
    await tab.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const glyph = tab.shadowRoot!.querySelector('.glyph') as HTMLElement & { icon: unknown };
    return {
      expanded: tab.expanded,
      keep: tab.keepTabs,
      state: tab.hasCustomState('expanded'),
      icon: glyph.icon === window.glassSearchTab.icons.tablerHome,
      attribute: tab.hasAttribute('expanded'),
      focused: document.activeElement === document.body,
    };
  });
  expect(info).toEqual({ expanded: true, keep: true, state: true, icon: true, attribute: true, focused: true });
});

test('ST-21 removing attributes or setting properties to null does not throw or warn', async () => {
  await mount(BAR('', 'expanded keep-tabs'));
  await page.evaluate(async () => {
    const tab = document.querySelector('glass-search-tab') as TabEl;
    tab.removeAttribute('expanded');
    tab.removeAttribute('keep-tabs');
    tab.removeAttribute('value');
    (tab as unknown as { icon: unknown }).icon = null;
    (tab as unknown as { expanded: unknown }).expanded = null;
    (tab as unknown as { keepTabs: unknown }).keepTabs = undefined;
    await tab.updateComplete;
  });
  await settled();
  expect(errors).toEqual([]);
  expect(warnings.filter((text) => !text.includes('dev mode'))).toEqual([]);
  expect(await expanded()).toBeFalsy();
  expect(await value()).not.toBe('s');
});

test('ST-22 removed while expanded: the bar is whole again; removing the bar leaves no error', async () => {
  await mount(BAR('value="b"'));
  await search().click();
  await settled();
  await page.evaluate(() => document.querySelector('glass-search-tab')!.remove());
  await settled();
  const bar = await page.evaluate(() => {
    const el = document.querySelector('glass-tab-bar') as BarEl;
    return { expanded: el.hasCustomState('search-expanded'), channel: el.style.getPropertyValue('--glass-tab-bar-expand'), compact: [...document.querySelectorAll('glass-tab-bar-item')].map((tab) => (tab as TabEl).hasCustomState('compact')) };
  });
  expect(bar.expanded).toBe(false);
  expect(bar.channel).toBe('');
  expect(bar.compact).toEqual([false, false]);
  await page.evaluate(() => document.querySelector('glass-tab-bar')!.remove());
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Motion

/** Samples the width of the capsule of the bar and the opacity of the search tab each frame while `act` runs. */
async function sample(act: () => Promise<void>) {
  await page.evaluate(() => {
    const capsule = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar') as HTMLElement;
    const tab = document.querySelector('glass-search-tab') as HTMLElement;
    const widths: number[] = [];
    const opacities: number[] = [];
    (window as unknown as { samples: { widths: number[]; opacities: number[]; stop: boolean } }).samples = { widths, opacities, stop: false };
    const frame = () => {
      widths.push(Math.round(capsule.getBoundingClientRect().width));
      opacities.push(Number(getComputedStyle(tab).opacity));
      if (!(window as unknown as { samples: { stop: boolean } }).samples.stop) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await act();
  await settled();
  await page.evaluate(() => ((window as unknown as { samples: { stop: boolean } }).samples.stop = true));
  return page.evaluate(() => (window as unknown as { samples: { widths: number[]; opacities: number[] } }).samples);
}

test('ST-23 the morph moves the width of the capsule through values in between (full motion)', async () => {
  await mount(BAR());
  const { widths } = await sample(() => search().click());
  const between = widths.filter((width) => width > 70 && width < 275);
  expect(widths[0]).toBeGreaterThan(280);
  expect(widths.at(-1)).toBe(62);
  expect(between.length).toBeGreaterThan(0);
});

test('ST-24 Reduce Motion: the width jumps (only the two end widths are seen) and the tab fades instead; collapse the same; a live change is respected', async () => {
  await page.evaluate(() => window.glassSearchTab.configure({ motion: 'reduced' }));
  await mount(BAR());
  const opened = await sample(() => search().click());
  expect(opened.widths.every((width) => width === 62 || width > 280)).toBe(true);
  expect(opened.widths.at(-1)).toBe(62);
  expect(Math.min(...opened.opacities)).toBeLessThan(1);
  const closed = await sample(() => page.keyboard.press('Escape'));
  expect(closed.widths.every((width) => width === 62 || width > 280)).toBe(true);
  expect(closed.widths.at(-1)).toBeGreaterThan(280);
  // The setting changes while the page is up: full motion moves the width again.
  await page.evaluate(() => window.glassSearchTab.configure({ motion: 'full' }));
  const again = await sample(() => search().click());
  expect(again.widths.some((width) => width > 70 && width < 275)).toBe(true);
});

// ---------------------------------------------------------------------------------------------------------------------
// axe

const CONTRAST_PAGE = (barAttributes = '', searchAttributes = '') => `<div id="storybook-root"><main><h1>Tabs</h1>${BAR(barAttributes, searchAttributes)}</main></div>`;

for (const mode of ['default', 'keep-tabs'] as const) {
  test(`ST-25 (${mode}): axe finds nothing (no exception) collapsed and expanded, and, because axe cannot see roles set through ElementInternals, no ancestor of the expanded field has the role tab`, async () => {
    await mount(CONTRAST_PAGE('', mode === 'keep-tabs' ? 'keep-tabs' : ''));
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'search tab test';
    });
    // `[]` is no exception: the shared list of the repo is not applied, so nothing is hidden.
    const found = async () => (await axeViolations(page, [])).filter((entry) => !entry.startsWith('color-contrast'));
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      expect(await found()).toEqual([]);
    }
    await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
    await settled();
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      expect(await found()).toEqual([]);
    }
    // Axe reads the role attribute, not ElementInternals, so the real check is here: the roles of the flat-tree ancestors of the field.
    const tabAncestors = await page.evaluate(() => {
      const found: string[] = [];
      let node: Node | null = document.querySelector('glass-search-field');
      while (node) {
        const el = node as Element & { internals?: ElementInternals };
        if (el.nodeType === 1 && (el.internals?.role === 'tab' || el.getAttribute('role') === 'tab')) found.push(el.localName);
        const slot: Node | null = (node as Element).assignedSlot ?? null;
        node = slot ?? node.parentNode ?? (node as ShadowRoot).host ?? null;
      }
      return found;
    });
    expect(tabAncestors).toEqual([]);
    await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
    await settled();
    expect(await found()).toEqual([]);
  }, 60000);
}

test('ST-27 no axe exception hides the search tab: the shared exception list has no rule for it', async () => {
  const { AXE_EXCEPTIONS } = await import('../visual/support/axe');
  const text = JSON.stringify(AXE_EXCEPTIONS);
  expect(text.includes('glass-search-tab')).toBe(false);
});

/** The role, selection, tab stop and name of what is in the bar, as the accessibility tree gets them. */
const snapshotRoles = () =>
  page.evaluate(() => {
    const bar = document.querySelector('glass-tab-bar') as BarEl;
    const root = bar.shadowRoot!;
    const info = (el: Element) => {
      const internals = (el as TabEl).internals;
      return { role: internals.role, selected: internals.ariaSelected, tabindex: el.getAttribute('tabindex'), label: internals.ariaLabel };
    };
    const tabs = root.querySelector('.tabs')!;
    const items = root.querySelector('.items')!;
    return {
      tabs: { role: tabs.getAttribute('role'), orientation: tabs.getAttribute('aria-orientation'), label: tabs.getAttribute('aria-label') },
      items: { role: items.getAttribute('role'), orientation: items.getAttribute('aria-orientation') },
      a: info(document.querySelector('glass-tab-bar-item[value="a"]')!),
      b: info(document.querySelector('glass-tab-bar-item[value="b"]')!),
      s: info(document.querySelector('glass-search-tab')!),
    };
  });

test('ST-28 roles in each state (default mode): tab list and tabs collapsed; expanded the bar is a named group, the previous tab a button, the search tab no tab and no tab stop; restored on collapse', async () => {
  await mount(BAR());
  const collapsed = await snapshotRoles();
  expect(collapsed.tabs).toEqual({ role: 'tablist', orientation: 'horizontal', label: 'Sections' });
  expect(collapsed.items.role).toBeNull();
  expect([collapsed.a.role, collapsed.b.role, collapsed.s.role]).toEqual(['tab', 'tab', 'tab']);
  expect(collapsed.a.selected).toBe('true');
  // Select B so the previous tab is not the first one.
  await item('b').click();
  await settled();
  await clearEvents();
  await search().click();
  await settled();
  const open = await snapshotRoles();
  expect(open.tabs).toEqual({ role: 'group', orientation: null, label: 'Sections' });
  expect(open.items.role).toBeNull();
  // The compact previous tab: a button with its own name, no aria-selected, the one tab stop beside the field.
  expect(open.b).toEqual({ role: 'button', selected: null, tabindex: '0', label: null });
  expect(open.s.role).toBe('none');
  expect(open.s.selected).toBeNull();
  expect(open.s.tabindex).toBe('-1');
  // (Playwright role locators read DOM attributes, not ElementInternals, so the roles of the hosts are read from `internals` above.)
  expect(await page.getByRole('group', { name: 'Sections' }).count()).toBe(1);
  expect(await page.getByRole('searchbox').count()).toBe(1);
  expect(await focused()).toBe('field');
  // Tab order: the field, then back to the previous tab with Shift+Tab (the search tab host is skipped).
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('b');
  // The arrow keys do nothing on the button (there is no tab list to move in).
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('b');
  expect(await value()).toBe('s');
  // Collapse with the button: tabs again, the focus stays on the tab, the name is the same.
  await page.keyboard.press('Enter');
  await settled();
  const closed = await snapshotRoles();
  expect(closed.tabs.role).toBe('tablist');
  expect(closed.b).toEqual({ role: 'tab', selected: 'true', tabindex: '0', label: null });
  expect(closed.s.role).toBe('tab');
  expect(closed.s.selected).toBe('false');
  expect(closed.s.tabindex).toBe('-1');
  expect(await focused()).toBe('b');
});

test('ST-29 roles in keep-tabs mode: the other tabs stay tabs in a tab list of their own, the bar box is a named group, the search tab is no tab', async () => {
  await mount(BAR('', 'keep-tabs'));
  await search().click();
  await settled();
  const open = await snapshotRoles();
  expect(open.tabs).toEqual({ role: 'group', orientation: null, label: 'Sections' });
  expect(open.items).toEqual({ role: 'tablist', orientation: 'horizontal' });
  expect(open.a.role).toBe('tab');
  expect(open.b.role).toBe('tab');
  expect(open.s.role).toBe('none');
  expect(open.s.tabindex).toBe('-1');
  expect(await page.getByRole('searchbox').count()).toBe(1);
  expect(await focused()).toBe('field');
  // Exactly one tab stop among the tabs, and it is a tab (not the search host).
  expect([open.a.tabindex, open.b.tabindex].sort()).toEqual(['-1', '0']);
  // Collapse from code: the focus (in the field) goes to the previous tab, the tab list is the box of the bar again.
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  const closed = await snapshotRoles();
  expect(closed.tabs.role).toBe('tablist');
  expect(closed.items.role).toBeNull();
  expect(closed.s.role).toBe('tab');
  expect(await focused()).toBe('a');
});

test('ST-30 focus survives every transition: expand by click, Esc, expand by key, code collapse', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  expect(await focused()).toBe('field');
  await page.keyboard.press('Escape');
  await settled();
  expect(await focused()).toBe('a');
  await item('a').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('s');
  await page.keyboard.press('Enter');
  await settled();
  expect(await focused()).toBe('field');
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  // The automatic arrow moved the selection to B on the way, so B is the tab the search returns to.
  expect(await focused()).toBe('b');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test('ST-31 a standalone search tab is a button with a tab stop (a tab needs a tablist); expanded it is no tab either, and Esc keeps the focus on it', async () => {
  await mount('<glass-search-tab>Search<glass-search-field slot="field" aria-label="Find" clear-label="Clear"></glass-search-field></glass-search-tab>');
  const info = () => page.evaluate(() => ({ role: (document.querySelector('glass-search-tab') as TabEl).internals.role, tabindex: document.querySelector('glass-search-tab')!.getAttribute('tabindex') }));
  expect(await info()).toEqual({ role: 'button', tabindex: '0' });
  const onHost = () => page.evaluate(() => document.activeElement === document.querySelector('glass-search-tab'));
  await page.keyboard.press('Tab');
  expect(await onHost()).toBe(true);
  await page.keyboard.press('Enter');
  await settled();
  expect(await expanded()).toBe(true);
  expect(await focused()).toBe('field');
  expect(await info()).toEqual({ role: 'none', tabindex: '-1' });
  await page.keyboard.press('Escape');
  await settled();
  expect(await expanded()).toBe(false);
  expect(await info()).toEqual({ role: 'button', tabindex: '0' });
  expect(await onHost()).toBe(true);
});

test('ST-32 moved in the DOM while expanded (the search tab, then the whole bar): the roles and the width of the field are given back', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  const state = () =>
    page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      const tab = document.querySelector('glass-search-tab') as TabEl;
      return {
        expand: bar.style.getPropertyValue('--glass-tab-bar-expand'),
        searchRole: tab.internals.role,
        previousRole: (document.querySelector('glass-tab-bar-item[value="a"]') as TabEl).internals.role,
        group: bar.shadowRoot!.querySelector('.tabs')!.getAttribute('role'),
        field: Math.round(document.querySelector('glass-search-field')!.getBoundingClientRect().width),
      };
    });
  const before = await state();
  expect(before.expand).toBe('1');
  expect(before.field).toBeGreaterThan(100);
  await page.evaluate(() => document.querySelector('glass-tab-bar')!.append(document.querySelector('glass-search-tab')!));
  await settled();
  expect(await state()).toEqual(before);
  await page.evaluate(() => document.body.append(document.querySelector('glass-tab-bar')!));
  await settled();
  expect(await state()).toEqual(before);
  expect(await expanded()).toBe(true);
});

test('ST-38 an expanded search tab defined before its bar is reported to the bar once the bar is defined (no tab role, the bar takes the width channel)', async () => {
  await page.evaluate(
    async ([markup, helper]) => {
      window.glassSearchTab.defineSearch();
      document.body.innerHTML = markup!;
      const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
      await settle();
    },
    [BAR('', 'expanded'), SETTLE],
  );
  const info = () =>
    page.evaluate(() => {
      const tab = document.querySelector('glass-search-tab') as TabEl;
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      return {
        standalone: tab.hasCustomState('standalone'),
        role: tab.internals.role,
        barOpen: bar.hasCustomState?.('search-expanded') ?? false,
        barExpand: bar.style.getPropertyValue('--glass-tab-bar-expand'),
        tabExpand: tab.style.getPropertyValue('--glass-tab-bar-expand'),
      };
    });
  expect((await info()).standalone).toBe(true);
  await page.evaluate(async (helper) => {
    window.glassSearchTab.defineAll();
    const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
    await settle();
  }, SETTLE);
  await settled();
  expect(await info()).toEqual({ standalone: false, role: 'none', barOpen: true, barExpand: '1', tabExpand: '' });
});

test('ST-39 the bar is moved while the search tab morphs: the bar is not left "morphing" (it would clip its overflow for good)', async () => {
  await mount(BAR());
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await page.evaluate(() => (document.querySelector('glass-search-tab') as TabEl).updateComplete);
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).hasCustomState('search-morphing'))).toBe(true);
  await page.evaluate(() => document.body.append(document.querySelector('glass-tab-bar')!));
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).hasCustomState('search-morphing'))).toBe(false);
});

test('ST-40 minimised bar: the arrow keys reach the search circle and back; Enter on the circle expands the search like a tap', async () => {
  await mount(BAR());
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await settled();
  await item('a').focus();
  expect(await focused()).toBe('a');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('s');
  expect(await value()).toBe('a');
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('a');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await settled();
  expect(await expanded()).toBe(true);
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(false);
  expect(await focused()).toBe('field');
});

test('ST-33 minimised set from code while the search tab is expanded is not kept', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-tab-bar') as BarEl).minimised)).toBe(false);
});

test('ST-34 keep-tabs changed while expanded reaches the bar: the layout and the roles follow, both ways', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  const state = () =>
    page.evaluate(() => {
      const bar = document.querySelector('glass-tab-bar') as BarEl;
      return {
        keep: bar.hasCustomState('search-keep'),
        items: bar.shadowRoot!.querySelector('.items')!.getAttribute('role'),
        a: (document.querySelector('glass-tab-bar-item[value="a"]') as TabEl).internals.role,
        expand: bar.style.getPropertyValue('--glass-tab-bar-expand'),
      };
    });
  const compact = await state();
  expect(compact).toMatchObject({ keep: false, items: null, expand: '1', a: 'button' });
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).keepTabs = true));
  await settled();
  const kept = await state();
  expect(kept).toMatchObject({ keep: true, items: 'tablist', expand: '', a: 'tab' });
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).keepTabs = false));
  await settled();
  expect(await state()).toMatchObject({ keep: false, items: null, expand: '1', a: 'button' });
});

test('ST-35 a hidden previous tab is not the tab the search returns to', async () => {
  await mount(BAR('value="b"'));
  await search().click();
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-tab-bar-item[value="b"]') as HTMLElement).hidden = true));
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  expect(await value()).toBe('a');
});

test('ST-36 collapsing with no usable tab keeps the search tab selected and keeps the focus on it', async () => {
  await mount(BAR());
  await search().click();
  await settled();
  expect(await focused()).toBe('field');
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('glass-tab-bar-item')) (el as TabEl).disabled = true;
  });
  await settled();
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = false));
  await settled();
  expect(await value()).toBe('s');
  expect(await page.evaluate(() => (document.querySelector('glass-search-tab') as TabEl).selected)).toBe(true);
  expect(await focused()).toBe('s');
});

test('ST-37 a search tab defined before its bar is drawn as part of the bar once the bar is defined', async () => {
  await page.evaluate(async (helper) => {
    window.glassSearchTab.defineSearch();
    document.body.innerHTML =
      '<glass-tab-bar platform="ios" aria-label="Sections" style="inline-size: 360px"><glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-search-tab slot="search" value="s">Search<glass-search-field slot="field" aria-label="Find" clear-label="Clear"></glass-search-field></glass-search-tab></glass-tab-bar>';
    const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
    await settle();
  }, SETTLE);
  const info = () =>
    page.evaluate(() => {
      const tab = document.querySelector('glass-search-tab') as TabEl;
      return { standalone: tab.hasCustomState('standalone'), surface: !!tab.shadowRoot!.querySelector('glass-surface'), role: tab.internals.role };
    });
  expect(await info()).toEqual({ standalone: true, surface: true, role: 'button' });
  await page.evaluate(async (helper) => {
    window.glassSearchTab.defineAll();
    const settle = new Function(`${helper}; return settle;`)() as () => Promise<void>;
    await settle();
  }, SETTLE);
  expect(await info()).toEqual({ standalone: false, surface: false, role: 'tab' });
});

test('ST-26 axe contrast of the collapsed and the expanded search tab', async () => {
  await mount(CONTRAST_PAGE());
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'search tab test';
  });
  const contrast = async () => (await axeViolations(page)).filter((entry) => entry.startsWith('color-contrast') && !entry.endsWith(': h1'));
  expect(await contrast()).toEqual([]);
  await page.evaluate(() => ((document.querySelector('glass-search-tab') as TabEl).expanded = true));
  await settled();
  expect(await contrast()).toEqual([]);
});
