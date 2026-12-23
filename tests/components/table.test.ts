// glass-table (S16): native table semantics, sorting by click and keyboard, the glass-sort event, the announcement, column resize by
// keyboard and pointer, selection (single and multiple) with input and change, the form value, the touch targets and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';
import { forceCoarsePointer } from './coarse-pointer';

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
      lib: { entry: fileURLToPath(new URL('./table-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type TableEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  columns: unknown[];
  rows: unknown[];
  sort: { key: string; direction: string } | null;
  sortKey: string | null;
  sortDirection: string | null;
  selection: string;
  selectedIds: string[];
  columnWidths: Record<string, number>;
  value: string;
  required: boolean;
  disabled: boolean;
  validity: ValidityState;
  checkValidity(): boolean;
  formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
};

const COLUMNS = `[
  { key: 'name', label: 'Name', sortable: true, width: 160 },
  { key: 'size', label: 'Size', sortable: true, align: 'end', width: 80 },
  { key: 'kind', label: 'Kind', width: 120, resizable: false },
]`;
const ROWS = `[
  { id: 'a', cells: { name: 'Item 10', size: 4, kind: 'Doc' } },
  { id: 'b', cells: { name: 'Item 2', size: 2048, kind: 'Folder' } },
  { id: 'c', cells: { name: 'Item 1', size: 12, kind: 'Doc' } },
  { id: 'd', cells: { name: 'Item 3', size: 96, kind: 'Sheet' }, disabled: true },
]`;

/** Defines the tag, sets the page markup and the data, and waits until the table has rendered. */
async function mount(attributes = '', options: { columns?: string; rows?: string; wrapper?: string } = {}) {
  await page.evaluate(
    async ({ attrs, columns, rows, wrapper }) => {
      window.glassTable.defineTable();
      document.body.innerHTML = wrapper.replace('%', `<glass-table label="Files" ${attrs}></glass-table>`);
      const table = document.querySelector('glass-table') as TableEl;
      table.columns = eval(columns);
      table.rows = eval(rows);
      await table.updateComplete;
      // Records the events of the table, in order.
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const type of ['input', 'change', 'glass-sort']) table.addEventListener(type, () => events.push(type));
    },
    { attrs: attributes, columns: options.columns ?? COLUMNS, rows: options.rows ?? ROWS, wrapper: options.wrapper ?? '%' },
  );
}

function settled() {
  return page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await table.updateComplete;
  });
}

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
const clearEvents = () => page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));

/** The text of the first cell of every body row, in order. */
const names = () => page.evaluate(() => [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')!.textContent));

const ariaSort = () =>
  page.evaluate(() => [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('th')].map((th) => th.getAttribute('aria-sort')));

const selectedIds = () => page.evaluate(() => (document.querySelector('glass-table') as TableEl).selectedIds);

const ariaSelected = () =>
  page.evaluate(() => [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('tbody tr')].map((tr) => tr.getAttribute('aria-selected')));

const announcement = () => page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('.live')!.textContent);

/** The id of the row that has DOM focus inside the table, or null. */
const focusedRow = () => page.evaluate(() => (document.querySelector('glass-table')!.shadowRoot!.activeElement as HTMLElement | null)?.dataset.id ?? null);

const sortButton = (label: string) => page.locator('glass-table').getByRole('button', { name: label });
const row = (id: string) => page.locator(`glass-table tbody tr[data-id="${id}"]`);

// --- Semantics ---

test('renders a native table: caption-free, scope=col headers, a row and a cell per datum', async () => {
  await mount();
  const shape = await page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    const table = root.querySelector('table')!;
    return {
      role: table.getAttribute('role'),
      label: table.getAttribute('aria-label'),
      headers: [...root.querySelectorAll('thead th')].map((th) => [th.textContent?.trim(), th.getAttribute('scope')]),
      rows: root.querySelectorAll('tbody tr').length,
      cells: root.querySelectorAll('tbody td').length,
      rowFocusable: root.querySelectorAll('tbody tr[tabindex]').length,
    };
  });
  expect(shape.role).toBeNull();
  expect(shape.label).toBe('Files');
  expect(shape.headers).toEqual([['Name', 'col'], ['Size', 'col'], ['Kind', 'col']]);
  expect(shape.rows).toBe(4);
  expect(shape.cells).toBe(12);
  // No selection: plain table semantics, no row focus.
  expect(shape.rowFocusable).toBe(0);
  expect(await names()).toEqual(['Item 10', 'Item 2', 'Item 1', 'Item 3']);
});

test('a selectable table is a grid with one Tab stop and aria-multiselectable for multiple', async () => {
  await mount('selection="multiple"');
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    const table = root.querySelector('table')!;
    return {
      role: table.getAttribute('role'),
      multi: table.getAttribute('aria-multiselectable'),
      tabs: [...root.querySelectorAll('tbody tr')].map((tr) => (tr as HTMLElement).tabIndex),
    };
  });
  expect(info.role).toBe('grid');
  expect(info.multi).toBe('true');
  expect(info.tabs.filter((tab) => tab === 0)).toHaveLength(1);
  await mount('selection="single"');
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('table')!.getAttribute('aria-multiselectable'))).toBeNull();
});

test('the accessible name comes from aria-label on the host as well', async () => {
  await mount('aria-label="My files"');
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('table')!.getAttribute('aria-label'))).toBe('My files');
});

// --- Sorting ---

test('a click sorts ascending, then descending, then ascending; aria-sort follows', async () => {
  await mount();
  await sortButton('Name').click();
  await settled();
  expect(await ariaSort()).toEqual(['ascending', null, null]);
  // Natural order: Item 2 before Item 10.
  expect(await names()).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 10']);
  await sortButton('Name').click();
  await settled();
  expect(await ariaSort()).toEqual(['descending', null, null]);
  expect(await names()).toEqual(['Item 10', 'Item 3', 'Item 2', 'Item 1']);
  await sortButton('Name').click();
  await settled();
  expect(await ariaSort()).toEqual(['ascending', null, null]);
});

test('Enter and Space on the header button sort', async () => {
  await mount();
  await sortButton('Size').focus();
  await page.keyboard.press('Enter');
  await settled();
  expect(await ariaSort()).toEqual([null, 'ascending', null]);
  // Numbers compare as numbers: 4, 12, 96, 2048.
  expect(await names()).toEqual(['Item 10', 'Item 1', 'Item 3', 'Item 2']);
  await page.keyboard.press('Space');
  await settled();
  expect(await ariaSort()).toEqual([null, 'descending', null]);
  expect(await names()).toEqual(['Item 2', 'Item 3', 'Item 1', 'Item 10']);
});

test('sorting another column starts ascending and moves aria-sort', async () => {
  await mount();
  await sortButton('Name').click();
  await sortButton('Size').click();
  await settled();
  expect(await ariaSort()).toEqual([null, 'ascending', null]);
});

test('only sortable columns hold a button', async () => {
  await mount();
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('th button').length)).toBe(2);
});

test('glass-sort fires before the sort with { key, direction }, bubbles, composed and cancelable', async () => {
  await mount();
  const detail = await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    let seen: { detail: unknown; bubbles: boolean; composed: boolean; cancelable: boolean; sortAtEvent: unknown } | undefined;
    document.body.addEventListener('glass-sort', (event) => {
      const custom = event as CustomEvent;
      seen = { detail: custom.detail, bubbles: custom.bubbles, composed: custom.composed, cancelable: custom.cancelable, sortAtEvent: table.sort };
    });
    (table.shadowRoot!.querySelector('th button') as HTMLElement).click();
    await table.updateComplete;
    return { seen, sortNow: table.sort };
  });
  expect(detail.seen).toEqual({ detail: { key: 'name', direction: 'ascending' }, bubbles: true, composed: true, cancelable: true, sortAtEvent: null });
  expect(detail.sortNow).toEqual({ key: 'name', direction: 'ascending' });
});

test('a cancelled glass-sort updates the indicator but leaves the rows to the app', async () => {
  await mount();
  await page.evaluate(() => document.querySelector('glass-table')!.addEventListener('glass-sort', (event) => event.preventDefault()));
  await sortButton('Name').click();
  await settled();
  expect(await ariaSort()).toEqual(['ascending', null, null]);
  // The rows stay in the order the app gave.
  expect(await names()).toEqual(['Item 10', 'Item 2', 'Item 1', 'Item 3']);
  // The app sorts and sets the rows: the table shows them as given.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [...table.rows].reverse();
    await table.updateComplete;
  });
  expect(await names()).toEqual(['Item 3', 'Item 1', 'Item 2', 'Item 10']);
});

test('setting sort from code sorts the rows, mirrors the attributes and fires no event', async () => {
  await mount();
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.sort = { key: 'size', direction: 'descending' };
    await table.updateComplete;
  });
  expect(await names()).toEqual(['Item 2', 'Item 3', 'Item 1', 'Item 10']);
  const attributes = await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    await table.updateComplete;
    return [table.getAttribute('sort-key'), table.getAttribute('sort-direction')];
  });
  expect(attributes).toEqual(['size', 'descending']);
  expect(await events()).toEqual([]);
});

test('a sort set before the first render survives it (as a wrapper sets it)', async () => {
  await page.evaluate(async () => {
    window.glassTable.defineTable();
    // Not through the markup: the element is made, the properties are set, and only then it is connected and rendered.
    const table = document.createElement('glass-table') as TableEl;
    table.setAttribute('label', 'Files');
    table.columns = [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'size', label: 'Size', sortable: true },
    ];
    table.rows = [
      { id: 'a', cells: { name: 'Item 10', size: 4 } },
      { id: 'b', cells: { name: 'Item 2', size: 2048 } },
      { id: 'c', cells: { name: 'Item 1', size: 12 } },
    ];
    table.sort = { key: 'size', direction: 'descending' };
    document.body.replaceChildren(table);
    await table.updateComplete;
  });
  expect(await names()).toEqual(['Item 2', 'Item 1', 'Item 10']);
  expect(await ariaSort()).toEqual([null, 'descending']);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).sort)).toEqual({ key: 'size', direction: 'descending' });
  expect(await page.evaluate(() => document.querySelector('glass-table')!.getAttribute('sort-key'))).toBe('size');
});

test('the sort-key and sort-direction attributes set the sort', async () => {
  await mount('sort-key="name" sort-direction="descending"');
  expect(await ariaSort()).toEqual(['descending', null, null]);
  expect(await names()).toEqual(['Item 10', 'Item 3', 'Item 2', 'Item 1']);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.removeAttribute('sort-key');
    await table.updateComplete;
  });
  await settled();
  expect(await ariaSort()).toEqual([null, null, null]);
  expect(await names()).toEqual(['Item 10', 'Item 2', 'Item 1', 'Item 3']);
});

test('the sort is announced in a polite live region', async () => {
  await mount();
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('.live')!.getAttribute('aria-live'))).toBe('polite');
  await sortButton('Name').click();
  await settled();
  expect(await announcement()).toBe('Sorted by Name, ascending');
  await sortButton('Name').click();
  await settled();
  expect(await announcement()).toBe('Sorted by Name, descending');
});

test('the announcement words come from attributes', async () => {
  await mount('sorted-by-label="Sortiert nach" ascending-label="aufsteigend" descending-label="absteigend"');
  await sortButton('Name').click();
  await settled();
  expect(await announcement()).toBe('Sortiert nach Name, aufsteigend');
});

test('the sort is stable for equal values', async () => {
  await mount('', {
    rows: `[
      { id: '1', cells: { name: 'x', size: 1, kind: 'first' } },
      { id: '2', cells: { name: 'x', size: 1, kind: 'second' } },
      { id: '3', cells: { name: 'a', size: 1, kind: 'third' } },
    ]`,
  });
  await sortButton('Name').click();
  await settled();
  const kinds = await page.evaluate(() => [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('tbody tr')].map((tr) => tr.querySelectorAll('td')[2]!.textContent));
  expect(kinds).toEqual(['third', 'first', 'second']);
});

// --- Resize ---

const handle = (key: string) => page.locator(`glass-table [part="divider"][data-key="${key}"]`);
const widthsNow = () => page.evaluate(() => (document.querySelector('glass-table') as TableEl).columnWidths);

test('a resize handle is a focusable vertical separator with px values and a name', async () => {
  await mount();
  const info = await page.evaluate(() => {
    const handles = [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll<HTMLElement>('[part="divider"]')];
    return handles.map((element) => ({
      role: element.getAttribute('role'),
      orientation: element.getAttribute('aria-orientation'),
      label: element.getAttribute('aria-label'),
      now: element.getAttribute('aria-valuenow'),
      min: element.getAttribute('aria-valuemin'),
      max: element.getAttribute('aria-valuemax'),
      tab: element.tabIndex,
    }));
  });
  // The Kind column is not resizable.
  expect(info).toHaveLength(2);
  expect(info[0]).toMatchObject({ role: 'separator', orientation: 'vertical', label: 'Resize Name', now: '160', min: '40', tab: 0 });
  // No `maxWidth` on the column: the maximum is the room the table has (below), never none, so a screen reader does not read it against 100.
  expect(Number(info[0]!.max)).toBeGreaterThanOrEqual(160);
  expect(info[1]).toMatchObject({ label: 'Resize Size', now: '80' });
});

test('aria-valuemax without maxWidth is the room in the table (its width minus the minimum of the other columns), and never below the width now', async () => {
  await mount('', { wrapper: '<div style="inline-size: 600px">%</div>' });
  const max = () => handle('name').getAttribute('aria-valuemax');
  // 600 minus the minimum (40) of the Size and Kind columns.
  expect(await max()).toBe('520');
  expect(await handle('size').getAttribute('aria-valuemax')).toBe('520');
  // A column with a maxWidth tells it.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.columns = [{ key: 'name', label: 'Name', width: 160, maxWidth: 300 }, { key: 'size', label: 'Size', width: 80 }];
    await table.updateComplete;
  });
  await settled();
  expect(await max()).toBe('300');
  // A column can grow past the table: the value now never goes above the maximum.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.columns = [{ key: 'name', label: 'Name', width: 160 }, { key: 'size', label: 'Size', width: 80 }];
    await table.updateComplete;
  });
  await settled();
  await handle('name').focus();
  for (let index = 0; index < 12; index++) await page.keyboard.press('Shift+ArrowRight');
  await settled();
  expect(await handle('name').getAttribute('aria-valuenow')).toBe('760');
  expect(await max()).toBe('760');
  // The room follows the width of the table.
  await page.evaluate(() => ((document.querySelector('glass-table')!.parentElement as HTMLElement).style.inlineSize = '1000px'));
  await page.waitForFunction(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('[part="divider"]')!.getAttribute('aria-valuemax') !== '760');
  expect(await max()).toBe('960');
});

test('a column never renders wider than its maxWidth, so aria-valuemin <= aria-valuenow <= aria-valuemax always holds', async () => {
  const read = (key: string) =>
    page.evaluate((target) => {
      const element = document.querySelector('glass-table')!.shadowRoot!.querySelector<HTMLElement>(`[part="divider"][data-key="${target}"]`)!;
      const th = document.querySelector('glass-table')!.shadowRoot!.querySelector<HTMLElement>(`th[data-key="${target}"]`)!;
      return {
        min: Number(element.getAttribute('aria-valuemin')),
        now: Number(element.getAttribute('aria-valuenow')),
        max: Number(element.getAttribute('aria-valuemax')),
        width: Math.round(th.getBoundingClientRect().width),
      };
    }, key);
  // No width: the two columns would measure 300 each in a 600px table.
  await mount('', {
    wrapper: '<div style="inline-size: 600px">%</div>',
    columns: `[{ key: 'a', label: 'A', maxWidth: 150 }, { key: 'b', label: 'B' }]`,
    rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
  });
  const free = await read('a');
  expect(free.max).toBe(150);
  expect(free.width).toBeLessThanOrEqual(150);
  expect(free.now).toBeLessThanOrEqual(free.max);
  expect(free.now).toBeGreaterThanOrEqual(free.min);
  // A width above the maxWidth.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.columns = [{ key: 'a', label: 'A', width: 400, maxWidth: 150 }, { key: 'b', label: 'B', width: 100 }];
    await table.updateComplete;
  });
  await settled();
  const wide = await read('a');
  expect(wide.max).toBe(150);
  expect(wide.width).toBeLessThanOrEqual(150);
  expect(wide.now).toBeLessThanOrEqual(wide.max);
  expect(wide.now).toBeGreaterThanOrEqual(wide.min);
});

test('a double click on a column without width gives back the width it had at the first resize, at least its minimum', async () => {
  await mount('', {
    wrapper: '<div style="inline-size: 400px">%</div>',
    columns: `[{ key: 'a', label: 'A' }, { key: 'b', label: 'B', minWidth: 250 }]`,
    rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
  });
  // Without widths the columns share the table, each within its limits: `b` is held at its minimum, `a` takes the rest.
  expect(await widthsNow()).toEqual({ a: 150, b: 250 });
  await handle('a').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await settled();
  expect(await widthsNow()).toEqual({ a: 200, b: 250 });
  await handle('a').dblclick();
  await settled();
  // Back to 150, not to "the space that is left" (the other column is fixed now).
  expect(await widthsNow()).toEqual({ a: 150, b: 250 });
  await handle('b').focus();
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).b).toBe(260);
  await handle('b').dblclick();
  await settled();
  // Back to the width at the first resize, its minimum.
  expect(await widthsNow()).toEqual({ a: 150, b: 250 });
});

test('a double click on a column without width, after another column grew far past the table, gives back its natural width and not the 40 px minimum', async () => {
  await mount('', {
    wrapper: '<div style="inline-size: 400px">%</div>',
    columns: `[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]`,
    rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
  });
  // Two columns without widths share the table.
  const natural = await widthsNow();
  expect(natural).toEqual({ a: 200, b: 200 });
  // The first resize freezes the widths. Grow `b` well past the table: nothing is left over for `a`.
  await handle('b').focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('Shift+ArrowRight');
  await settled();
  const grown = await widthsNow();
  expect(grown.b).toBeGreaterThan(600);
  // Without the natural width, `a` would take the room that is left (none) and fall to the minimum.
  await handle('a').dblclick();
  await settled();
  const after = await widthsNow();
  expect(after.a).toBeGreaterThanOrEqual(40);
  expect(after.a).toBe(natural.a);
  expect(after.b).toBe(grown.b);
});

// --- The width model: every column within its limits on screen, and the three aria values in order and true ---

/** Every column as it is on screen (the header cell, not rounded) and the aria values of its handle; where the table and the host are. */
const layout = () =>
  page.evaluate(() => {
    const host = document.querySelector('glass-table, glass-outline-view') as HTMLElement;
    const root = host.shadowRoot!;
    const columns: Record<string, { width: number; now: number; min: number; max: number }> = {};
    for (const th of root.querySelectorAll<HTMLElement>('th[data-key]')) {
      const divider = root.querySelector<HTMLElement>(`[part="divider"][data-key="${th.dataset.key}"]`)!;
      columns[th.dataset.key!] = {
        width: th.getBoundingClientRect().width,
        now: Number(divider.getAttribute('aria-valuenow')),
        min: Number(divider.getAttribute('aria-valuemin')),
        max: Number(divider.getAttribute('aria-valuemax')),
      };
    }
    const table = root.querySelector('table')!.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    const first = root.querySelector('th')!.getBoundingClientRect();
    return { columns, table: { left: table.left, right: table.right, width: table.width }, host: { left: box.left, right: box.right }, first: { left: first.left, right: first.right } };
  });

type Layout = Awaited<ReturnType<typeof layout>>;

/** The invariants of the width model, for every column. */
function expectInvariants(state: Layout) {
  for (const [key, column] of Object.entries(state.columns)) {
    // aria-valuenow is the width on screen, rounded.
    expect({ key, now: column.now }).toEqual({ key, now: Math.round(column.width) });
    // aria-valuemin <= aria-valuenow <= aria-valuemax (for a column with maxWidth, valuemax is that limit, so the width is within it).
    expect({ key, inOrder: column.min <= column.now && column.now <= column.max }).toEqual({ key, inOrder: true });
  }
}

/** The rounded width on screen of every column. */
const rendered = (state: Layout) => Object.fromEntries(Object.entries(state.columns).map(([key, column]) => [key, Math.round(column.width)]));

/** Waits for the ResizeObserver of the table (it runs before the next paint). */
const frames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const WIDTH_CASES: { name: string; box: number; columns: string; widths: Record<string, number>; max?: Record<string, number>; table: number }[] = [
  // Finding 1: the column without width is bounded and the other one is fixed. The 350px that are left stay empty.
  { name: 'all bounded', box: 600, columns: `[{ key: 'a', label: 'A', maxWidth: 150 }, { key: 'b', label: 'B', width: 100 }]`, widths: { a: 150, b: 100 }, max: { a: 150 }, table: 250 },
  { name: 'none bounded', box: 600, columns: `[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }]`, widths: { a: 200, b: 200, c: 200 }, table: 600 },
  { name: 'mixed', box: 600, columns: `[{ key: 'a', label: 'A', maxWidth: 120 }, { key: 'b', label: 'B' }, { key: 'c', label: 'C', width: 100 }]`, widths: { a: 120, b: 380, c: 100 }, max: { a: 120 }, table: 600 },
  // minWidth above maxWidth: the minimum wins, and valuemax is the minimum too.
  { name: 'min above max', box: 600, columns: `[{ key: 'a', label: 'A', minWidth: 200, maxWidth: 100 }, { key: 'b', label: 'B', maxWidth: 150 }]`, widths: { a: 200, b: 150 }, max: { a: 200, b: 150 }, table: 350 },
  // Finding 2: a width below the minWidth renders at the minWidth.
  { name: 'width below minWidth', box: 600, columns: `[{ key: 'a', label: 'A', width: 40, minWidth: 80 }, { key: 'b', label: 'B', width: 100 }]`, widths: { a: 80, b: 100 }, table: 180 },
  // Finding 2: a column without width that the others squeeze stops at its minimum (the token, 40); the table is wider than its box.
  { name: 'squeezed column', box: 300, columns: `[{ key: 'a', label: 'A' }, { key: 'b', label: 'B', width: 290 }]`, widths: { a: 40, b: 290 }, table: 330 },
  // The box is narrower than the sum of the minimums: every column at its minimum (a width of 30 too).
  { name: 'box narrower than the minimums', box: 100, columns: `[{ key: 'a', label: 'A', minWidth: 80 }, { key: 'b', label: 'B', minWidth: 80 }, { key: 'c', label: 'C', width: 30 }]`, widths: { a: 80, b: 80, c: 40 }, table: 200 },
];

for (const dir of ['ltr', 'rtl']) {
  for (const item of WIDTH_CASES) {
    test(`width model, ${item.name} (${dir}): every column within its limits on screen, aria-valuenow the width on screen`, async () => {
      await mount('', { wrapper: `<div dir="${dir}" style="inline-size: ${item.box}px">%</div>`, columns: item.columns, rows: `[{ id: 'x', cells: { a: 'A', b: 'B', c: 'C' } }]` });
      await frames();
      const state = await layout();
      expectInvariants(state);
      expect(rendered(state)).toEqual(item.widths);
      for (const [key, max] of Object.entries(item.max ?? {})) expect({ key, max: state.columns[key]!.max }).toEqual({ key, max });
      expect(Math.round(state.table.width)).toBe(item.table);
      // The first column starts at the inline start of the box; room left over stays empty at the inline end.
      if (dir === 'ltr') expect(Math.round(state.first.left)).toBe(Math.round(state.host.left));
      else expect(Math.round(state.first.right)).toBe(Math.round(state.host.right));
      expect(await widthsNow()).toEqual(item.widths);
    });
  }

  test(`width model (${dir}): the limits hold when the box is resized after the first render, and after a key`, async () => {
    await mount('', {
      wrapper: `<div id="box" dir="${dir}" style="inline-size: 400px">%</div>`,
      columns: `[{ key: 'a', label: 'A', maxWidth: 150 }, { key: 'b', label: 'B', maxWidth: 200 }]`,
      rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
    });
    const resize = async (width: number) => {
      await page.evaluate((size) => (document.getElementById('box')!.style.inlineSize = `${size}px`), width);
      await frames();
      const state = await layout();
      expectInvariants(state);
      return state;
    };
    await frames();
    // Both at their maximum: 50px stay empty.
    let state = await layout();
    expectInvariants(state);
    expect(rendered(state)).toEqual({ a: 150, b: 200 });
    expect(Math.round(state.table.width)).toBe(350);
    // Narrower: `a` stays at its maximum only while the room allows.
    state = await resize(300);
    expect(rendered(state)).toEqual({ a: 150, b: 150 });
    state = await resize(200);
    expect(rendered(state)).toEqual({ a: 100, b: 100 });
    // Narrower than the minimums: both at the minimum, the table wider than its box.
    state = await resize(60);
    expect(rendered(state)).toEqual({ a: 40, b: 40 });
    expect(Math.round(state.table.width)).toBe(80);
    // Wide again: back at the maximums, the rest empty.
    state = await resize(1000);
    expect(rendered(state)).toEqual({ a: 150, b: 200 });
    expect(Math.round(state.table.width)).toBe(350);
    // A key on `b` (the columns are frozen at what is on screen): the other column keeps its width, the limit holds.
    await handle('b').focus();
    await page.keyboard.press('End');
    await settled();
    // The key that grows the column (mirrored in right-to-left text) stops at the maximum.
    await page.keyboard.press(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
    await settled();
    state = await layout();
    expectInvariants(state);
    expect(rendered(state)).toEqual({ a: 150, b: 200 });
    await page.keyboard.press('Home');
    await settled();
    state = await resize(1000);
    expect(rendered(state)).toEqual({ a: 150, b: 40 });
    expect(Math.round(state.table.width)).toBe(190);
  });
}

test('columnWidths before layout is the width within the limits of the column, not the width asked for', async () => {
  const widths = await page.evaluate(async () => {
    window.glassTable.defineTable();
    const table = document.createElement('glass-table') as TableEl;
    table.columns = [
      { key: 'a', label: 'A', width: 400, maxWidth: 150 },
      { key: 'b', label: 'B', width: 40, minWidth: 80 },
      { key: 'c', label: 'C' },
    ];
    const detached = table.columnWidths;
    // Rendered, but not laid out.
    const hidden = document.createElement('div');
    hidden.style.display = 'none';
    hidden.append(table);
    document.body.append(hidden);
    await table.updateComplete;
    return { detached, hidden: table.columnWidths };
  });
  // A column without width has no width before layout.
  expect(widths).toEqual({ detached: { a: 150, b: 80 }, hidden: { a: 150, b: 80 } });
});

test('columnWidths of a detached table uses the default minimum (40) when the token cannot be read', async () => {
  const widths = await page.evaluate(() => {
    window.glassTable.defineTable();
    const table = document.createElement('glass-table') as TableEl;
    table.columns = [{ key: 'a', label: 'A', width: 10 }];
    return table.columnWidths;
  });
  expect(widths).toEqual({ a: 40 });
});

/** Every column by its layout width (`offsetWidth`: transforms of ancestors do not change it) and the aria values of its handle. */
const layoutWidths = () =>
  page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    return Object.fromEntries(
      // Resizable columns only: a column with `resizable: false` has no handle.
      [...root.querySelectorAll<HTMLElement>('th[data-key]')].filter((th) => th.querySelector('[part="divider"]')).map((th) => {
        const divider = th.querySelector<HTMLElement>('[part="divider"]')!;
        const value = (name: string) => Number(divider.getAttribute(`aria-value${name}`));
        return [th.dataset.key!, { width: th.offsetWidth, now: value('now'), min: value('min'), max: value('max') }];
      }),
    );
  });

for (const scale of ['scale: 0.9', 'transform: scale(0.5)']) {
  test(`width model under a scaled ancestor (${scale}, as a popover opens): the room is the layout size, also once the scale is back to 1`, async () => {
    await mount('', {
      wrapper: `<div id="box" style="inline-size: 600px; transform-origin: 0 0; ${scale}">%</div>`,
      columns: `[{ key: 'a', label: 'A', maxWidth: 290 }, { key: 'b', label: 'B', maxWidth: 290 }]`,
      rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
    });
    await frames();
    const expected = { a: { width: 290, now: 290, min: 40, max: 290 }, b: { width: 290, now: 290, min: 40, max: 290 } };
    expect(await layoutWidths()).toEqual(expected);
    // The open animation ends. A transform does not change the layout size, so no ResizeObserver runs: the plan must be right already.
    await page.evaluate(() => {
      const box = document.getElementById('box')!;
      box.style.scale = '';
      box.style.transform = '';
    });
    await frames();
    expect(await layoutWidths()).toEqual(expected);
    expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('table')!.offsetWidth)).toBe(580);
  });
}

test('aria-valuemax without maxWidth is the room of the content box: padding and a scaled ancestor do not change it', async () => {
  await mount('style="padding-inline: 50px"', { wrapper: '<div style="inline-size: 600px; transform: scale(0.5)">%</div>' });
  await frames();
  // 600 minus the padding (100) minus the minimum (40) of the Size and Kind columns.
  expect((await layoutWidths()).name!.max).toBe(420);
});

test('a drag under a scaled ancestor follows the pointer and keeps the limits', async () => {
  await mount('', {
    wrapper: '<div style="inline-size: 600px; transform: scale(0.5); transform-origin: 0 0">%</div>',
    columns: `[{ key: 'a', label: 'A', width: 100, maxWidth: 200 }, { key: 'b', label: 'B', width: 100 }]`,
    rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
  });
  const drag = async (dx: number) => {
    const box = (await handle('a').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 4 });
    await page.mouse.up();
    await settled();
  };
  // 20 screen px are 40 layout px at half size: the edge stays under the pointer.
  await drag(20);
  expect((await layoutWidths()).a).toEqual({ width: 140, now: 140, min: 40, max: 200 });
  await drag(400);
  expect((await layoutWidths()).a).toEqual({ width: 200, now: 200, min: 40, max: 200 });
});

test('the first resize keeps the shared widths exact: after a reset the columns fill the box, not a px more', async () => {
  await mount('', { wrapper: '<div style="inline-size: 301px">%</div>', columns: `[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]`, rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]` });
  await handle('a').focus();
  await page.keyboard.press('ArrowRight');
  await settled();
  await handle('a').dblclick();
  await settled();
  const sizes = await page.evaluate(() => {
    const host = document.querySelector('glass-table') as HTMLElement;
    return { table: host.shadowRoot!.querySelector('table')!.getBoundingClientRect().width, box: host.getBoundingClientRect().width };
  });
  expect(sizes.table).toBeLessThanOrEqual(sizes.box + 0.01);
});

test('fractional limits: aria-valuemin, aria-valuenow and aria-valuemax are whole px and stay in order', async () => {
  await mount('', {
    wrapper: '<div style="inline-size: 600px">%</div>',
    columns: `[{ key: 'a', label: 'A', width: 150.6, minWidth: 40.4, maxWidth: 150.6 }, { key: 'b', label: 'B', width: 100.4, minWidth: 100.4, maxWidth: 100.4 }]`,
    rows: `[{ id: 'x', cells: { a: 'A', b: 'B' } }]`,
  });
  for (const [key, column] of Object.entries(await layoutWidths())) {
    expect({ key, whole: [column.min, column.now, column.max].every(Number.isInteger) }).toEqual({ key, whole: true });
    expect({ key, inOrder: column.min <= column.now && column.now <= column.max }).toEqual({ key, inOrder: true });
  }
});

test('a column without maxWidth has no maximum: a key can grow it past the width of the table', async () => {
  await mount();
  await handle('name').focus();
  for (let index = 0; index < 8; index++) await page.keyboard.press('Shift+ArrowRight');
  await settled();
  const tableWidth = await page.evaluate(() => document.querySelector('glass-table')!.getBoundingClientRect().width);
  expect((await widthsNow()).name).toBe(560);
  expect(tableWidth).toBeGreaterThan(0);
  // End has no maximum to go to: the width stays.
  await page.keyboard.press('End');
  await settled();
  expect((await widthsNow()).name).toBe(560);
});

test('the name of a header is its label only, not the resize handle inside it', async () => {
  await mount();
  const names = await page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    return [...root.querySelectorAll('th')].map((th) => th.getAttribute('aria-label'));
  });
  expect(names).toEqual(['Name', 'Size', 'Kind']);
  // The accessibility tree: the column header is "Name", the separator is "Resize Name".
  const snapshot = await page.locator('glass-table').ariaSnapshot();
  expect(snapshot).toContain('columnheader "Name"');
  expect(snapshot).not.toContain('Name Resize');
  expect(snapshot).not.toContain('columnheader "Name Resize');
  expect(snapshot).toContain('separator "Resize Name"');
});

test('resize controllers go when their column goes and when the table is disconnected', async () => {
  await mount();
  // Lit keeps the controllers of an element in `__controllers`: a resize controller adds one drag tracker, dispose removes it.
  const controllers = () => page.evaluate(() => (document.querySelector('glass-table') as unknown as { __controllers: Set<unknown> }).__controllers.size);
  const withTwo = await controllers();
  // `size` goes and `kind` stays not resizable: one resize controller less.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.columns = [{ key: 'name', label: 'Name', width: 160 }, { key: 'other', label: 'Other', width: 80, resizable: false }];
    await table.updateComplete;
  });
  expect(await page.locator('glass-table [part="divider"]').count()).toBe(1);
  const withOne = await controllers();
  expect(withOne).toBe(withTwo - 1);
  // Disconnected: the last one goes too. Connected again: it is made again, none piles up.
  const disconnected = await page.evaluate(() => {
    const table = document.querySelector('glass-table') as unknown as HTMLElement & { __controllers: Set<unknown> };
    (window as unknown as { removed: HTMLElement }).removed = table;
    table.remove();
    return table.__controllers.size;
  });
  expect(disconnected).toBe(withOne - 1);
  await page.evaluate(async () => {
    const table = (window as unknown as { removed: TableEl }).removed;
    document.body.appendChild(table);
    await table.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await table.updateComplete;
  });
  expect(await controllers()).toBe(withOne);
  // The handle still works after the move.
  await handle('name').focus();
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(170);
});

test('arrow keys resize by 10 px, Shift by 50, Home to the minimum; columns is never changed', async () => {
  await mount();
  await handle('name').focus();
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(170);
  await page.keyboard.press('Shift+ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(220);
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect((await widthsNow()).name).toBe(210);
  // The other columns keep their width.
  expect((await widthsNow()).size).toBe(80);
  await page.keyboard.press('Home');
  await settled();
  expect((await widthsNow()).name).toBe(40);
  // The minimum clamps.
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect((await widthsNow()).name).toBe(40);
  expect(await handle('name').getAttribute('aria-valuenow')).toBe('40');
  expect(await page.evaluate(() => JSON.stringify((document.querySelector('glass-table') as TableEl).columns))).toContain('"width":160');
  expect(await events()).toEqual([]);
});

test('a column minWidth and maxWidth limit the keys; End goes to the maximum', async () => {
  await mount('', {
    columns: `[{ key: 'name', label: 'Name', width: 100, minWidth: 80, maxWidth: 140 }, { key: 'size', label: 'Size', width: 80 }]`,
  });
  await handle('name').focus();
  await page.keyboard.press('Home');
  await settled();
  expect((await widthsNow()).name).toBe(80);
  await page.keyboard.press('End');
  await settled();
  expect((await widthsNow()).name).toBe(140);
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(140);
});

test('in right-to-left text the arrows are mirrored', async () => {
  await mount('', { wrapper: '<div dir="rtl">%</div>' });
  await handle('name').focus();
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect((await widthsNow()).name).toBe(170);
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(160);
});

test('a pointer drag resizes and clamps to the minimum', async () => {
  await mount();
  const box = (await handle('name').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.mouse.up();
  await settled();
  expect((await widthsNow()).name).toBe(200);
  const moved = (await handle('name').boundingBox())!;
  await page.mouse.move(moved.x + moved.width / 2, moved.y + moved.height / 2);
  await page.mouse.down();
  await page.mouse.move(0, moved.y + moved.height / 2, { steps: 6 });
  await page.mouse.up();
  await settled();
  expect((await widthsNow()).name).toBe(40);
  expect(await events()).toEqual([]);
});

test('an update during a column drag keeps the resizing state until the drag ends', async () => {
  await mount();
  const isResizing = () => page.evaluate(() => document.querySelector('glass-table')!.matches(':state(resizing)'));
  const box = (await handle('name').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y, { steps: 2 });
  expect(await isResizing()).toBe(true);
  // New rows while the handle is held.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'z', cells: { name: 'Z', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  expect(await isResizing()).toBe(true);
  await page.mouse.up();
  await settled();
  expect(await isResizing()).toBe(false);
});

test('a double click on the handle gives the column its own width back', async () => {
  await mount();
  await handle('name').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(210);
  await handle('name').dblclick();
  await settled();
  expect((await widthsNow()).name).toBe(160);
});

// --- Selection ---

test('without selection a click on a row selects nothing and fires nothing', async () => {
  await mount();
  await page.locator('glass-table tbody tr').first().click();
  expect(await selectedIds()).toEqual([]);
  expect(await events()).toEqual([]);
});

test('single selection: a click selects and fires input then change once', async () => {
  await mount('selection="single"');
  await row('a').click();
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  expect(await ariaSelected()).toEqual(['true', 'false', 'false', 'false']);
  expect(await events()).toEqual(['input', 'change']);
  await clearEvents();
  await row('b').click();
  await settled();
  expect(await selectedIds()).toEqual(['b']);
  expect(await events()).toEqual(['input', 'change']);
});

test('single selection follows focus with the arrow keys and skips a disabled row', async () => {
  await mount('selection="single"');
  await row('a').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await settled();
  expect(await selectedIds()).toEqual(['c']);
  // `d` is disabled: ArrowDown stays on `c`.
  await page.keyboard.press('ArrowDown');
  await settled();
  expect(await selectedIds()).toEqual(['c']);
  expect(await focusedRow()).toBe('c');
  await page.keyboard.press('Home');
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  await page.keyboard.press('End');
  await settled();
  expect(await selectedIds()).toEqual(['c']);
});

test('multiple selection: arrows move focus, Space toggles, Shift+arrow extends, Ctrl+A selects all', async () => {
  await mount('selection="multiple"');
  await row('a').click();
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  await page.keyboard.press('ArrowDown');
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  expect(await focusedRow()).toBe('b');
  await page.keyboard.press('Space');
  await settled();
  expect(await selectedIds()).toEqual(['a', 'b']);
  await page.keyboard.press('Space');
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  await page.keyboard.press('Shift+ArrowDown');
  await settled();
  expect(await selectedIds()).toEqual(['a', 'c']);
  await page.keyboard.press('Control+a');
  await settled();
  // The disabled row is not selected.
  expect(await selectedIds()).toEqual(['a', 'b', 'c']);
});

test('multiple selection: Shift click selects a range, Control click toggles', async () => {
  await mount('selection="multiple"');
  await row('a').click();
  await row('c').click({ modifiers: ['Shift'] });
  await settled();
  expect(await selectedIds()).toEqual(['a', 'b', 'c']);
  await row('b').click({ modifiers: ['Control'] });
  await settled();
  expect(await selectedIds()).toEqual(['a', 'c']);
});

test('setting selectedIds from code selects and fires no event; single keeps one', async () => {
  await mount('selection="single"');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selectedIds = ['b', 'c'];
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['b']);
  expect(await ariaSelected()).toEqual(['false', 'true', 'false', 'false']);
  expect(await events()).toEqual([]);
});

test('switching to selection="none" clears aria-selected, the highlight and the Tab stop of the rows', async () => {
  await mount('selection="single"');
  await row('b').click();
  await settled();
  expect(await ariaSelected()).toEqual(['false', 'true', 'false', 'false']);
  expect(await page.locator('glass-table tbody tr[tabindex]').count()).toBeGreaterThan(0);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selection = 'none';
    await table.updateComplete;
  });
  await settled();
  expect(await ariaSelected()).toEqual([null, null, null, null]);
  expect(await page.locator('glass-table tbody tr[tabindex]').count()).toBe(0);
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('table')!.getAttribute('role'))).toBeNull();
  // No accent fill is left on the row (the fill fades out, so wait for the end of the transition).
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-table')!.shadowRoot!.querySelector('tbody tr[data-id="b"] td')!).backgroundColor === 'rgba(0, 0, 0, 0)');
  // A click still selects nothing.
  await row('a').click();
  await settled();
  expect(await ariaSelected()).toEqual([null, null, null, null]);
});

test('selection="none" keeps selectedIds and value like glass-list, sends no form value, and back to single shows them again', async () => {
  await mount('selection="single" name="files"', { wrapper: '<form>%</form>' });
  await row('b').click();
  await settled();
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).getAll('files')])).toEqual(['b']);
  await page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selection = 'none';
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['b']);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).value)).toBe('b');
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).getAll('files')])).toEqual([]);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selection = 'single';
    await table.updateComplete;
  });
  await settled();
  expect(await ariaSelected()).toEqual(['false', 'true', 'false', 'false']);
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).getAll('files')])).toEqual(['b']);
  expect(await events()).toEqual([]);
});

test('the Tab stop is on the selected row, and Tab leaves the table', async () => {
  await mount('selection="single" ', { wrapper: '<button id="before">before</button>%<button id="after">after</button>' });
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selectedIds = ['c'];
    await table.updateComplete;
  });
  await settled();
  // The header buttons and handles come first in the Tab order; the body is one Tab stop after them.
  const tabs = await page.evaluate(() => [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll<HTMLElement>('tbody tr')].map((tr) => tr.tabIndex));
  expect(tabs).toEqual([-1, -1, 0, -1]);
  await handle('size').focus();
  await page.keyboard.press('Tab');
  expect(await focusedRow()).toBe('c');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
});

test('selection survives a sort: it is kept by id', async () => {
  await mount('selection="single"');
  await row('a').click();
  await sortButton('Name').click();
  await settled();
  expect(await selectedIds()).toEqual(['a']);
  const selectedRow = await page.evaluate(() => {
    const tr = [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll('tbody tr')].find((r) => r.getAttribute('aria-selected') === 'true')!;
    return tr.querySelector('td')!.textContent;
  });
  expect(selectedRow).toBe('Item 10');
});

test('a click on a button inside a cell does not select the row', async () => {
  await mount('selection="single"');
  await page.evaluate(() => {
    const cell = document.querySelector('glass-table')!.shadowRoot!.querySelector('tbody td')!;
    cell.innerHTML = '<button id="inner">x</button>';
  });
  await page.evaluate(() => (document.querySelector('glass-table')!.shadowRoot!.getElementById('inner') as HTMLElement).click());
  expect(await selectedIds()).toEqual([]);
});

// --- Form ---

const FORM = (attributes: string) => `<form>%</form>`.replace('%', `<glass-table label="Files" name="files" ${attributes}></glass-table>`);
const entries = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);

async function mountForm(attributes: string) {
  await page.evaluate(
    async ({ markup, columns, rows }) => {
      window.glassTable.defineTable();
      document.body.innerHTML = markup;
      const table = document.querySelector('glass-table') as TableEl;
      table.columns = eval(columns);
      table.rows = eval(rows);
      await table.updateComplete;
    },
    { markup: FORM(attributes), columns: COLUMNS, rows: ROWS },
  );
}

test('the form value is one entry per selected row id', async () => {
  await mountForm('selection="multiple"');
  expect(await entries()).toEqual([]);
  await row('a').click();
  await row('c').click({ modifiers: ['Control'] });
  await settled();
  expect(await entries()).toEqual([['files', 'a'], ['files', 'c']]);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).value)).toBe('a');
});

test('value is the first selected id and setting it selects that row', async () => {
  await mountForm('selection="single"');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.value = 'b';
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['b']);
  expect(await entries()).toEqual([['files', 'b']]);
});

test('the value attribute selects its row and a form reset goes back to it', async () => {
  await mountForm('selection="single" value="c"');
  expect(await selectedIds()).toEqual(['c']);
  await row('a').click();
  await settled();
  expect(await entries()).toEqual([['files', 'a']]);
  await page.evaluate(async () => {
    document.querySelector('form')!.reset();
    await (document.querySelector('glass-table') as TableEl).updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['c']);
  expect(await entries()).toEqual([['files', 'c']]);
});

test('required makes an empty selection invalid (valueMissing) and a selection valid', async () => {
  await mountForm('selection="single" required');
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).checkValidity())).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).validity.valueMissing)).toBe(true);
  await row('b').click();
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).checkValidity())).toBe(true);
});

test('rows changing drops selected ids whose row is gone: selectedIds, value, form value and required follow, no event', async () => {
  await mountForm('selection="multiple" required');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selectedIds = ['a', 'c'];
    await table.updateComplete;
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const type of ['input', 'change']) table.addEventListener(type, () => events.push(type));
    table.rows = table.rows.filter((item) => (item as { id: string }).id !== 'a');
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['c']);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).value)).toBe('c');
  expect(await entries()).toEqual([['files', 'c']]);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'other', cells: { name: 'Other', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual([]);
  expect(await entries()).toEqual([]);
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).validity.valueMissing)).toBe(true);
  expect(await events()).toEqual([]);
});

test('rows going to empty drop the selection like glass-list (no event); an id set while the rows are empty waits and is taken or dropped when rows come', async () => {
  await mountForm('selection="single"');
  const state = () =>
    page.evaluate(() => {
      const table = document.querySelector('glass-table') as TableEl;
      return { ids: table.selectedIds, value: table.value, form: [...new FormData(document.querySelector('form')!).entries()] };
    });
  // glass-list reads its selection from its rows: when all rows are removed nothing is selected, `value` is '' and the form is empty.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.value = 'b';
    await table.updateComplete;
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const type of ['input', 'change']) table.addEventListener(type, () => events.push(type));
    table.rows = [];
    await table.updateComplete;
  });
  await settled();
  expect(await state()).toEqual({ ids: [], value: '', form: [] });
  expect(await events()).toEqual([]);
  // Now the rows are empty: an id set from code waits for its rows.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.value = 'b';
    await table.updateComplete;
  });
  await settled();
  expect(await state()).toEqual({ ids: ['b'], value: 'b', form: [['files', 'b']] });
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'a', cells: { name: 'A', size: 1, kind: 'Doc' } }, { id: 'b', cells: { name: 'B', size: 2, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect((await state()).ids).toEqual(['b']);
  // The wrapper sets the value together with an empty loading state; the rows come without the id.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [];
    table.value = 'z';
    await table.updateComplete;
  });
  await settled();
  expect((await state()).ids).toEqual(['z']);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'a', cells: { name: 'A', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect(await state()).toEqual({ ids: [], value: '', form: [] });
});

test('a form reset does not select a row that is gone', async () => {
  await mountForm('selection="single" value="c"');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = table.rows.filter((item) => (item as { id: string }).id !== 'c');
    await table.updateComplete;
    document.querySelector('form')!.reset();
    await table.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual([]);
  expect(await entries()).toEqual([]);
});

/** The selection, value, form entries and validity of the table. */
const formState = () =>
  page.evaluate(() => {
    const table = document.querySelector('glass-table') as TableEl;
    return {
      ids: table.selectedIds,
      value: table.value,
      form: [...new FormData(document.querySelector('form')!).entries()],
      missing: table.validity.valueMissing,
    };
  });

test('required while the rows are empty: the waiting id is submitted, but valueMissing holds until its row is there (like glass-list)', async () => {
  await mountForm('selection="single" required');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [];
    await table.updateComplete;
    table.value = 'b';
    await table.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['b'], value: 'b', form: [['files', 'b']], missing: true });
  expect(await page.evaluate(() => (document.querySelector('glass-table') as TableEl).checkValidity())).toBe(false);
  // The row comes: the selection is real, and the table is valid.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'b', cells: { name: 'B', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['b'], value: 'b', form: [['files', 'b']], missing: false });
  // A value set while the rows are empty waits the same way.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [];
    table.value = 'c';
    await table.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['c'], value: 'c', form: [['files', 'c']], missing: true });
});

test('a form reset while the rows are empty gives the first selection back, waiting for its rows like any selection', async () => {
  await mountForm('selection="single" value="c" required');
  await row('a').click();
  await settled();
  const emptyThenReset = () =>
    page.evaluate(async () => {
      const table = document.querySelector('glass-table') as TableEl;
      table.rows = [];
      await table.updateComplete;
      document.querySelector('form')!.reset();
      await table.updateComplete;
    });
  await emptyThenReset();
  await settled();
  expect(await formState()).toEqual({ ids: ['c'], value: 'c', form: [['files', 'c']], missing: true });
  // The rows come with `c`: it is selected.
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'a', cells: { name: 'A', size: 1, kind: 'Doc' } }, { id: 'c', cells: { name: 'C', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['c'], value: 'c', form: [['files', 'c']], missing: false });
  expect(await row('c').getAttribute('aria-selected')).toBe('true');
  // The rows come without `c`: it is dropped.
  await row('a').click();
  await settled();
  await emptyThenReset();
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [{ id: 'a', cells: { name: 'A', size: 1, kind: 'Doc' } }];
    await table.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: [], value: '', form: [], missing: true });
});

test('the selection is restored with the form state', async () => {
  await mountForm('selection="multiple"');
  await page.evaluate(() => (document.querySelector('glass-table') as TableEl).formStateRestoreCallback(JSON.stringify(['a', 'c']), 'restore'));
  await settled();
  expect(await selectedIds()).toEqual(['a', 'c']);
  expect(await entries()).toEqual([['files', 'a'], ['files', 'c']]);
  await page.evaluate(() => (document.querySelector('glass-table') as TableEl).formStateRestoreCallback('not json', 'restore'));
  expect(await selectedIds()).toEqual(['a', 'c']);
});

test('a disabled table sends nothing and does not sort or resize', async () => {
  await mountForm('selection="multiple" disabled');
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.selectedIds = ['a'];
    await table.updateComplete;
  });
  expect(await entries()).toEqual([]);
  expect(await page.evaluate(() => document.querySelector('glass-table')!.shadowRoot!.querySelector('th button')!.hasAttribute('disabled'))).toBe(true);
});

/** A fresh page with touch, the table mounted and the coarse rules in force in every engine. */
async function mountTouch(attributes: string, options: { columns?: string; rows?: string; wrapper?: string }) {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(attributes, options);
  // Chromium and WebKit emulate the coarse pointer; Firefox does not, so its coarse rules are made unconditional and checked the same way.
  const pointer = await forceCoarsePointer(page, 'glass-table');
  if (engineName === 'chromium') expect(pointer.native).toBe(true);
  if (!pointer.native) expect(pointer.forced.some((rule) => rule.includes('.sort'))).toBe(true);
}

/**
 * What a tap reaches along the header row, at the middle and just inside its top and bottom: runs of `[target, width]` in reading
 * order, sampled once in every px. `sN` is the sort button of column N, `hN` its handle, `-` anything else.
 */
function touchRuns() {
  return page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    const cells = [...root.querySelectorAll<HTMLElement>('th')];
    const rects = cells.map((th) => th.getBoundingClientRect());
    const left = Math.min(...rects.map((rect) => rect.left));
    const right = Math.max(...rects.map((rect) => rect.right));
    const { top, bottom } = rects[0]!;
    const rtl = getComputedStyle(document.querySelector('glass-table')!).direction === 'rtl';
    const nameAt = (x: number, y: number) => {
      const hit = root.elementFromPoint(x, y);
      const index = cells.findIndex((th) => th.contains(hit));
      if (index < 0) return '-';
      if (hit!.closest('[part="divider"]')) return `h${index}`;
      return hit!.closest('button') ? `s${index}` : '-';
    };
    // Whole px (the cells sit on whole px here): for a point between two px Chromium and WebKit hit what touches either of them.
    return [(top + bottom) / 2, top, bottom - 1].map((y) => {
      const runs: [string, number][] = [];
      for (let i = 0; i < Math.round(right - left); i++) {
        const name = nameAt(rtl ? right - i - 1 : left + i, y);
        const last = runs.at(-1);
        if (last?.[0] === name) last[1]++;
        else runs.push([name, 1]);
      }
      return runs;
    });
  });
}

/** Per header cell: its height, whether the label is cut, and where the label is (px from the inline start and end of the cell). */
function touchLabels() {
  return page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    const rtl = getComputedStyle(document.querySelector('glass-table')!).direction === 'rtl';
    const textOf = (node: Element) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect();
    };
    return [...root.querySelectorAll<HTMLElement>('th')].map((th, index) => {
      const cell = th.getBoundingClientRect();
      const label = th.querySelector('.label')!;
      const box = label.getBoundingClientRect();
      const text = textOf(label);
      const icon = th.querySelector('.indicator')!.getBoundingClientRect();
      const numbers = textOf(root.querySelectorAll('tbody td')[index]!);
      const from = (rect: DOMRect) => (rtl ? cell.right - rect.right : rect.left - cell.left);
      const to = (rect: DOMRect) => (rtl ? rect.left - cell.left : cell.right - rect.right);
      return {
        width: Math.round(cell.width),
        height: cell.height,
        cut: text.width - box.width > 0.1,
        textWidth: text.width,
        // The box the label is drawn (and cut) in: how far it ends from the inline end of the cell.
        boxEnd: to(box),
        start: from(text),
        end: to(text),
        // The label and its indicator as one group: how far its centre is from the centre of the cell.
        offCentre: Math.abs((Math.min(text.left, icon.left) + Math.max(text.right, icon.right)) / 2 - (cell.left + cell.right) / 2),
        gapToNumbers: to(text) - to(numbers),
        numbersStart: from(numbers),
      };
    });
  });
}

// S16-j and S16-k: the header is 44 high on touch, a handle is 44 wide and centred on the column border (the last one inside its cell),
// and the rest of each cell is its sort button. The runs below are the whole header row, so nothing can overlap or be left out.
for (const platform of ['macos', 'ios']) {
  for (const dir of ['ltr', 'rtl']) {
    for (const align of ['start', 'center', 'end']) {
      const touchTable = (widths: number[]) =>
        mountTouch(`platform="${platform}" dir="${dir}" selection="single"`, {
          columns: `${JSON.stringify(widths)}.map((width, i) => ({ key: 'c' + i, label: 'Size', sortable: true, align: '${align}', width }))`,
          rows: `[{ id: 'x', cells: { c0: 1, c1: 2, c2: 3, c3: 4 } }]`,
        });

      test(`on touch the handles are 44 wide across the column borders and the rest sorts; labels stay whole (${platform}, ${dir}, ${align})`, async () => {
        await touchTable([120, 88, 70, 120]);
        const runs: [string, number][] = [['s0', 98], ['h0', 44], ['s1', 44], ['h1', 44], ['s2', 26], ['h2', 44], ['s3', 54], ['h3', 44]];
        expect(await touchRuns()).toEqual([runs, runs, runs]);
        const pad = platform === 'ios' ? 16 : 8;
        // Each width as the first, a middle and the last column.
        for (const widths of [[120, 88, 70, 120], [70, 120, 88], [88, 70, 70]]) {
          await touchTable(widths);
          const labels = await touchLabels();
          expect(labels.map((label) => label.width)).toEqual(widths);
          for (const [index, label] of labels.entries()) {
            // An end or centre last column keeps 44 for its handle, which lies inside it (S16-l).
            const last = index === labels.length - 1;
            expect(label.height).toBe(44);
            if (last && align !== 'start') expect(label.boxEnd).toBeGreaterThanOrEqual(43.9);
            // Only such a narrow last column has too little room for its label.
            if (last && align !== 'start' && label.cut) {
              expect(label.width).toBeLessThan(120);
              continue;
            }
            expect(label.cut).toBe(false);
            expect(label.textWidth).toBeGreaterThan(15);
            // Inside its own cell.
            expect(label.start).toBeGreaterThanOrEqual(-0.1);
            expect(label.end).toBeGreaterThanOrEqual(-0.1);
            if (align === 'start') {
              expect(label.start).toBeCloseTo(pad, 0);
              expect(label.start).toBeCloseTo(label.numbersStart, 0);
            } else if (align === 'center') {
              // Centred in the cell, in the last column in the space before the handle.
              expect(Math.abs(label.offCentre - (last ? 22 : 0))).toBeLessThan(0.6);
            } else {
              // The label ends where its handle starts: before a last column, 6 (iOS) or 14 (macOS) before its numbers.
              expect(label.end).toBeCloseTo(last ? 44 : 22, 0);
              expect(label.gapToNumbers).toBeCloseTo((last ? 44 : 22) - pad, 0);
            }
          }
        }
      });

      test(`on touch the handles win over the sort button in a column of the minimum width (${platform}, ${dir}, ${align})`, async () => {
        // In the middle: the two handles share the cell and its own one wins where they meet, so the column can be widened by touch.
        await touchTable([120, 40, 120]);
        const middle: [string, number][] = [['s0', 98], ['h0', 40], ['h1', 44], ['s2', 54], ['h2', 44]];
        expect(await touchRuns()).toEqual([middle, middle, middle]);
        // Last: its own handle is as wide as the cell. First: half its handle is in the next cell, and 18 is left for sorting.
        await touchTable([40, 120, 40]);
        const ends: [string, number][] = [['s0', 18], ['h0', 44], ['s1', 76], ['h1', 22], ['h2', 40]];
        expect(await touchRuns()).toEqual([ends, ends, ends]);
      });
    }
  }
}

// The last handle lies inside its cell, so the label of the last column has to end before it.
for (const platform of ['macos', 'ios']) {
  for (const dir of ['ltr', 'rtl']) {
    for (const align of ['end', 'center']) {
      test(`on touch a tap on the label of the last column sorts it (${platform}, ${dir}, ${align})`, async () => {
        // A centred label needs a longer text to reach the handle, and a wider column to clear the handle of the column before.
        const [text, width] = align === 'end' ? ['Size', 96] : ['Date modified', platform === 'ios' ? 180 : 150];
        await mountTouch(`platform="${platform}" dir="${dir}"`, {
          columns: `[{ key: 'n', label: 'Name', width: 120 }, { key: 's', label: '${text}', sortable: true, align: '${align}', width: ${width} }]`,
          rows: `[{ id: 'x', cells: { n: 'X', s: 1 } }]`,
        });
        const label = await page.evaluate(() => {
          const root = document.querySelector('glass-table')!.shadowRoot!;
          const th = root.querySelectorAll('th')[1]!;
          const range = document.createRange();
          range.selectNodeContents(th.querySelector('.label')!);
          const text = range.getBoundingClientRect();
          const cell = th.getBoundingClientRect();
          const rtl = getComputedStyle(document.querySelector('glass-table')!).direction === 'rtl';
          const x = (text.left + text.right) / 2;
          const y = (text.top + text.bottom) / 2;
          return { x, y, end: rtl ? text.left - cell.left : cell.right - text.right, sorts: !!root.elementFromPoint(x, y)!.closest('button') };
        });
        expect(label.sorts).toBe(true);
        expect(label.end).toBeGreaterThanOrEqual(43.9);
        await page.touchscreen.tap(label.x, label.y);
        await settled();
        expect(await events()).toEqual(['glass-sort']);
      });
    }
  }
}

// S16-l: only an end or centre label keeps the handle width free, so a start label has the room of a middle column.
for (const dir of ['ltr', 'rtl']) {
  test(`on touch a start-aligned last column keeps its label width (ios, ${dir})`, async () => {
    await mountTouch(`platform="ios" dir="${dir}"`, {
      columns: `[120, 97, 97].map((width, i) => ({ key: 'c' + i, label: 'Modified', sortable: true, width }))`,
      rows: `[{ id: 'x', cells: { c0: 1, c1: 2, c2: 3 } }]`,
    });
    const [, middle, last] = await touchLabels();
    expect([middle!.width, last!.width]).toEqual([97, 97]);
    expect([middle!.cut, last!.cut]).toEqual([false, false]);
    const room = (label: typeof middle) => label!.width - label!.start - label!.boxEnd;
    expect(room(last)).toBeCloseTo(room(middle), 0);
  });
}

for (const dir of ['ltr', 'rtl']) {
  test(`on touch a tap below the header hits the row, not a resize handle (${dir})`, async () => {
    await mountTouch(`platform="macos" dir="${dir}"`, {
      columns: `[{ key: 'name', label: 'Name', sortable: true, width: 160 }, { key: 'size', label: 'Size', sortable: true, align: 'end', width: 96 }]`,
    });
    const hits = await page.evaluate(() => {
      const root = document.querySelector('glass-table')!.shadowRoot!;
      // The handle across the first column border, and the handle inside the last column that has one.
      return [...root.querySelectorAll<HTMLElement>('[part="divider"]')].map((handle) => {
        const rect = handle.getBoundingClientRect();
        const hit = root.elementFromPoint(rect.left + rect.width / 2, handle.closest('th')!.getBoundingClientRect().bottom + 2)!;
        return [hit.closest('[part="divider"]') === null, hit.closest('td') !== null, hit.closest('tr')?.dataset.id];
      });
    });
    expect(hits).toEqual([
      [true, true, 'a'],
      [true, true, 'a'],
    ]);
  });
}

test('on touch the header stays above the rows when the table scrolls, with its targets', async () => {
  await mountTouch('platform="macos" selection="single"', {
    rows: `Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, cells: { name: 'Item ' + i, size: i, kind: 'Doc' } }))`,
    wrapper: '<div id="scroller" style="block-size: 200px; overflow: auto">%</div>',
  });
  const before = await touchRuns();
  const top = await page.evaluate(() => {
    const scroller = document.querySelector('#scroller')!;
    scroller.scrollTop = 250;
    return document.querySelector('glass-table')!.shadowRoot!.querySelector('th')!.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
  expect(top).toBeCloseTo(0, 0);
  expect(await touchRuns()).toEqual(before);
});

test('on touch a column without a handle gives its sort button the whole cell, and the focus ring is drawn inside it', async () => {
  await mountTouch('platform="macos"', { columns: `[{ key: 'n', label: 'N', sortable: true, resizable: false, width: 40 }]`, rows: `[{ id: 'x', cells: { n: 'X' } }]` });
  await page.keyboard.press('Tab');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    const button = root.querySelector('th button') as HTMLElement;
    const rect = button.getBoundingClientRect();
    return {
      size: [rect.width, rect.height],
      focused: root.activeElement === button,
      ring: parseFloat(getComputedStyle(button).outlineOffset),
      line: getComputedStyle(root.querySelector('th')!, '::after').borderBottomWidth,
      // The last column, but with no handle: no room is kept for one.
      paddingEnd: getComputedStyle(button).paddingInlineEnd,
    };
  });
  expect(result.paddingEnd).toBe('0px');
  expect(result.size).toEqual([40, 44]);
  // WebKit does not Tab to a button.
  if (engineName !== 'webkit') {
    expect(result.focused).toBe(true);
    expect(result.ring).toBeLessThan(0);
  }
  expect(result.line).toBe('1px');
});

test('a row scrolled into view by the keyboard stops below the sticky header', async () => {
  await mountTouch('platform="macos" selection="single"', {
    rows: `Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, cells: { name: 'Item ' + i, size: i, kind: 'Doc' } }))`,
    wrapper: '<div id="scroller" style="block-size: 200px; overflow: auto">%</div>',
  });
  await row('r0').click();
  await page.keyboard.press('End');
  await settled();
  // Measured after every step: an engine may centre a row it scrolls to, so only some steps end under the header without the margin.
  const gaps: number[] = [];
  for (let i = 0; i < 29; i++) {
    await page.keyboard.press('ArrowUp');
    await settled();
    gaps.push(
      await page.evaluate(() => {
        const root = document.querySelector('glass-table')!.shadowRoot!;
        return (root.activeElement as HTMLElement).getBoundingClientRect().top - root.querySelector('th')!.getBoundingClientRect().bottom;
      }),
    );
  }
  expect(await focusedRow()).toBe('r0');
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-0.5);
});

test('the header cell clips, so the focus ring of a resize handle is drawn inside the handle and the ring of a sort button fits the cell', async () => {
  await mount('platform="macos"');
  const result = await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    const root = table.shadowRoot!;
    const th = root.querySelector('th') as HTMLElement;
    const clip = getComputedStyle(th).overflow;
    const thRect = th.getBoundingClientRect();
    const button = th.querySelector('button') as HTMLElement;
    const ring = parseFloat(getComputedStyle(button).outlineOffset) + 3;
    const b = button.getBoundingClientRect();
    return {
      clip,
      fitsBlock: b.top - ring >= thRect.top && b.bottom + ring <= thRect.bottom,
      fitsInline: b.left - ring >= thRect.left && b.right + ring <= thRect.right,
    };
  });
  expect(result).toEqual({ clip: 'clip', fitsBlock: true, fitsInline: true });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const handleOffset = await page.evaluate(() => {
    const active = document.querySelector('glass-table')!.shadowRoot!.activeElement as HTMLElement;
    return { part: active.getAttribute('part'), offset: parseFloat(getComputedStyle(active).outlineOffset) };
  });
  expect(handleOffset.part).toBe('divider');
  expect(handleOffset.offset).toBeLessThan(0);
});

test('the resize handles of a disabled table are out of the Tab order and aria-disabled; an enabled table has neither', async () => {
  const read = () =>
    page.evaluate(() =>
      [...document.querySelector('glass-table')!.shadowRoot!.querySelectorAll<HTMLElement>('[part="divider"]')].map((handle) => ({ tab: handle.tabIndex, disabled: handle.getAttribute('aria-disabled') })),
    );
  await mount();
  expect(await read()).toEqual([
    { tab: 0, disabled: null },
    { tab: 0, disabled: null },
  ]);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.disabled = true;
    await table.updateComplete;
  });
  await settled();
  expect(await read()).toEqual([
    { tab: -1, disabled: 'true' },
    { tab: -1, disabled: 'true' },
  ]);
  await handle('name').focus({ timeout: 500 }).catch(() => {});
  await page.keyboard.press('ArrowRight');
  await settled();
  expect((await widthsNow()).name).toBe(160);
});

// --- Misc ---

test('the header is sticky and the table does not scroll itself', async () => {
  await mount();
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-table')!.shadowRoot!;
    return [getComputedStyle(root.querySelector('th')!).position, getComputedStyle(document.querySelector('glass-table')!).overflow];
  });
  expect(info).toEqual(['sticky', 'visible']);
});

test('the row height follows the control size and the platform', async () => {
  await mount('platform="macos" control-size="small"');
  const height = (platform: string, size: string) =>
    page.evaluate(
      async ({ platform, size }) => {
        const table = document.querySelector('glass-table') as TableEl;
        table.setAttribute('platform', platform);
        table.setAttribute('control-size', size);
        await table.updateComplete;
        return Math.round(table.shadowRoot!.querySelector('tbody tr')!.getBoundingClientRect().height);
      },
      { platform, size },
    );
  expect(await height('macos', 'small')).toBe(20);
  expect(await height('macos', 'medium')).toBe(24);
  expect(await height('macos', 'large')).toBe(28);
  expect(await height('ios', 'medium')).toBe(44);
});

test('control-size resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  await page.evaluate(async () => {
    window.glassTable.defineTable();
    const table = (id: string, attributes: string) => `<glass-table id="${id}" label="${id}" platform="macos" ${attributes}></glass-table>`;
    document.body.innerHTML = `${table('own', 'control-size="small"')}<glass-config control-size="large">${table('area', '')}</glass-config>${table('free', '')}`;
    for (const element of document.querySelectorAll<TableEl>('glass-table')) {
      element.columns = [{ key: 'name', label: 'Name' }];
      element.rows = [{ id: 'a', cells: { name: 'A' } }];
    }
    await Promise.all([...document.querySelectorAll<TableEl>('glass-table')].map((element) => element.updateComplete));
  });
  const heights = () =>
    page.evaluate(() => ['own', 'area', 'free'].map((id) => Math.round(document.getElementById(id)!.shadowRoot!.querySelector('tbody tr')!.getBoundingClientRect().height)));
  // Component small 20, area large 28; the free one is the default, medium 24.
  expect(await heights()).toEqual([20, 28, 24]);
  await page.evaluate(() => window.glassTable.configure({ controlSize: 'small' }));
  await page.waitForFunction(() => Math.round(document.getElementById('free')!.shadowRoot!.querySelector('tbody tr')!.getBoundingClientRect().height) === 20);
  // The component and the area still win over the global setting.
  expect(await heights()).toEqual([20, 28, 20]);
  await page.evaluate(() => window.glassTable.resetConfig());
});

test('Increase Contrast: the lines are stronger (more-contrast state)', async () => {
  await mount('selection="single"');
  const read = () =>
    page.evaluate(async () => {
      const table = document.querySelector('glass-table') as TableEl;
      await table.updateComplete;
      const root = table.shadowRoot!;
      return { state: table.matches(':state(more-contrast)'), header: getComputedStyle(root.querySelector('th')!).borderBlockEndColor, row: getComputedStyle(root.querySelector('td')!).borderBlockEndColor };
    });
  const normal = await read();
  expect(normal.state).toBe(false);
  await page.evaluate(() => window.glassTable.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.querySelector('glass-table') as HTMLElement).matches(':state(more-contrast)'));
  const more = await read();
  expect(more.header).not.toBe(normal.header);
  expect(more.row).not.toBe(normal.row);
  await page.evaluate(() => window.glassTable.resetConfig());
});

test('right-to-left: the cell text starts at the right', async () => {
  await mount('', { wrapper: '<div dir="rtl" style="inline-size: 600px">%</div>' });
  const align = await page.evaluate(() => {
    const td = document.querySelector('glass-table')!.shadowRoot!.querySelector('tbody td')!;
    return getComputedStyle(td).textAlign;
  });
  // `start` resolves against the direction.
  expect(['start', 'right']).toContain(align);
});

test('no warning for a normal table, and a duplicate row id warns once', async () => {
  await mount();
  // Lit itself says it is in dev mode.
  const own = () => warnings.filter((text) => !text.includes('dev mode'));
  expect(own()).toEqual([]);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.rows = [
      { id: 'x', cells: {} },
      { id: 'x', cells: {} },
    ];
    await table.updateComplete;
    table.rows = [
      { id: 'y', cells: {} },
      { id: 'y', cells: {} },
    ];
    await table.updateComplete;
  });
  expect(own().filter((text) => text.includes('same id'))).toHaveLength(1);
});

// 60 s: axe runs 3 analyses per call and two calls here; WebKit needs about 2 s per analysis (about 13 s), so the 5 s default is too short.
test('axe finds no violations in a plain, a sorted and a selectable table', async () => {
  // A page the way a story has it: a main landmark with a heading.
  await mount('sort-key="name" sort-direction="ascending"', { wrapper: '<div id="storybook-root"><main><h1>Table</h1>%</main></div>' });
  expect(await axeViolations(page)).toEqual([]);
  await page.evaluate(async () => {
    const table = document.querySelector('glass-table') as TableEl;
    table.setAttribute('selection', 'multiple');
    await table.updateComplete;
  });
  await settled();
  expect(await axeViolations(page)).toEqual([]);
}, 60_000);
