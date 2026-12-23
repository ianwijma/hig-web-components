// glass-column-view (S17): columns that open on selection, the arrow keys across columns, the value and its events, new data, the form
// value, the preview, the widths and motion. The keys within a column are the ones of glass-list (list.test.ts).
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
      lib: { entry: fileURLToPath(new URL('./column-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type ViewEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  items: unknown[];
  value: string;
  selectedPath: string[];
  validity: ValidityState;
};

/** docs > [reports > [q1, q2], notes, locked (disabled)], photos > [beach], empty > [], readme */
const ITEMS = `[
  { id: 'docs', label: 'Docs', children: [
    { id: 'reports', label: 'Reports', children: [{ id: 'q1', label: 'Q1' }, { id: 'q2', label: 'Q2' }] },
    { id: 'notes', label: 'Notes' },
    { id: 'locked', label: 'Locked', disabled: true },
  ] },
  { id: 'photos', label: 'Photos', children: [{ id: 'beach', label: 'Beach' }] },
  { id: 'empty', label: 'Empty', children: [] },
  { id: 'readme', label: 'Readme' },
]`;

/** Defines the tag, sets the page and the data, and waits until the view has rendered. */
async function mount(attributes = '', options: { items?: string; wrapper?: string; content?: string } = {}) {
  await page.evaluate(
    ({ attrs, items, wrapper, content }) => {
      window.glassColumns.defineView();
      document.body.innerHTML = wrapper.replace('%', `<glass-column-view label="Files" ${attrs}>${content}</glass-column-view>`);
      const view = document.querySelector('glass-column-view') as ViewEl;
      view.items = eval(items) as unknown[];
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const type of ['input', 'change']) document.body.addEventListener(type, (event) => event.target === view && events.push(`${type}:${view.value}`));
    },
    { attrs: attributes, items: options.items ?? ITEMS, wrapper: options.wrapper ?? '%', content: options.content ?? '' },
  );
  await settled();
}

function settled() {
  return page.evaluate(async () => {
    const view = document.querySelector('glass-column-view') as ViewEl;
    for (let round = 0; round < 3; round++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await view.updateComplete;
      await Promise.all([...view.shadowRoot!.querySelectorAll('glass-list, glass-list-row')].map((el) => (el as ViewEl).updateComplete));
    }
  });
}

/** Runs `script` with `view` in scope. */
async function run(script: string) {
  const result = await page.evaluate((source) => new Function('view', source)(document.querySelector('glass-column-view')) as unknown, script);
  await settled();
  return result;
}

/** The open columns (their row ids), the selected id per column, the focused row, and the events since the last look. */
function look() {
  return page.evaluate(() => {
    const view = document.querySelector('glass-column-view') as ViewEl;
    const lists = [...view.shadowRoot!.querySelectorAll('.column:not([data-leaving]) .list')];
    return {
      columns: lists.map((list) => [...list.querySelectorAll('glass-list-row')].map((row) => row.getAttribute('value')).join(' ')),
      selected: lists.map((list) => list.querySelector('[aria-selected="true"]')?.getAttribute('value') ?? null),
      path: view.selectedPath,
      value: view.value,
      focus: view.shadowRoot!.activeElement?.getAttribute('value') ?? null,
      events: (window as unknown as { events: string[] }).events.splice(0).join(' '),
    };
  });
}

const row = (id: string) => page.locator(`glass-column-view glass-list-row[value="${id}"]`);

async function press(...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await settled();
  }
}

const TOP = 'docs photos empty readme';

test('importing registers nothing; the first column shows the top level', async () => {
  expect(await page.evaluate(() => customElements.get('glass-column-view') === undefined)).toBe(true);
  await mount();
  expect(await look()).toEqual({ columns: [TOP], selected: [null], path: [], value: '', focus: null, events: '' });
});

test('choosing an item opens the next column, and closes the ones that no longer belong', async () => {
  await mount();
  await row('docs').click();
  await settled();
  expect(await look()).toEqual({ columns: [TOP, 'reports notes locked'], selected: ['docs', null], path: ['docs'], value: 'docs', focus: 'docs', events: 'input:docs change:docs' });
  await row('reports').click();
  await settled();
  expect(await look()).toMatchObject({ columns: [TOP, 'reports notes locked', 'q1 q2'], selected: ['docs', 'reports', null], value: 'reports' });
  await row('q2').click();
  await settled();
  expect(await look()).toMatchObject({ selected: ['docs', 'reports', 'q2'], path: ['docs', 'reports', 'q2'] });
  // An item that is selected already: the columns after its own close, once.
  await row('docs').click();
  await settled();
  expect(await look()).toMatchObject({ columns: [TOP, 'reports notes locked'], selected: ['docs', null], value: 'docs', events: 'input:docs change:docs' });
  await row('empty').click();
  await settled();
  expect((await look()).columns).toEqual([TOP, '']);
  await row('readme').click();
  await settled();
  expect((await look()).columns).toEqual([TOP]);
  // The same item again is no change.
  await look();
  await row('readme').click();
  await settled();
  expect((await look()).events).toBe('');
});

test('a disabled item cannot be chosen', async () => {
  await mount('value="docs"');
  await row('locked').click({ force: true });
  await settled();
  expect(await look()).toMatchObject({ value: 'docs', events: '' });
});

test('Right and Left move across the columns, Up and Down within one', async () => {
  await mount();
  await press('Tab');
  expect(await look()).toMatchObject({ focus: 'docs', value: '' });
  // Nothing chosen yet: Right chooses the focused item, then goes into its column.
  await press('ArrowRight');
  expect(await look()).toMatchObject({ focus: 'docs', value: 'docs' });
  await press('ArrowRight');
  expect(await look()).toMatchObject({ focus: 'reports', path: ['docs', 'reports'], events: 'input:reports change:reports' });
  await press('ArrowRight', 'ArrowDown');
  expect(await look()).toMatchObject({ focus: 'q2', path: ['docs', 'reports', 'q2'] });
  await press('ArrowRight');
  expect((await look()).focus).toBe('q2');
  await press('ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'reports', value: 'reports', columns: [TOP, 'reports notes locked', 'q1 q2'], events: 'input:reports change:reports' });
  await press('ArrowDown');
  // The disabled item is skipped at the end.
  await press('ArrowDown');
  expect(await look()).toMatchObject({ focus: 'notes', columns: [TOP, 'reports notes locked'] });
  await press('ArrowLeft', 'ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'docs', value: 'docs' });
  await press('End', 'ArrowUp', 'ArrowRight');
  // An empty column has nothing to go to.
  expect(await look()).toMatchObject({ focus: 'empty', value: 'empty' });
});

test('Right and Left swap in right-to-left text', async () => {
  await mount('dir="rtl" value="docs"');
  await press('Tab', 'ArrowLeft');
  expect((await look()).focus).toBe('reports');
  await press('ArrowRight');
  expect((await look()).focus).toBe('docs');
});

test('Enter and typing: Enter on a selected item closes the columns after its own', async () => {
  await mount('value="q1"');
  await press('Tab');
  expect((await look()).focus).toBe('docs');
  await press('Enter');
  expect(await look()).toMatchObject({ value: 'docs', events: 'input:docs change:docs' });
  await press('r');
  expect(await look()).toMatchObject({ focus: 'readme', value: 'readme' });
});

test('each column is one Tab stop, at its selected item', async () => {
  await mount('value="q2" fixed');
  const stops: (string | null)[] = [];
  for (let index = 0; index < 4; index++) {
    await press('Tab');
    stops.push((await look()).focus);
  }
  expect(stops).toEqual(['docs', 'reports', 'q2', null]);
});

test('a column or a strip that scrolls is no Tab stop of its own', async () => {
  const many = `[{ id: 'a', label: 'A', children: Array.from({ length: 40 }, (_, i) => ({ id: 'y' + i, label: 'Y' + i })) }, ...Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, label: 'X' + i }))]`;
  await mount('value="y3" fixed style="inline-size: 260px; block-size: 160px"', { items: many, wrapper: '<button>Before</button>%<button>After</button>' });
  const stops: (string | null)[] = [];
  for (let index = 0; index < 4; index++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => document.activeElement?.shadowRoot?.activeElement?.getAttribute('value') ?? document.activeElement?.localName ?? null));
  }
  expect(stops).toEqual(['button', 'a', 'y3', 'button']);
  // `focus()` goes to the selected item, not to the box that scrolls.
  await run('view.focus()');
  expect((await look()).focus).toBe('y3');
  await run(`view.value = ''`);
  await run('document.activeElement.blur(); view.focus()');
  expect((await look()).focus).toBe('a');
});

test('roles, names, the description and aria-controls', async () => {
  await mount('value="docs"');
  const found = await page.evaluate(() => {
    const root = document.querySelector('glass-column-view')!.shadowRoot!;
    const base = root.querySelector('.base')!;
    const lists = [...root.querySelectorAll('.list')] as (HTMLElement & { internals: ElementInternals })[];
    const rows = [...lists[0]!.querySelectorAll('glass-list-row')] as (HTMLElement & { internals: ElementInternals })[];
    return {
      group: [base.getAttribute('role'), base.getAttribute('aria-label')],
      lists: lists.map((list) => [list.internals.role, list.getAttribute('aria-label')]),
      option: rows[0]!.internals.role,
      described: rows.map((el) => el.getAttribute('aria-description')),
      controls: rows.map((el) => el.getAttribute('aria-controls')),
      second: lists[1]!.id,
    };
  });
  expect(found).toEqual({
    group: ['group', 'Files'],
    lists: [['listbox', 'Files'], ['listbox', 'Docs']],
    option: 'option',
    described: ['Opens a column', 'Opens a column', 'Opens a column', null],
    controls: [found.second, null, null, null],
    second: found.second,
  });
  await run(`view.opensLabel = 'Opent een kolom'`);
  expect(await page.evaluate(() => document.querySelector('glass-column-view')!.shadowRoot!.querySelector('glass-list-row')!.getAttribute('aria-description'))).toBe('Opent een kolom');
});

test('value from code opens the way and fires nothing; an unknown id is no selection', async () => {
  await mount();
  await run(`view.value = 'q1'`);
  expect(await look()).toMatchObject({ path: ['docs', 'reports', 'q1'], selected: ['docs', 'reports', 'q1'], events: '' });
  expect(await run(`view.value = 'nope'; return view.value`)).toBe('');
  expect(await look()).toMatchObject({ columns: [TOP], selected: [null], value: '' });
});

test('new items: the selection stays, falls back to the item above, and waits while there are none', async () => {
  await mount('value="notes"');
  const same = await page.evaluateHandle(() => document.querySelector('glass-column-view')!.shadowRoot!.querySelectorAll('.list')[1]!);
  await run(`view.items = ${ITEMS}`);
  expect(await look()).toMatchObject({ value: 'notes', events: '' });
  expect(await page.evaluate((list) => list.isConnected, same)).toBe(true);
  // Notes is gone: Docs is what is left of the path.
  await run(`view.items = [{ id: 'docs', label: 'Docs', children: [{ id: 'other', label: 'Other' }] }]`);
  expect(await look()).toMatchObject({ value: 'docs', columns: ['docs', 'other'], events: '' });
  // A value that is set together with the items wins over the fallback, in either order.
  await run(`view.items = ${ITEMS}; view.value = 'notes'`);
  await run(`view.items = [{ id: 'docs', label: 'Docs' }]; view.value = ''`);
  expect((await look()).value).toBe('');
  await run(`view.items = ${ITEMS}; view.value = 'notes'`);
  await run(`view.value = ''; view.items = [{ id: 'docs', label: 'Docs' }]`);
  expect((await look()).value).toBe('');
  await run(`view.value = 'docs'`);
  await run('view.items = []');
  expect((await look()).value).toBe('');
  await run(`view.value = 'q1'`);
  expect(await look()).toMatchObject({ value: 'q1', path: [] });
  await run(`view.items = ${ITEMS}`);
  expect((await look()).path).toEqual(['docs', 'reports', 'q1']);
  // A level that is loaded when it is opened.
  await run(`view.value = 'empty'`);
  await run(`view.items = view.items.map((item) => item.id === 'empty' ? { ...item, children: [{ id: 'late', label: 'Late' }] } : item)`);
  expect(await look()).toMatchObject({ value: 'empty', columns: [TOP, 'late'] });
});

test('in a form: value, reset, required, restore and disabled', async () => {
  await mount('name="file" required', { wrapper: '<form>%</form>' });
  const data = () => page.evaluate(() => [...new FormData(document.querySelector('form')!)].map(([name, value]) => `${name}=${value as string}`).join('&'));
  expect(await data()).toBe('');
  expect(await run('return view.validity.valueMissing')).toBe(true);
  await row('readme').click();
  expect(await data()).toBe('file=readme');
  expect(await run('return view.validity.valid')).toBe(true);
  expect(await run(`document.querySelector('form').reset(); return view.value + view.validity.valueMissing`)).toBe('true');
  expect(await data()).toBe('');
  await run(`view.formStateRestoreCallback('["beach"]', 'restore')`);
  expect(await data()).toBe('file=beach');

  await mount('name="file" value="notes"', { wrapper: '<form><fieldset disabled>%</fieldset></form>' });
  expect(await data()).toBe('');
  await row('readme').click({ force: true });
  await settled();
  expect(await look()).toMatchObject({ value: 'notes', events: '' });
});

test('the focus goes to the last item of the path when code takes its column away', async () => {
  await mount('value="reports"');
  await row('q1').click();
  await settled();
  await run(`view.value = 'docs'`);
  expect(await look()).toMatchObject({ focus: 'docs', value: 'docs' });
  await row('reports').click();
  await settled();
  // The item above the focused column is gone, and the column with it.
  await run(`view.items = [{ id: 'photos', label: 'Photos' }, { id: 'readme', label: 'Readme' }]`);
  expect(await look()).toMatchObject({ focus: 'photos', value: '', columns: ['photos readme'] });
  // Focus outside the view stays where it is.
  await mount('value="q1"', { wrapper: '%<button>Out</button>' });
  await page.locator('button').focus();
  await run(`view.value = 'docs'`);
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('button');
});

test('the focus stays in the view when code removes the focused item', async () => {
  const docs = (children: string) => `[{ id: 'docs', label: 'Docs', children: [${children}] }, { id: 'readme', label: 'Readme' }]`;
  await mount('value="notes"');
  await row('notes').click();
  await settled();
  // The next item, else the previous one, takes the focus.
  await run(`view.items = ${docs(`{ id: 'reports', label: 'Reports' }, { id: 'later', label: 'Later' }`)}`);
  expect(await look()).toMatchObject({ focus: 'later', value: 'docs' });
  await run(`view.items = ${docs(`{ id: 'reports', label: 'Reports' }`)}`);
  expect(await look()).toMatchObject({ focus: 'reports', value: 'docs' });
  // Nothing is left in the column: the item it belongs to.
  await run(`view.items = ${docs('')}`);
  expect(await look()).toMatchObject({ focus: 'docs', value: 'docs', events: '' });
});

test('several ids that are set, or restored, before the items wait for them', async () => {
  const several = () => page.evaluate(() => (document.querySelector('glass-column-view') as ViewEl & { selectedValues: string[] }).selectedValues);
  for (const early of [`view.selectedValues = ['notes', 'reports', 'beach']`, `view.formStateRestoreCallback('["notes","reports","beach"]', 'restore')`]) {
    await mount('selection="multiple" name="file"', { items: '[]', wrapper: '<form>%</form>' });
    await run(early);
    // In the same task as the items: the form has them all at once.
    expect(await run(`view.items = ${ITEMS}; return new FormData(document.querySelector('form')).getAll('file')`)).toEqual(['reports', 'notes']);
    expect(await several()).toEqual(['reports', 'notes']);
    expect(await look()).toMatchObject({ selected: ['docs', 'reports'], events: '' });
  }
  // A value that is set after them is the only one.
  await mount('selection="multiple"', { items: '[]' });
  await run(`view.selectedValues = ['notes', 'reports']; view.value = 'readme'`);
  await run(`view.items = ${ITEMS}`);
  expect(await several()).toEqual(['readme']);
});

test('a change handler that goes to another item wins', async () => {
  await mount();
  await run(`view.addEventListener('change', () => (view.value = 'beach'))`);
  await row('docs').click();
  await settled();
  expect(await look()).toMatchObject({ value: 'beach', path: ['photos', 'beach'], events: 'input:docs change:beach' });
});

test('a change handler that sets another value wins: input and change fire once', async () => {
  for (const act of ['click', 'Enter'] as const) {
    await mount();
    await run(`view.addEventListener('change', () => (view.value = ''), { once: false })`);
    if (act === 'click') await row('docs').click();
    else {
      await press('Tab');
      await press('Enter');
    }
    await settled();
    expect(await look()).toMatchObject({ value: '', events: 'input:docs change:' });
  }
});

test('setting the value it has already does not switch the fallback for new items off', async () => {
  await mount('value="notes"');
  await run(`view.value = 'notes'`);
  await run(`view.items = [{ id: 'docs', label: 'Docs', children: [] }]; view.value = 'notes'`);
  expect((await look()).value).toBe('docs');
});

test('selection="multiple": several items of one column, like the Finder', async () => {
  const several = () => page.evaluate(() => (document.querySelector('glass-column-view') as ViewEl & { selectedValues: string[] }).selectedValues);
  await mount('selection="multiple" name="file" value="docs"', { wrapper: '<form>%</form>' });
  const data = () => page.evaluate(() => new FormData(document.querySelector('form')!).getAll('file'));
  // Arrows and clicks choose one item, as in a single view.
  await press('Tab', 'ArrowRight');
  expect(await look()).toMatchObject({ focus: 'reports', value: 'reports', columns: [TOP, 'reports notes locked', 'q1 q2'] });
  await press('Shift+ArrowDown');
  // Several: no column opens after them.
  expect(await several()).toEqual(['reports', 'notes']);
  expect(await look()).toMatchObject({ value: 'reports', columns: [TOP, 'reports notes locked'], focus: 'notes', events: 'input:reports change:reports' });
  expect(await data()).toEqual(['reports', 'notes']);
  // Enter and a plain click choose one again.
  await press('Enter');
  expect(await several()).toEqual(['notes']);
  await press('Enter');
  expect(await several()).toEqual(['notes']);
  await row('docs').click();
  await settled();
  expect(await several()).toEqual(['docs']);
  await row('readme').click({ modifiers: ['ControlOrMeta'] });
  await settled();
  expect(await several()).toEqual(['docs', 'readme']);
  await row('photos').click({ modifiers: ['Shift'] });
  await settled();
  expect((await several()).length).toBeGreaterThan(1);
  await row('photos').click();
  await settled();
  expect(await look()).toMatchObject({ value: 'photos', columns: [TOP, 'beach'] });
  // Taking the last one out leaves the item above.
  await row('beach').click();
  await row('beach').click({ modifiers: ['ControlOrMeta'] });
  await settled();
  expect(await look()).toMatchObject({ value: 'photos' });
});

test('selection="multiple" from code: selectedValues, the form state, new items and back to single', async () => {
  await mount('selection="multiple" name="file"', { wrapper: '<form>%</form>' });
  const several = () => page.evaluate(() => (document.querySelector('glass-column-view') as ViewEl & { selectedValues: string[] }).selectedValues);
  // In the order of the column; an id of another column is left out.
  await run(`view.selectedValues = ['notes', 'reports', 'beach']`);
  expect(await several()).toEqual(['reports', 'notes']);
  expect(await look()).toMatchObject({ selected: ['docs', 'reports'], events: '' });
  await run(`view.items = [{ id: 'docs', label: 'Docs', children: [{ id: 'notes', label: 'Notes' }, { id: 'new', label: 'New' }] }]`);
  expect(await several()).toEqual(['notes']);
  await run(`view.items = ${ITEMS}`);
  await run(`view.formStateRestoreCallback('["docs","photos"]', 'restore')`);
  expect(await several()).toEqual(['docs', 'photos']);
  expect(await page.evaluate(() => (document.querySelector('form')!.reset(), new FormData(document.querySelector('form')!).getAll('file')))).toEqual([]);
  await run(`view.selectedValues = ['docs', 'photos']`);
  await run(`view.selection = 'single'`);
  expect(await several()).toEqual(['docs']);
  expect((await look()).columns).toEqual([TOP, 'reports notes locked']);
});

test('on touch: a tap browses, also in a multiple view, and the handle keeps clear of the rows', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('platform="ios" selection="multiple" style="block-size: 260px"');
  await row('docs').tap();
  await settled();
  await row('photos').tap();
  await settled();
  expect(await look()).toMatchObject({ value: 'photos', columns: [TOP, 'beach'] });
  const pointer = await forceCoarsePointer(page, 'glass-column-view');
  if (engineName === 'chromium') expect(pointer.native).toBe(true);
  const sizes = await page.evaluate(() => {
    const root = document.querySelector('glass-column-view')!.shadowRoot!;
    const handle = root.querySelector('[part="divider"]')!.getBoundingClientRect();
    const column = root.querySelector('.column')!.getBoundingClientRect();
    const first = root.querySelector('glass-list-row')!;
    return { handle: handle.width, centre: Math.abs(handle.left + handle.width / 2 - column.right) <= 1, row: first.getBoundingClientRect().height, chevron: first.shadowRoot!.querySelector('.disclosure')!.getBoundingClientRect().right <= handle.left };
  });
  expect(sizes).toEqual({ handle: 28, centre: true, row: 44, chevron: true });
});

test('the preview shows for a leaf only, and only when the app fills it', async () => {
  const shown = () => page.evaluate(() => !document.querySelector('glass-column-view')!.shadowRoot!.querySelector<HTMLElement>('.preview')!.hidden);
  await mount('value="notes"', { content: '<p slot="preview">Preview</p>' });
  expect(await shown()).toBe(true);
  await run(`view.value = 'docs'`);
  expect(await shown()).toBe(false);
  await mount('value="notes"');
  expect(await shown()).toBe(false);
  await run(`view.insertAdjacentHTML('beforeend', '<p slot="preview">Late</p>')`);
  expect(await shown()).toBe(true);
});

test('widths: the attribute, the keys, a drag, a double click, and the limits', async () => {
  await mount('platform="macos" value="docs" style="inline-size: 600px"');
  const widths = () => page.evaluate(() => [...document.querySelector('glass-column-view')!.shadowRoot!.querySelectorAll<HTMLElement>('.column')].map((el) => el.offsetWidth));
  const handle = page.locator('glass-column-view [part="divider"]').first();
  expect(await widths()).toEqual([200, 200]);
  expect(await handle.getAttribute('aria-label')).toBe('Resize Files');
  await handle.focus();
  await press('ArrowRight');
  expect(await widths()).toEqual([210, 200]);
  expect(await handle.getAttribute('aria-valuenow')).toBe('210');
  await press('Home');
  expect(await widths()).toEqual([100, 200]);
  await press('End');
  expect(await widths()).toEqual([480, 200]);
  await handle.dblclick();
  expect(await widths()).toEqual([200, 200]);
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + 20);
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + 20);
  await page.mouse.up();
  expect((await widths())[0]).toBeGreaterThan(220);
  // The resize is no choice.
  expect((await look()).events).toBe('');
  await run(`view.columnWidth = 150`);
  expect((await widths())[1]).toBe(150);
  await run('view.fixed = true');
  expect(await handle.count()).toBe(0);
});

test('a column scrolls on its own, and a new column scrolls into view', async () => {
  const many = `[{ id: 'a', label: 'A', children: [{ id: 'b', label: 'B', children: [{ id: 'c', label: 'C' }] }] }, ...Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, label: 'X' + i }))]`;
  for (const dir of ['ltr', 'rtl']) {
    await page.evaluate(() => window.glassColumns.configure({ motion: 'none' }));
    await mount(`dir="${dir}" platform="macos" style="inline-size: 420px; block-size: 160px"`, { items: many });
    await press('Tab', 'ArrowRight', 'ArrowRight');
    const seen = await page.evaluate(() => {
      const root = document.querySelector('glass-column-view')!.shadowRoot!;
      const base = root.querySelector('.base')!.getBoundingClientRect();
      const last = [...root.querySelectorAll('.column')].at(-1)!.getBoundingClientRect();
      const scroller = root.querySelector('.scroller')!;
      return { inside: last.left >= base.left - 1 && last.right <= base.right + 1, own: scroller.scrollHeight > scroller.clientHeight, height: base.height };
    });
    expect(seen).toEqual({ inside: true, own: true, height: 160 });
  }
  // A value from code that is far down its column is scrolled into view.
  await run(`view.value = 'x30'`);
  expect(
    await page.evaluate(() => {
      const row = document.querySelector('glass-column-view')!.shadowRoot!.querySelector('glass-list-row[value="x30"]')!;
      const box = row.closest('.scroller')!.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      return rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
    }),
  ).toBe(true);
});

test('a click beside the rows moves no focus', async () => {
  await mount('value="docs" style="inline-size: 600px; block-size: 300px"');
  await page.mouse.click(300, 280);
  expect((await look()).focus).toBe(null);
});

test('motion: a new column slides in and one that goes fades out; Reduce Motion does not slide; none is instant', async () => {
  const open = async (motion: 'full' | 'reduced' | 'none') => {
    await page.evaluate((value) => window.glassColumns.configure({ motion: value }), motion);
    await mount();
    return page.evaluate(async () => {
      const view = document.querySelector('glass-column-view') as ViewEl;
      const root = view.shadowRoot!;
      view.value = 'docs';
      await view.updateComplete;
      const target = [...root.querySelectorAll<HTMLElement>('.scroller')].at(-1)!;
      const moved = getComputedStyle(target).translate !== 'none' && !/^0px( 0px)?$/.test(getComputedStyle(target).translate);
      const opening = target.getAnimations().length > 0;
      view.value = 'readme';
      await view.updateComplete;
      const leaving = root.querySelectorAll('[data-leaving][inert]').length;
      // Opened again while it fades: the same column comes back.
      view.value = 'docs';
      await view.updateComplete;
      const back = [...root.querySelectorAll('.scroller')].at(-1) === target;
      view.value = 'readme';
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return { opening, moved, leaving, back, left: root.querySelectorAll('.column').length };
    });
  };
  expect(await open('full')).toEqual({ opening: true, moved: true, leaving: 1, back: true, left: 1 });
  expect(await open('reduced')).toEqual({ opening: true, moved: false, leaving: 1, back: true, left: 1 });
  expect(await open('none')).toMatchObject({ opening: false, moved: false, left: 1 });
});

test('settings resolve at all four steps: default, configure(), area, view; and a change is live', async () => {
  await page.evaluate(() => window.glassColumns.defineConfig());
  /** The row height, the accent and scheme of a row, and whether a new column moves. */
  const read = () =>
    page.evaluate(async () => {
      const view = document.querySelector('glass-column-view') as ViewEl;
      const root = view.shadowRoot!;
      const first = root.querySelector('glass-list-row')!;
      const style = getComputedStyle(first);
      const height = Math.round(first.shadowRoot!.querySelector('.row')!.getBoundingClientRect().height);
      const accent = style.getPropertyValue('--glass-color-accent').trim();
      const scheme = style.colorScheme;
      view.value = '';
      await view.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      view.value = 'docs';
      await view.updateComplete;
      const moves = [...root.querySelectorAll('.scroller')].at(-1)!.getAnimations().length > 0;
      return { height, accent, scheme, moves };
    });
  const steps = async (global: Record<string, string>, area: string, own: string) => {
    await page.evaluate((settings) => (window.glassColumns.resetConfig(), window.glassColumns.configure(settings)), global);
    await mount(own, { wrapper: `<glass-config ${area}>%</glass-config>` });
    return read();
  };
  const byDefault = await steps({}, '', '');
  expect(byDefault).toMatchObject({ height: 24, moves: true });
  const global = { platform: 'macos', controlSize: 'large', motion: 'none', accent: 'teal', colorScheme: 'dark' };
  const byGlobal = await steps(global, '', '');
  expect(byGlobal).toMatchObject({ height: 28, moves: false });
  const area = 'control-size="small" motion="full" accent="crimson" color-scheme="light"';
  const byArea = await steps(global, area, '');
  expect(byArea).toMatchObject({ height: 20, moves: true });
  const byView = await steps(global, area, 'platform="ios" motion="none" accent="purple" color-scheme="dark"');
  expect(byView).toMatchObject({ height: 44, moves: false });
  expect(new Set([byDefault.accent, byGlobal.accent, byArea.accent, byView.accent]).size).toBe(4);
  expect([byGlobal.scheme, byArea.scheme, byView.scheme]).toEqual(['dark', 'light', 'dark']);
  await run(`view.setAttribute('platform', 'macos'); view.setAttribute('control-size', 'medium'); view.setAttribute('motion', 'full')`);
  expect(await read()).toMatchObject({ height: 24, moves: true });
}, 30000);

test('the global settings: Increase Contrast, Reduce Transparency and the Apple focus ring', async () => {
  const line = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-column-view')!.shadowRoot!.querySelector('.column')!).borderInlineEndColor);
  await mount();
  const plain = await line();
  for (const settings of [{ contrast: 'more' }, { transparency: 'reduced' }] as const) {
    await page.evaluate((value) => (window.glassColumns.resetConfig(), window.glassColumns.configure(value)), settings);
    await settled();
    expect(await line()).not.toBe(plain);
  }
  await page.evaluate(() => (window.glassColumns.resetConfig(), window.glassColumns.configure({ focusRing: 'apple' })));
  await settled();
  await press('Tab');
  const shadow = await page.evaluate(() => getComputedStyle(document.querySelector('glass-column-view')!.shadowRoot!.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row')!).boxShadow);
  expect(shadow).not.toBe('none');
});

test('the browser exposes the columns as named listboxes with their options', async () => {
  if (engineName !== 'chromium') return;
  await mount('value="docs"');
  const session = await context.newCDPSession(page);
  type Node = { ignored: boolean; role?: { value: string }; name?: { value: string }; description?: { value: string }; properties?: { name: string; value: { value: unknown } }[] };
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: Node[] };
  const of = (role: string) => nodes.filter((node) => !node.ignored && node.role?.value === role);
  expect(of('listbox').map((node) => node.name?.value)).toEqual(['Files', 'Docs']);
  const docs = of('option').find((node) => node.name?.value === 'Docs')!;
  expect(docs.description?.value).toBe('Opens a column');
  expect(docs.properties?.find((entry) => entry.name === 'selected')?.value.value).toBe(true);
});

test('axe finds nothing, also with columns that scroll', async () => {
  const many = `[{ id: 'a', label: 'A', children: Array.from({ length: 40 }, (_, i) => ({ id: 'y' + i, label: 'Y' + i })) }, ...Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, label: 'X' + i }))]`;
  await mount('value="y3" style="block-size: 160px"', { items: many, wrapper: '<main id="storybook-root">%</main>' });
  expect(await axeViolations(page)).toEqual([]);
  // With the focus: the selected row is white on the accent (S17-k).
  await press('Tab');
  await page.waitForTimeout(400);
  expect((await look()).focus).toBe('a');
  expect(await axeViolations(page)).toEqual([]);
}, 30000);
