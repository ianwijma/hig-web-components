// glass-outline-view (S16): the treegrid semantics, levels, opening and closing by key and click, focus on a collapse, sorting of
// siblings, selection, the form value and motion. The table features it inherits are tested in table.test.ts.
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
  columnWidths: Record<string, number>;
  validity: ValidityState;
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
  // The rows are open: a selected row that is closed away leaves the selection when the selection mode is set (S16-h).
  await mount('', { expanded: ['docs', 'reports'], wrapper: '<form>%</form>' });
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

// --- S16-h, settled (A1 to A5 of the final round) ---

test('a hidden selected row stays while the selection is none and is settled when it goes back to single or multiple', async () => {
  await mount('selection="single"', { expanded: ['docs'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['notes'];
    await outline.updateComplete;
    outline.selection = 'none';
    await outline.updateComplete;
    outline.expandedIds = [];
    await outline.updateComplete;
  });
  // Like glass-list: the ids stay while the selection is none.
  expect(await selectedIds()).toEqual(['notes']);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selection = 'single';
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
  expect(await row('docs').getAttribute('aria-selected')).toBe('true');
  // Multiple: the hidden id leaves, the visible one stays.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = ['docs'];
    outline.selection = 'none';
    await outline.updateComplete;
    outline.selectedIds = ['notes', 'readme'];
    await outline.updateComplete;
    outline.expandedIds = [];
    await outline.updateComplete;
    outline.selection = 'multiple';
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['readme']);
  expect(await events()).toEqual([]);
});

// docs > reports (disabled) > q1, and `locked` (disabled) > inner
const DISABLED_ROWS = `[
  { id: 'docs', cells: { name: 'Docs', size: 1 }, children: [
    { id: 'reports', cells: { name: 'Reports', size: 1 }, disabled: true, children: [{ id: 'q1', cells: { name: 'Q1', size: 1 } }] },
  ] },
  { id: 'locked', cells: { name: 'Locked', size: 1 }, disabled: true, children: [{ id: 'inner', cells: { name: 'Inner', size: 1 } }] },
  { id: 'readme', cells: { name: 'Readme', size: 1 } },
]`;

test('a hidden selection moves to the nearest visible ancestor that is not disabled; with none it is cleared (code and user close)', async () => {
  await mount('selection="single"', { rows: DISABLED_ROWS, expanded: ['docs', 'reports', 'locked'] });
  // From code: expandedIds hides q1; its parent `reports` is disabled, so the selection goes on to `docs`.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
    outline.expandedIds = ['docs', 'locked'];
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
  // collapse(): the closed row is disabled, so the selection goes to `docs` as well.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = ['docs', 'reports', 'locked'];
    await outline.updateComplete;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
    outline.collapse('reports');
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
  // A disabled top level row has no ancestor: the selection is cleared, from expandedIds, collapse() and collapseAll().
  const clears = ['outline.expandedIds = ["docs"]', 'outline.collapse("locked")', 'outline.collapseAll()'];
  for (const action of clears) {
    await page.evaluate(
      async ({ run }) => {
        const outline = document.querySelector('glass-outline-view') as OutlineEl;
        outline.expandedIds = ['docs', 'locked'];
        await outline.updateComplete;
        outline.selectedIds = ['inner'];
        await outline.updateComplete;
        new Function('outline', run)(outline);
        await outline.updateComplete;
      },
      { run: action },
    );
    await settled();
    expect(await selectedIds()).toEqual([]);
  }
  expect(await events()).toEqual([]);
});

test('closing over the focus of a row below a disabled row moves the focus to the nearest enabled ancestor', async () => {
  await mount('', { rows: DISABLED_ROWS, expanded: ['docs', 'reports'] });
  await focusRow('q1');
  expect(await focusedRow()).toBe('q1');
  await page.evaluate(async () => {
    (document.querySelector('glass-outline-view') as OutlineEl).collapse('reports');
    await (document.querySelector('glass-outline-view') as OutlineEl).updateComplete;
  });
  await settled();
  expect(await focusedRow()).toBe('docs');
  expect(await row('docs').getAttribute('tabindex')).toBe('0');
  // The same from expandedIds.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = ['docs', 'reports'];
    await outline.updateComplete;
  });
  await settled();
  // The key skips the disabled `reports` and moves to `q1`.
  await page.keyboard.press('ArrowDown');
  expect(await focusedRow()).toBe('q1');
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.expandedIds = ['docs'];
    await outline.updateComplete;
  });
  await settled();
  expect(await focusedRow()).toBe('docs');
  expect(await row('docs').getAttribute('tabindex')).toBe('0');
});

test('a form reset and a value set before the first render are settled when the row is hidden', async () => {
  await mount('selection="single" name="files" value="notes"', { expanded: [], wrapper: '<form>%</form>' });
  const entries = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);
  // `notes` is closed away at the end of the first update: the selection is the nearest row on screen.
  expect(await selectedIds()).toEqual(['docs']);
  expect(await entries()).toEqual([['files', 'docs']]);
  await row('readme').click();
  await settled();
  expect(await selectedIds()).toEqual(['readme']);
  await page.evaluate(async () => {
    document.querySelector('form')!.reset();
    await (document.querySelector('glass-outline-view') as OutlineEl).updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['docs']);
  expect(await entries()).toEqual([['files', 'docs']]);
  expect(await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).value)).toBe('docs');
});

test('rows going to empty drop the selection like glass-list; an id set while the rows are empty waits, and the rows that come take it when the id is there, drop it when it is not', async () => {
  await mount('selection="single" name="files"', { expanded: ['docs'], wrapper: '<form>%</form>' });
  const state = () =>
    page.evaluate(() => {
      const outline = document.querySelector('glass-outline-view') as OutlineEl;
      return { ids: outline.selectedIds, value: outline.value, form: [...new FormData(document.querySelector('form')!).entries()] };
    });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.value = 'notes';
    await outline.updateComplete;
    outline.rows = [];
    await outline.updateComplete;
  });
  await settled();
  // The selected row went with the rows (a nested row counts too): nothing is selected.
  expect(await state()).toEqual({ ids: [], value: '', form: [] });
  // Now the rows are empty: an id set from code waits for its rows.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.value = 'notes';
    await outline.updateComplete;
  });
  await settled();
  expect(await state()).toEqual({ ids: ['notes'], value: 'notes', form: [['files', 'notes']] });
  // The data comes with the id (below an open row): kept.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [{ id: 'docs', cells: { name: 'Docs', size: 1 }, children: [{ id: 'notes', cells: { name: 'Notes', size: 1 } }] }];
    await outline.updateComplete;
  });
  await settled();
  expect((await state()).ids).toEqual(['notes']);
  // A wrapper sets the value with an empty loading state; the data comes without the id: dropped.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [];
    outline.value = 'gone';
    await outline.updateComplete;
  });
  await settled();
  expect((await state()).ids).toEqual(['gone']);
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [{ id: 'docs', cells: { name: 'Docs', size: 1 } }];
    await outline.updateComplete;
  });
  await settled();
  expect(await state()).toEqual({ ids: [], value: '', form: [] });
});

/** The selection, value, form entries and validity of the outline. */
const formState = () =>
  page.evaluate(() => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    return { ids: outline.selectedIds, value: outline.value, form: [...new FormData(document.querySelector('form')!).entries()], missing: outline.validity.valueMissing };
  });

test('required while the rows are empty: the waiting id is submitted, but valueMissing holds until its row is in the tree (like glass-list)', async () => {
  await mount('selection="single" name="files" required', { expanded: ['docs'], wrapper: '<form>%</form>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [];
    await outline.updateComplete;
    outline.value = 'notes';
    await outline.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['notes'], value: 'notes', form: [['files', 'notes']], missing: true });
  // The row comes below an open row: the selection is real.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [{ id: 'docs', cells: { name: 'Docs', size: 1 }, children: [{ id: 'notes', cells: { name: 'Notes', size: 1 } }] }];
    await outline.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['notes'], value: 'notes', form: [['files', 'notes']], missing: false });
});

test('a form reset while the rows are empty gives the first selection back, waiting for its rows; the rows that come settle it', async () => {
  await mount('selection="single" name="files" value="readme" required', { expanded: ['docs'], wrapper: '<form>%</form>' });
  await row('notes').click();
  await settled();
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [];
    await outline.updateComplete;
    document.querySelector('form')!.reset();
    await outline.updateComplete;
  });
  await settled();
  expect(await formState()).toEqual({ ids: ['readme'], value: 'readme', form: [['files', 'readme']], missing: true });
  // The rows come with `readme`: selected.
  await page.evaluate(async (rows) => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = eval(rows);
    await outline.updateComplete;
  }, ROWS);
  await settled();
  expect(await formState()).toEqual({ ids: ['readme'], value: 'readme', form: [['files', 'readme']], missing: false });
  expect(await row('readme').getAttribute('aria-selected')).toBe('true');
});

for (const dir of ['ltr', 'rtl']) {
  test(`width model (${dir}): a bounded first column (indent and triangle) stays within its limits; aria-valuenow is the width on screen`, async () => {
    await mount('', { expanded: ['docs', 'reports'], wrapper: `<div dir="${dir}" style="inline-size: 600px">%</div>` });
    const read = () =>
      page.evaluate(async () => {
        const outline = document.querySelector('glass-outline-view') as OutlineEl;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const root = outline.shadowRoot!;
        const box = outline.getBoundingClientRect();
        const columns = [...root.querySelectorAll<HTMLElement>('th[data-key]')].map((th) => {
          const divider = root.querySelector<HTMLElement>(`[part="divider"][data-key="${th.dataset.key}"]`)!;
          const rect = th.getBoundingClientRect();
          return { key: th.dataset.key, width: rect.width, now: Number(divider.getAttribute('aria-valuenow')), min: Number(divider.getAttribute('aria-valuemin')), max: Number(divider.getAttribute('aria-valuemax')), start: Math.round(rect.left - box.left), end: Math.round(box.right - rect.right) };
        });
        return { columns, table: Math.round(root.querySelector('table')!.getBoundingClientRect().width), widths: outline.columnWidths };
      });
    // All bounded: `name` has no width but a maxWidth, `size` a width. The 370px that are left stay empty.
    await page.evaluate(async () => {
      const outline = document.querySelector('glass-outline-view') as OutlineEl;
      outline.columns = [{ key: 'name', label: 'Name', maxWidth: 150 }, { key: 'size', label: 'Size', width: 80, minWidth: 100 }];
      await outline.updateComplete;
    });
    const state = await read();
    for (const column of state.columns) {
      expect({ key: column.key, now: column.now }).toEqual({ key: column.key, now: Math.round(column.width) });
      expect({ key: column.key, inOrder: column.min <= column.now && column.now <= column.max }).toEqual({ key: column.key, inOrder: true });
    }
    expect(state.columns.map((column) => Math.round(column.width))).toEqual([150, 100]);
    expect(state.table).toBe(250);
    expect(state.widths).toEqual({ name: 150, size: 100 });
    // The first column starts at the inline start of the box.
    expect(dir === 'ltr' ? state.columns[0]!.start : state.columns[0]!.end).toBe(0);
  });
}

test('a form reset settles a hidden row before the form value: FormData right after reset() is already right', async () => {
  await mount('selection="single" name="files" value="notes"', { expanded: [], wrapper: '<form>%</form>' });
  await row('readme').click();
  await settled();
  const right = await page.evaluate(() => {
    document.querySelector('form')!.reset();
    // No await: the form value is read before the next update.
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(right).toEqual([['files', 'docs']]);
});

test('rows changing drops selected ids that are not in the tree any more (also below closed rows): no event, value and required follow', async () => {
  await mount('selection="multiple" required', { expanded: ['docs', 'reports'] });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1', 'notes', 'readme'];
    await outline.updateComplete;
    // `q1` is deleted; `notes` and `readme` are still in the tree.
    outline.rows = [
      { id: 'docs', cells: { name: 'Docs', size: 1 }, children: [{ id: 'reports', cells: { name: 'Reports', size: 1 }, children: [{ id: 'q2', cells: { name: 'Q2', size: 1 } }] }, { id: 'notes', cells: { name: 'Notes', size: 1 } }] },
      { id: 'readme', cells: { name: 'Readme', size: 1 } },
    ];
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['notes', 'readme']);
  expect(await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).value)).toBe('notes');
  // Every selected row deleted: nothing is selected and `required` fails.
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.rows = [{ id: 'other', cells: { name: 'Other', size: 1 } }];
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual([]);
  expect(await page.evaluate(() => (document.querySelector('glass-outline-view') as unknown as { validity: ValidityState }).validity.valueMissing)).toBe(true);
  expect(await events()).toEqual([]);
});

test('rows changing alone (expandedIds untouched) hides a selected row and the row with the focus: selection and focus go to the ancestor', async () => {
  await mount('selection="single"', { expanded: ['docs', 'reports'] });
  await row('q1').click();
  await settled();
  expect(await focusedRow()).toBe('q1');
  await page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    // `q1` is now inside `archive`, which is not open. `expandedIds` is not set.
    outline.rows = [
      { id: 'docs', cells: { name: 'Docs', size: 1 }, children: [{ id: 'notes', cells: { name: 'Notes', size: 1 } }] },
      { id: 'archive', cells: { name: 'Archive', size: 1 }, children: [{ id: 'q1', cells: { name: 'Q1', size: 1 } }] },
    ];
    await outline.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['archive']);
  expect(await focusedRow()).toBe('archive');
  expect(await row('archive').getAttribute('tabindex')).toBe('0');
  expect(await events()).toEqual([]);
});

test('a click on the empty toggle space of a row without children selects the row', async () => {
  await mount('selection="single"', { expanded: ['docs'] });
  // The empty slot has no height of its own: click where the triangle of a row with children would be.
  const point = await page.evaluate(() => {
    const row = document.querySelector('glass-outline-view')!.shadowRoot!.querySelector('tr[data-id="notes"]')!;
    const slot = row.querySelector('.toggle')!.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    return { x: slot.left + slot.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.click(point.x, point.y);
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-outline-view') as OutlineEl).selectedIds)).toEqual(['notes']);
});

// --- Touch ---

test('on touch the toggle target is centred on the toggle, and the targets of neighbouring rows do not overlap', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('platform="macos"', { expanded: ['docs'] });
  // Chromium and WebKit emulate the coarse pointer; Firefox does not, so its coarse rules are made unconditional and checked the same way.
  const pointer = await forceCoarsePointer(page, 'glass-outline-view');
  if (engineName === 'chromium') expect(pointer.native).toBe(true);
  if (!pointer.native) expect(pointer.forced.some((rule) => rule.includes('.toggle.operable::before'))).toBe(true);
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-outline-view')!.shadowRoot!;
    // `reports` is at level 2: its toggle has room on both sides inside the cell.
    const tr = root.querySelector('tbody tr[data-id="reports"]') as HTMLElement;
    const toggle = tr.querySelector('.toggle') as HTMLElement;
    const rect = toggle.getBoundingClientRect();
    const cy = rect.top + rect.height / 2;
    const cx = rect.left + rect.width / 2;
    const hit = getComputedStyle(toggle, '::before');
    const trRect = tr.getBoundingClientRect();
    const at = (dx: number, y: number) => root.elementFromPoint(cx + dx, y) as HTMLElement | null;
    const own = (dx: number) => at(dx, cy)?.closest('.toggle') === toggle;
    return {
      width: rect.width,
      token: parseFloat(getComputedStyle(toggle).getPropertyValue('--glass-size-hit-target')),
      hitWidth: parseFloat(hit.width),
      left: own(-20),
      right: own(20),
      farLeft: own(-24),
      farRight: own(24),
      // The target is clipped by its cell: just inside the row it is this row's, just below the row it is the next row's.
      inside: at(0, trRect.bottom - 3)?.closest('tr')?.dataset.id,
      below: at(0, trRect.bottom + 3)?.closest('tr')?.dataset.id,
      rowAbove: at(0, trRect.top - 3)?.closest('tr')?.dataset.id,
    };
  });
  // The touch size of the hit target token (44), not the mouse size (28).
  expect(result.token).toBe(44);
  expect(result.hitWidth).toBeGreaterThanOrEqual(result.token);
  expect(result.width).toBeLessThan(result.token);
  expect(result).toMatchObject({ left: true, right: true, farLeft: false, farRight: false, inside: 'reports', below: 'notes', rowAbove: 'docs' });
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

// 30 s: axe runs 3 analyses per call; WebKit needs about 2 s per analysis, so the 5 s default is too short.
test('axe finds no violations in an open outline', async () => {
  // A page the way a story has it: a main landmark with a heading.
  await mount('selection="single"', { expanded: ['docs', 'reports'], wrapper: '<div id="storybook-root"><main><h1>Outline</h1>%</main></div>' });
  await page.evaluate(async () => {
    const outline = document.querySelector('glass-outline-view') as OutlineEl;
    outline.selectedIds = ['q1'];
    await outline.updateComplete;
  });
  expect(await axeViolations(page)).toEqual([]);
}, 30_000);
