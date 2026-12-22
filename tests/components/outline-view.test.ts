// glass-outline-view (S16): the treegrid semantics, levels, opening and closing by key and click, focus on a collapse, sorting of
// siblings, selection, the form value and motion. The table features it inherits are tested in table.test.ts.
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
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./outline-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type OutlineEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  columns: unknown[];
  rows: unknown[];
  selection: string;
  selectedIds: string[];
  expandedIds: string[];
  sort: { key: string; direction: string } | null;
  value: string;
  expand(id: string): void;
  collapse(id: string): void;
  toggle(id: string): void;
  expandAll(): void;
  collapseAll(): void;
};

const COLUMNS = `[
  { key: 'name', label: 'Name', sortable: true, width: 160 },
  { key: 'size', label: 'Size', sortable: true, align: 'end', width: 80 },
]`;
// docs (folder) > [reports (folder) > [q1, q2], notes], photos (folder) > [beach], readme
const ROWS = `[
  { id: 'docs', cells: { name: 'Docs', size: 100 }, children: [
    { id: 'reports', cells: { name: 'Reports', size: 60 }, children: [
      { id: 'q2', cells: { name: 'Q2', size: 30 } },
      { id: 'q1', cells: { name: 'Q1', size: 50 } },
    ] },
    { id: 'notes', cells: { name: 'Notes', size: 4 } },
  ] },
  { id: 'photos', cells: { name: 'Photos', size: 2000 }, children: [{ id: 'beach', cells: { name: 'Beach', size: 1000 } }] },
  { id: 'readme', cells: { name: 'Readme', size: 12 } },
]`;

/** Defines the tag, sets the page markup and the data, and waits until the outline has rendered. */
async function mount(attributes = '', options: { rows?: string; expanded?: string[]; wrapper?: string } = {}) {
  await page.evaluate(
    async ({ attrs, columns, rows, expanded, wrapper }) => {
      window.glassOutline.defineOutline();
      document.body.innerHTML = wrapper.replace('%', `<glass-outline-view label="Files" ${attrs}></glass-outline-view>`);
      const outline = document.querySelector('glass-outline-view') as OutlineEl;
      outline.columns = eval(columns);
      outline.rows = eval(rows);
      outline.expandedIds = expanded;
      await outline.updateComplete;
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const type of ['input', 'change', 'glass-sort']) outline.addEventListener(type, () => events.push(type));
    },
    { attrs: attributes, columns: COLUMNS, rows: options.rows ?? ROWS, expanded: options.expanded ?? [], wrapper: options.wrapper ?? '%' },
  );
}

function settled() {
  return page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await outline.updateComplete;
  });
}

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events.slice());

/** The ids of the rows on screen, in order (the copies of rows that fade out have no id: see `bodyOrder`). */
const shownIds = () => page.evaluate(() => [...document.querySelector('glass-outline-view')!.shadowRoot!.querySelectorAll<HTMLElement>('tbody tr[data-id]')].map((tr) => tr.dataset.id));

/** Every row of the body, in order, with `undefined` for a copy of a row that fades out. */
const bodyOrder = () => page.evaluate(() => [...document.querySelector('glass-outline-view')!.shadowRoot!.querySelectorAll<HTMLElement>('tbody tr')].map((tr) => tr.dataset.id));

/** The id of the row that has DOM focus inside the outline, or null. */
const focusedRow = () => page.evaluate(() => (document.querySelector('glass-outline-view')!.shadowRoot!.activeElement as HTMLElement | null)?.dataset.id ?? null);

const expandedIds = () => page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).expandedIds);
const selectedIds = () => page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).selectedIds);

const row = (id: string) => page.locator(`glass-outline-view tbody tr[data-id="${id}"]`);

/** Focuses a row by clicking nothing: the row takes focus from code (no selection change). */
async function focusRow(id: string) {
  await page.evaluate((target) => {
    (document.querySelector('glass-outline-view')!.shadowRoot!.querySelector(`tbody tr[data-id="${target}"]`) as HTMLElement).focus();
  }, id);
}

// --- Semantics ---

test('is a treegrid with one Tab stop and levels, set size and position on the rows', async () => {
  await mount('', { expanded: ['docs', 'reports'] });
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-outline-view')!.shadowRoot!;
    return {
      role: root.querySelector('table')!.getAttribute('role'),
      rows: [...root.querySelectorAll<HTMLElement>('tbody tr')].map((tr) => [
        tr.dataset.id,
        tr.getAttribute('aria-level'),
        tr.getAttribute('aria-setsize'),
        tr.getAttribute('aria-posinset'),
        tr.getAttribute('aria-expanded'),
        tr.tabIndex,
      ]),
    };
  });
  expect(info.role).toBe('treegrid');
  expect(info.rows).toEqual([
    ['docs', '1', '3', '1', 'true', 0],
    ['reports', '2', '2', '1', 'true', -1],
    ['q2', '3', '2', '1', null, -1],
    ['q1', '3', '2', '2', null, -1],
    ['notes', '2', '2', '2', null, -1],
    ['photos', '1', '3', '2', 'false', -1],
    ['readme', '1', '3', '3', null, -1],
  ]);
});

test('rows take focus even without selection, and a closed row hides its descendants', async () => {
  await mount();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await page.evaluate(() => document.querySelector('glass-outline-view')!.shadowRoot!.querySelector('table')!.getAttribute('aria-multiselectable'))).toBeNull();
  // The header holds 2 sort buttons and 2 resize handles; the next Tab stop is the body, one row.
  for (let stop = 0; stop < 4; stop += 1) await page.keyboard.press('Tab');
  expect(await focusedRow()).toBeNull();
  await page.keyboard.press('Tab');
  expect(await focusedRow()).toBe('docs');
});

test('the triangle is hidden from assistive technology, is not a Tab stop and follows the open state', async () => {
  await mount('', { expanded: ['docs'] });
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-outline-view')!.shadowRoot!;
    const triangles = [...root.querySelectorAll<HTMLElement>('glass-disclosure-triangle')];
    return { count: triangles.length, open: triangles.map((el) => el.hasAttribute('open')), tabs: triangles.map((el) => el.tabIndex) };
  });
  // docs (open), reports (closed), photos (closed): three rows with children.
  expect(info.count).toBe(3);
  expect(info.open).toEqual([true, false, false]);
  expect(info.tabs.every((tab) => tab === -1)).toBe(true);
});

test('the first column indents one step per level', async () => {
  await mount('', { expanded: ['docs', 'reports'] });
  const indents = await page.evaluate(() => {
    const root = document.querySelector('glass-outline-view')!.shadowRoot!;
    const step = parseFloat(getComputedStyle(document.querySelector('glass-outline-view')!).getPropertyValue('--glass-size-outline-indent'));
    const left = (id: string) => root.querySelector(`tr[data-id="${id}"] .text`)!.getBoundingClientRect().left;
    return { step, docs: left('docs'), reports: left('reports'), q2: left('q2'), readme: left('readme') };
  });
  expect(indents.step).toBeGreaterThan(0);
  expect(Math.round(indents.reports - indents.docs)).toBe(indents.step);
  expect(Math.round(indents.q2 - indents.reports)).toBe(indents.step);
  // A row without children lines up with a row that has them at the same level.
  expect(indents.readme).toBe(indents.docs);
});

// --- Opening and closing ---

test('clicking the triangle opens and closes the row without selecting it and without an event', async () => {
  await mount('selection="single"');
  await page.locator('glass-outline-view tr[data-id="docs"] .toggle').click();
  await settled();
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
  expect(await expandedIds()).toEqual(['docs']);
  expect(await selectedIds()).toEqual([]);
  await page.locator('glass-outline-view tr[data-id="docs"] .toggle').click();
  await settled();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await events()).toEqual([]);
});

test('Right opens a closed row, then moves to the first child; Left closes, then moves to the parent', async () => {
  await mount();
  await focusRow('docs');
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
  expect(await focusedRow()).toBe('docs');
  await page.keyboard.press('ArrowRight');
  expect(await focusedRow()).toBe('reports');
  // A closed parent opens first.
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await shownIds()).toContain('q2');
  expect(await focusedRow()).toBe('reports');
  await page.keyboard.press('ArrowRight');
  expect(await focusedRow()).toBe('q2');
  // A row without children: Right does nothing.
  await page.keyboard.press('ArrowRight');
  expect(await focusedRow()).toBe('q2');
  // Left on a leaf goes to the parent, Left on an open row closes it, Left on a closed row goes to its parent.
  await page.keyboard.press('ArrowLeft');
  expect(await focusedRow()).toBe('reports');
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await shownIds()).not.toContain('q2');
  expect(await focusedRow()).toBe('reports');
  await page.keyboard.press('ArrowLeft');
  expect(await focusedRow()).toBe('docs');
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  // A top level closed row: Left does nothing.
  await page.keyboard.press('ArrowLeft');
  expect(await focusedRow()).toBe('docs');
});

test('in right-to-left text the arrows are mirrored', async () => {
  await mount('', { wrapper: '<div dir="rtl">%</div>' });
  await focusRow('docs');
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
});

test('Enter opens and closes a row with children; * opens the siblings', async () => {
  await mount();
  await focusRow('docs');
  await page.keyboard.press('Enter');
  await settled();
  expect(await expandedIds()).toEqual(['docs']);
  await page.keyboard.press('Enter');
  await settled();
  expect(await expandedIds()).toEqual([]);
  await page.keyboard.press('*');
  await settled();
  expect((await expandedIds()).sort()).toEqual(['docs', 'photos']);
  expect(await events()).toEqual([]);
});

test('Up, Down, Home and End move through the rows that are shown', async () => {
  await mount('', { expanded: ['docs'] });
  await focusRow('docs');
  await page.keyboard.press('ArrowDown');
  expect(await focusedRow()).toBe('reports');
  await page.keyboard.press('End');
  expect(await focusedRow()).toBe('readme');
  await page.keyboard.press('ArrowUp');
  expect(await focusedRow()).toBe('photos');
  await page.keyboard.press('Home');
  expect(await focusedRow()).toBe('docs');
});

test('closing a row that holds the focus of a descendant moves the focus to that row', async () => {
  await mount('', { expanded: ['docs', 'reports'] });
  await focusRow('q1');
  expect(await focusedRow()).toBe('q1');
  await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).collapse('docs'));
  await settled();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await focusedRow()).toBe('docs');
  // The roving Tab stop is on it too.
  expect(await row('docs').getAttribute('tabindex')).toBe('0');
});

test('expandAll, collapseAll, expand, collapse and toggle', async () => {
  await mount();
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandAll();
    await outline.updateComplete;
  });
  expect(await shownIds()).toEqual(['docs', 'reports', 'q2', 'q1', 'notes', 'photos', 'beach', 'readme']);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.collapseAll();
    await outline.updateComplete;
  });
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expand('photos');
    outline.toggle('docs');
    await outline.updateComplete;
  });
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'beach', 'readme']);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.collapse('photos');
    outline.toggle('docs');
    await outline.updateComplete;
  });
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await events()).toEqual([]);
});

test('expandedIds is the source: ids of rows without children or that do not exist change nothing', async () => {
  await mount('', { expanded: ['readme', 'nope'] });
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await row('readme').getAttribute('aria-expanded')).toBeNull();
});

// --- Sorting ---

test('sorting sorts the siblings within each level and keeps the tree', async () => {
  await mount('', { expanded: ['docs', 'reports'] });
  await page.locator('glass-outline-view').getByRole('button', { name: 'Size' }).click();
  await settled();
  // Ascending by size: readme 12, docs 100, photos 2000; below docs: notes 4, reports 60; below reports: q2 30, q1 50.
  expect(await shownIds()).toEqual(['readme', 'docs', 'notes', 'reports', 'q2', 'q1', 'photos']);
  await page.locator('glass-outline-view').getByRole('button', { name: 'Size' }).click();
  await settled();
  expect(await shownIds()).toEqual(['photos', 'docs', 'reports', 'q1', 'q2', 'notes', 'readme']);
  expect(await events()).toEqual(['glass-sort', 'glass-sort']);
});

test('a cancelled glass-sort leaves the tree as it is', async () => {
  await mount('', { expanded: ['docs'] });
  await page.evaluate(() => document.querySelector('glass-outline-view')!.addEventListener('glass-sort', (event) => event.preventDefault()));
  await page.locator('glass-outline-view').getByRole('button', { name: 'Name' }).click();
  await settled();
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
  expect(await page.evaluate(() => document.querySelector('glass-outline-view')!.shadowRoot!.querySelector('th')!.getAttribute('aria-sort'))).toBe('ascending');
});

// --- Selection and form ---

test('selection works like the table: click selects, input then change, a click on the triangle does not', async () => {
  await mount('selection="multiple"', { expanded: ['docs'] });
  await row('notes').click();
  await settled();
  expect(await selectedIds()).toEqual(['notes']);
  expect(await events()).toEqual(['input', 'change']);
  expect(await row('notes').getAttribute('aria-selected')).toBe('true');
  await page.locator('glass-outline-view tr[data-id="photos"] .toggle').click();
  await settled();
  expect(await selectedIds()).toEqual(['notes']);
  expect(await events()).toEqual(['input', 'change']);
});

test('keyboard selection and opening do not clash: Space toggles the row, Right does not select', async () => {
  await mount('selection="multiple"');
  await focusRow('docs');
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await selectedIds()).toEqual([]);
  await page.keyboard.press('Space');
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
});

test('a selected row that is closed away leaves a multiple selection and the form value; the rest stays', async () => {
  await mount('selection="multiple" name="files"', { expanded: ['docs'], wrapper: '<form>%</form>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['notes', 'readme'];
    await outline.updateComplete;
    outline.collapse('docs');
    await outline.updateComplete;
  });
  expect(await selectedIds()).toEqual(['readme']);
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).getAll('files')])).toEqual(['readme']);
  // From code: no event.
  expect(await events()).toEqual([]);
});

test('single selection: Right and Left select the row the focus moves to, like Up and Down (S13-e)', async () => {
  await mount('selection="single"', { expanded: ['docs'] });
  await row('docs').click();
  await settled();
  await page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
  // Right on an open row: focus and selection go to the first child.
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await focusedRow()).toBe('reports');
  expect(await selectedIds()).toEqual(['reports']);
  expect(await events()).toEqual(['input', 'change']);
  // Left on a closed row: focus and selection go to the parent.
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await focusedRow()).toBe('docs');
  expect(await selectedIds()).toEqual(['docs']);
  expect(await row('docs').getAttribute('aria-selected')).toBe('true');
  expect(await row('reports').getAttribute('aria-selected')).toBe('false');
  // Opening and closing in place does not change the selection.
  await page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
  expect(await events()).toEqual([]);
});

test('multiple selection: Right and Left move focus only', async () => {
  await mount('selection="multiple"', { expanded: ['docs'] });
  await focusRow('docs');
  await page.keyboard.press('ArrowRight');
  await settled();
  expect(await focusedRow()).toBe('reports');
  expect(await selectedIds()).toEqual([]);
  expect(await events()).toEqual([]);
});

test('closing a row over a selected child: single selects the closed row, multiple drops the hidden rows', async () => {
  await mount('selection="single"', { expanded: ['docs'] });
  await row('notes').click();
  await settled();
  await focusRow('docs');
  await page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
  // By key: the user changed the selection, so input and change fire.
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  expect(await selectedIds()).toEqual(['docs']);
  expect(await row('docs').getAttribute('aria-selected')).toBe('true');
  expect(await events()).toEqual(['input', 'change']);
  // From code: the same result, no event.
  await mount('selection="single"', { expanded: ['docs', 'reports'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
    outline.collapse('docs');
    await outline.updateComplete;
  });
  expect(await selectedIds()).toEqual(['docs']);
  expect(await events()).toEqual([]);
  await mount('selection="multiple"', { expanded: ['docs', 'reports'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1', 'notes', 'readme'];
    await outline.updateComplete;
    outline.collapseAll();
    await outline.updateComplete;
  });
  expect(await selectedIds()).toEqual(['readme']);
});

test('the form value is one entry per selected id', async () => {
  await mount('', { wrapper: '<form>%</form>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.setAttribute('name', 'files');
    outline.setAttribute('selection', 'multiple');
    outline.selectedIds = ['q1', 'readme'];
    await outline.updateComplete;
  });
  const entries = await page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);
  expect(entries).toEqual([
    ['files', 'q1'],
    ['files', 'readme'],
  ]);
});

// --- Motion ---

test('S16-h holds when expandedIds is set from code: multiple drops hidden selected rows from the selection and the form value, no event', async () => {
  await mount('selection="multiple" name="files"', { expanded: ['docs', 'reports'], wrapper: '<form>%</form>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1', 'notes', 'readme'];
    await outline.updateComplete;
    outline.expandedIds = [];
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['readme']);
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).getAll('files')])).toEqual(['readme']);
  expect(await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).value)).toBe('readme');
  expect(await events()).toEqual([]);
});

test('S16-h holds for new rows: a selected row that the new data hides leaves the selection', async () => {
  await mount('selection="multiple"', { expanded: ['docs'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['notes', 'readme'];
    await outline.updateComplete;
    // The same ids, but `docs` is not open any more in the new tree: `expandedIds` and `rows` change together.
    outline.rows = [{ id: 'docs', cells: { name: 'Docs', size: 1 }, children: [{ id: 'notes', cells: { name: 'Notes', size: 1 } }] }, { id: 'readme', cells: { name: 'Readme', size: 1 } }];
    outline.expandedIds = [];
    await outline.updateComplete;
  });
  expect(await selectedIds()).toEqual(['readme']);
  expect(await events()).toEqual([]);
});

test('S16-h holds when expandedIds is set from code: single selection moves to the closed row', async () => {
  await mount('selection="single"', { expanded: ['docs', 'reports'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
    outline.expandedIds = ['docs'];
    await outline.updateComplete;
  });
  expect(await selectedIds()).toEqual(['reports']);
  expect(await row('reports').getAttribute('aria-selected')).toBe('true');
  expect(await events()).toEqual([]);
});

test('expandedIds set from code over the focused row moves focus and the Tab stop to the nearest visible ancestor', async () => {
  await mount('', { expanded: ['docs', 'reports'] });
  await focusRow('q1');
  expect(await focusedRow()).toBe('q1');
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = ['docs'];
    await outline.updateComplete;
  });
  await settled();
  expect(await focusedRow()).toBe('reports');
  expect(await row('reports').getAttribute('tabindex')).toBe('0');
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = [];
    await outline.updateComplete;
  });
  await settled();
  expect(await focusedRow()).toBe('docs');
  expect(await row('docs').getAttribute('tabindex')).toBe('0');
});

test('a user close updates expandedIds before input and change fire', async () => {
  await mount('selection="single"', { expanded: ['docs'] });
  await row('notes').click();
  await settled();
  await focusRow('docs');
  await page.evaluate(() => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    const seen: string[][] = [];
    (window as unknown as { seenExpanded: string[][] }).seenExpanded = seen;
    outline.addEventListener('input', () => seen.push([...outline.expandedIds]));
    outline.addEventListener('change', () => seen.push([...outline.expandedIds]));
  });
  await page.keyboard.press('ArrowLeft');
  await settled();
  expect(await page.evaluate(() => (window as unknown as { seenExpanded: string[][] }).seenExpanded)).toEqual([[], []]);
});

const animationsOn = (id: string) => page.evaluate((target) => document.querySelector('glass-outline-view')!.shadowRoot!.querySelector(`tr[data-id="${target}"]`)!.getAnimations().length, id);

test('rows that a row opening brings fade in; the first rows do not', async () => {
  await mount();
  expect(await animationsOn('docs')).toBe(0);
  await page.evaluate(() => {
    (document.querySelector('glass-outline-view') as OutlineEl).expand('docs');
  });
  await settled();
  expect(await animationsOn('reports')).toBeGreaterThan(0);
  // A row that was there before does not animate.
  expect(await animationsOn('photos')).toBe(0);
});

/** The inert copies of rows that fade out: rows of the body without an id. */
const ghosts = () => page.evaluate(() => [...document.querySelector('glass-outline-view')!.shadowRoot!.querySelectorAll<HTMLElement>('tbody > tr:not([data-id])')].map((tr) => ({ hidden: tr.getAttribute('aria-hidden'), inert: tr.inert, animations: tr.getAnimations().length })));

test('rows that a closing row takes away fade out (exit) and are then gone; the copies are hidden and inert', async () => {
  await mount('', { expanded: ['docs'] });
  await page.evaluate(() => {
    (document.querySelector('glass-outline-view') as OutlineEl).collapse('docs');
  });
  await page.evaluate(async () => {
    await (document.querySelector('glass-outline-view') as OutlineEl).updateComplete;
  });
  // The real rows are gone at once; two copies (reports, notes) fade.
  // The copies sit where their rows were: under the closed row.
  expect(await bodyOrder()).toEqual(['docs', undefined, undefined, 'photos', 'readme']);
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
  const during = await ghosts();
  expect(during).toHaveLength(2);
  expect(during.every((ghost) => ghost.hidden === 'true' && ghost.inert && ghost.animations > 0)).toBe(true);
  await page.waitForFunction(() => document.querySelector('glass-outline-view')!.shadowRoot!.querySelectorAll('tbody > tr:not([data-id])').length === 0);
  expect(await shownIds()).toEqual(['docs', 'photos', 'readme']);
});

test('a quick close then reopen removes the fading copies at once: no row shows twice', async () => {
  await mount('', { expanded: ['docs'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.collapse('docs');
    await outline.updateComplete;
  });
  expect(await ghosts()).toHaveLength(2);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expand('docs');
    await outline.updateComplete;
  });
  expect(await ghosts()).toEqual([]);
  expect(await shownIds()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
  expect(await bodyOrder()).toEqual(['docs', 'reports', 'notes', 'photos', 'readme']);
});

test('a closing row leaves no copies with motion="none"', async () => {
  await mount('motion="none"', { expanded: ['docs'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.collapse('docs');
    await outline.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(await ghosts()).toEqual([]);
});

test('Reduce Motion fades the new rows and motion="none" shows them at once', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount();
  await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).expand('docs'));
  await settled();
  expect(await animationsOn('reports')).toBeGreaterThan(0);
  const opacity = await page.evaluate(() => document.querySelector('glass-outline-view')!.shadowRoot!.querySelector<HTMLElement>('tr[data-id="reports"]')!.getAnimations().map((anim) => (anim as CSSTransition).transitionProperty ?? ''));
  // Only the fade: no movement is declared for the row.
  expect(opacity.every((name) => name === '' || name.includes('opacity'))).toBe(true);
  await mount('motion="none"');
  await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).expand('docs'));
  await settled();
  expect(await animationsOn('reports')).toBe(0);
});

// --- Accessibility ---

test('axe finds no violations in an open outline', async () => {
  // A page the way a story has it: a main landmark with a heading.
  await mount('selection="single"', { expanded: ['docs', 'reports'], wrapper: '<div id="storybook-root"><main><h1>Outline</h1>%</main></div>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
  });
  expect(await axeViolations(page)).toEqual([]);
});
