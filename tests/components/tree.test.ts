// glass-tree and glass-tree-item (S17): the tree semantics, opening and closing by key and click, focus and selection on a close, the
// form value and motion. What the tree inherits from the list base is tested in list.test.ts.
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
      lib: { entry: fileURLToPath(new URL('./tree-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type TreeEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  selection: string;
  value: string;
  selectedValues: string[];
  validity: ValidityState;
  expandAll(): void;
  collapseAll(): void;
};
type ItemEl = HTMLElement & { updateComplete: Promise<unknown>; expanded: boolean; selected: boolean; disabled: boolean; internals: ElementInternals };

/** docs > [reports > [q1, q2], notes], photos > [beach], readme */
const ITEMS = `
  <glass-tree-item value="docs">Docs
    <glass-tree-item value="reports">Reports
      <glass-tree-item value="q1">Q1</glass-tree-item>
      <glass-tree-item value="q2">Q2</glass-tree-item>
    </glass-tree-item>
    <glass-tree-item value="notes">Notes</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="photos">Photos
    <glass-tree-item value="beach">Beach</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="readme">Readme</glass-tree-item>`;

/** Defines the tags, sets the page and waits until the tree has rendered. `open` are the values of the open items. */
async function mount(attributes = '', options: { items?: string; open?: string[]; wrapper?: string } = {}) {
  await page.evaluate(
    async ({ attrs, items, open, wrapper }) => {
      window.glassTree.defineTree();
      const markup = document.createElement('template');
      markup.innerHTML = wrapper.replace('%', `<glass-tree aria-label="Files" ${attrs}>${items}</glass-tree>`);
      for (const value of open) markup.content.querySelector(`[value="${value}"]`)!.setAttribute('expanded', '');
      document.body.replaceChildren(markup.content);
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const type of ['input', 'change']) document.querySelector('glass-tree')!.addEventListener(type, () => events.push(type));
    },
    { attrs: attributes, items: options.items ?? ITEMS, open: options.open ?? [], wrapper: options.wrapper ?? '%' },
  );
  await settled();
}

function settled() {
  return page.evaluate(async () => {
    for (let round = 0; round < 3; round++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all([...document.querySelectorAll('glass-tree, glass-tree-item')].map((el) => (el as TreeEl).updateComplete));
    }
  });
}

/** Runs `script` with `tree` and `item(value)` in scope. */
async function run(script: string) {
  const result = await page.evaluate(
    (source) =>
      new Function('tree', 'item', source)(document.querySelector('glass-tree'), (value: string) => document.querySelector(`glass-tree-item[value="${value}"]`)) as unknown,
    script,
  );
  await settled();
  return result;
}

/** The state of the tree: open items, selected values, the item with the focus, the one Tab stop, and the events since the last look. */
function look() {
  return page.evaluate(() => {
    const items = [...document.querySelectorAll<ItemEl>('glass-tree-item')];
    const values = (list: ItemEl[]) => list.map((el) => el.getAttribute('value'));
    return {
      open: values(items.filter((el) => el.expanded)),
      selected: (document.querySelector('glass-tree') as TreeEl).selectedValues,
      focus: document.activeElement?.getAttribute('value') ?? null,
      stops: values(items.filter((el) => el.tabIndex === 0)),
      events: (window as unknown as { events: string[] }).events.splice(0).join(' '),
    };
  });
}

/** Whether the row of an item can be seen. */
function visible(value: string) {
  return page.evaluate((v) => document.querySelector(`glass-tree-item[value="${v}"]`)!.checkVisibility(), value);
}

function toggle(value: string) {
  return page.locator(`glass-tree-item[value="${value}"]`).locator('.toggle').first();
}

/** The own row of an item (its shadow root has one). */
function row(value: string) {
  return page.locator(`glass-tree-item[value="${value}"] >> .row`).first();
}

async function press(...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await settled();
  }
}

test('importing registers nothing', async () => {
  expect(await page.evaluate(() => [customElements.get('glass-tree'), customElements.get('glass-tree-item')].every((el) => el === undefined))).toBe(true);
});

test('roles, levels, set size, position and expanded are on the items', async () => {
  await mount('', { open: ['docs'] });
  const aria = (value: string) =>
    page.evaluate((v) => {
      const { internals } = document.querySelector<ItemEl>(`glass-tree-item[value="${v}"]`)!;
      return [internals.role, internals.ariaLevel, internals.ariaPosInSet, internals.ariaSetSize, internals.ariaExpanded];
    }, value);
  expect(await page.evaluate(() => (document.querySelector('glass-tree') as unknown as ItemEl).internals.role)).toBe('tree');
  expect(await aria('docs')).toEqual(['treeitem', '1', '1', '3', 'true']);
  expect(await aria('reports')).toEqual(['treeitem', '2', '1', '2', 'false']);
  expect(await aria('q2')).toEqual(['treeitem', '3', '2', '2', null]);
  expect(await aria('readme')).toEqual(['treeitem', '1', '3', '3', null]);
  expect(await page.evaluate(() => document.querySelector('glass-tree-item')!.shadowRoot!.querySelector('.items')!.getAttribute('role'))).toBe('group');
});

test('the browser exposes the tree to assistive technology, without what is closed away', async () => {
  if (engineName !== 'chromium') return;
  await mount('', { open: ['docs'] });
  const session = await context.newCDPSession(page);
  type Node = { nodeId: string; parentId?: string; ignored: boolean; role?: { value: string }; name?: { value: string }; properties?: { name: string; value: { value: unknown } }[] };
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: Node[] };
  const items = nodes.filter((node) => !node.ignored && node.role?.value === 'treeitem');
  const property = (node: Node, name: string) => node.properties?.find((entry) => entry.name === name)?.value.value;
  // The names are the ones of the items themselves, without the items below. Chromium lists the nodes level by level.
  expect(items.map((node) => [node.name?.value.trim(), property(node, 'level'), property(node, 'expanded')])).toEqual([
    ['Docs', 1, true],
    ['Photos', 1, false],
    ['Readme', 1, undefined],
    ['Reports', 2, false],
    ['Notes', 2, undefined],
  ]);
  expect(nodes.filter((node) => !node.ignored && node.role?.value === 'tree').map((node) => node.name?.value)).toEqual(['Files']);
  // Reports is below Docs in the tree the browser hands on, through the group.
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const above: (string | undefined)[] = [];
  for (let node = byId.get(items[3]!.parentId!); node; node = byId.get(node.parentId!)) if (!node.ignored) above.push(node.role?.value);
  expect(above.slice(0, 3)).toEqual(['group', 'treeitem', 'tree']);
});

test('Right opens, then goes to the first item below; Left closes, then goes to the item above', async () => {
  await mount('selection="single"');
  await press('Tab');
  expect(await look()).toMatchObject({ focus: 'docs', stops: ['docs'], selected: [] });
  await press('ArrowRight');
  expect(await look()).toMatchObject({ open: ['docs'], focus: 'docs' });
  expect(await visible('reports')).toBe(true);
  expect(await visible('q1')).toBe(false);
  await press('ArrowRight');
  expect(await look()).toMatchObject({ focus: 'reports', selected: ['reports'], events: 'input change' });
  await press('ArrowRight', 'ArrowRight');
  expect(await look()).toMatchObject({ focus: 'q1', open: ['docs', 'reports'] });
  // A leaf: Right does nothing, Left goes up.
  await press('ArrowRight');
  expect((await look()).focus).toBe('q1');
  await press('ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'reports', open: ['docs', 'reports'] });
  await press('ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'reports', open: ['docs'] });
  await press('ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'docs', open: [], stops: ['docs'] });
});

test('Right and Left swap in right-to-left text', async () => {
  await mount('selection="single" dir="rtl"');
  await press('Tab', 'ArrowLeft', 'ArrowLeft');
  expect(await look()).toMatchObject({ focus: 'reports', open: ['docs'] });
  await press('ArrowRight', 'ArrowRight');
  expect(await look()).toMatchObject({ focus: 'docs', open: [] });
});

test('Tab reaches a nested item and leaves the tree in both directions; the items above it can still be clicked and focused', async () => {
  await mount('selection="single" value="q1"', { open: ['docs', 'reports'], wrapper: '<button value="before">Before</button>%<button value="after">After</button>' });
  const stops: (string | null)[] = [];
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await press(key);
    stops.push((await look()).focus);
  }
  expect(stops).toEqual(['before', 'q1', 'after', 'q1', 'before']);
  // The focus goes to the pressed item at once, not only after the click.
  await row('docs').hover();
  await page.mouse.down();
  expect((await look()).focus).toBe('docs');
  await page.mouse.up();
  await run(`item('q2').focus()`);
  expect(await look()).toMatchObject({ focus: 'q2', stops: ['q2'] });
  await run(`item('reports').focus()`);
  expect(await look()).toMatchObject({ focus: 'reports', stops: ['reports'] });
  await toggle('docs').click();
  await settled();
  expect(await look()).toMatchObject({ focus: 'docs', open: ['reports'] });
});

test('Up, Down, Home, End and typing go over the shown items only', async () => {
  await mount('selection="single"', { open: ['docs'] });
  await press('Tab', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  expect((await look()).focus).toBe('photos');
  await press('End');
  expect((await look()).focus).toBe('readme');
  await press('Home');
  expect((await look()).focus).toBe('docs');
  await press('n');
  expect((await look()).focus).toBe('notes');
  // Q1 is closed away: typing does not find it.
  await page.waitForTimeout(1100);
  await press('q');
  expect((await look()).focus).toBe('notes');
});

test('Enter opens and closes an item with children, * opens the siblings', async () => {
  await mount('selection="single"');
  await press('Tab', 'Enter');
  expect((await look()).open).toEqual(['docs']);
  await press('Enter');
  expect((await look()).open).toEqual([]);
  await press('*');
  expect((await look()).open).toEqual(['docs', 'photos']);
});

test('without selection the tree still has one Tab stop, the keys, and no aria-selected', async () => {
  await mount('');
  await press('Tab', 'ArrowRight', 'ArrowDown');
  expect(await look()).toMatchObject({ focus: 'reports', stops: ['reports'], selected: [], events: '' });
  await row('notes').click();
  await settled();
  expect(await look()).toMatchObject({ focus: 'notes', selected: [], events: '' });
  expect(await page.evaluate(() => document.querySelectorAll('glass-tree-item[aria-selected]').length)).toBe(0);
});

test('a click on the triangle opens and closes and does not select; a click on the row selects', async () => {
  await mount('selection="single"');
  await toggle('docs').click();
  await settled();
  expect(await look()).toMatchObject({ open: ['docs'], selected: [], events: '' });
  await row('notes').click();
  await settled();
  // Only the item that was clicked, not the ones around it.
  expect(await look()).toMatchObject({ selected: ['notes'], focus: 'notes', events: 'input change' });
  await toggle('docs').click();
  await settled();
  expect((await look()).open).toEqual([]);
});

test('Alt with a click on the triangle opens and closes everything below', async () => {
  await mount('selection="single"');
  await toggle('docs').click({ modifiers: ['Alt'] });
  await settled();
  expect((await look()).open).toEqual(['docs', 'reports']);
  await toggle('docs').click({ modifiers: ['Alt'] });
  await settled();
  expect((await look()).open).toEqual([]);
});

test('closing over the selection: single selects the closed item with events, multiple drops the hidden ones', async () => {
  await mount('selection="single" value="q1"', { open: ['docs', 'reports'] });
  expect(await look()).toMatchObject({ selected: ['q1'], stops: ['q1'] });
  await toggle('docs').click();
  await settled();
  expect(await look()).toMatchObject({ selected: ['docs'], events: 'input change' });

  await mount('selection="multiple"', { open: ['docs', 'reports'] });
  await run(`tree.selectedValues = ['q1', 'notes', 'readme']`);
  await toggle('reports').click();
  await settled();
  expect(await look()).toMatchObject({ selected: ['notes', 'readme'], events: 'input change' });
});

test('closing from code settles the selection and the focus and fires nothing', async () => {
  await mount('selection="single"', { open: ['docs', 'reports'] });
  await row('q1').click();
  await settled();
  await look();
  await run(`item('docs').expanded = false`);
  expect(await look()).toMatchObject({ selected: ['docs'], focus: 'docs', stops: ['docs'], events: '' });
});

test('closing an item that is disabled gives the focus and the selection to nothing it cannot hold', async () => {
  await mount('selection="single"', {
    items: `<glass-tree-item value="top" expanded>Top<glass-tree-item value="mid" expanded disabled>Mid<glass-tree-item value="low">Low</glass-tree-item></glass-tree-item></glass-tree-item>`,
  });
  await row('low').click();
  await settled();
  await toggle('mid').click({ force: true });
  await settled();
  expect((await look()).open).toEqual(['top', 'mid']);
  await run(`item('mid').expanded = false`);
  expect(await look()).toMatchObject({ focus: 'top', selected: ['top'] });
});

test('a value of a hidden item goes to the item above it, unless the same task opens the way', async () => {
  await mount('selection="single"');
  await run(`tree.value = 'q1'`);
  expect(await look()).toMatchObject({ selected: ['docs'], events: '' });
  await run(`tree.value = 'q1'; item('docs').expanded = true; item('reports').expanded = true;`);
  expect(await look()).toMatchObject({ selected: ['q1'], events: '' });
});

test('expandAll and collapseAll', async () => {
  await mount('selection="single"');
  await run('tree.expandAll()');
  expect((await look()).open).toEqual(['docs', 'reports', 'photos']);
  await row('q2').click();
  await settled();
  await run('tree.collapseAll()');
  expect(await look()).toMatchObject({ open: [], focus: 'docs', selected: ['docs'] });
});

test('a tree of 1000 items opens and closes in one go', async () => {
  const items = Array.from({ length: 200 }, (_, i) => `<glass-tree-item value="p${i}">P${i}${Array.from({ length: 4 }, (_, j) => `<glass-tree-item value="p${i}-${j}">C${j}</glass-tree-item>`).join('')}</glass-tree-item>`).join('');
  await mount('selection="single" motion="none"', { items });
  // Not a clock (it differs by machine): count how often the tree places an item. Once per item for all that open or close together;
  // placing all of them for each one that opens would be 200 times as much.
  const placed = await page.evaluate(async () => {
    const tree = document.querySelector('glass-tree') as TreeEl;
    const item = window.glassTree.GlassTreeItem.prototype;
    const original = item._setTreePosition;
    let calls = 0;
    item._setTreePosition = function (...args) {
      calls++;
      original.apply(this, args);
    };
    tree.expandAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    tree.collapseAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return calls;
  });
  expect(placed).toBeGreaterThanOrEqual(2000);
  expect(placed).toBeLessThanOrEqual(4000);
}, 60000);

test('items added, moved and removed: the triangle, the level and the slot follow', async () => {
  await mount('', { open: ['docs'] });
  await run(`const el = document.createElement('glass-tree-item'); el.setAttribute('value', 'new'); el.textContent = 'New'; item('readme').append(el);`);
  expect(await run(`return item('readme').internals.ariaExpanded + ' ' + item('new').internals.ariaLevel + ' ' + item('new').slot`)).toBe('false 2 items');
  await run(`tree.append(item('new'))`);
  expect(await run(`return item('readme').internals.ariaExpanded + ' ' + item('new').internals.ariaLevel + ' ' + item('new').hasAttribute('slot')`)).toBe('null 1 false');
  // The title does not take in the items below it.
  expect(await run(`item('docs').value = ''; return item('docs').itemValue`)).toBe('Docs');
});

test('in a form: value, reset to a hidden item, required and disabled', async () => {
  await mount('selection="single" name="file" required', { open: ['docs'], wrapper: '<form>%</form>' });
  const data = () => page.evaluate(() => new URLSearchParams(new FormData(document.querySelector('form')!) as unknown as Record<string, string>).toString());
  expect(await data()).toBe('');
  expect(await run('return tree.validity.valueMissing')).toBe(true);
  await row('notes').click();
  await settled();
  expect(await data()).toBe('file=notes');
  expect(await run('return tree.validity.valid')).toBe(true);
  await page.evaluate(() => document.querySelector('form')!.reset());
  expect(await data()).toBe('');

  await mount('selection="single" name="file" value="notes"', { open: ['docs'], wrapper: '<form>%</form>' });
  expect(await data()).toBe('file=notes');
  await run(`item('docs').expanded = false`);
  // In the same task as the reset: the item is closed away, so the one above it is sent.
  expect(await page.evaluate(() => (document.querySelector('form')!.reset(), new FormData(document.querySelector('form')!).get('file')))).toBe('docs');

  await mount('selection="single" name="file" disabled', { wrapper: '<form>%</form>' });
  await toggle('docs').click({ force: true });
  await settled();
  expect(await look()).toMatchObject({ open: [], selected: [] });
});

test('a restored choice below a closed item opens the way to it', async () => {
  await mount('selection="single" name="file"', { wrapper: '<form>%</form>' });
  await run(`tree.formStateRestoreCallback('["q2"]', 'restore')`);
  expect(await look()).toMatchObject({ selected: ['q2'], open: ['docs', 'reports'], events: '' });
  await mount('selection="multiple" name="file"', { wrapper: '<form>%</form>' });
  await run(`tree.formStateRestoreCallback('["notes","beach","readme"]', 'restore')`);
  expect(await look()).toMatchObject({ selected: ['notes', 'beach', 'readme'], open: ['docs', 'photos'] });
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).getAll('file'))).toEqual(['notes', 'beach', 'readme']);
});

test('the empty triangle space of an item without children selects it', async () => {
  await mount('selection="single"');
  await toggle('readme').click();
  await settled();
  expect(await look()).toMatchObject({ selected: ['readme'], events: 'input change' });
});

test('on touch the triangle has a 44 px wide target within its row, and an item without children has none', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('platform="ios" selection="single"', { open: ['docs'] });
  let native = false;
  for (const value of ['reports', 'notes']) native = (await forceCoarsePointer(page, `glass-tree-item[value="${value}"]`)).native;
  if (engineName === 'chromium') expect(native).toBe(true);
  const target = (value: string) =>
    page.evaluate((v) => {
      const root = document.querySelector(`glass-tree-item[value="${v}"]`)!.shadowRoot!;
      const toggle = root.querySelector('.toggle')!;
      const box = toggle.getBoundingClientRect();
      const hit = (dx: number) => root.elementFromPoint(box.left + box.width / 2 + dx, box.top + box.height / 2) === toggle;
      return { before: getComputedStyle(toggle, '::before').content !== 'none', left: hit(-20), right: hit(20), height: root.querySelector('.row')!.getBoundingClientRect().height };
    }, value);
  expect(await target('reports')).toEqual({ before: true, left: true, right: true, height: 44 });
  expect(await target('notes')).toEqual({ before: false, left: false, right: false, height: 44 });
});

test('a press lights the pressed row only', async () => {
  await mount('selection="single"', { open: ['docs', 'reports'] });
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('glass-tree-item:state(pressed)')].map((el) => el.getAttribute('value')));
  await row('q1').hover();
  await page.mouse.down();
  expect(await pressed()).toEqual(['q1']);
  await page.mouse.up();
  expect(await pressed()).toEqual([]);
  await toggle('docs').hover();
  await page.mouse.down();
  expect(await pressed()).toEqual([]);
  await page.mouse.up();
});

test('the focus ring is drawn on the row, not round the items below', async () => {
  await mount('', { open: ['docs'] });
  await press('Tab');
  const styles = await page.evaluate(() => {
    const item = document.querySelector('glass-tree-item')!;
    return [getComputedStyle(item).outlineStyle, getComputedStyle(item.shadowRoot!.querySelector('.row')!).outlineStyle];
  });
  expect(styles).toEqual(['none', 'auto']);
});

test('row heights and indent follow the platform and the control size', async () => {
  for (const [attributes, height, step] of [
    ['platform="macos"', 24, 15],
    ['platform="macos" control-size="small"', 20, 15],
    ['platform="macos" control-size="large"', 28, 15],
    ['platform="ios"', 44, 20],
  ] as const) {
    await mount(attributes, { open: ['docs'] });
    const measured = await page.evaluate(() => {
      const row = (value: string) => document.querySelector(`[value="${value}"]`)!.shadowRoot!;
      const title = (value: string) => row(value).querySelector('.title')!.getBoundingClientRect().left;
      return [row('docs').querySelector('.row')!.getBoundingClientRect().height, title('notes') - title('docs')];
    });
    expect(measured[0]).toBeCloseTo(height, 0);
    expect(measured[1]).toBeCloseTo(step, 0);
  }
});

test('motion: the height and the fade run, Reduce Motion only fades, none is instant', async () => {
  const states = async (motion: string) => {
    await mount(`motion="${motion}"`);
    return page.evaluate(async () => {
      const item = document.querySelector('glass-tree-item') as ItemEl;
      const box = item.shadowRoot!.querySelector<HTMLElement>('.items')!;
      item.expanded = true;
      await item.updateComplete;
      const opening = { animations: box.getAnimations().length > 0, cut: box.hasAttribute('data-animating') };
      item.expanded = false;
      await item.updateComplete;
      const closing = { inert: box.inert };
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return { opening, closing, hidden: box.hidden, left: box.hasAttribute('data-animating') };
    });
  };
  // `motion` is a setting of each element: the page sets it for the items too.
  await page.evaluate(() => window.glassTree.configure({ motion: 'full' }));
  expect(await states('full')).toEqual({ opening: { animations: true, cut: true }, closing: { inert: true }, hidden: true, left: false });
  await page.evaluate(() => window.glassTree.configure({ motion: 'reduced' }));
  expect(await states('reduced')).toEqual({ opening: { animations: true, cut: false }, closing: { inert: true }, hidden: true, left: false });
  await page.evaluate(() => window.glassTree.configure({ motion: 'none' }));
  expect((await states('none')).opening.animations).toBe(false);
});

test('settings resolve at all four steps: default, configure(), area, tree; and a change is live', async () => {
  await page.evaluate(() => window.glassTree.defineConfig());
  /** The row height, the accent as drawn in the checkmark or fill, the direction of the triangle, and whether opening an item moves. */
  const read = () =>
    page.evaluate(async () => {
      const item = document.querySelector('glass-tree-item') as ItemEl;
      const root = item.shadowRoot!;
      const accent = getComputedStyle(item).getPropertyValue('--glass-color-accent').trim();
      const scheme = getComputedStyle(item).colorScheme;
      item.expanded = !item.expanded;
      await item.updateComplete;
      const moves = root.querySelector('.items')!.getAnimations().length > 0;
      return { height: Math.round(root.querySelector('.row')!.getBoundingClientRect().height), accent, scheme, moves };
    });
  type Settings = Record<string, string>;
  const steps = async (global: Settings, area: string, own: string) => {
    await page.evaluate((settings) => (window.glassTree.resetConfig(), window.glassTree.configure(settings)), global);
    await mount(own, { wrapper: `<glass-config ${area}>%</glass-config>` });
    return read();
  };
  // Default: a mouse is macOS, medium, full motion.
  const byDefault = await steps({}, '', '');
  expect(byDefault).toMatchObject({ height: 24, moves: true });
  const global = { platform: 'macos', controlSize: 'large', motion: 'none', accent: 'teal', colorScheme: 'dark' };
  const byGlobal = await steps(global, '', '');
  expect(byGlobal).toMatchObject({ height: 28, moves: false });
  const byArea = await steps(global, 'control-size="small" motion="full" accent="crimson" color-scheme="light"', '');
  expect(byArea).toMatchObject({ height: 20, moves: true });
  const byTree = await steps(global, 'control-size="small" motion="full" accent="crimson" color-scheme="light"', 'platform="ios" motion="none" accent="purple" color-scheme="dark"');
  expect(byTree).toMatchObject({ height: 44, moves: false });
  expect(new Set([byDefault.accent, byGlobal.accent, byArea.accent, byTree.accent]).size).toBe(4);
  expect([byGlobal.scheme, byArea.scheme, byTree.scheme]).toEqual(['dark', 'light', 'dark']);
  // Live, on the tree.
  await run(`tree.setAttribute('platform', 'macos'); tree.setAttribute('control-size', 'medium'); tree.setAttribute('motion', 'full')`);
  expect(await read()).toMatchObject({ height: 24, moves: true });
});

test('the global settings: Increase Contrast, Reduce Transparency and the Apple focus ring', async () => {
  const line = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-tree-item')!.shadowRoot!.querySelector('.main')!).borderBlockEndColor);
  await mount('platform="ios"');
  const plain = await line();
  for (const settings of [{ contrast: 'more' }, { transparency: 'reduced' }] as const) {
    await page.evaluate((value) => (window.glassTree.resetConfig(), window.glassTree.configure(value)), settings);
    await settled();
    expect(await line()).not.toBe(plain);
  }
  await page.evaluate(() => (window.glassTree.resetConfig(), window.glassTree.configure({ focusRing: 'apple' })));
  await settled();
  await press('Tab');
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('glass-tree-item')!.shadowRoot!.querySelector('.row')!);
    return [style.outlineStyle, style.boxShadow !== 'none'];
  });
  expect(ring).toEqual(['none', true]);
});

test('axe finds nothing', async () => {
  await mount('selection="single" value="notes" platform="macos"', { open: ['docs', 'reports'], wrapper: '<main id="storybook-root">%</main>' });
  expect(await axeViolations(page)).toEqual([]);
  // With the focus: the selected row is white on the accent (S17-k).
  await press('Tab');
  await page.waitForTimeout(400);
  expect((await look()).focus).toBe('notes');
  expect(await axeViolations(page)).toEqual([]);
}, 30000);
