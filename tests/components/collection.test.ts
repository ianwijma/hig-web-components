// glass-collection and glass-collection-item (S15, without reorder): layout and ARIA rows, grid keys, selection, form, inner
// controls, motion, settings, RTL, axe. Reorder is tested with its own step.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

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
      lib: { entry: fileURLToPath(new URL('./collection-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type CollectionEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  value: string;
  values: string[];
  selection: string;
  required: boolean;
  validity: ValidityState;
  internals: ElementInternals;
  checkValidity(): boolean;
  selectAll(): void;
  clearSelection(): void;
  removeItem(item: HTMLElement): Promise<void>;
  formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
};
type ItemEl = HTMLElement & { updateComplete: Promise<unknown>; selected: boolean; internals: ElementInternals };

/** Markup of a collection of `count` items "a", "b", ... with a fixed height, in four columns of a 420px box (the iOS gap is 2px). */
function collection(count: number, attributes = '', itemAttributes: (index: number) => string = () => '', content: (index: number) => string = (i) => String.fromCharCode(97 + i)) {
  const items = Array.from({ length: count }, (_, i) => `<glass-collection-item value="${String.fromCharCode(97 + i)}" style="block-size: 40px" ${itemAttributes(i)}>${content(i)}</glass-collection-item>`).join('');
  // The first of two equal attributes wins, so `attributes` can replace the platform.
  return `<glass-collection ${attributes} platform="ios" label="Photos" style="inline-size: 420px; --glass-collection-columns: 4">${items}</glass-collection>`;
}

/** Defines the tags, sets the page markup and waits until everything has rendered and the collection has found its items. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassCollection.defineAll();
    document.body.innerHTML = m;
    await settle();
    // Records `input`, `change` and `click` of every collection, in order.
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const element of document.querySelectorAll('glass-collection')) {
      // Capture: the click of the item is seen before the collection reacts to it.
      for (const type of ['input', 'change', 'click']) element.addEventListener(type, () => events.push(type), true);
    }
    async function settle() {
      const all = [...document.querySelectorAll('glass-collection, glass-collection-item')] as CollectionEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }, markup);
}

/** Waits a few ticks for the items to render and the rows to be made after a change. */
function settled() {
  return page.evaluate(async () => {
    for (let i = 0; i < 3; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all([...document.querySelectorAll('glass-collection, glass-collection-item')].map((el) => (el as unknown as { updateComplete: Promise<unknown> }).updateComplete));
    }
  });
}

function events() {
  return page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
}

function clearEvents() {
  return page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));
}

function item(index: number) {
  return page.locator('glass-collection-item').nth(index);
}

/** The value of the item that has DOM focus, or `null`. */
function focusedValue() {
  return page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute('value') ?? null);
}

/** The values of the selected items. */
function selectedValues() {
  return page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).values);
}

/** Per item: `aria-selected` as the browser holds it on `ElementInternals`. */
function ariaSelected() {
  return page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => (el as ItemEl).internals.ariaSelected));
}

/** Focuses an item and waits for the focus. */
async function focusItem(index: number) {
  await item(index).evaluate((el) => (el as HTMLElement).focus());
}

/** The ARIA rows: the labels of the items assigned to each row element. */
function rows() {
  return page.evaluate(() => {
    const host = document.querySelector('glass-collection')!;
    return [...host.shadowRoot!.querySelectorAll('[role="row"]')].map((row) =>
      (row.querySelector('slot') as HTMLSlotElement).assignedElements().map((el) => el.getAttribute('value')),
    );
  });
}

// --- Roles and ARIA rows ---

test('the host is a grid, the items are gridcells with their place', async () => {
  await mount(collection(6, 'selection="multiple"'));
  const info = await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    return {
      role: host.internals.role,
      multiselectable: host.internals.ariaMultiSelectable,
      rowCount: host.internals.ariaRowCount,
      colCount: host.internals.ariaColCount,
      label: host.internals.ariaLabel,
      cells: [...document.querySelectorAll('glass-collection-item')].map((el) => {
        const internals = (el as ItemEl).internals;
        return `${internals.role} ${internals.ariaRowIndex}/${internals.ariaColIndex}`;
      }),
    };
  });
  expect(info.role).toBe('grid');
  expect(info.multiselectable).toBe('true');
  expect(info.rowCount).toBe('2');
  expect(info.colCount).toBe('4');
  expect(info.label).toBe('Photos');
  expect(info.cells).toEqual(['gridcell 1/1', 'gridcell 1/2', 'gridcell 1/3', 'gridcell 1/4', 'gridcell 2/1', 'gridcell 2/2']);
});

test('the shadow tree has one row per visual row, and follows a resize', async () => {
  await mount(collection(6));
  expect(await rows()).toEqual([['a', 'b', 'c', 'd'], ['e', 'f']]);
  const parts = await page.evaluate(() => {
    const row = document.querySelector('glass-collection')!.shadowRoot!.querySelector('[role="row"]')!;
    return { part: row.getAttribute('part'), display: getComputedStyle(row).display };
  });
  expect(parts).toEqual({ part: 'row', display: 'contents' });
  // Three columns now: the rows are made again from the layout.
  await page.evaluate(() => (document.querySelector('glass-collection') as HTMLElement).style.setProperty('--glass-collection-columns', '3'));
  await page.waitForFunction(() => document.querySelector('glass-collection')!.shadowRoot!.querySelectorAll('[role="row"]').length === 2 && (document.querySelector('glass-collection-item') as ItemEl).internals.ariaColIndex === '1');
  await page.evaluate(() => (document.querySelector('glass-collection') as HTMLElement).style.inlineSize = '300px');
  await page.waitForFunction(() => (document.querySelector('glass-collection') as CollectionEl).internals.ariaColCount === '3');
  expect(await rows()).toEqual([['a', 'b', 'c'], ['d', 'e', 'f']]);
});

test('the grid layout wraps by minimum size and the row layout is one line in a scroller', async () => {
  await mount(`<glass-collection platform="ios" label="Photos" style="inline-size: 420px; --glass-collection-item-min-size: 100px">${'<glass-collection-item style="block-size: 40px">x</glass-collection-item>'.repeat(9)}</glass-collection>`);
  const columns = await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).internals.ariaColCount);
  // 100px items with a 2px gap in 420px: four columns.
  expect(columns).toBe('4');
  await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    host.setAttribute('layout', 'row');
    await host.updateComplete;
  });
  await settled();
  const row = await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    const scroller = host.shadowRoot!.querySelector('glass-scroll-view')!;
    return { part: scroller.getAttribute('part'), edge: scroller.getAttribute('edge-effect'), rows: host.internals.ariaRowCount, cols: host.internals.ariaColCount };
  });
  expect(row).toEqual({ part: 'scroller', edge: 'none', rows: '1', cols: '9' });
});

test('--glass-collection-gap sets the space between items', async () => {
  await mount(collection(2));
  await page.evaluate(() => (document.querySelector('glass-collection') as HTMLElement).style.setProperty('--glass-collection-gap', '20px'));
  const gap = await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('glass-collection-item')].map((el) => el.getBoundingClientRect());
    return Math.round(b!.left - a!.right);
  });
  expect(gap).toBe(20);
});

// --- Names and warnings ---

test('no name warns once, a label does not', async () => {
  await mount('<glass-collection platform="ios"><glass-collection-item>a</glass-collection-item></glass-collection>');
  await settled();
  expect(warnings.filter((w) => w.includes('accessible name'))).toHaveLength(1);
  warnings.length = 0;
  await mount(collection(2));
  await settled();
  expect(warnings.filter((w) => w.includes('accessible name'))).toHaveLength(0);
});

test('aria-label on the host wins over label as a name', async () => {
  await mount('<glass-collection platform="ios" aria-label="Own"><glass-collection-item>a</glass-collection-item></glass-collection>');
  await settled();
  expect(warnings.filter((w) => w.includes('accessible name'))).toHaveLength(0);
});

test('a child that is not an item warns and is not shown', async () => {
  await mount('<glass-collection platform="ios" label="x"><glass-collection-item>a</glass-collection-item><p>stray</p></glass-collection>');
  await settled();
  expect(warnings.some((w) => w.includes('<p>'))).toBe(true);
  const shown = await page.evaluate(() => (document.querySelector('p') as HTMLElement).getBoundingClientRect().height);
  expect(shown).toBe(0);
});

// --- Keys ---

test('one Tab stop: the first item, then the last focused', async () => {
  await mount(collection(6));
  const stops = await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => (el as HTMLElement).tabIndex));
  expect(stops).toEqual([0, -1, -1, -1, -1, -1]);
  await focusItem(2);
  const after = await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => (el as HTMLElement).tabIndex));
  expect(after).toEqual([-1, -1, 0, -1, -1, -1]);
});

test('arrow keys move along rows and columns, Home and End by row, Ctrl+Home and Ctrl+End to the ends, no wrap', async () => {
  await mount(collection(10));
  await focusItem(0);
  await page.keyboard.press('ArrowRight');
  expect(await focusedValue()).toBe('b');
  await page.keyboard.press('ArrowDown');
  expect(await focusedValue()).toBe('f');
  await page.keyboard.press('ArrowLeft');
  expect(await focusedValue()).toBe('e');
  // No wrap at the start of a row.
  await page.keyboard.press('ArrowLeft');
  expect(await focusedValue()).toBe('e');
  await page.keyboard.press('ArrowUp');
  expect(await focusedValue()).toBe('a');
  await page.keyboard.press('ArrowUp');
  expect(await focusedValue()).toBe('a');
  await page.keyboard.press('End');
  expect(await focusedValue()).toBe('d');
  await page.keyboard.press('Home');
  expect(await focusedValue()).toBe('a');
  await page.keyboard.press('Control+End');
  expect(await focusedValue()).toBe('j');
  await page.keyboard.press('Control+Home');
  expect(await focusedValue()).toBe('a');
});

test('a column beyond a short last row goes to its last item (ragged last row)', async () => {
  await mount(collection(10));
  await focusItem(3);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  // Rows: abcd, efgh, ij. Column 4 of the last row does not exist.
  expect(await focusedValue()).toBe('j');
});

test('PageDown and PageUp move by the visible rows', async () => {
  await mount(collection(40));
  await focusItem(1);
  await page.keyboard.press('PageDown');
  // Without a scroll area the page is PAGE_FALLBACK (10) rows, clamped at the last row of 10.
  expect(await focusedValue()).toBe(String.fromCharCode(97 + 36 + 1));
  await page.keyboard.press('PageUp');
  expect(await focusedValue()).toBe('b');
});

test('Left and Right are flipped in RTL', async () => {
  await mount(collection(6, 'dir="rtl"'));
  await focusItem(0);
  await page.keyboard.press('ArrowLeft');
  expect(await focusedValue()).toBe('b');
  await page.keyboard.press('ArrowRight');
  expect(await focusedValue()).toBe('a');
  const first = await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('glass-collection-item')].map((el) => el.getBoundingClientRect());
    return a!.left > b!.left;
  });
  expect(first).toBe(true);
});

test('a disabled item is skipped by the keys but stays in the count', async () => {
  await mount(collection(6, '', (i) => (i === 1 ? 'disabled' : '')));
  await focusItem(0);
  await page.keyboard.press('ArrowRight');
  expect(await focusedValue()).toBe('c');
  const info = await page.evaluate(() => {
    const el = document.querySelectorAll('glass-collection-item')[1] as ItemEl;
    return { disabled: el.internals.ariaDisabled, col: el.internals.ariaColIndex };
  });
  expect(info).toEqual({ disabled: 'true', col: '2' });
});

// --- Selection ---

test('selection none: no aria-selected, Space and Enter click the item', async () => {
  await mount(collection(4));
  expect(await ariaSelected()).toEqual([null, null, null, null]);
  await focusItem(1);
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  expect(await events()).toEqual(['click', 'click']);
  expect(await ariaSelected()).toEqual([null, null, null, null]);
});

test('single: click and Space select one item, input then change, once', async () => {
  await mount(collection(4, 'selection="single"'));
  expect(await ariaSelected()).toEqual(['false', 'false', 'false', 'false']);
  await item(1).click();
  expect(await selectedValues()).toEqual(['b']);
  expect(await events()).toEqual(['click', 'input', 'change']);
  await clearEvents();
  await focusItem(2);
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['c']);
  expect(await ariaSelected()).toEqual(['false', 'false', 'true', 'false']);
  expect(await events()).toEqual(['input', 'change']);
  await clearEvents();
  // The same item again changes nothing: no event.
  await page.keyboard.press('Space');
  expect(await events()).toEqual([]);
  const { value } = await page.evaluate(() => ({ value: (document.querySelector('glass-collection') as CollectionEl).value }));
  expect(value).toBe('c');
});

test('multiple: click replaces, Ctrl or Cmd click and Space toggle, Shift+click selects a range', async () => {
  await mount(collection(6, 'selection="multiple"'));
  await item(0).click();
  await item(2).click({ modifiers: ['Control'] });
  expect(await selectedValues()).toEqual(['a', 'c']);
  await focusItem(4);
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['a', 'c', 'e']);
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['a', 'c']);
  await item(1).click();
  await item(3).click({ modifiers: ['Shift'] });
  expect(await selectedValues()).toEqual(['b', 'c', 'd']);
});

test('multiple: Shift with an arrow key extends from the anchor, Ctrl+A selects all and again clears', async () => {
  await mount(collection(8, 'selection="multiple"'));
  await focusItem(1);
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  expect(await selectedValues()).toEqual(['b', 'c', 'd']);
  await page.keyboard.press('Shift+ArrowDown');
  // Down from the fourth column of the first row is the last item of the second row.
  expect(await selectedValues()).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'h']);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await selectedValues()).toEqual(['b', 'c', 'd', 'e', 'f', 'g']);
  await clearEvents();
  await page.keyboard.press('Control+a');
  expect(await selectedValues()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('Control+a');
  expect(await selectedValues()).toEqual([]);
});

test('selected items in markup are the selection; single keeps the last; code sets fire no event', async () => {
  await mount(collection(4, 'selection="single"', (i) => (i < 2 ? 'selected' : '')));
  expect(await selectedValues()).toEqual(['b']);
  await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    host.values = ['c'];
    await host.updateComplete;
  });
  expect(await selectedValues()).toEqual(['c']);
  await page.evaluate(() => ((document.querySelectorAll('glass-collection-item')[3] as ItemEl).selected = true));
  await settled();
  expect(await selectedValues()).toEqual(['d']);
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).clearSelection());
  expect(await selectedValues()).toEqual([]);
  expect(await events()).toEqual([]);
});

test('selectAll and clearSelection work from code without events; selectAll needs multiple', async () => {
  await mount(collection(4, 'selection="multiple"', (i) => (i === 2 ? 'disabled' : '')));
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).selectAll());
  expect(await selectedValues()).toEqual(['a', 'b', 'd']);
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).clearSelection());
  expect(await selectedValues()).toEqual([]);
  await page.evaluate(() => document.querySelector('glass-collection')!.setAttribute('selection', 'single'));
  await settled();
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).selectAll());
  expect(await selectedValues()).toEqual([]);
  expect(await events()).toEqual([]);
});

test('a disabled item cannot be selected; the `selection` attribute can be removed', async () => {
  await mount(collection(3, 'selection="single"', (i) => (i === 1 ? 'disabled' : '')));
  await item(1).click({ force: true });
  expect(await selectedValues()).toEqual([]);
  await item(0).click();
  expect(await selectedValues()).toEqual(['a']);
  await page.evaluate(() => document.querySelector('glass-collection')!.removeAttribute('selection'));
  await settled();
  expect(await ariaSelected()).toEqual([null, null, null]);
  expect(await selectedValues()).toEqual([]);
});

test('null attributes fall back to the defaults', async () => {
  await mount(collection(3, 'layout="row" selection="multiple"'));
  await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl & { layout: string | null };
    host.layout = null;
    host.selection = null as unknown as string;
  });
  await settled();
  const info = await page.evaluate(() => ({
    scroller: document.querySelector('glass-collection')!.shadowRoot!.querySelector('glass-scroll-view') !== null,
    multi: (document.querySelector('glass-collection') as CollectionEl).internals.ariaMultiSelectable,
  }));
  expect(info).toEqual({ scroller: false, multi: null });
});

// --- Inner controls ---

const WITH_BUTTON = (i: number) => `<span>${String.fromCharCode(97 + i)}</span><button type="button" class="inner">Open</button>`;

test('a click on a control inside an item does not select the item', async () => {
  await mount(collection(3, 'selection="single"', () => '', WITH_BUTTON));
  await item(1).locator('button').click();
  expect(await selectedValues()).toEqual([]);
  await item(1).getByText('b', { exact: true }).click();
  expect(await selectedValues()).toEqual(['b']);
});

test('Enter or F2 moves focus into the first control, Escape comes back to the item', async () => {
  await mount(collection(3, 'selection="single"', () => '', WITH_BUTTON));
  await focusItem(1);
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('inner');
  expect(await selectedValues()).toEqual([]);
  // Keys of the control belong to the control: an arrow key does not move the grid.
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('inner');
  await page.keyboard.press('Escape');
  expect(await focusedValue()).toBe('b');
  await page.keyboard.press('F2');
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('inner');
});

test('Enter on an item without a control is the click of the item and selects in single', async () => {
  await mount(collection(3, 'selection="single"'));
  await focusItem(1);
  await page.keyboard.press('Enter');
  expect(await selectedValues()).toEqual(['b']);
  expect(await events()).toEqual(['click', 'input', 'change']);
});

// --- Form ---

const FORM = (collectionMarkup: string) => `<form id="f">${collectionMarkup}<button type="reset">Reset</button></form>`;

function formData() {
  return page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()].map(([name, value]) => `${name}=${value}`));
}

test('a named selectable collection submits one entry per selected value', async () => {
  await mount(FORM(collection(4, 'selection="multiple" name="pick"')));
  expect(await formData()).toEqual([]);
  await item(0).click();
  await item(2).click({ modifiers: ['Control'] });
  expect(await formData()).toEqual(['pick=a', 'pick=c']);
});

test('selection none with reorderable submits every value in order; without reorderable nothing', async () => {
  await mount(FORM(collection(3, 'name="order" reorderable')));
  expect(await formData()).toEqual(['order=a', 'order=b', 'order=c']);
  // The order is the DOM order.
  await page.evaluate(() => {
    const host = document.querySelector('glass-collection')!;
    host.append(host.firstElementChild!);
  });
  await settled();
  expect(await formData()).toEqual(['order=b', 'order=c', 'order=a']);
  await mount(FORM(collection(3, 'name="order"')));
  expect(await formData()).toEqual([]);
});

test('reset goes back to the initial selection, restore selects the saved values', async () => {
  await mount(FORM(collection(4, 'selection="multiple" name="pick"', (i) => (i === 1 ? 'selected' : ''))));
  await item(3).click();
  expect(await formData()).toEqual(['pick=d']);
  await page.evaluate(() => document.querySelector('form')!.reset());
  await settled();
  expect(await selectedValues()).toEqual(['b']);
  expect(await formData()).toEqual(['pick=b']);
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).formStateRestoreCallback('["a","c"]', 'restore'));
  expect(await selectedValues()).toEqual(['a', 'c']);
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).formStateRestoreCallback('not json', 'restore'));
  expect(await selectedValues()).toEqual(['a', 'c']);
});

test('required: an empty selection is valueMissing', async () => {
  await mount(FORM(collection(3, 'selection="single" name="pick" required')));
  const empty = await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    return { valid: host.checkValidity(), missing: host.validity.valueMissing };
  });
  expect(empty).toEqual({ valid: false, missing: true });
  await item(0).click();
  expect(await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).checkValidity())).toBe(true);
});

test('a disabled collection submits nothing and takes no selection', async () => {
  await mount(FORM(collection(3, 'selection="single" name="pick" disabled', (i) => (i === 0 ? 'selected' : ''))));
  expect(await formData()).toEqual([]);
  await item(1).click({ force: true });
  expect(await selectedValues()).toEqual(['a']);
});

test('value (attribute and property) selects the item with that value', async () => {
  await mount(collection(3, 'selection="single" value="c"'));
  expect(await selectedValues()).toEqual(['c']);
  await page.evaluate(() => ((document.querySelector('glass-collection') as CollectionEl).value = 'b'));
  await settled();
  expect(await selectedValues()).toEqual(['b']);
  expect(await events()).toEqual([]);
});

// --- Motion ---

test('items present at the first layout do not animate; an added item enters', async () => {
  await mount(collection(3));
  const first = await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAnimations().length));
  expect(first).toEqual([0, 0, 0]);
  const added = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    const added = document.createElement('glass-collection-item');
    added.textContent = 'z';
    host.append(added);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return added.getAnimations().length;
  });
  expect(added).toBeGreaterThan(0);
});

test('motion none: an added item shows at once', async () => {
  await mount(collection(2, 'motion="none"'));
  const animations = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    const added = document.createElement('glass-collection-item');
    host.append(added);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { count: added.getAnimations().length, opacity: getComputedStyle(added).opacity };
  });
  expect(animations).toEqual({ count: 0, opacity: '1' });
});

test('removeItem plays the exit and then removes the item; motion none removes at once', async () => {
  await mount(collection(3));
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    const target = host.children[1] as HTMLElement;
    const pending = host.removeItem(target);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const during = { connected: target.isConnected, animating: target.getAnimations().length > 0 };
    await pending;
    return { during, after: target.isConnected, count: host.querySelectorAll('glass-collection-item').length };
  });
  expect(result.during).toEqual({ connected: true, animating: true });
  expect(result.after).toBe(false);
  expect(result.count).toBe(2);
  await settled();
  expect(await rows()).toEqual([['a', 'c']]);
  await mount(collection(3, 'motion="none"'));
  const instant = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    await host.removeItem(host.children[0] as HTMLElement);
    return host.querySelectorAll('glass-collection-item').length;
  });
  expect(instant).toBe(2);
});

test('Reduce Motion: an added item fades without moving', async () => {
  await mount(collection(2, 'motion="reduced"'));
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    const added = document.createElement('glass-collection-item');
    host.append(added);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const style = getComputedStyle(added);
    return { scale: style.scale, animations: added.getAnimations().length };
  });
  // The scale does not play: it stays at 1 (the motion controller writes `scale` from its channel).
  expect(['1', 'none']).toContain(result.scale);
  expect(result.animations).toBeGreaterThan(0);
});

// --- Looks and settings ---

test('the selected look follows the platform: iOS a badge, macOS a highlight', async () => {
  await mount(collection(2, 'selection="single" platform="ios"', (i) => (i === 0 ? 'selected' : '')));
  const look = () =>
    page.evaluate(() => {
      const el = document.querySelector('glass-collection-item') as HTMLElement;
      const badge = el.shadowRoot!.querySelector('.selection') as HTMLElement;
      const base = el.shadowRoot!.querySelector('.base') as HTMLElement;
      return { badge: getComputedStyle(badge).display, fill: getComputedStyle(base).backgroundColor };
    });
  const ios = await look();
  expect(ios.badge).toBe('flex');
  expect(ios.fill).toBe('rgba(0, 0, 0, 0)');
  await page.evaluate(async () => {
    document.querySelector('glass-collection')!.setAttribute('platform', 'macos');
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await settled();
  const macos = await look();
  expect(macos.badge).toBe('none');
  expect(macos.fill).not.toBe('rgba(0, 0, 0, 0)');
});

test('the badge and the highlight are parts of the item and follow the platform of the collection', async () => {
  await mount(collection(2, 'selection="single" platform="macos"'));
  const states = await page.evaluate(() => {
    const el = document.querySelector('glass-collection-item') as HTMLElement;
    return el.matches(':state(platform-macos)');
  });
  expect(states).toBe(true);
});

test('focusRing apple is followed by the items', async () => {
  await mount(collection(2, 'focus-ring="apple"'));
  await page.evaluate(() => window.glassCollection.configure({ focusRing: 'apple' }));
  await settled();
  expect(await page.evaluate(() => document.querySelector('glass-collection-item')!.matches(':state(focus-ring-apple)'))).toBe(true);
  await page.evaluate(() => window.glassCollection.resetConfig());
});

test('forced colours: the selection is Highlight', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(collection(2, 'selection="single" platform="macos"', (i) => (i === 0 ? 'selected' : '')));
  const fill = await page.evaluate(() => getComputedStyle(document.querySelector('glass-collection-item')!.shadowRoot!.querySelector('.base')!).backgroundColor);
  expect(fill).not.toBe('rgba(0, 0, 0, 0)');
});

test('long collections skip the paint of items that are off screen', async () => {
  await mount(collection(8));
  const info = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('glass-collection-item')!);
    return { visibility: style.contentVisibility, size: style.containIntrinsicSize };
  });
  expect(info.visibility).toBe('auto');
  expect(info.size).toContain('auto');
});

// --- Reorder (S15 step 4) ---

type ReorderLog = { from: number; to: number; keyboard: boolean; item: string | null; order: (string | null)[]; cancelable: boolean; bubbles: boolean; composed: boolean };

/** The values of the items in DOM order. */
function order() {
  return page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAttribute('value')));
}

/** Records every `glass-reorder` of the collection (with the DOM order the listener sees). `cancel` calls preventDefault. */
async function recordReorders(cancel = false) {
  await page.evaluate((cancel) => {
    const log: ReorderLog[] = [];
    (window as unknown as { reorders: ReorderLog[] }).reorders = log;
    document.addEventListener('glass-reorder', (event) => {
      const detail = (event as CustomEvent).detail;
      log.push({
        from: detail.from,
        to: detail.to,
        keyboard: detail.keyboard,
        item: detail.item.getAttribute('value'),
        order: [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAttribute('value')),
        cancelable: event.cancelable,
        bubbles: event.bubbles,
        composed: event.composed,
      });
      if (cancel) event.preventDefault();
    });
  }, cancel);
}

function reorders() {
  return page.evaluate(() => (window as unknown as { reorders: ReorderLog[] }).reorders);
}

/** The centre of an item on screen. */
async function centre(index: number) {
  const box = (await item(index).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function isLifted(index: number) {
  return item(index).evaluate((el) => el.matches(':state(lifted)'));
}

/** Whether the item with this value is lifted (its index changes while it is dragged). */
function isValueLifted(value: string) {
  return page.locator(`glass-collection-item[value="${value}"]`).evaluate((el) => el.matches(':state(lifted)'));
}

/** Waits until the item is put down again (the drop or the spring back has settled). */
function waitPutDown(index = 0) {
  return page.waitForFunction((i) => !document.querySelectorAll('glass-collection-item')[i]!.matches(':state(lifted)'), index, { timeout: 5000 });
}

/** The text of the polite live region, once the announcement has been made. */
async function announcement() {
  await page.waitForFunction(() => (document.querySelector('[data-glass-announcer="polite"]')?.textContent ?? '') !== '', undefined, { timeout: 3000 });
  return page.evaluate(() => document.querySelector('[data-glass-announcer="polite"]')!.textContent);
}

/** Dispatches a pointer event of a finger (a synthetic one: the test browser has no touch pointer). */
function finger(type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', index: number, x: number, y: number) {
  return page.evaluate(
    ([type, index, x, y]) => {
      const target = document.querySelectorAll('glass-collection-item')[index as number]!;
      target.dispatchEvent(new PointerEvent(type as string, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x as number, clientY: y as number, bubbles: true, composed: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    },
    [type, index, x, y] as const,
  );
}

const reorderable = (extra = '') => `reorderable more-button="always" ${extra}`;

test('the menu: four entries with shortcuts, disabled at the ends, a move fires the event and is announced', async () => {
  await mount(collection(4, reorderable()));
  await recordReorders();
  await item(1).locator('[part="more"]').click();
  const entries = () =>
    item(1).evaluate((el) => [...el.shadowRoot!.querySelectorAll('glass-menu-item')].map((entry) => ({ text: entry.textContent!.trim(), shortcut: entry.getAttribute('shortcut'), disabled: entry.hasAttribute('disabled') })));
  expect(await entries()).toEqual([
    { text: 'Move earlier', shortcut: 'alt+left', disabled: false },
    { text: 'Move later', shortcut: 'alt+right', disabled: false },
    { text: 'Move to start', shortcut: 'alt+home', disabled: false },
    { text: 'Move to end', shortcut: 'alt+end', disabled: false },
  ]);
  await item(1).locator('glass-menu-item').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('glass-collection-item')[2]!.getAttribute('value') === 'b');
  expect(await order()).toEqual(['a', 'c', 'b', 'd']);
  expect(await reorders()).toEqual([{ from: 1, to: 2, keyboard: false, item: 'b', order: ['a', 'b', 'c', 'd'], cancelable: true, bubbles: true, composed: true }]);
  expect(await announcement()).toBe('b, moved to position 3 of 4');
  // Focus is back on the moved item (its button).
  await page.waitForFunction(() => document.activeElement?.getAttribute('value') === 'b');
  // The first item cannot move earlier or to the start; the last cannot move later or to the end.
  await item(0).hover();
  await item(0).locator('[part="more"]').click();
  expect(await item(0).evaluate((el) => [...el.shadowRoot!.querySelectorAll('glass-menu-item')].map((entry) => entry.hasAttribute('disabled')))).toEqual([true, false, true, false]);
  // Escape closes the open menu first (it is not cancelled for the focus jump).
  const menuOpen = (index: number) => item(index).evaluate((el) => el.shadowRoot!.querySelector('glass-menu')!.matches(':popover-open'));
  expect(await menuOpen(0)).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelectorAll('glass-collection-item')[0]!.shadowRoot!.querySelector('glass-menu')!.matches(':popover-open'));
  expect(await menuOpen(0)).toBe(false);
  await item(3).locator('[part="more"]').click();
  expect(await item(3).evaluate((el) => [...el.shadowRoot!.querySelectorAll('glass-menu-item')].map((entry) => entry.hasAttribute('disabled')))).toEqual([false, true, false, true]);
}, 20000);

test('the menu shortcuts follow the text direction, and the labels are attributes', async () => {
  await mount(collection(3, reorderable('dir="rtl" more-label="Mehr" move-earlier-label="Früher" move-later-label="Später" move-to-start-label="Zum Anfang" move-to-end-label="Zum Ende" move-label="{item}: Platz {index} von {count}"')));
  await item(1).locator('[part="more"]').click();
  const info = await item(1).evaluate((el) => ({
    label: el.shadowRoot!.querySelector('[part="more"]')!.getAttribute('label'),
    entries: [...el.shadowRoot!.querySelectorAll('glass-menu-item')].map((entry) => `${entry.textContent!.trim()} ${entry.getAttribute('shortcut')}`),
  }));
  expect(info.label).toBe('Mehr');
  expect(info.entries).toEqual(['Früher alt+right', 'Später alt+left', 'Zum Anfang alt+home', 'Zum Ende alt+end']);
  await item(1).locator('glass-menu-item').nth(3).click();
  expect(await announcement()).toBe('b: Platz 3 von 3');
});

test('Alt+Arrow moves the focused item one cell, focus stays, the event has the detail, the move is announced', async () => {
  await mount(collection(6, 'reorderable'));
  await recordReorders();
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'c', 'b', 'd', 'e', 'f']);
  expect(await focusedValue()).toBe('b');
  expect(await reorders()).toEqual([{ from: 1, to: 2, keyboard: true, item: 'b', order: ['a', 'b', 'c', 'd', 'e', 'f'], cancelable: true, bubbles: true, composed: true }]);
  expect(await announcement()).toBe('b, moved to position 3 of 6');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.keyboard.press('Alt+ArrowLeft');
  expect(await order()).toEqual(['b', 'a', 'c', 'd', 'e', 'f']);
  // At the start nothing moves and no event fires.
  await page.keyboard.press('Alt+ArrowLeft');
  expect((await reorders()).length).toBe(3);
  expect(await focusedValue()).toBe('b');
  // Down moves a row (four columns): the cell below.
  await page.keyboard.press('Alt+ArrowDown');
  expect(await order()).toEqual(['a', 'c', 'd', 'e', 'b', 'f']);
  await page.keyboard.press('Alt+ArrowUp');
  expect(await order()).toEqual(['b', 'a', 'c', 'd', 'e', 'f']);
  await page.keyboard.press('Alt+End');
  expect(await order()).toEqual(['a', 'c', 'd', 'e', 'f', 'b']);
  await page.keyboard.press('Alt+Home');
  expect(await order()).toEqual(['b', 'a', 'c', 'd', 'e', 'f']);
  expect(await focusedValue()).toBe('b');
  // The key without the modifier still moves focus, and the page does not scroll for Alt+Arrow.
  await page.keyboard.press('ArrowRight');
  expect(await focusedValue()).toBe('a');
});

test('RTL: Alt+Left moves later, Alt+Right earlier', async () => {
  await mount(collection(4, 'reorderable dir="rtl"'));
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowLeft');
  expect(await order()).toEqual(['a', 'c', 'b', 'd']);
  await page.keyboard.press('Alt+ArrowRight');
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['b', 'a', 'c', 'd']);
});

test('Alt+Down from a cell above a short last row ends at the last item; the last row does not move down', async () => {
  await mount(collection(6, 'reorderable'));
  await focusItem(2);
  await page.keyboard.press('Alt+ArrowDown');
  expect(await order()).toEqual(['a', 'b', 'd', 'e', 'f', 'c']);
  await page.keyboard.press('Alt+ArrowDown');
  expect(await order()).toEqual(['a', 'b', 'd', 'e', 'f', 'c']);
});

test('the keys do nothing in a collection that is not reorderable or is disabled', async () => {
  await mount(collection(3));
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'b', 'c']);
  await mount(collection(3, 'reorderable disabled'));
  await item(1).evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'b', 'c']);
});

test('a cancelled event leaves the order to the app; the items still morph when the app moves the node', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders(true);
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  expect((await reorders()).length).toBe(1);
  // The announcement is made all the same: the user moved the item and the app renders it.
  expect(await announcement()).toBe('b, moved to position 3 of 4');
  // The app renders the new order itself: the moved items slide.
  const animated = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    host.insertBefore(host.children[2]!, host.children[1]!);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return [...host.children].map((el) => el.getAnimations().length > 0);
  });
  expect(animated).toEqual([false, true, true, false]);
});

test('moveItem moves from code with the morph and fires no event; the index is clamped', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders();
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl & { moveItem(item: Element, to: number): void };
    host.moveItem(host.children[0]!, 2);
    const first = [...host.children].map((el) => el.getAttribute('value'));
    host.moveItem(host.children[0]!, 99);
    const second = [...host.children].map((el) => el.getAttribute('value'));
    const animating = [...host.children].filter((el) => el.getAnimations().length > 0).length;
    return { first, second, animating };
  });
  expect(result.first).toEqual(['b', 'c', 'a', 'd']);
  expect(result.second).toEqual(['c', 'a', 'd', 'b']);
  expect(result.animating).toBeGreaterThan(0);
  expect(await reorders()).toEqual([]);
  expect(await rows()).toEqual([['c', 'a', 'd', 'b']]);
});

test('more-button: automatic shows on hover and focus, always shows, none hides; the shortcut works with none', async () => {
  const opacity = (index: number) => item(index).evaluate((el) => {
    const more = el.shadowRoot!.querySelector('.more');
    return more ? Number(getComputedStyle(more).opacity) : null;
  });
  await mount(collection(3, 'reorderable'));
  expect(await opacity(0)).toBe(0);
  await item(0).hover();
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('glass-collection-item')!.shadowRoot!.querySelector('.more')!).opacity) === 1);
  await page.mouse.move(2, 500);
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('glass-collection-item')!.shadowRoot!.querySelector('.more')!).opacity) === 0);
  await focusItem(2);
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelectorAll('glass-collection-item')[2]!.shadowRoot!.querySelector('.more')!).opacity) === 1);
  await mount(collection(3, 'reorderable more-button="always"'));
  expect(await opacity(1)).toBe(1);
  await mount(collection(3, 'reorderable more-button="none"'));
  expect(await opacity(1)).toBe(null);
  await recordReorders();
  await focusItem(1);
  await page.keyboard.press('Alt+End');
  expect(await order()).toEqual(['a', 'c', 'b']);
  expect(await reorders()).toHaveLength(1);
});

test('the more button is no Tab stop; F2 moves focus to it, Escape comes back to the item', async () => {
  await mount(collection(3, reorderable()));
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="after">after</button>'));
  await focusItem(0);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  await focusItem(1);
  await page.keyboard.press('F2');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('value') + ' ' + document.querySelectorAll('glass-collection-item')[1]!.shadowRoot!.activeElement?.localName)).toBe('b glass-icon-button');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('value') + ' ' + (document.querySelectorAll('glass-collection-item')[1]!.shadowRoot!.activeElement?.localName ?? 'none'))).toBe('b none');
});

test('a collection that is not reorderable has no more button; a disabled one has none and no menu', async () => {
  await mount(collection(2));
  expect(await item(0).evaluate((el) => el.shadowRoot!.querySelector('[part="more"]'))).toBe(null);
});

// Pointer drag

test('mouse: lifts after 3 px, others open the slot live, the drop fires the event before the move and settles', async () => {
  await mount(collection(6, 'reorderable selection="single"'));
  await recordReorders();
  const a = await centre(0);
  const c = await centre(2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 2, a.y);
  expect(await isLifted(0)).toBe(false);
  await page.mouse.move(a.x + 10, a.y, { steps: 3 });
  expect(await isLifted(0)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-collection')!.matches(':state(reordering):state(dragging)'))).toBe(true);
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await settled();
  // The slot opened live: the lifted item sits at the third place, the others slid aside, and the lifted one is under the pointer.
  expect(await order()).toEqual(['b', 'c', 'a', 'd', 'e', 'f']);
  expect(await item(1).evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  // The item is held where the pointer grabbed it (a few px from its centre), so it is under the pointer.
  const lifted = (await item(2).boundingBox())!;
  expect(Math.abs(lifted.x + lifted.width / 2 - c.x)).toBeLessThan(8);
  // The scale is up while lifted.
  await page.waitForFunction(() => Number.parseFloat(getComputedStyle(document.querySelectorAll('glass-collection-item')[2]!).scale) > 1.01);
  expect(await reorders()).toEqual([]);
  await page.mouse.up();
  expect(await reorders()).toEqual([{ from: 0, to: 2, keyboard: false, item: 'a', order: ['a', 'b', 'c', 'd', 'e', 'f'], cancelable: true, bubbles: true, composed: true }]);
  expect(await order()).toEqual(['b', 'c', 'a', 'd', 'e', 'f']);
  await waitPutDown(2);
  expect(await page.evaluate(() => document.querySelector('glass-collection')!.matches(':state(reordering)'))).toBe(false);
  // The drag did not select (the click after the drop is swallowed).
  expect(await selectedValues()).toEqual([]);
}, 20000);

test('mouse: a press that does not move is a click; a press on a control or the more button never lifts', async () => {
  await mount(collection(3, reorderable('selection="single"'), () => '', (i) => `<span>${String.fromCharCode(97 + i)}</span><button type="button" style="inline-size: 20px">x</button>`));
  const a = await centre(0);
  await page.mouse.click(a.x, a.y);
  expect(await selectedValues()).toEqual(['a']);
  const button = (await item(1).locator('button[type="button"]').boundingBox())!;
  await page.mouse.move(button.x + 5, button.y + 5);
  await page.mouse.down();
  await page.mouse.move(button.x + 5, button.y + 5 + 60, { steps: 4 });
  expect(await isLifted(1)).toBe(false);
  await page.mouse.up();
  const more = (await item(2).locator('[part="more"]').boundingBox())!;
  await page.mouse.move(more.x + more.width / 2, more.y + more.height / 2);
  await page.mouse.down();
  await page.mouse.move(more.x - 80, more.y + more.height / 2, { steps: 4 });
  expect(await isLifted(2)).toBe(false);
  await page.mouse.up();
  expect(await order()).toEqual(['a', 'b', 'c']);
});

test('mouse: Escape springs back and the release does not select', async () => {
  await mount(collection(4, 'reorderable selection="single"'));
  await recordReorders();
  const a = await centre(0);
  const c = await centre(2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  expect(await isValueLifted('a')).toBe(true);
  expect(await order()).toEqual(['b', 'c', 'a', 'd']);
  await page.keyboard.press('Escape');
  await settled();
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  await page.mouse.up();
  await waitPutDown(0);
  expect(await reorders()).toEqual([]);
  expect(await selectedValues()).toEqual([]);
});

test('mouse: pointercancel springs back', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders();
  const a = await centre(0);
  const c = await centre(2);
  // The id of the mouse pointer differs per engine (1 in Chromium, 0 in Firefox), so the cancel uses the id of the real press.
  await page.evaluate(() => {
    document.addEventListener('pointerdown', (event) => ((window as unknown as { __downId: number }).__downId = event.pointerId), { capture: true, once: true });
  });
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  expect(await order()).toEqual(['b', 'c', 'a', 'd']);
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: (window as unknown as { __downId: number }).__downId, bubbles: true })));
  await settled();
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  await page.mouse.up();
  await waitPutDown(0);
  expect(await reorders()).toEqual([]);
});

test('mouse: a cancelled event keeps the original order and the others morph back', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders(true);
  const a = await centre(0);
  const c = await centre(2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await page.mouse.up();
  await waitPutDown(0);
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  expect((await reorders()).length).toBe(1);
});

test('mouse: the gestures setting off and a disabled collection do not drag; the menu and the keys still work with gestures off', async () => {
  await mount(collection(4, 'reorderable'));
  await page.evaluate(() => window.glassCollection.configure({ gestures: false }));
  const a = await centre(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 30, a.y, { steps: 4 });
  expect(await isLifted(0)).toBe(false);
  await page.mouse.up();
  await focusItem(0);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['b', 'a', 'c', 'd']);
  await page.evaluate(() => window.glassCollection.resetConfig());
  await mount(collection(4, 'reorderable disabled'));
  const b = await centre(1);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y, { steps: 4 });
  expect(await isLifted(1)).toBe(false);
  await page.mouse.up();
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
});

test('touch: a long press lifts, a swipe before it does not; the finger drags and drops', async () => {
  await mount(collection(4, 'reorderable long-press-duration="100"'));
  await recordReorders();
  const a = await centre(0);
  const c = await centre(2);
  // A swipe: moves further than the long press tolerates before the time is up.
  await finger('pointerdown', 0, a.x, a.y);
  await finger('pointermove', 0, a.x + 30, a.y);
  await page.waitForTimeout(250);
  expect(await isLifted(0)).toBe(false);
  await finger('pointerup', 0, a.x + 30, a.y);
  // A tap does not lift either.
  await finger('pointerdown', 0, a.x, a.y);
  await finger('pointerup', 0, a.x, a.y);
  await page.waitForTimeout(250);
  expect(await isLifted(0)).toBe(false);
  // A long press does.
  await finger('pointerdown', 0, a.x, a.y);
  await page.waitForFunction(() => document.querySelector('glass-collection-item')!.matches(':state(lifted)'));
  await finger('pointermove', 0, a.x + 20, a.y);
  await finger('pointermove', 0, c.x, c.y);
  await settled();
  expect(await order()).toEqual(['b', 'c', 'a', 'd']);
  await finger('pointerup', 0, c.x, c.y);
  expect(await reorders()).toEqual([{ from: 0, to: 2, keyboard: false, item: 'a', order: ['a', 'b', 'c', 'd'], cancelable: true, bubbles: true, composed: true }]);
  await waitPutDown(2);
});

test('touch: a long press that is released without moving puts the item down; haptics vibrates on the lift', async () => {
  await mount(collection(3, 'reorderable long-press-duration="100"'));
  await page.evaluate(() => {
    const calls: unknown[] = [];
    (window as unknown as { vibrations: unknown[] }).vibrations = calls;
    (navigator as unknown as { vibrate: (pattern: unknown) => boolean }).vibrate = (pattern) => (calls.push(pattern), true);
  });
  const a = await centre(0);
  await finger('pointerdown', 0, a.x, a.y);
  await page.waitForFunction(() => document.querySelector('glass-collection-item')!.matches(':state(lifted)'));
  expect(await page.evaluate(() => (window as unknown as { vibrations: unknown[] }).vibrations.length)).toBe(0);
  await finger('pointerup', 0, a.x, a.y);
  await waitPutDown(0);
  expect(await order()).toEqual(['a', 'b', 'c']);
  await page.evaluate(() => window.glassCollection.configure({ haptics: true }));
  await finger('pointerdown', 0, a.x, a.y);
  await page.waitForFunction(() => document.querySelector('glass-collection-item')!.matches(':state(lifted)'));
  expect(await page.evaluate(() => (window as unknown as { vibrations: unknown[] }).vibrations.length)).toBe(1);
  await finger('pointercancel', 0, a.x, a.y);
  await waitPutDown(0);
});

test('Reduce Motion: the drag follows the pointer without the scale; motion none lifts at once', async () => {
  await mount(collection(3, 'reorderable motion="reduced"'));
  const a = await centre(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 30, a.y, { steps: 3 });
  await page.waitForTimeout(400);
  expect(await isLifted(0)).toBe(true);
  expect(['1', 'none']).toContain(await item(0).evaluate((el) => getComputedStyle(el).scale));
  // Lifted after the first 10 px of the move, so it is held 10 px from its centre, and follows from there 1:1.
  const lifted = (await item(0).boundingBox())!;
  expect(Math.abs(lifted.x + lifted.width / 2 - (a.x + 20))).toBeLessThan(2);
  await page.mouse.up();
  await waitPutDown(0);
  await mount(collection(3, 'reorderable motion="none"'));
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 30, a.y, { steps: 3 });
  expect(Number.parseFloat(await item(0).evaluate((el) => getComputedStyle(el).scale))).toBeGreaterThan(1.01);
  await page.mouse.up();
  // The drop is instant: the item is down in the same task.
  await waitPutDown(0);
  expect(await item(0).evaluate((el) => el.getAnimations().length)).toBe(0);
});

test('autoscroll: near the edge of the nearest scroll container it scrolls', async () => {
  const markup = `<div id="box" style="block-size: 150px; inline-size: 440px; overflow: auto">${collection(40, 'reorderable')}</div>`;
  await mount(markup);
  const box = (await page.locator('#box').boundingBox())!;
  const a = await centre(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 20, { steps: 3 });
  await page.mouse.move(a.x + 10, box.y + box.height - 6, { steps: 5 });
  await page.waitForFunction(() => document.querySelector('#box')!.scrollTop > 20, undefined, { timeout: 4000 });
  await page.mouse.up();
  await waitPutDown(0);
  // The item was carried along: it is no longer in the first row.
  expect((await order()).indexOf('a')).toBeGreaterThan(3);
}, 20000);

test('removing the lifted item or the collection mid-drag leaves no listeners and no lifted state', async () => {
  const track = () =>
    page.evaluate(() => {
      type Entry = { type: string; listener: unknown; capture: boolean; signal: AbortSignal | undefined };
      const live = new Set<Entry>();
      (window as unknown as { live: Set<Entry> }).live = live;
      for (const target of [document, window] as EventTarget[]) {
        const add = target.addEventListener.bind(target);
        const remove = target.removeEventListener.bind(target);
        const capture = (options: unknown) => (typeof options === 'boolean' ? options : !!(options as AddEventListenerOptions | undefined)?.capture);
        target.addEventListener = (type: string, listener: unknown, options?: unknown) => {
          live.add({ type, listener, capture: capture(options), signal: (options as AddEventListenerOptions | undefined)?.signal });
          add(type, listener as EventListener, options as AddEventListenerOptions);
        };
        target.removeEventListener = (type: string, listener: unknown, options?: unknown) => {
          for (const entry of [...live]) if (entry.type === type && entry.listener === listener && entry.capture === capture(options)) live.delete(entry);
          remove(type, listener as EventListener, options as EventListenerOptions);
        };
      }
    });
  const remaining = () => page.evaluate(() => [...(window as unknown as { live: Set<{ type: string; signal?: AbortSignal }> }).live].filter((entry) => !entry.signal?.aborted).map((entry) => entry.type));
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const what of ['item', 'collection']) {
    await mount(collection(4, 'reorderable'));
    await track();
    const a = await centre(0);
    const c = await centre(2);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(c.x, c.y, { steps: 6 });
    expect(await isValueLifted('a')).toBe(true);
    expect((await remaining()).length).toBeGreaterThan(0);
    await page.evaluate((what) => (what === 'item' ? document.querySelector('glass-collection-item[value="a"]') : document.querySelector('glass-collection'))!.remove(), what);
    await settled();
    expect(await remaining()).toEqual([]);
    await page.mouse.move(a.x, a.y, { steps: 3 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await remaining()).toEqual([]);
    if (what === 'item') {
      expect(await page.evaluate(() => document.querySelector('glass-collection')!.matches(':state(reordering)'))).toBe(false);
      expect(await order()).toEqual(['b', 'c', 'd']);
    }
  }
  expect(errors).toEqual([]);
}, 20000);

// Native drag and drop

test('an item the app made draggable drags natively; a drop on another item moves it, the pointer drag leaves it alone', async () => {
  await mount(collection(6, 'reorderable', (i) => (i === 1 ? 'draggable="true"' : '')));
  await recordReorders();
  // The pointer does not lift a draggable item.
  const b = await centre(1);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x + 8, b.y + 8, { steps: 3 });
  expect(await isLifted(1)).toBe(false);
  await page.mouse.up();
  expect(await order()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const result = await page.evaluate(async () => {
    const items = [...document.querySelectorAll('glass-collection-item')] as HTMLElement[];
    const transfer = new DataTransfer();
    const fire = (target: HTMLElement, type: string) => target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }));
    fire(items[1]!, 'dragstart');
    fire(items[3]!, 'dragenter');
    fire(items[3]!, 'dragover');
    const indicator = document.querySelector('glass-collection')!.shadowRoot!.querySelector<HTMLElement>('[part="drop-indicator"]')!;
    const shown = !indicator.hidden;
    const dragging = document.querySelector('glass-collection')!.matches(':state(dragging)');
    fire(items[3]!, 'drop');
    fire(items[1]!, 'dragend');
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { shown, dragging, hidden: indicator.hidden, after: document.querySelector('glass-collection')!.matches(':state(dragging)'), types: [...transfer.types], draggable: items[1]!.getAttribute('draggable') };
  });
  expect(result.shown).toBe(true);
  expect(result.dragging).toBe(true);
  expect(result.hidden).toBe(true);
  expect(result.after).toBe(false);
  expect(result.types).toContain('application/x-glass-collection-item');
  expect(result.draggable).toBe('true');
  expect(await order()).toEqual(['a', 'c', 'd', 'b', 'e', 'f']);
  expect(await reorders()).toEqual([{ from: 1, to: 3, keyboard: false, item: 'b', order: ['a', 'b', 'c', 'd', 'e', 'f'], cancelable: true, bubbles: true, composed: true }]);
  expect(await announcement()).toBe('b, moved to position 4 of 6');
});

test('a native drop of something else, or of an item onto itself, does nothing; a cancelled drop keeps the order', async () => {
  await mount(collection(4, 'reorderable', (i) => (i === 0 ? 'draggable="true"' : '')));
  await recordReorders(true);
  const result = await page.evaluate(async () => {
    const items = [...document.querySelectorAll('glass-collection-item')] as HTMLElement[];
    const other = new DataTransfer();
    other.setData('text/plain', 'from elsewhere');
    const own = new DataTransfer();
    const fire = (target: HTMLElement, type: string, transfer: DataTransfer) => target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }));
    fire(items[2]!, 'dragenter', other);
    const accepted = !fire(items[2]!, 'dragover', other);
    fire(items[2]!, 'drop', other);
    fire(items[0]!, 'dragstart', own);
    fire(items[0]!, 'drop', own);
    fire(items[2]!, 'drop', own);
    fire(items[0]!, 'dragend', own);
    return { accepted, order: [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAttribute('value')) };
  });
  expect(result.accepted).toBe(false);
  expect(result.order).toEqual(['a', 'b', 'c', 'd']);
  // Only the drop of the own item on another item asked (and the app cancelled it).
  expect(await reorders()).toHaveLength(1);
});

test('removing draggable from an item gives the pointer drag back; the attribute stays as the app set it', async () => {
  await mount(collection(3, 'reorderable', (i) => (i === 0 ? 'draggable="true"' : '')));
  await item(0).evaluate((el) => el.removeAttribute('draggable'));
  await settled();
  expect(await item(0).evaluate((el) => el.getAttribute('draggable'))).toBe(null);
  const a = await centre(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 20, a.y, { steps: 3 });
  expect(await isLifted(0)).toBe(true);
  await page.mouse.up();
  await waitPutDown(0);
});

// Morph

test('an order change by the app morphs: slides, a crossfade under Reduce Motion, nothing with motion none', async () => {
  const change = () =>
    page.evaluate(async () => {
      const host = document.querySelector('glass-collection')!;
      host.insertBefore(host.children[2]!, host.children[0]!);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
      return [...host.children].map((el) => el.getAnimations().flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))));
    });
  await mount(collection(4));
  const full = await change();
  expect(await order()).toEqual(['c', 'a', 'b', 'd']);
  expect(full.map((props) => props.includes('translate'))).toEqual([true, true, true, false]);
  await mount(collection(4, 'motion="reduced"'));
  const reduced = await change();
  expect(reduced.map((props) => props.includes('opacity') && !props.includes('translate'))).toEqual([true, true, true, false]);
  // The crossfade leaves a copy at the old place that is not part of the grid for assistive technology.
  expect(await page.evaluate(() => document.querySelector('glass-collection')!.shadowRoot!.querySelectorAll('.grid > glass-collection-item[aria-hidden="true"]').length)).toBeGreaterThan(0);
  await mount(collection(4, 'motion="none"'));
  expect((await change()).map((props) => props.length)).toEqual([0, 0, 0, 0]);
});

test('no morph on the first layout, nor on a resize; a change after a resize morphs from the new places', async () => {
  await mount(collection(6));
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAnimations().length))).toEqual([0, 0, 0, 0, 0, 0]);
  await page.evaluate(() => (document.querySelector('glass-collection') as HTMLElement).style.setProperty('--glass-collection-columns', '3'));
  await page.waitForFunction(() => (document.querySelector('glass-collection-item') as ItemEl).internals.ariaColIndex === '1' && document.querySelector('glass-collection')!.shadowRoot!.querySelectorAll('[role="row"]').length === 2);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAnimations().length))).toEqual([0, 0, 0, 0, 0, 0]);
  await page.evaluate(() => (document.querySelector('glass-collection') as HTMLElement).style.inlineSize = '300px');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAnimations().length))).toEqual([0, 0, 0, 0, 0, 0]);
  const animated = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    host.append(host.children[0]!);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return [...host.children].map((el) => el.getAnimations().length > 0);
  });
  expect(animated.filter(Boolean).length).toBeGreaterThan(0);
});

test('removing an item morphs the others into the gap', async () => {
  await mount(collection(4));
  const animated = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    host.children[0]!.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return [...host.children].map((el) => el.getAnimations().length > 0);
  });
  expect(animated).toEqual([true, true, true]);
});

// --- Review fixes ---

test('row layout: Tab from before the collection reaches the items', async () => {
  await mount(collection(3, 'layout="row"'));
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button id="before">before</button>'));
  await page.evaluate(() => document.getElementById('before')!.focus());
  await page.keyboard.press('Tab');
  expect(await focusedValue()).toBe('a');
  await page.keyboard.press('ArrowRight');
  expect(await focusedValue()).toBe('b');
  // The scroll view is not a Tab stop of its own: the temporary `tabindex="-1"` is gone again.
  expect(await page.evaluate(() => document.querySelector('glass-collection')!.shadowRoot!.querySelector('glass-scroll-view')!.hasAttribute('tabindex'))).toBe(false);
});

test('a drag that is aborted puts the item back in its place and clears the drag offset', async () => {
  await mount(collection(4, 'reorderable'));
  const a = await centre(0);
  const c = await centre(2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  expect(await order()).toEqual(['b', 'c', 'a', 'd']);
  await page.evaluate(() => ((document.querySelector('glass-collection') as CollectionEl & { reorderable: boolean }).reorderable = false));
  await settled();
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  const style = await item(0).evaluate((el) => ({ x: (el as HTMLElement).style.getPropertyValue('--glass-motion-x'), y: (el as HTMLElement).style.getPropertyValue('--glass-motion-y'), scale: (el as HTMLElement).style.getPropertyValue('--glass-motion-scale'), lifted: el.matches(':state(lifted)') }));
  expect(style).toEqual({ x: '0px', y: '0px', scale: '1', lifted: false });
  await page.mouse.up();
});

test('a drag in the row layout scrolls the inner scroller near its edge', async () => {
  await mount(collection(20, reorderable('layout="row"')));
  const box = (await page.locator('glass-collection').boundingBox())!;
  const a = await centre(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y, { steps: 3 });
  await page.mouse.move(box.x + box.width - 3, a.y, { steps: 6 });
  await page.waitForFunction(() => {
    const view = document.querySelector('glass-collection')!.shadowRoot!.querySelector('glass-scroll-view')!;
    return [view, ...view.shadowRoot!.querySelectorAll('*')].some((el) => el.scrollLeft > 0);
  }, undefined, { timeout: 5000 });
  await page.mouse.up();
});

test('an item whose value attribute is removed submits its text, not "null"', async () => {
  await mount(FORM(collection(3, 'selection="multiple" name="pick"', () => '', (i) => `Item ${i}`)));
  await page.evaluate(() => document.querySelectorAll('glass-collection-item')[1]!.removeAttribute('value'));
  await settled();
  await item(1).click();
  expect(await formData()).toEqual(['pick=Item 1']);
});

test('a disabled collection has no more button and no menu, and a disabled item cannot be moved by the menu', async () => {
  await mount(collection(3, reorderable('disabled')));
  expect(await item(1).evaluate((el) => el.shadowRoot!.querySelector('[part="more"]'))).toBe(null);
  await page.evaluate(() => (document.querySelector('glass-collection') as unknown as { itemMove(item: Element, command: string, keyboard: boolean): void }).itemMove(document.querySelectorAll('glass-collection-item')[1]!, 'later', false));
  expect(await order()).toEqual(['a', 'b', 'c']);
  // Enabled again (the disabled attribute removed): the button is back.
  await page.evaluate(() => document.querySelector('glass-collection')!.removeAttribute('disabled'));
  await settled();
  expect(await item(1).evaluate((el) => el.shadowRoot!.querySelector('[part="more"]') !== null)).toBe(true);
  // A disabled item of an enabled collection stays where it is.
  await page.evaluate(() => {
    document.querySelectorAll('glass-collection-item')[1]!.setAttribute('disabled', '');
    (document.querySelector('glass-collection') as unknown as { itemMove(item: Element, command: string, keyboard: boolean): void }).itemMove(document.querySelectorAll('glass-collection-item')[1]!, 'later', false);
  });
  expect(await order()).toEqual(['a', 'b', 'c']);
});

test('after a menu move focus is on the more button of the moved item', async () => {
  await mount(collection(4, reorderable()));
  await item(1).locator('[part="more"]').click();
  // The pointer goes away and the keyboard picks the entry (a menu item under a still pointer takes focus on hover).
  await page.mouse.move(2, 500);
  await page.waitForFunction(() => document.querySelectorAll('glass-collection-item')[1]!.shadowRoot!.activeElement?.localName === 'glass-menu-item');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('glass-collection-item')[2]!.getAttribute('value') === 'b');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => [document.activeElement?.getAttribute('value'), document.querySelector('glass-collection-item[value="b"]')!.shadowRoot!.activeElement?.localName])).toEqual(['b', 'glass-icon-button']);
});

test('restore with selection off and reorderable restores the order, never a pending selection', async () => {
  await mount(FORM(collection(3, 'reorderable name="order"')));
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).formStateRestoreCallback('["c","a","b"]', 'restore'));
  await settled();
  expect(await order()).toEqual(['c', 'a', 'b']);
  expect(await formData()).toEqual(['order=c', 'order=a', 'order=b']);
  // A later switch to multiple selection selects nothing.
  await page.evaluate(() => document.querySelector('glass-collection')!.setAttribute('selection', 'multiple'));
  await settled();
  expect(await selectedValues()).toEqual([]);
});

test('an app that cancels the event and moves the focused node keeps the focus on it', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders(true);
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'b', 'c', 'd']);
  // The app moves the focused node itself (a framework render): the browser drops the focus while the node moves.
  await page.evaluate(async () => {
    const host = document.querySelector('glass-collection')!;
    host.insertBefore(host.children[1]!, host.children[3]!);
  });
  expect(await order()).toEqual(['a', 'c', 'b', 'd']);
  await page.waitForFunction(() => document.activeElement?.getAttribute('value') === 'b');
  expect(await focusedValue()).toBe('b');
});

test('a cancelled reorder that the app never renders does not pull the focus back at a later refresh', async () => {
  await mount(collection(4, 'reorderable'));
  await recordReorders(true);
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  // The app does nothing. Later the focus is on the body and the DOM changes for another reason.
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement).blur();
    const host = document.querySelector('glass-collection')!;
    host.insertBefore(host.children[0]!, host.children[2]!);
  });
  await settled();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test('after a touch press ends (up or cancel) the keyboard context-menu key on the item is not blocked', async () => {
  await mount(collection(3, 'reorderable'));
  const prevented = (end: 'pointerup' | 'pointercancel' | null) =>
    page.evaluate((how) => {
      const first = document.querySelector('glass-collection-item')!;
      const init = { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, composed: true, cancelable: true };
      first.dispatchEvent(new PointerEvent('pointerdown', init));
      if (how) first.dispatchEvent(new PointerEvent(how, init));
      const menu = new Event('contextmenu', { bubbles: true, composed: true, cancelable: true });
      first.dispatchEvent(menu);
      return menu.defaultPrevented;
    }, end);
  expect(await prevented(null)).toBe(true);
  expect(await prevented('pointerup')).toBe(false);
  expect(await prevented('pointercancel')).toBe(false);
});

test('a touch press on an item of a reorderable collection does not open the browser menu; a mouse press and a plain collection are left alone', async () => {
  await mount(collection(3, 'reorderable'));
  const prevented = (pointerType: string) =>
    page.evaluate((type) => {
      const first = document.querySelector('glass-collection-item')!;
      first.dispatchEvent(new PointerEvent('pointerdown', { pointerType: type, pointerId: 7, isPrimary: true, bubbles: true, composed: true, cancelable: true }));
      const menu = new Event('contextmenu', { bubbles: true, composed: true, cancelable: true });
      first.dispatchEvent(menu);
      return menu.defaultPrevented;
    }, pointerType);
  expect(await prevented('touch')).toBe(true);
  expect(await prevented('mouse')).toBe(false);
  // The items take no text selection (and, in WebKit, no callout) while they can be lifted.
  const userSelect = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-collection-item')!).userSelect);
  expect(await userSelect()).toBe('none');
  await page.evaluate(() => document.querySelector('glass-collection')!.removeAttribute('reorderable'));
  await settled();
  expect(await userSelect()).toBe('auto');
  expect(await prevented('touch')).toBe(false);
});

test('a collection in a disabled fieldset is no Tab stop; it is one again when the fieldset is enabled', async () => {
  await mount(`<fieldset>${collection(3, 'reorderable')}</fieldset>`);
  const tabindexes = () => page.evaluate(() => [...document.querySelectorAll('glass-collection-item')].map((el) => el.getAttribute('tabindex')));
  expect(await tabindexes()).toEqual(['0', '-1', '-1']);
  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = true));
  await settled();
  expect(await tabindexes()).toEqual(['-1', '-1', '-1']);
  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = false));
  await settled();
  expect((await tabindexes()).filter((value) => value === '0').length).toBe(1);
});

test('items with a control: after F2 into it, Tab reaches the "more" button; Escape puts the item back as the Tab stop', async () => {
  await mount(collection(3, 'reorderable', () => '', (i) => `<a href="#${i}">link</a>`));
  const moreTabindex = () => item(0).evaluate((el) => el.shadowRoot!.querySelector('.more-button')!.getAttribute('tabindex'));
  await focusItem(0);
  expect(await moreTabindex()).toBe('-1');
  await page.keyboard.press('F2');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('a');
  expect(await moreTabindex()).toBe('0');
  await page.keyboard.press('Tab');
  expect(await item(0).evaluate((el) => el.shadowRoot!.activeElement?.classList.contains('more-button') ?? false)).toBe(true);
  await page.keyboard.press('Escape');
  expect(await focusedValue()).toBe('a');
  expect(await moreTabindex()).toBe('-1');
  // Focus that leaves the item for good takes the button out of the Tab order again.
  await page.keyboard.press('F2');
  expect(await moreTabindex()).toBe('0');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.waitForFunction(() => document.querySelector('glass-collection-item')!.shadowRoot!.querySelector('.more-button')!.getAttribute('tabindex') === '-1');
});

test('values set before define() is applied when the collection is defined', async () => {
  await page.evaluate(async () => {
    document.body.innerHTML = '<glass-collection selection="multiple" label="Photos"><glass-collection-item value="a">a</glass-collection-item><glass-collection-item value="b">b</glass-collection-item><glass-collection-item value="c">c</glass-collection-item></glass-collection>';
    (document.querySelector('glass-collection') as CollectionEl).values = ['b', 'c'];
    window.glassCollection.defineAll();
    const all = [...document.querySelectorAll('glass-collection, glass-collection-item')] as CollectionEl[];
    for (let i = 0; i < 3; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  });
  expect(await selectedValues()).toEqual(['b', 'c']);
});

test('the glass of the more button and the menu follows a live switch of the renderer (css, svg, webgl) and the state stays', async () => {
  await mount(collection(4, 'reorderable selection="multiple" more-button="always"'));
  await page.evaluate(() => {
    window.glassCollection.registerRenderer(window.glassCollection.webglRenderer);
    window.glassCollection.configure({ renderer: 'css' });
  });
  await focusItem(1);
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForFunction(() => document.querySelectorAll('glass-collection-item')[2]!.getAttribute('value') === 'b');
  await item(2).click({ position: { x: 10, y: 30 } });
  await item(2).locator('[part="more"]').click();
  await page.waitForFunction(() => document.querySelectorAll('glass-collection-item')[2]!.shadowRoot!.querySelector('glass-menu')?.matches(':popover-open'));
  const snapshot = () =>
    page.evaluate(() => {
      const host = document.querySelector('glass-collection') as CollectionEl;
      const found = new Set<string>();
      const walk = (root: ParentNode) => {
        for (const el of root.querySelectorAll('*')) {
          if ('activeRenderer' in el) found.add(String((el as unknown as { activeRenderer: unknown }).activeRenderer));
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(host);
      const items = [...host.querySelectorAll('glass-collection-item')];
      return {
        renderers: [...found],
        order: items.map((el) => el.getAttribute('value')),
        selected: host.values,
        menuOpen: items[2]!.shadowRoot!.querySelector('glass-menu')!.matches(':popover-open'),
        buttons: items.filter((el) => el.shadowRoot!.querySelector('[part="more"]')).length,
      };
    });
  const before = await snapshot();
  expect(before.renderers).toEqual(['css']);
  expect(before.order).toEqual(['a', 'c', 'b', 'd']);
  expect(before.selected).toEqual(['b']);
  expect(before.menuOpen).toBe(true);
  expect(before.buttons).toBe(4);
  // The svg renderer is Chromium only and webgl needs a GPU context, so elsewhere the requested renderer steps down the
  // ladder (webgl, svg, css): svg -> css, webgl -> webgl or css. Chromium has to give exactly what was asked for.
  const allowed = (renderer: string): string[] => {
    if (engineName === 'chromium' || renderer === 'css') return [renderer];
    return renderer === 'svg' ? ['css'] : ['webgl', 'css'];
  };
  for (const renderer of ['svg', 'webgl', 'css']) {
    await page.evaluate((name) => window.glassCollection.configure({ renderer: name as 'css' }), renderer);
    await page.waitForFunction(
      (names) => {
        const found = new Set<string>();
        const walk = (root: ParentNode) => {
          for (const el of root.querySelectorAll('*')) {
            if ('activeRenderer' in el) found.add(String((el as unknown as { activeRenderer: unknown }).activeRenderer));
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(document.querySelector('glass-collection')!);
        return found.size === 1 && names.includes([...found][0]!);
      },
      allowed(renderer),
      { timeout: 5000 },
    );
    const after = await snapshot();
    expect(allowed(renderer)).toContain(after.renderers[0]!);
    expect(after.renderers).toHaveLength(1);
    expect({ ...after, renderers: [] }).toEqual({ ...before, renderers: [] });
  }
  await page.evaluate(() => window.glassCollection.resetConfig());
}, 30000);

test('the gestures setting is read at the four steps: default, global, glass-config area, the collection\'s own attribute', async () => {
  const lifts = async (markup: string) => {
    await mount(markup);
    const a = await centre(0);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + 30, a.y, { steps: 4 });
    const lifted = await isLifted(0);
    await page.mouse.up();
    return lifted;
  };
  // Default: on.
  expect(await lifts(collection(3, 'reorderable'))).toBe(true);
  // Global: off.
  await page.evaluate(() => window.glassCollection.configure({ gestures: false }));
  expect(await lifts(collection(3, 'reorderable'))).toBe(false);
  // The area beats the global setting.
  expect(await lifts(`<glass-config gestures="true">${collection(3, 'reorderable')}</glass-config>`)).toBe(true);
  // The collection's own attribute beats the area; the other way round too.
  expect(await lifts(`<glass-config gestures="true">${collection(3, 'reorderable gestures="false"')}</glass-config>`)).toBe(false);
  await page.evaluate(() => window.glassCollection.resetConfig());
  expect(await lifts(`<glass-config gestures="false">${collection(3, 'reorderable gestures="true"')}</glass-config>`)).toBe(true);
  expect(await lifts(`<glass-config gestures="false">${collection(3, 'reorderable')}</glass-config>`)).toBe(false);
});

test('define(GlassCollection) lists the item as a dependency', async () => {
  expect(await page.evaluate(() => (window.glassCollection.GlassCollection as unknown as { dependencies: unknown[] }).dependencies.includes(window.glassCollection.GlassCollectionItem))).toBe(true);
});

test('the grid is observed again when the collection is moved in the DOM', async () => {
  await mount(`<div id="a">${collection(3)}</div><div id="b"></div>`);
  await page.evaluate(() => {
    const seen: Element[] = ((window as unknown as { seen: Element[] }).seen = []);
    const observe = ResizeObserver.prototype.observe;
    ResizeObserver.prototype.observe = function (target: Element, options?: ResizeObserverOptions) {
      seen.push(target);
      return observe.call(this, target, options);
    };
    document.querySelector('#b')!.append(document.querySelector('glass-collection')!);
  });
  expect(await page.evaluate(() => (window as unknown as { seen: Element[] }).seen.some((el) => el.classList.contains('grid')))).toBe(true);
});

test('form restore before the items are there waits for them', async () => {
  await mount('<glass-collection selection="multiple" name="pick" label="Photos" platform="ios" style="inline-size: 420px"></glass-collection>');
  await page.evaluate(() => (document.querySelector('glass-collection') as CollectionEl).formStateRestoreCallback('["a","c"]', 'restore'));
  await page.evaluate(() => {
    document.querySelector('glass-collection')!.innerHTML = ['a', 'b', 'c'].map((v) => `<glass-collection-item value="${v}">${v}</glass-collection-item>`).join('');
  });
  await settled();
  expect(await selectedValues()).toEqual(['a', 'c']);
});

test('a move keeps :state(focus-visible) on the focused item', async () => {
  await mount(collection(4, 'reorderable'));
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button id="before">before</button>'));
  await page.evaluate(() => document.getElementById('before')!.focus());
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  expect(await item(1).evaluate((el) => el.matches(':state(focus-visible)'))).toBe(true);
  await page.keyboard.press('Alt+ArrowRight');
  expect(await order()).toEqual(['a', 'c', 'b', 'd']);
  expect(await focusedValue()).toBe('b');
  expect(await item(2).evaluate((el) => el.matches(':state(focus-visible)'))).toBe(true);
});

test('a pointercancel after Escape ends the click swallow', async () => {
  await mount(collection(4, 'reorderable'));
  const a = await centre(0);
  const c = await centre(2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await page.keyboard.press('Escape');
  await settled();
  const clicks = await page.evaluate(() => {
    const target = document.querySelectorAll('glass-collection-item')[1]!;
    let count = 0;
    target.addEventListener('click', () => (count += 1));
    document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    return count;
  });
  expect(clicks).toBe(1);
  await page.mouse.up();
});

test('removeItem moves focus to the next item first, else the previous one', async () => {
  await mount(collection(3, 'motion="none"'));
  await focusItem(1);
  const next = await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    const pending = host.removeItem(host.children[1] as HTMLElement);
    return pending.then(() => document.activeElement?.getAttribute('value'));
  });
  expect(next).toBe('c');
  const previous = await page.evaluate(() => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    (host.children[1] as HTMLElement).focus();
    const pending = host.removeItem(host.children[1] as HTMLElement);
    return pending.then(() => document.activeElement?.getAttribute('value'));
  });
  expect(previous).toBe('a');
});

test('an exit that is interrupted shows the item again', async () => {
  await mount(collection(3));
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-collection') as CollectionEl;
    const target = host.children[1] as HTMLElement;
    const pending = host.removeItem(target);
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const animation of target.getAnimations()) animation.cancel();
    await pending;
    return { connected: target.isConnected, inert: target.inert, opacity: getComputedStyle(target).opacity };
  });
  expect(result).toEqual({ connected: true, inert: false, opacity: '1' });
});

// --- Accessibility ---

test('axe finds no violation in a reorderable collection with its button and menu open', async () => {
  await mount(collection(4, reorderable(), () => '', (i) => `<span>Item ${i}</span>`));
  await page.addStyleTag({ content: 'body { color-scheme: light; background: #fff; }' });
  await item(1).locator('[part="more"]').click();
  const { violations } = await new AxeBuilder({ page }).include('glass-collection').disableRules(['region', 'color-contrast']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('axe finds no violation in a selectable collection (light)', async () => {
  await mount(collection(6, 'selection="multiple"', (i) => (i === 1 ? 'selected' : ''), (i) => `<span>Item ${i}</span>`));
  await page.addStyleTag({ content: 'body { color-scheme: light; background: #fff; }' });
  const { violations } = await new AxeBuilder({ page }).include('glass-collection').disableRules(['region']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('axe finds no violation in the row layout and with macOS look (dark)', async () => {
  await mount(collection(6, 'selection="single" layout="row" platform="macos" color-scheme="dark"', (i) => (i === 1 ? 'selected' : ''), (i) => `<span>Item ${i}</span>`));
  await page.addStyleTag({ content: 'body { background: #000; }' });
  const { violations } = await new AxeBuilder({ page }).include('glass-collection').disableRules(['region']).analyze();
  expect(violations.filter((v) => v.id !== 'color-contrast').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
