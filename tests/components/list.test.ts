// glass-list, glass-list-section and glass-list-row (S13): variants and metrics on both platforms, roles, selection by
// keyboard and pointer, events, form, disabled rows, slots and accessories, RTL, Reduce Motion, selection looks, long lists, axe.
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
      lib: { entry: fileURLToPath(new URL('./list-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type ListEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  selectedValues: string[];
  value: string;
  selection: string;
  required: boolean;
  validity: ValidityState;
  checkValidity(): boolean;
  formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
};
type RowEl = HTMLElement & { updateComplete: Promise<unknown>; selected: boolean; itemValue: string; exit(): Promise<void> };

/** Defines the three tags, sets the page markup and waits until every element has rendered and the list has found its rows. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassList.defineAll();
    document.body.innerHTML = m;
    await settle();
    // Records `input` and `change` of every list, in order.
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const list of document.querySelectorAll('glass-list')) {
      for (const type of ['input', 'change']) list.addEventListener(type, () => events.push(type));
    }
    async function settle() {
      const all = [...document.querySelectorAll('glass-list, glass-list-section, glass-list-row')] as ListEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  }, markup);
}

/** Waits one tick for the rows to render after a change. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-list, glass-list-section, glass-list-row')] as ListEl[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
  });
}

function events() {
  return page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
}

function clearEvents() {
  return page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));
}

/** Per row: whether `aria-selected` is "true". */
function ariaSelected() {
  return page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((row) => row.getAttribute('aria-selected') === 'true'));
}

function selectedValues() {
  return page.evaluate(() => (document.querySelector('glass-list') as ListEl).selectedValues);
}

/** The value of the row that has DOM focus, or `null`. */
function focusedValue() {
  return page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute('value') ?? null);
}

function row(index: number) {
  return page.locator('glass-list-row').nth(index);
}

/** How many of the list elements have this role. The role is set on `ElementInternals`, which Playwright's role queries do not read. */
function roleCount(role: string) {
  return page.evaluate(
    (r) => [...document.querySelectorAll('glass-list, glass-list-section, glass-list-row')].filter((el) => (el as unknown as { internals: ElementInternals }).internals.role === r).length,
    role,
  );
}

/** The accessibility tree as the browser builds it (Chromium only): role and name of every node. */
async function axNodes() {
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string }; properties?: { name: string; value: { value: unknown } }[] }[] };
  return nodes;
}

const FRUIT = (attributes = '', rowAttributes = ['', '', '']) =>
  `<glass-list ${attributes} aria-label="Fruit">` +
  `<glass-list-row value="a" ${rowAttributes[0]}>Apple</glass-list-row>` +
  `<glass-list-row value="b" ${rowAttributes[1]}>Banana</glass-list-row>` +
  `<glass-list-row value="c" ${rowAttributes[2]}>Cherry</glass-list-row>` +
  '</glass-list>';

const SECTIONED = (attributes: string) =>
  `<glass-list ${attributes} aria-label="Fruit"><glass-list-section><span slot="header">Fruit</span>` +
  '<glass-list-row>Apple</glass-list-row><glass-list-row>Banana</glass-list-row></glass-list-section>' +
  '<glass-list-section><span slot="header">Nuts</span><glass-list-row>Almond</glass-list-row></glass-list-section></glass-list>';

// L-1: the three styles on two platforms.
const STYLES = [
  ['ios', 'plain', { radius: '0px', inset: '0px', transform: 'none', header: 'sticky', main: ['1px', '0px'], full: ['0px', '0px'], box: 'rgba(0, 0, 0, 0)', height: 52 }],
  ['ios', 'grouped', { radius: '0px', inset: '0px', transform: 'uppercase', header: 'static', main: ['1px', '0px'], full: ['0px', '0px'], box: 'rgb(255, 255, 255)', height: 52 }],
  ['ios', 'inset-grouped', { radius: '26px', inset: '16px', transform: 'uppercase', header: 'static', main: ['1px', '0px'], full: ['0px', '0px'], box: 'rgb(255, 255, 255)', height: 52 }],
  ['macos', 'plain', { radius: '0px', inset: '0px', transform: 'none', header: 'sticky', main: ['0px', '0px'], full: ['1px', '0px'], box: 'rgba(0, 0, 0, 0)', height: 32 }],
  ['macos', 'grouped', { radius: '12px', inset: '20px', transform: 'none', header: 'static', main: ['1px', '0px'], full: ['0px', '0px'], box: 'rgb(255, 255, 255)', height: 32 }],
  ['macos', 'inset-grouped', { radius: '12px', inset: '20px', transform: 'none', header: 'static', main: ['1px', '0px'], full: ['0px', '0px'], box: 'rgb(255, 255, 255)', height: 32 }],
] as const;

for (const [platform, variant, expected] of STYLES) {
  test(`L-1 ${variant} on ${platform}: row height, box, header, lines`, async () => {
    await mount(SECTIONED(`platform="${platform}" variant="${variant}"`));
    const m = await page.evaluate(() => {
      const list = document.querySelector('glass-list')!;
      const section = document.querySelector('glass-list-section')!;
      const rows = [...section.querySelectorAll('glass-list-row')];
      const box = section.shadowRoot!.querySelector('.rows') as HTMLElement;
      const header = section.querySelector('[slot="header"]') as HTMLElement;
      const line = (index: number, selector: string) => getComputedStyle(rows[index]!.shadowRoot!.querySelector(selector)!).borderBlockEndWidth;
      return {
        height: rows[0]!.getBoundingClientRect().height,
        radius: getComputedStyle(box).borderStartStartRadius,
        box: getComputedStyle(box).backgroundColor,
        inset: getComputedStyle(section).paddingInlineStart,
        transform: getComputedStyle(header).textTransform,
        header: getComputedStyle(section.shadowRoot!.querySelector('.header')!).position,
        main: [line(0, '.main'), line(1, '.main')],
        full: [line(0, '.row'), line(1, '.row')],
        state: ['variant-plain', 'variant-grouped', 'variant-inset-grouped'].find((name) => list.matches(`:state(${name})`)),
      };
    });
    expect(m.state).toBe(`variant-${variant}`);
    expect({ ...m, state: undefined }).toEqual({ ...expected, main: [...expected.main], full: [...expected.full], state: undefined });
  });
}

test('L-1b automatic is inset grouped on iOS and plain on macOS', async () => {
  await mount(FRUIT('platform="ios"') + FRUIT('platform="macos"'));
  const states = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list')].map((list) => ['variant-plain', 'variant-grouped', 'variant-inset-grouped'].filter((name) => list.matches(`:state(${name})`))),
  );
  expect(states).toEqual([['variant-inset-grouped'], ['variant-plain']]);
});

test('L-1c rows and sections follow the platform of their list, also when it changes', async () => {
  await mount(SECTIONED('platform="ios" variant="plain"'));
  const height = () => page.evaluate(() => document.querySelector('glass-list-row')!.getBoundingClientRect().height);
  expect(await height()).toBe(52);
  await page.evaluate(() => document.querySelector('glass-list')!.setAttribute('platform', 'macos'));
  await settled();
  expect(await height()).toBe(32);
});

test('L-1d the header transform can be set with --glass-list-header-text-transform', async () => {
  await mount(SECTIONED('platform="ios" variant="grouped" style="--glass-list-header-text-transform: lowercase"'));
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('[slot="header"]')!).textTransform)).toBe('lowercase');
});

test('L-1e Increase Contrast and Reduce Transparency: the strong line and a border round the boxes', async () => {
  await mount(SECTIONED('platform="ios" variant="inset-grouped"'));
  const read = () =>
    page.evaluate(() => {
      const section = document.querySelector('glass-list-section')!;
      const box = section.shadowRoot!.querySelector('.rows') as HTMLElement;
      const main = document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.main') as HTMLElement;
      return { border: getComputedStyle(box).borderBlockStartWidth, line: getComputedStyle(main).borderBlockEndColor };
    });
  expect((await read()).border).toBe('0px');
  await page.evaluate(async () => {
    window.glassList.configure({ contrast: 'more' });
    await (document.querySelector('glass-list') as ListEl).updateComplete;
  });
  const strong = await read();
  expect(strong.border).toBe('1px');
  // The tertiary label colour: rgb(60 60 67 / 0.3).
  expect(strong.line).toMatch(/60, 60, 67|0\.2\d*\)/);
});

// L-2: roles.
test('L-2 a plain list is a list of listitems, a section is a listitem that holds a list named by its header, rows are not focusable', async () => {
  await mount(SECTIONED('variant="plain"'));
  // ARIA 1.2: a list owns only listitems, so a section is a listitem (APG nested list) and not a group.
  expect([await roleCount('list'), await roleCount('listitem'), await roleCount('group')]).toEqual([1, 5, 0]);
  const names = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list-section')].map((s) => {
      const inner = s.shadowRoot!.querySelector('.rows') as HTMLElement;
      return { role: inner.getAttribute('role'), name: inner.ariaLabelledByElements?.map((e) => e.textContent) };
    }),
  );
  expect(names).toEqual([
    { role: 'list', name: ['Fruit'] },
    { role: 'list', name: ['Nuts'] },
  ]);
  if (engineName === 'chromium') {
    const nodes = await axNodes();
    expect(nodes.filter((n) => n.role?.value === 'group').length).toBe(0);
    expect(nodes.filter((n) => n.role?.value === 'list' && n.name?.value === 'Fruit').length).toBe(2);
    expect(nodes.filter((n) => n.role?.value === 'list' && n.name?.value === 'Nuts').length).toBe(1);
  }
  const tabindex = await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.getAttribute('tabindex')));
  expect(tabindex).toEqual([null, null, null]);
});

test('L-2b a selectable list is a listbox of options', async () => {
  await mount(FRUIT('selection="single"') + FRUIT('selection="multiple"'));
  expect([await roleCount('listbox'), await roleCount('option')]).toEqual([2, 6]);
  const multi = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list')].map((list) => (list as unknown as { internals: ElementInternals }).internals.ariaMultiSelectable),
  );
  expect(multi).toEqual([null, 'true']);
  // The role and aria-multiselectable come from ElementInternals: no attribute on the host.
  expect(await page.locator('glass-list').nth(1).getAttribute('role')).toBeNull();
  expect(await page.locator('glass-list').nth(1).getAttribute('aria-multiselectable')).toBeNull();
  if (engineName === 'chromium') {
    const nodes = await axNodes();
    expect(nodes.filter((n) => n.role?.value === 'listbox').length).toBe(2);
    expect(nodes.filter((n) => n.role?.value === 'option').length).toBe(6);
    const multiselectable = nodes.filter((n) => n.role?.value === 'listbox' && n.properties?.some((p) => p.name === 'multiselectable' && p.value.value === true));
    expect(multiselectable.length).toBe(1);
  }
});

test('L-2c the group and the rows of a selectable list in sections', async () => {
  await mount(SECTIONED('selection="single"'));
  expect([await roleCount('listbox'), await roleCount('group'), await roleCount('option')]).toEqual([1, 2, 3]);
});

/**
 * Walks the flattened tree (shadow roots and slots) and returns every breach of the ARIA 1.2 parent and child rules for
 * list, listitem, listbox, group and option, plus how many nodes of each role it saw. Elements without a role are
 * transparent. The roles of the custom elements come from `ElementInternals`, which axe's aria-required-children does not read.
 */
function ariaStructure() {
  return page.evaluate(() => {
    const roleOf = (el: Element): string | null => {
      const internals = (el as unknown as { internals?: ElementInternals }).internals;
      const role = internals?.role ?? el.getAttribute('role');
      if (role) return role;
      if (el.localName === 'ul' || el.localName === 'ol') return 'list';
      if (el.localName === 'li') return 'listitem';
      return null;
    };
    const kids = (el: Element): Element[] => {
      if (el instanceof HTMLSlotElement) return el.assignedElements({ flatten: true }).concat(el.assignedNodes({ flatten: true }).length === 0 ? [...el.children] : []);
      return el.shadowRoot ? [...el.shadowRoot.children] : [...el.children];
    };
    const problems: string[] = [];
    const counts: Record<string, number> = {};
    const walk = (el: Element, ancestors: string[]): void => {
      const role = roleOf(el);
      let next = ancestors;
      if (role) {
        counts[role] = (counts[role] ?? 0) + 1;
        const parent = ancestors[ancestors.length - 1];
        const grand = ancestors[ancestors.length - 2];
        if (role === 'listitem' && parent !== 'list') problems.push(`listitem in ${parent ?? 'nothing'}`);
        if (role === 'option' && !(parent === 'listbox' || (parent === 'group' && grand === 'listbox'))) problems.push(`option in ${parent ?? 'nothing'}`);
        if (parent === 'list' && role !== 'listitem') problems.push(`${role} owned by list`);
        if (parent === 'listbox' && role !== 'option' && role !== 'group') problems.push(`${role} owned by listbox`);
        if (parent === 'group' && grand === 'listbox' && role !== 'option') problems.push(`${role} owned by group in listbox`);
        if (role !== 'presentation' && role !== 'none' && role !== 'generic') next = [...ancestors, role];
        // The rows and the title content: what a listitem or an option holds is its own business.
        if (role === 'listitem' && el.localName === 'glass-list-row') return;
        if (role === 'option') return;
      }
      for (const kid of kids(el)) walk(kid, next);
    };
    walk(document.body, []);
    return { problems, counts };
  });
}

test('L-2e the flattened tree follows the ARIA 1.2 parent and child roles: plain, grouped and selectable lists with sections', async () => {
  await mount(
    SECTIONED('variant="plain"') + SECTIONED('variant="inset-grouped"') + SECTIONED('selection="single"') + SECTIONED('selection="multiple"') + FRUIT() + FRUIT('selection="single"'),
  );
  const { problems, counts } = await ariaStructure();
  expect(problems).toEqual([]);
  // Two plain lists with sections (each: 2 section listitems + 2 inner lists), one plain list of rows, two listboxes with groups.
  expect(counts.list).toBe(2 + 4 + 1);
  expect(counts.listbox).toBe(3);
  expect(counts.group).toBe(4);
  expect(counts.option).toBe(3 + 3 + 3);
});

test('L-2g sections that are defined before their list get the roles of the list when it is defined', async () => {
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    window.glassList.defineSection();
    window.glassList.defineRow();
  }, SECTIONED(''));
  await settled();
  await page.evaluate(() => window.glassList.defineList());
  await settled();
  const { problems, counts } = await ariaStructure();
  expect(problems).toEqual([]);
  expect([counts.list, counts.group ?? 0]).toEqual([3, 0]);
});

test('L-2f a section changes role with the list: listitem with an inner list in a plain list, group in a listbox', async () => {
  await mount(SECTIONED(''));
  expect((await ariaStructure()).problems).toEqual([]);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'single'));
  await settled();
  const afterSingle = await ariaStructure();
  expect(afterSingle.problems).toEqual([]);
  expect([afterSingle.counts.group, afterSingle.counts.list ?? 0]).toEqual([2, 0]);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'none'));
  await settled();
  const afterNone = await ariaStructure();
  expect(afterNone.problems).toEqual([]);
  expect([afterNone.counts.group ?? 0, afterNone.counts.list]).toEqual([0, 3]);
});

test('L-2d switching selection at run time changes the roles and the tab stops', async () => {
  await mount(FRUIT());
  expect(await roleCount('listitem')).toBe(3);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'single'));
  await settled();
  expect(await roleCount('option')).toBe(3);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.getAttribute('tabindex')))).toEqual(['0', '-1', '-1']);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'none'));
  await settled();
  expect(await roleCount('listitem')).toBe(3);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.getAttribute('tabindex')))).toEqual([null, null, null]);
});

// L-3: single selection by keyboard and pointer.
test('L-3 single, keyboard: arrows select (selection follows focus) and fire input then change; Space and Enter on the selected row change nothing', async () => {
  await mount(FRUIT('selection="single"'));
  await page.keyboard.press('Tab');
  expect(await focusedValue()).toBe('a');
  expect(await events()).toEqual([]);
  await page.keyboard.press('ArrowDown');
  expect(await focusedValue()).toBe('b');
  expect(await events()).toEqual(['input', 'change']);
  expect(await selectedValues()).toEqual(['b']);
  expect(await ariaSelected()).toEqual([false, true, false]);
  // The selected row again changes nothing, so it fires nothing.
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  expect((await events()).length).toBe(2);
  await page.keyboard.press('ArrowDown');
  expect(await events()).toEqual(['input', 'change', 'input', 'change']);
  expect(await ariaSelected()).toEqual([false, false, true]);
  await page.keyboard.press('Home');
  expect(await focusedValue()).toBe('a');
  expect(await selectedValues()).toEqual(['a']);
  await page.keyboard.press('End');
  expect(await focusedValue()).toBe('c');
  await settled();
  expect(await page.evaluate(() => (document.querySelector('glass-list') as ListEl).value)).toBe('c');
});

test('L-3b single, keyboard: typeahead moves focus to the row that starts with the typed letters', async () => {
  await mount(FRUIT('selection="single"'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('c');
  expect(await focusedValue()).toBe('c');
  // Single selection follows focus, so typeahead selects too.
  expect(await events()).toEqual(['input', 'change']);
  expect(await selectedValues()).toEqual(['c']);
});

test('L-3c single, pointer: a click selects the row and fires input then change; a click on the selected row fires nothing', async () => {
  await mount(FRUIT('selection="single"'));
  await row(1).click();
  expect(await events()).toEqual(['input', 'change']);
  expect(await ariaSelected()).toEqual([false, true, false]);
  await row(1).click();
  expect((await events()).length).toBe(2);
  await row(2).click();
  expect(await ariaSelected()).toEqual([false, false, true]);
  await settled();
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => (r as RowEl).selected))).toEqual([false, false, true]);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.hasAttribute('selected')))).toEqual([false, false, true]);
});

// L-4: multiple selection.
test('L-4 multiple, keyboard: Space toggles, Shift+Arrow extends, Control+A selects all and again clears', async () => {
  await mount(FRUIT('selection="multiple"'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['a']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['a', 'b']);
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual(['a']);
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
  await clearEvents();
  await page.keyboard.press('Shift+ArrowDown');
  expect(await selectedValues()).toEqual(['a', 'c']);
  await page.keyboard.press('ControlOrMeta+a');
  expect(await selectedValues()).toEqual(['a', 'b', 'c']);
  await page.keyboard.press('ControlOrMeta+a');
  expect(await selectedValues()).toEqual([]);
  // One pair per action.
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
});

test('L-4b multiple, pointer: click replaces, Control or Command click toggles, Shift click selects a range', async () => {
  await mount(FRUIT('selection="multiple"'));
  await row(0).click();
  expect(await selectedValues()).toEqual(['a']);
  await row(2).click({ modifiers: ['ControlOrMeta'] });
  expect(await selectedValues()).toEqual(['a', 'c']);
  await row(0).click({ modifiers: ['ControlOrMeta'] });
  expect(await selectedValues()).toEqual(['c']);
  await row(1).click();
  expect(await selectedValues()).toEqual(['b']);
  await row(0).click({ modifiers: ['Shift'] });
  expect(await selectedValues()).toEqual(['a', 'b']);
  expect((await events()).length).toBe(10);
});

test('L-4c the `selected` attribute preselects; a single list keeps the last', async () => {
  await mount(FRUIT('selection="multiple"', ['selected', '', 'selected']) + FRUIT('selection="single"', ['selected', 'selected', '']));
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list')].map((list) => (list as ListEl).selectedValues))).toEqual([['a', 'c'], ['b']]);
  expect(await events()).toEqual([]);
  // The first Tab lands on the selected row.
  await page.keyboard.press('Tab');
  expect(await focusedValue()).toBe('a');
});

// L-5: from code, no events.
test('L-5 selecting from code fires no event: selectedValues, value, row.selected', async () => {
  await mount(FRUIT('selection="multiple"'));
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selectedValues = ['a', 'c']));
  expect(await ariaSelected()).toEqual([true, false, true]);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).value = 'b'));
  expect(await ariaSelected()).toEqual([false, true, false]);
  await page.evaluate(() => ((document.querySelectorAll('glass-list-row')[2] as RowEl).selected = true));
  await settled();
  expect(await ariaSelected()).toEqual([false, true, true]);
  expect(await selectedValues()).toEqual(['b', 'c']);
  expect(await events()).toEqual([]);
});

test('L-5b in a single list, setting row.selected deselects the others, without events', async () => {
  await mount(FRUIT('selection="single"', ['selected', '', '']));
  await page.evaluate(() => ((document.querySelectorAll('glass-list-row')[1] as RowEl).selected = true));
  await settled();
  expect(await ariaSelected()).toEqual([false, true, false]);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => (r as RowEl).selected))).toEqual([false, true, false]);
  expect(await page.evaluate(() => (document.querySelector('glass-list') as ListEl).value)).toBe('b');
  expect(await events()).toEqual([]);
});

test('L-5c the value of a row falls back to its trimmed title text', async () => {
  await mount('<glass-list selection="single"><glass-list-row>  Apple <span slot="subtitle">Red</span> </glass-list-row></glass-list>');
  expect(await page.evaluate(() => (document.querySelector('glass-list-row') as RowEl).itemValue)).toBe('Apple');
});

// L-6: form.
const FORM = (list: string) => `<form>${list}</form>`;
const entries = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);

test('L-6 form: one entry per selected row; reset goes back to the initial selection; disabled adds nothing', async () => {
  await mount(FORM(FRUIT('selection="multiple" name="fruit"', ['', 'selected', ''])));
  expect(await entries()).toEqual([['fruit', 'b']]);
  await row(0).click({ modifiers: ['ControlOrMeta'] });
  await row(2).click({ modifiers: ['ControlOrMeta'] });
  expect(await entries()).toEqual([['fruit', 'a'], ['fruit', 'b'], ['fruit', 'c']]);
  await page.evaluate(() => document.querySelector('form')!.reset());
  await settled();
  expect(await entries()).toEqual([['fruit', 'b']]);
  expect(await ariaSelected()).toEqual([false, true, false]);
  const ariaDisabled = () => page.evaluate(() => (document.querySelector('glass-list') as unknown as { internals: ElementInternals }).internals.ariaDisabled);
  expect(await ariaDisabled()).toBe(null);
  await page.evaluate(() => document.querySelector('glass-list')!.setAttribute('disabled', ''));
  expect(await entries()).toEqual([]);
  // The disabled list is announced as disabled (and axe skips its dimmed text).
  await settled();
  expect(await ariaDisabled()).toBe('true');
});

test('L-6b form: a list without a name adds nothing; a single list sends one entry', async () => {
  await mount(FORM(FRUIT('selection="single"', ['selected', '', '']) + FRUIT('selection="single" name="x"', ['', 'selected', ''])));
  expect(await entries()).toEqual([['x', 'b']]);
});

test('L-6c required: valueMissing until a row is selected; the form is invalid; a disabled list is not validated', async () => {
  await mount(FORM(FRUIT('selection="single" name="fruit" required')));
  const state = () =>
    page.evaluate(() => {
      const list = document.querySelector('glass-list') as ListEl;
      return { valid: list.checkValidity(), missing: list.validity.valueMissing, form: document.querySelector('form')!.checkValidity() };
    });
  expect(await state()).toEqual({ valid: false, missing: true, form: false });
  await row(1).click();
  expect(await state()).toEqual({ valid: true, missing: false, form: true });
  await page.evaluate(() => document.querySelector('form')!.reset());
  expect((await state()).missing).toBe(true);
  await page.evaluate(() => document.querySelector('glass-list')!.setAttribute('disabled', ''));
  expect(await state()).toEqual({ valid: true, missing: false, form: true });
});

test('L-6d form: restoring the form state selects the saved rows without events', async () => {
  await mount(FORM(FRUIT('selection="multiple" name="fruit"')));
  await page.evaluate(() => (document.querySelector('glass-list') as ListEl).formStateRestoreCallback(JSON.stringify(['a', 'c']), 'restore'));
  expect(await ariaSelected()).toEqual([true, false, true]);
  expect(await entries()).toEqual([['fruit', 'a'], ['fruit', 'c']]);
  expect(await events()).toEqual([]);
  // A state this list did not write changes nothing.
  await page.evaluate(() => (document.querySelector('glass-list') as ListEl).formStateRestoreCallback('not json', 'restore'));
  expect(await selectedValues()).toEqual(['a', 'c']);
});

test('L-6e a list in a disabled fieldset adds nothing and cannot be selected', async () => {
  await mount(`<form><fieldset disabled>${FRUIT('selection="single" name="fruit"', ['', 'selected', ''])}</fieldset></form>`);
  expect(await entries()).toEqual([]);
  await row(0).click({ force: true });
  expect(await events()).toEqual([]);
  expect(await ariaSelected()).toEqual([false, true, false]);
});

// L-7: disabled rows.
test('L-7 a disabled row is skipped by the arrows, cannot be clicked or selected, and is dimmed', async () => {
  await mount(FRUIT('selection="multiple"', ['', 'disabled', '']));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  expect(await focusedValue()).toBe('c');
  await page.keyboard.press('ArrowUp');
  expect(await focusedValue()).toBe('a');
  await row(1).click({ force: true });
  await page.keyboard.press('ControlOrMeta+a');
  expect(await selectedValues()).toEqual(['a', 'c']);
  const dim = await page.evaluate(() => getComputedStyle(document.querySelectorAll('glass-list-row')[1]!.shadowRoot!.querySelector('.row')!).opacity);
  expect(dim).toBe('0.5');
  expect(await page.evaluate(() => (document.querySelectorAll('glass-list-row')[1] as unknown as { internals: ElementInternals }).internals.ariaDisabled)).toBe('true');
});

// L-8: slots and accessories.
test('L-8 slots: leading, title, subtitle, trailing and accessory sit in their parts, in order', async () => {
  await mount(
    '<glass-list platform="ios"><glass-list-row><span slot="leading" id="lead" style="inline-size: 20px; block-size: 20px; display: block"></span>Title' +
      '<span slot="subtitle">Sub</span><span slot="trailing">Detail</span><span slot="accessory" id="acc">+</span></glass-list-row></glass-list>',
  );
  const parts = await page.evaluate(() => {
    const root = document.querySelector('glass-list-row')!.shadowRoot!;
    const slotted = (name: string) => (root.querySelector(`slot${name ? `[name="${name}"]` : ':not([name])'}`) as HTMLSlotElement).assignedNodes().map((n) => n.textContent || (n as Element).id);
    const x = (part: string) => root.querySelector(`[part="${part}"]`)!.getBoundingClientRect().x;
    return {
      leading: slotted('leading'),
      title: slotted(''),
      subtitle: slotted('subtitle'),
      trailing: slotted('trailing'),
      accessory: slotted('accessory'),
      order: [x('leading'), x('content'), x('trailing'), x('accessory')],
      parts: ['row', 'leading', 'content', 'title', 'subtitle', 'trailing', 'accessory'].map((p) => root.querySelectorAll(`[part="${p}"]`).length),
      subtitleColour: getComputedStyle(root.querySelector('.subtitle')!).color,
    };
  });
  expect(parts.leading).toEqual(['lead']);
  expect(parts.title).toEqual(['Title']);
  expect(parts.subtitle).toEqual(['Sub']);
  expect(parts.trailing).toEqual(['Detail']);
  expect(parts.accessory).toEqual(['+']);
  expect(parts.parts).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect([...parts.order].sort((a, b) => a - b)).toEqual(parts.order);
  // The secondary label colour: rgb(60 60 67 / 0.6).
  expect(parts.subtitleColour).toMatch(/60, 60, 67/);
});

test('L-8b accessories: none, disclosure (turned to the inline end), checkmark, detail (a button that fires click, in a list without selection)', async () => {
  await mount(
    '<glass-list platform="ios" aria-label="Accessories">' +
      ['none', 'disclosure', 'checkmark', 'detail'].map((a) => `<glass-list-row value="${a}" accessory="${a}">${a}</glass-list-row>`).join('') +
      '</glass-list>',
  );
  const found = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list-row')].map((r) => {
      const root = r.shadowRoot!;
      const glyph = root.querySelector('.glyph') as HTMLElement | null;
      return { tag: glyph?.localName ?? null, rotate: glyph && glyph.classList.contains('disclosure') ? getComputedStyle(glyph).transform : null };
    }),
  );
  expect(found.map((f) => f.tag)).toEqual([null, 'glass-disclosure-chevron', 'glass-tabler-icon', 'button']);
  // rotate(-90deg): matrix(~0, -1, 1, ~0, 0, 0).
  const [a, b, c] = found[1]!.rotate!.match(/-?[\d.e-]+/g)!.map(Number);
  expect(Math.abs(a!)).toBeLessThan(0.001);
  expect(b).toBeCloseTo(-1, 3);
  expect(c).toBeCloseTo(1, 3);
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.querySelector('glass-list')!.addEventListener('click', () => ((window as unknown as { clicks: number }).clicks += 1));
  });
  await row(3).locator('button.detail').click();
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
  expect(await events()).toEqual([]);
  expect(await selectedValues()).toEqual([]);
  expect(await row(3).locator('button.detail').getAttribute('aria-label')).toBe('Details');
});

const detailWarnings = () => warnings.filter((text) => text.startsWith('[glass]') && text.includes('detail'));
const detailButtons = () => page.evaluate(() => [...document.querySelectorAll('glass-list-row')].filter((r) => r.shadowRoot!.querySelector('button.detail')).length);
const rowTabStops = () =>
  page.evaluate(() => [...document.querySelectorAll('glass-list-row')].reduce((n, r) => n + r.shadowRoot!.querySelectorAll('button').length + (r.getAttribute('tabindex') === '0' ? 1 : 0), 0));

test('L-8d detail button in a selectable list: not rendered, no extra Tab stop, one warning per list (S13-j)', async () => {
  for (const selection of ['single', 'multiple']) {
    warnings.length = 0;
    await mount(
      `<glass-list selection="${selection}" aria-label="Detail">` +
        ['a', 'b', 'c'].map((v) => `<glass-list-row value="${v}" accessory="detail">${v}</glass-list-row>`).join('') +
        '</glass-list>',
    );
    expect(await detailButtons()).toBe(0);
    // Only the listbox tab stop (one option has tabindex 0), no button in any row.
    expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].reduce((n, r) => n + r.shadowRoot!.querySelectorAll('button').length, 0))).toBe(0);
    expect(await rowTabStops()).toBeLessThanOrEqual(1);
    // Re-render every row: the warning stays at one for the list.
    await page.evaluate(async () => {
      const rows = [...document.querySelectorAll('glass-list-row')] as RowEl[];
      for (const r of rows) r.setAttribute('accessory-label', 'More');
      await Promise.all(rows.map((r) => r.updateComplete));
    });
    expect(detailWarnings()).toHaveLength(1);
  }
});

test('L-8e detail button in a list without selection: present, native click, no warning', async () => {
  await mount('<glass-list aria-label="Detail"><glass-list-row value="a" accessory="detail">A</glass-list-row><glass-list-row value="b">B</glass-list-row></glass-list>');
  expect(await detailButtons()).toBe(1);
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.querySelector('glass-list-row')!.addEventListener('click', () => ((window as unknown as { clicks: number }).clicks += 1));
  });
  await row(0).locator('button.detail').click();
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
  expect(detailWarnings()).toEqual([]);
});

for (const platform of ['ios', 'macos'] as const) {
  test(`L-8h ${platform}: the detail button has a centred hit area of at least the hit-target size; the glyph does not move`, async () => {
    await mount(`<glass-list aria-label="Detail" platform="${platform}"><glass-list-row value="a" accessory="detail">A</glass-list-row></glass-list>`);
    const measure = () =>
      page.evaluate(() => {
        const button = document.querySelector('glass-list-row')!.shadowRoot!.querySelector('button.detail') as HTMLElement;
        const box = button.getBoundingClientRect();
        const hit = getComputedStyle(button, '::before');
        const icon = button.querySelector('glass-tabler-icon')!.getBoundingClientRect();
        // The hit area is the ::before, positioned on the button: its offsets are the insets, so it is centred when they match.
        const insetInline = parseFloat(hit.insetInlineStart);
        const insetBlock = parseFloat(hit.insetBlockStart);
        const token = parseFloat(getComputedStyle(document.querySelector('glass-list-row')!).getPropertyValue('--glass-size-hit-target'));
        return {
          width: parseFloat(hit.width),
          height: parseFloat(hit.height),
          token,
          centredInline: Math.abs(insetInline - (box.width - parseFloat(hit.width)) / 2) < 0.6,
          centredBlock: Math.abs(insetBlock - (box.height - parseFloat(hit.height)) / 2) < 0.6,
          icon: [Math.round(icon.x * 10) / 10, Math.round(icon.y * 10) / 10],
          buttonSize: [box.width, box.height],
        };
      });
    const result = await measure();
    // The token follows the pointer: 28 with a mouse, 44 on touch. Both axes reach it, even where the glyph is smaller.
    expect(result.token).toBeGreaterThanOrEqual(28);
    expect(result.width).toBeGreaterThanOrEqual(result.token);
    expect(result.height).toBeGreaterThanOrEqual(result.token);
    expect(result.buttonSize[0]).toBeLessThan(result.token);
    expect(result.centredInline).toBe(true);
    expect(result.centredBlock).toBe(true);
  });
}

test('L-8f switching selection at runtime adds or removes the detail button', async () => {
  await mount('<glass-list aria-label="Detail"><glass-list-row value="a" accessory="detail">A</glass-list-row><glass-list-row value="b" accessory="detail">B</glass-list-row></glass-list>');
  expect(await detailButtons()).toBe(2);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'single'));
  await settled();
  expect(await detailButtons()).toBe(0);
  expect(detailWarnings()).toHaveLength(1);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'none'));
  await settled();
  expect(await detailButtons()).toBe(2);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'multiple'));
  await settled();
  expect(await detailButtons()).toBe(0);
  expect(detailWarnings()).toHaveLength(1);
});

test('L-8c the accessory slot replaces the built-in accessory', async () => {
  await mount('<glass-list><glass-list-row accessory="disclosure">A<span slot="accessory">custom</span></glass-list-row></glass-list>');
  const shown = await page.evaluate(() => {
    const root = document.querySelector('glass-list-row')!.shadowRoot!;
    const slot = root.querySelector('slot[name="accessory"]') as HTMLSlotElement;
    const chevron = root.querySelector('glass-disclosure-chevron') as HTMLElement | null;
    return { assigned: slot.assignedNodes().length, chevronBox: chevron ? chevron.getBoundingClientRect().width : 0 };
  });
  expect(shown).toEqual({ assigned: 1, chevronBox: 0 });
});

// L-9: RTL.
test('L-9 RTL: the leading part is on the right, the chevron turns the other way, the line starts at the title', async () => {
  await mount(
    '<div dir="rtl" style="inline-size: 300px"><glass-list platform="ios" variant="plain">' +
      '<glass-list-row accessory="disclosure"><span slot="leading" style="inline-size: 20px; block-size: 20px; display: block"></span>Title</glass-list-row><glass-list-row>B</glass-list-row></glass-list></div>',
  );
  const m = await page.evaluate(() => {
    const first = document.querySelector('glass-list-row')!;
    const root = first.shadowRoot!;
    const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
    const host = first.getBoundingClientRect();
    const chevron = root.querySelector('.disclosure') as HTMLElement;
    return {
      leadingOnRight: box('.leading').x > box('.content').x,
      leadingEdge: Math.round(host.right - box('.leading').right),
      chevronOnLeft: chevron.getBoundingClientRect().x < box('.content').x,
      transform: getComputedStyle(chevron).transform,
      // An action row (this one) carries the line under its content and its tail; other rows under `.main`. Both start at the title.
      lineStart: Math.round(host.right - box('.main, .action .content').right),
    };
  });
  expect(m.leadingOnRight).toBe(true);
  expect(m.leadingEdge).toBe(16);
  expect(m.chevronOnLeft).toBe(true);
  // rotate(90deg): matrix(~0, 1, -1, ~0, 0, 0).
  const [, b, c] = m.transform.match(/-?[\d.e-]+/g)!.map(Number);
  expect(b).toBeCloseTo(1, 3);
  expect(c).toBeCloseTo(-1, 3);
  // The line starts where the title starts: after the leading part and its gap (20 + 12).
  expect(m.lineStart).toBe(16 + 20 + 12);
});

test('L-9b RTL: ArrowDown still moves down, and the row order is the document order', async () => {
  await mount('<div dir="rtl">' + FRUIT('selection="single"') + '</div>');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  expect(await focusedValue()).toBe('b');
});

// L-10: motion.
test('L-10 a row added later grows in: the height jumps and the fade stays under Reduce Motion, the first rows do not animate', async () => {
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await mount(FRUIT());
    const result = await page.evaluate(async () => {
      const list = document.querySelector('glass-list')!;
      const first = list.querySelector('glass-list-row')!;
      const added = document.createElement('glass-list-row');
      added.textContent = 'Date';
      list.append(added);
      await new Promise((resolve) => setTimeout(resolve, 60));
      const read = (el: Element) => ({
        opacity: Number(getComputedStyle(el).opacity),
        reveal: getComputedStyle(el).getPropertyValue('--glass-list-row-reveal').trim(),
        revealing: el.matches(':state(revealing)'),
      });
      return { first: read(first), added: read(added) };
    });
    expect(result.first.revealing).toBe(false);
    expect(result.first.opacity).toBe(1);
    expect(result.added.revealing).toBe(true);
    // A fade: not yet opaque, not yet gone.
    expect(result.added.opacity).toBeGreaterThan(0);
    expect(result.added.opacity).toBeLessThan(1);
    const reveal = Number(result.added.reveal);
    if (reduced) expect(reveal).toBe(1);
    else {
      expect(reveal).toBeGreaterThan(0);
      expect(reveal).toBeLessThan(1);
    }
  }
});

test('L-10b exit() fades the row out and removes it; the selection follows', async () => {
  await mount(FRUIT('selection="multiple"', ['', 'selected', '']));
  await page.evaluate(async () => {
    await (document.querySelectorAll('glass-list-row')[1] as RowEl).exit();
  });
  await settled();
  expect(await page.locator('glass-list-row').count()).toBe(2);
  expect(await selectedValues()).toEqual([]);
});

test('L-10c the selection fade and the press highlight use the fade token and follow motion="none"', async () => {
  await mount(FRUIT('selection="single"'));
  const duration = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row')!).transitionDuration);
  expect(await duration()).toBe('0.441s');
  await page.evaluate(async () => {
    window.glassList.configure({ motion: 'none' });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(await duration()).toBe('0s');
});

// L-11: selection looks.
test('L-11 macOS: the selected row is an accent fill with white text, grey while the list is not focused', async () => {
  await mount(FRUIT('platform="macos" selection="single"'));
  await row(0).click();
  const look = () =>
    page.evaluate(() => {
      const el = document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row') as HTMLElement;
      const style = getComputedStyle(el);
      return { background: style.backgroundColor, color: style.color, radius: style.borderStartStartRadius };
    });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row')!).backgroundColor === 'rgb(0, 136, 255)');
  expect(await look()).toEqual({ background: 'rgb(0, 136, 255)', color: 'rgb(255, 255, 255)', radius: '6px' });
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row')!).backgroundColor === 'rgb(220, 220, 220)');
  // The text of an inactive selection is the primary label colour: resolve the token in the page and compare.
  const label = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--glass-color-label)';
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });
  expect(label).not.toBe('');
  expect((await look()).color).toBe(label);
});

test('L-11b macOS: no line under the selected row or the row above it', async () => {
  await mount(FRUIT('platform="macos" selection="single" variant="inset-grouped"'));
  await row(1).click();
  await settled();
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list-row')].map((r) => getComputedStyle(r.shadowRoot!.querySelector('.main')!).borderBlockEndWidth),
  );
  expect(lines).toEqual(['0px', '0px', '0px']);
  await row(2).click();
  await settled();
  const after = await page.evaluate(() =>
    [...document.querySelectorAll('glass-list-row')].map((r) => getComputedStyle(r.shadowRoot!.querySelector('.main')!).borderBlockEndWidth),
  );
  expect(after).toEqual(['1px', '0px', '0px']);
});

test('L-11f the last visible row of a list or a section has no line under it: hiding the last row moves that to the one above, showing it puts it back', async () => {
  await mount(FRUIT('platform="ios"') + SECTIONED('platform="ios"'));
  const lines = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-list-row')].map((r) => (r.hasAttribute('hidden') ? 'hidden' : getComputedStyle(r.shadowRoot!.querySelector('.main')!).borderBlockEndWidth)),
    );
  // List: a b c; sections: Apple Banana | Almond.
  expect(await lines()).toEqual(['1px', '1px', '0px', '1px', '0px', '0px']);
  await page.evaluate(() => {
    const rows = document.querySelectorAll('glass-list-row');
    rows[2]!.toggleAttribute('hidden', true);
    rows[4]!.toggleAttribute('hidden', true);
  });
  await settled();
  expect(await lines()).toEqual(['1px', '0px', 'hidden', '0px', 'hidden', '0px']);
  await page.evaluate(() => {
    const rows = document.querySelectorAll('glass-list-row');
    rows[2]!.toggleAttribute('hidden', false);
    rows[4]!.toggleAttribute('hidden', false);
  });
  await settled();
  expect(await lines()).toEqual(['1px', '1px', '0px', '1px', '0px', '0px']);
});

test('L-11c iOS: the selected row shows a trailing accent checkmark that is not there before', async () => {
  await mount(FRUIT('platform="ios" selection="single"'));
  const marks = () => page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.shadowRoot!.querySelectorAll('.mark').length));
  expect(await marks()).toEqual([0, 0, 0]);
  await row(1).click();
  await settled();
  expect(await marks()).toEqual([0, 1, 0]);
  const colour = await page.evaluate(() => getComputedStyle(document.querySelectorAll('glass-list-row')[1]!.shadowRoot!.querySelector('.mark')!).color);
  expect(colour).toBe('rgb(0, 136, 255)');
  // The mark is after the title, at the inline end.
  expect(await page.evaluate(() => {
    const root = document.querySelectorAll('glass-list-row')[1]!.shadowRoot!;
    return root.querySelector('.mark')!.getBoundingClientRect().x > root.querySelector('.content')!.getBoundingClientRect().x;
  })).toBe(true);
});

test('L-11d forced colours: the selection is Highlight', async () => {
  if (engineName !== 'chromium') return;
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(FRUIT('platform="macos" selection="single"', ['selected', '', '']) + '<span id="probe" style="background: Highlight; color: HighlightText">x</span>');
  const [row0, probe] = await page.evaluate(() => {
    const el = document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row') as HTMLElement;
    const p = getComputedStyle(document.querySelector('#probe')!);
    return [
      { background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color },
      { background: p.backgroundColor, color: p.color },
    ];
  });
  expect(row0).toEqual(probe!);
});

test('L-11e pressing a selectable row lights it', async () => {
  await mount(FRUIT('platform="ios" selection="single"'));
  const box = (await row(0).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.matches(':state(pressed)'))).toBe(true);
  await page.mouse.up();
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.matches(':state(pressed)'))).toBe(false);
});

// L-12: long lists.
test('L-12 5000 rows: select, ArrowDown x50 and End stay under a second', async () => {
  await page.evaluate(async () => {
    window.glassList.defineAll();
    const list = document.createElement('glass-list');
    list.setAttribute('selection', 'single');
    list.setAttribute('aria-label', 'Long');
    const rows: string[] = [];
    for (let index = 0; index < 5000; index++) rows.push(`<glass-list-row value="r${index}">Row ${index}</glass-list-row>`);
    list.innerHTML = rows.join('');
    document.body.append(list);
    await (list as ListEl).updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  const elapsed = await page.evaluate(async () => {
    const press = (key: string) => {
      const target = document.activeElement!;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
    };
    const start = performance.now();
    for (let index = 0; index < 50; index++) press('ArrowDown');
    press('End');
    press(' ');
    return performance.now() - start;
  });
  expect(await focusedValue()).toBe('r4999');
  expect(await selectedValues()).toEqual(['r4999']);
  // Chromium: under a second (about half of it here). WebKit runs the same pass about three times slower on the CI machines.
  expect(elapsed).toBeLessThan(engineName === 'chromium' ? 1000 : 4000);
}, 120000);

test('L-12c 5000 rows, multiple: Control or Command with A selects all and again clears, in linear time', async () => {
  await page.evaluate(async () => {
    window.glassList.defineAll();
    const list = document.createElement('glass-list');
    list.setAttribute('selection', 'multiple');
    list.setAttribute('aria-label', 'Long');
    const rows: string[] = [];
    for (let index = 0; index < 5000; index++) rows.push(`<glass-list-row value="r${index}">Row ${index}</glass-list-row>`);
    list.innerHTML = rows.join('');
    document.body.append(list);
    await (list as ListEl).updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await page.keyboard.press('Tab');
  const result = await page.evaluate(async () => {
    const list = document.querySelector('glass-list') as ListEl;
    const selectAll = () =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, metaKey: true, bubbles: true, composed: true, cancelable: true }));
    // Half of the rows selected first, so the union has real work.
    list.selectedValues = Array.from({ length: 2500 }, (_, index) => `r${index * 2}`);
    // Not a clock (it differs by engine and machine): count the work. Every element an `includes` or `indexOf` may look at is
    // counted. A nested loop (`selected.includes(item)` for every row) looks at rows times selected, a set lookup at none.
    let scanned = 0;
    const originals = { includes: Array.prototype.includes, indexOf: Array.prototype.indexOf };
    const count = <T extends (...args: never[]) => unknown>(original: T) =>
      function (this: unknown[], ...args: Parameters<T>) {
        if ((args as unknown[])[0] instanceof Element) scanned += this.length;
        return (original as unknown as (...a: unknown[]) => unknown).apply(this, args);
      };
    Array.prototype.includes = count(originals.includes) as typeof Array.prototype.includes;
    Array.prototype.indexOf = count(originals.indexOf) as typeof Array.prototype.indexOf;
    let first: number;
    let all: number;
    let none: number;
    try {
      selectAll();
      first = scanned;
      all = list.selectedValues.length;
      selectAll();
      none = list.selectedValues.length;
    } finally {
      Array.prototype.includes = originals.includes;
      Array.prototype.indexOf = originals.indexOf;
    }
    return { scannedFirst: first, scannedBoth: scanned, all, none };
  });
  expect(result.all).toBe(5000);
  expect(result.none).toBe(0);
  // 5000 rows: the nested loops looked at about 12 million elements for the first pass alone; a linear pass at a few per row.
  // The bound is 20 per row, far below quadratic (5000 per row at most) and independent of the engine.
  expect(result.scannedFirst).toBeLessThan(5000 * 20);
  expect(result.scannedBoth).toBeLessThan(5000 * 40);
}, 120000);

test('L-12b rows skip layout while off screen (content-visibility: auto) and the list is found again only when the children change', async () => {
  await mount(FRUIT('selection="single" platform="ios"'));
  const style = await page.evaluate(() => {
    const host = getComputedStyle(document.querySelector('glass-list-row')!);
    return { visibility: host.contentVisibility, intrinsic: host.containIntrinsicBlockSize };
  });
  expect(style.visibility).toBe('auto');
  expect(style.intrinsic).toContain('52px');
  // A row appended and used in the same task is part of the list at once.
  await page.evaluate(async () => {
    const list = document.querySelector('glass-list') as ListEl;
    const added = document.createElement('glass-list-row');
    added.setAttribute('value', 'd');
    added.textContent = 'Date';
    list.append(added);
    list.selectedValues = ['d'];
  });
  expect(await selectedValues()).toEqual(['d']);
});

// L-13: nesting, rows without a list, upgrade order.
test('L-13 a row outside a list and a section outside a list render with the fallbacks', async () => {
  await mount('<glass-list-row platform="macos">Alone</glass-list-row><glass-list-section><span slot="header">H</span><glass-list-row>In</glass-list-section>');
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.getBoundingClientRect().height)).toBe(32);
  expect(await roleCount('listitem')).toBe(2);
});

test('L-13b a list defined before its rows, and rows defined before their list, find each other', async () => {
  for (const order of ['list-first', 'rows-first']) {
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
    await page.evaluate(async (o) => {
      document.body.innerHTML = '<glass-list selection="single"><glass-list-section><glass-list-row value="a" selected>A</glass-list-row><glass-list-row value="b">B</glass-list-row></glass-list-section></glass-list>';
      if (o === 'list-first') {
        window.glassList.defineList();
        window.glassList.defineSection();
        window.glassList.defineRow();
      } else {
        window.glassList.defineRow();
        window.glassList.defineSection();
        window.glassList.defineList();
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
      await (document.querySelector('glass-list') as ListEl).updateComplete;
    }, order);
    expect(await roleCount('option')).toBe(2);
    expect(await selectedValues()).toEqual(['a']);
  }
});

test('L-13c a nested list keeps its own rows', async () => {
  await mount('<glass-list selection="single" id="outer"><glass-list-row value="a">A<glass-list slot="trailing" selection="single" id="inner"><glass-list-row value="x">X</glass-list-row></glass-list></glass-list-row></glass-list>');
  const rows = await page.evaluate(() => ({
    outer: (document.querySelector('#outer') as unknown as { rows: unknown[] }).rows.length,
    inner: (document.querySelector('#inner') as unknown as { rows: unknown[] }).rows.length,
  }));
  expect(rows).toEqual({ outer: 1, inner: 1 });
});

// L-16: a value that is set before the rows are known.
const valueState = () =>
  page.evaluate(() => {
    const list = document.querySelector('glass-list') as ListEl;
    return { value: list.value, selected: list.selectedValues, aria: [...document.querySelectorAll('glass-list-row')].map((r) => r.getAttribute('aria-selected') === 'true') };
  });

for (const selection of ['single', 'multiple'] as const) {
  test(`L-16 ${selection}: a value attribute before the first render selects that row, and a form reset goes back to it`, async () => {
    await mount(FORM(FRUIT(`selection="${selection}" name="fruit" value="b"`)));
    expect(await valueState()).toEqual({ value: 'b', selected: ['b'], aria: [false, true, false] });
    expect(await entries()).toEqual([['fruit', 'b']]);
    await row(0).click({ modifiers: selection === 'multiple' ? ['ControlOrMeta'] : [] });
    await page.evaluate(() => document.querySelector('form')!.reset());
    await settled();
    expect(await valueState()).toEqual({ value: 'b', selected: ['b'], aria: [false, true, false] });
    expect(await entries()).toEqual([['fruit', 'b']]);
  });

  test(`L-16b ${selection}: a value property set before the element is upgraded selects that row, and a form reset goes back to it`, async () => {
    await page.evaluate(
      (markup) => {
        // Nothing is defined yet: the property is an own property of a plain element (as a framework sets it).
        document.body.innerHTML = markup;
        (document.querySelector('glass-list') as ListEl).value = 'c';
        window.glassList.defineAll();
      },
      FORM(FRUIT(`selection="${selection}" name="fruit"`)),
    );
    await settled();
    expect(await valueState()).toEqual({ value: 'c', selected: ['c'], aria: [false, false, true] });
    await row(0).click({ modifiers: selection === 'multiple' ? ['ControlOrMeta'] : [] });
    await page.evaluate(() => document.querySelector('form')!.reset());
    await settled();
    expect(await valueState()).toEqual({ value: 'c', selected: ['c'], aria: [false, false, true] });
  });

  test(`L-16c ${selection}: a value set on a connected list before its rows are added in the same task selects that row`, async () => {
    await page.evaluate((mode) => {
      window.glassList.defineAll();
      const list = document.createElement('glass-list') as ListEl;
      list.setAttribute('selection', mode);
      list.value = 'b';
      document.body.append(list);
      for (const v of ['a', 'b', 'c']) {
        const el = document.createElement('glass-list-row');
        el.setAttribute('value', v);
        el.textContent = v;
        list.append(el);
      }
    }, selection);
    await settled();
    expect(await valueState()).toEqual({ value: 'b', selected: ['b'], aria: [false, true, false] });
  });
}

for (const selection of ['single', 'multiple'] as const) {
  // The list is connected, but has not rendered yet (same task): the value waits for its rows, whether they come before or after it.
  // 'upgrade' is the markup upgraded by `define`, then `selectedValues` set: for `value` it is the case of L-16b and L-16c.
  for (const order of ['rows-before', 'rows-after', 'upgrade'] as const) {
    for (const how of ['value', 'selectedValues'] as const) {
      if (order === 'upgrade' && how === 'value') continue;
      test(`L-16e ${selection}: ${how} set on a connected list before its first render, ${order === 'upgrade' ? 'the markup just upgraded' : order === 'rows-before' ? 'the rows already inside' : 'the rows added after'}, selects the rows and is not overwritten`, async () => {
        await page.evaluate(
          ({ mode, order, how, markup }) => {
            const set = (list: ListEl) => {
              if (how === 'value') list.value = 'b';
              else list.selectedValues = mode === 'multiple' ? ['b', 'c'] : ['b'];
            };
            if (order === 'upgrade') {
              document.body.innerHTML = markup;
              window.glassList.defineAll();
              set(document.querySelector('glass-list') as ListEl);
              return;
            }
            window.glassList.defineAll();
            const list = document.createElement('glass-list') as ListEl;
            list.setAttribute('selection', mode);
            const rows = ['a', 'b', 'c'].map((v) => {
              const el = document.createElement('glass-list-row');
              el.setAttribute('value', v);
              el.textContent = v;
              return el;
            });
            if (order === 'rows-before') list.append(...rows);
            document.body.append(list);
            set(list);
            if (order === 'rows-after') list.append(...rows);
          },
          { mode: selection, order, how, markup: FRUIT(`selection="${selection}"`) },
        );
        await settled();
        const multi = selection === 'multiple' && how === 'selectedValues';
        expect(await valueState()).toEqual(
          multi ? { value: 'b', selected: ['b', 'c'], aria: [false, true, true] } : { value: 'b', selected: ['b'], aria: [false, true, false] },
        );
        expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((r) => r.hasAttribute('selected')))).toEqual(
          multi ? [false, true, true] : [false, true, false],
        );
      });
    }
  }
}

// L-16f: reading back right after setting returns what was set, attached or not, with or without rows, before any render.
for (const selection of ['single', 'multiple'] as const) {
  for (const where of ['detached with rows', 'detached without rows', 'attached before the first render'] as const) {
    test(`L-16f ${selection}, ${where}: value and selectedValues read back as set, at once and after the render`, async () => {
      const result = await page.evaluate(
        async ({ mode, where }) => {
          window.glassList.defineAll();
          const list = document.createElement('glass-list') as ListEl;
          list.setAttribute('selection', mode);
          const rows = ['a', 'b', 'c'].map((v) => {
            const el = document.createElement('glass-list-row');
            el.setAttribute('value', v);
            el.textContent = v;
            return el;
          });
          if (where === 'detached with rows') list.append(...rows);
          const wanted = mode === 'multiple' ? ['b', 'c'] : ['b'];
          const reads: Record<string, unknown> = {};
          list.selectedValues = wanted;
          reads.valuesAfterValues = [...list.selectedValues];
          reads.valueAfterValues = list.value;
          list.value = 'c';
          reads.valueAfterValue = list.value;
          reads.valuesAfterValue = [...list.selectedValues];
          list.selectedValues = wanted;
          if (where === 'attached before the first render') document.body.append(list);
          if (where !== 'detached with rows') list.append(...rows);
          if (where !== 'attached before the first render') document.body.append(list);
          await list.updateComplete;
          await new Promise((resolve) => setTimeout(resolve, 0));
          reads.finalValues = [...list.selectedValues];
          reads.finalValue = list.value;
          return reads;
        },
        { mode: selection, where },
      );
      const wanted = selection === 'multiple' ? ['b', 'c'] : ['b'];
      expect(result).toEqual({
        valuesAfterValues: wanted,
        valueAfterValues: 'b',
        valueAfterValue: 'c',
        valuesAfterValue: ['c'],
        finalValues: wanted,
        finalValue: 'b',
      });
    });
  }
}

test('L-16d a value that matches no row once the rows are known selects nothing', async () => {
  await mount(FRUIT('selection="single" value="zzz"'));
  expect(await valueState()).toEqual({ value: '', selected: [], aria: [false, false, false] });
});

test('L-5d multiple: list.value = list.value keeps the whole selection; another value selects that row only', async () => {
  await mount(FRUIT('selection="multiple"', ['selected', 'selected', '']));
  expect(await selectedValues()).toEqual(['a', 'b']);
  await page.evaluate(() => {
    const list = document.querySelector('glass-list') as ListEl;
    list.value = list.value;
  });
  await settled();
  expect(await selectedValues()).toEqual(['a', 'b']);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).value = 'c'));
  await settled();
  expect(await selectedValues()).toEqual(['c']);
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).value = ''));
  await settled();
  expect(await selectedValues()).toEqual([]);
});

// L-10d: only rows that are new to the list animate.
test('L-10d a row that is moved, removed and put back in the same task, or whose list moves, stays still; a new row still animates', async () => {
  await mount(`<div id="one">${FRUIT()}</div><div id="two"></div>`);
  const result = await page.evaluate(async () => {
    const list = document.querySelector('glass-list')!;
    const rows = [...list.querySelectorAll('glass-list-row')];
    // A keyed reorder: the first row to the end, the last one before the second.
    list.append(rows[0]!);
    list.insertBefore(rows[2]!, rows[1]!);
    // Removed and put back in the same task.
    rows[1]!.remove();
    list.append(rows[1]!);
    // The whole list moves.
    document.querySelector('#two')!.append(list);
    await Promise.resolve();
    await Promise.resolve();
    const early = rows.map((r) => r.matches(':state(revealing)'));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const late = rows.map((r) => ({ revealing: r.matches(':state(revealing)'), opacity: Number(getComputedStyle(r).opacity) }));
    const added = document.createElement('glass-list-row');
    added.textContent = 'Date';
    list.append(added);
    await new Promise((resolve) => setTimeout(resolve, 60));
    return { early, late, added: added.matches(':state(revealing)') };
  });
  expect(result.early).toEqual([false, false, false]);
  expect(result.late).toEqual([
    { revealing: false, opacity: 1 },
    { revealing: false, opacity: 1 },
    { revealing: false, opacity: 1 },
  ]);
  expect(result.added).toBe(true);
});

// L-17: interactive controls inside a row.
test('L-17 a click on a button, input, link, select, editable text or glass control in a row does not select it; keys in them neither', async () => {
  await mount(
    '<glass-list selection="single" aria-label="Controls">' +
      '<glass-list-row value="a">A<button slot="trailing" id="b">b</button></glass-list-row>' +
      '<glass-list-row value="b">B<input slot="trailing" id="i" /></glass-list-row>' +
      '<glass-list-row value="c">C<a slot="trailing" id="l" href="#x">link</a></glass-list-row>' +
      '<glass-list-row value="d">D<select slot="trailing" id="s"><option>1</option></select></glass-list-row>' +
      '<glass-list-row value="e">E<textarea slot="trailing" id="t"></textarea></glass-list-row>' +
      '<glass-list-row value="f">F<span slot="trailing" id="ce" contenteditable="true">edit</span></glass-list-row>' +
      '<glass-list-row value="g">G<glass-fake-switch slot="trailing" id="g">on</glass-fake-switch></glass-list-row>' +
      '<glass-list-row value="h">H<span slot="trailing" id="plain">plain</span></glass-list-row>' +
      '</glass-list>',
  );
  await page.evaluate(() => {
    // A stand-in for a glass control: its role comes from ElementInternals, like the real ones.
    customElements.define(
      'glass-fake-switch',
      class extends HTMLElement {
        readonly internals = this.attachInternals();
        constructor() {
          super();
          this.internals.role = 'switch';
        }
      },
    );
  });
  for (const id of ['b', 'i', 'l', 's', 't', 'ce', 'g']) {
    await page.locator(`#${id}`).click();
    expect({ id, selected: await selectedValues() }).toEqual({ id, selected: [] });
  }
  await page.locator('#i').focus();
  await page.keyboard.type('ab c');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.locator('#ce').focus();
  await page.keyboard.press('Space');
  expect(await selectedValues()).toEqual([]);
  // Text that is not a control still selects the row.
  await page.locator('#plain').click();
  expect(await selectedValues()).toEqual(['h']);
});

test('L-17b a click or key in an ARIA widget, a label with an input, a summary or editable text in a row does not select it', async () => {
  const roles = ['button', 'link', 'checkbox', 'switch', 'radio', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'tab', 'slider', 'spinbutton', 'textbox', 'combobox', 'searchbox'];
  await mount(
    '<glass-list selection="single" aria-label="Controls">' +
      roles.map((role, index) => `<glass-list-row value="r${index}">R${index}<div slot="trailing" role="${role}" tabindex="0" id="role-${role}">x</div></glass-list-row>`).join('') +
      '<glass-list-row value="lab">L<label slot="trailing" id="lab">Name <input id="lab-input" /></label></glass-list-row>' +
      '<glass-list-row value="sum">S<details slot="trailing"><summary id="sum">More</summary>text</details></glass-list-row>' +
      '<glass-list-row value="ce">C<div slot="trailing" contenteditable="plaintext-only" id="ce">edit</div></glass-list-row>' +
      '<glass-list-row value="plain">P<span slot="trailing" id="plain">plain</span></glass-list-row>' +
      '</glass-list>',
  );
  for (const id of [...roles.map((role) => `role-${role}`), 'lab', 'lab-input', 'sum', 'ce']) {
    await page.locator(`#${id}`).click();
    expect({ id, selected: await selectedValues() }).toEqual({ id, selected: [] });
  }
  // Keys from them do not select either.
  for (const id of ['role-button', 'sum']) {
    await page.locator(`#${id}`).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    expect({ id, selected: await selectedValues() }).toEqual({ id, selected: [] });
  }
  await page.locator('#plain').click();
  expect(await selectedValues()).toEqual(['plain']);
});

test('L-17c nested lists: a click on a row of the inner list selects only that row, and the outer list ignores it', async () => {
  await mount(
    '<glass-list selection="single" id="outer" aria-label="Outer">' +
      '<glass-list-row value="a">A<glass-list slot="trailing" selection="single" id="inner" aria-label="Inner"><glass-list-row value="x" id="x">X</glass-list-row><glass-list-row value="y" id="y">Y</glass-list-row></glass-list></glass-list-row>' +
      '<glass-list-row value="b" id="b">B</glass-list-row>' +
      '</glass-list>',
  );
  const state = () =>
    page.evaluate(() => ({
      outer: (document.querySelector('#outer') as ListEl).selectedValues,
      inner: (document.querySelector('#inner') as ListEl).selectedValues,
    }));
  await page.locator('#y').click();
  expect(await state()).toEqual({ outer: [], inner: ['y'] });
  // A key inside the inner list moves only the inner selection.
  await page.keyboard.press('ArrowUp');
  expect(await state()).toEqual({ outer: [], inner: ['x'] });
  // The outer list still works for its own rows.
  await page.locator('#b').click();
  expect(await state()).toEqual({ outer: ['b'], inner: ['x'] });
  // The padding of the outer row around the inner list still selects the outer row.
  await page.locator('#outer > glass-list-row').first().click({ position: { x: 4, y: 4 } });
  expect((await state()).outer).toEqual(['a']);
});

// L-8d: S13-h.
test('L-8d a disclosure row in a plain list is a button: a Tab stop named by its text, Enter and Space click it once; a static row is neither', async () => {
  await mount(
    '<glass-list aria-label="Settings"><glass-list-row id="d" accessory="disclosure">Wi-Fi</glass-list-row><glass-list-row id="s">Static</glass-list-row>' +
      '<glass-list-row id="x" accessory="disclosure" disabled>Off</glass-list-row></glass-list>' +
      '<button id="after">after</button>',
  );
  const shape = await page.evaluate(() => {
    const action = (id: string) => document.querySelector(`#${id}`)!.shadowRoot!.querySelector('button[part~="action"]');
    return { d: action('d') !== null, s: action('s') !== null, x: (action('x') as HTMLButtonElement | null)?.disabled ?? null };
  });
  expect(shape).toEqual({ d: true, s: false, x: true });
  await page.evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    document.querySelector('glass-list')!.addEventListener('click', (e) => (window as unknown as { clicks: string[] }).clicks.push((e.target as Element).id));  });
  // Tab goes to the disclosure row, skips the static and the disabled one, and leaves the list.
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('d');
  expect(await page.evaluate(() => document.querySelector('#d')!.shadowRoot!.activeElement?.localName)).toBe('button');
  if (engineName === 'chromium') {
    const nodes = await axNodes();
    expect(nodes.filter((n) => n.role?.value === 'button' && n.name?.value.startsWith('Wi-Fi')).length).toBe(1);
  }
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['d']);
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['d', 'd']);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  // Only the interactive row has the press look.
  for (const [id, pressed] of [['s', false], ['d', true]] as const) {
    const box = (await page.locator(`#${id}`).boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 10);
    await page.mouse.down();
    expect({ id, pressed: await page.evaluate((i) => document.querySelector(`#${i}`)!.matches(':state(pressed)'), id) }).toEqual({ id, pressed });
    await page.mouse.up();
  }
});

test('L-8h the action button of a disclosure row shows a focus ring on itself after Tab (outline or box shadow, not on a pseudo-element)', async () => {
  await mount('<glass-list aria-label="Settings"><glass-list-row id="d" accessory="disclosure">Wi-Fi</glass-list-row></glass-list>');
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const button = document.querySelector('#d')!.shadowRoot!.activeElement!;
    const style = getComputedStyle(button);
    return {
      tag: button.localName,
      outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      shadow: style.boxShadow !== 'none',
    };
  });
  expect(ring.tag).toBe('button');
  expect(ring.outline || ring.shadow).toBe(true);
});

test('L-8g a disclosure row: the button holds leading and content only; a switch in trailing is outside it and its click is not the row click; the whole row still activates', async () => {
  await mount(
    '<glass-list aria-label="Settings"><glass-list-row id="d" accessory="disclosure"><span slot="leading" id="lead">i</span>Wi-Fi<span slot="subtitle">Home</span>' +
      '<input slot="trailing" type="checkbox" role="switch" id="sw" aria-label="Wi-Fi" /></glass-list-row>' +
      '<glass-list-row id="t" accessory="disclosure">Plain<span slot="trailing" id="detail">Off</span></glass-list-row></glass-list>',
  );
  const tree = await page.evaluate(() => {
    const root = document.querySelector('#d')!.shadowRoot!;
    const button = root.querySelector('button[part~="action"]')!;
    const slots = (name: string) => button.querySelector(`slot${name}`) !== null;
    return {
      buttons: root.querySelectorAll('button').length,
      leading: slots('[name="leading"]'),
      title: slots(':not([name])'),
      subtitle: slots('[name="subtitle"]'),
      trailing: slots('[name="trailing"]'),
      accessory: slots('[name="accessory"]'),
      trailingInRow: root.querySelector('.row slot[name="trailing"]') !== null,
    };
  });
  expect(tree).toEqual({ buttons: 1, leading: true, title: true, subtitle: true, trailing: false, accessory: false, trailingInRow: true });
  // The row click is a click that passes through the row's native button. A click in the switch is its own.
  await page.evaluate(() => {
    const clicks: string[] = [];
    (window as unknown as { clicks: string[] }).clicks = clicks;
    for (const el of document.querySelectorAll('glass-list-row')) {
      el.addEventListener('click', (e) => {
        const viaButton = e.composedPath().some((node) => node instanceof HTMLButtonElement);
        clicks.push(`${el.id}:${viaButton ? 'row' : (e.target as Element).id}`);
      });
    }
  });
  const clicks = () => page.evaluate(() => (window as unknown as { clicks: string[] }).clicks.splice(0));
  await page.locator('#sw').click();
  expect(await clicks()).toEqual(['d:sw']);
  expect(await page.evaluate(() => (document.querySelector('#sw') as HTMLInputElement).checked)).toBe(true);
  // The leading part, the title, the space before the switch and the edge after it (the whole row) activate the button.
  // The cover is above the content, so these are real pointer clicks at a position, not element clicks.
  const lead = (await page.locator('#lead').boundingBox())!;
  await page.mouse.click(lead.x + lead.width / 2, lead.y + lead.height / 2);
  expect(await clicks()).toEqual(['d:row']);
  const box = (await page.locator('#d').boundingBox())!;
  await page.mouse.click(box.x + 80, box.y + box.height / 2);
  expect(await clicks()).toEqual(['d:row']);
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  expect(await clicks()).toEqual(['d:row']);
  // Slotted trailing content takes the pointer (S13-o), so a click on the plain text detail is its own; the empty space after it is the row.
  const detail = (await page.locator('#detail').boundingBox())!;
  await page.mouse.click(detail.x + detail.width / 2, detail.y + detail.height / 2);
  expect(await clicks()).toEqual(['t:detail']);
  const plain = (await page.locator('#t').boundingBox())!;
  await page.mouse.click(plain.x + plain.width - 4, plain.y + plain.height / 2);
  expect(await clicks()).toEqual(['t:row']);
});

test('L-8i a disclosure row: a control nested in a trailing wrapper (switch in a div, buttons in a group) gets its own click and does not activate the row; empty trailing space still does', async () => {
  await mount(
    '<glass-list aria-label="Settings">' +
      '<glass-list-row id="n" accessory="disclosure">Nested<div slot="trailing"><input type="checkbox" role="switch" id="sw" aria-label="Wi-Fi" /></div></glass-list-row>' +
      '<glass-list-row id="g" accessory="disclosure">Group<div slot="trailing" role="group" aria-label="Actions"><button id="b1">One</button><button id="b2">Two</button></div></glass-list-row>' +
      '</glass-list>',
  );
  await page.evaluate(() => {
    const clicks: string[] = [];
    (window as unknown as { clicks: string[] }).clicks = clicks;
    for (const el of document.querySelectorAll('glass-list-row')) {
      el.addEventListener('click', (e) => {
        const viaAction = e.composedPath().some((node) => node instanceof HTMLButtonElement && (node.getAttribute('part') ?? '').includes('action'));
        clicks.push(`${el.id}:${viaAction ? 'row' : (e.target as Element).id}`);
      });
    }
  });
  const clicks = () => page.evaluate(() => (window as unknown as { clicks: string[] }).clicks.splice(0));
  // Real pointer clicks at the centre of the control, so what is on top decides.
  const clickAt = async (selector: string) => {
    const box = (await page.locator(selector).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await clickAt('#sw');
  expect(await clicks()).toEqual(['n:sw']);
  expect(await page.evaluate(() => (document.querySelector('#sw') as HTMLInputElement).checked)).toBe(true);
  await clickAt('#b2');
  expect(await clicks()).toEqual(['g:b2']);
  // The edge after the trailing content (empty space of the tail) is the row.
  for (const id of ['n', 'g']) {
    const box = (await page.locator(`#${id}`).boundingBox())!;
    await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
    expect(await clicks()).toEqual([`${id}:row`]);
  }
});

test('L-8e inside a listbox a disclosure row has no button: the option is the action', async () => {
  await mount('<glass-list selection="single" aria-label="Pick"><glass-list-row accessory="disclosure">A</glass-list-row></glass-list>');
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.shadowRoot!.querySelector('button'))).toBeNull();
  await page.evaluate(() => ((document.querySelector('glass-list') as ListEl).selection = 'none'));
  await settled();
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.shadowRoot!.querySelector('button[part~="action"]') !== null)).toBe(true);
});

test('L-14 axe: plain, grouped and selectable lists are clean', async () => {
  await mount(
    '<main><h1>Lists</h1>' +
      SECTIONED('variant="plain"').replace('aria-label="Fruit"', 'aria-label="Plain"') +
      SECTIONED('variant="inset-grouped" selection="multiple"').replace('aria-label="Fruit"', 'aria-label="Inset"') +
      FRUIT('selection="single"').replace('aria-label="Fruit"', 'aria-label="Single"') +
      '</main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'list test';
  });
  // Colour contrast is not checked here: the secondary label colour of headers, subtitles and details and the white title of a
  // selected macOS row are Apple's, with a documented exception (S13-i, the `AXE_EXCEPTIONS` entries in tests/visual/support/axe.ts).
  const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

// L-14b: the contrast exception of S13-i is narrow: plain secondary text, in light mode only.
const CONTRAST_PAGE = (extra = '', rowStyle = '') =>
  '<div id="storybook-root"><main><h1>Lists</h1><glass-list platform="ios" variant="plain" aria-label="Contrast"><glass-list-section>' +
  '<span slot="header">Header</span>' +
  `<glass-list-row style="${rowStyle}">Title<span slot="subtitle">Subtitle</span><span slot="trailing">Detail</span>${extra}</glass-list-row>` +
  '<span slot="footer">Footer</span></glass-list-section></glass-list></main></div>';
const contrast = async (exceptions?: Parameters<typeof axeViolations>[1]) =>
  // The page heading is the page's own text (its colour is the engine's default, which not every engine adapts to dark).
  (await axeViolations(page, exceptions)).filter((found) => found.startsWith('color-contrast') && !found.endsWith(': h1'));

async function contrastPage(markup: string, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await mount(markup);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'list contrast';
    document.documentElement.style.colorScheme = 'light dark';
  });
  await settled();
}

test('L-14b light: plain secondary text is excepted, and is found without the exception', async () => {
  await contrastPage(CONTRAST_PAGE(), 'light');
  expect(await contrast()).toEqual([]);
  expect((await contrast([])).length).toBeGreaterThan(0);
}, 60_000);

test('L-14c light: a low contrast link, button or coloured text in the trailing slot is still reported', async () => {
  for (const extra of [
    '<a slot="trailing" href="#x" style="color: #ccc">Link</a>',
    '<button slot="trailing" style="color: #ccc; background: none; border: 0">Button</button>',
    '<span slot="trailing" style="color: #ccc">Pale</span>',
    '<span slot="trailing"><a href="#x" style="color: #ccc">Inner link</a></span>',
  ]) {
    await contrastPage(CONTRAST_PAGE(extra), 'light');
    expect({ extra, found: (await contrast()).length > 0 }).toEqual({ extra, found: true });
  }
}, 120_000);

test('L-14d dark: the exception is off, so text below 4.5 is reported (the real grey passes at 5.93)', async () => {
  await contrastPage(CONTRAST_PAGE(), 'dark');
  expect(await contrast()).toEqual([]);
  await contrastPage(CONTRAST_PAGE('', '--glass-color-label-secondary: #333'), 'dark');
  expect((await contrast()).length).toBeGreaterThan(0);
}, 60_000);

// L-14e: the selected macOS row is white on the accent in both modes (S13-i): its own title, subtitle and trailing detail are excepted.
const SELECTED_PAGE = (extra = '') =>
  '<div id="storybook-root"><main><h1>Lists</h1><glass-list platform="macos" variant="plain" selection="single" aria-label="Selected">' +
  `<glass-list-row value="a" selected>Title<span slot="subtitle">Subtitle</span><span slot="trailing">Detail</span>${extra}</glass-list-row>` +
  '<glass-list-row value="b">Other</glass-list-row></glass-list></main></div>';

/** The selected row shows the accent only while the list is focused (S13-b): Tab moves focus to it. */
async function selectedContrastPage(markup: string, scheme: 'light' | 'dark') {
  await contrastPage(markup, scheme);
  await page.keyboard.press('Tab');
  await settled();
}

for (const scheme of ['light', 'dark'] as const) {
  test(`L-14e ${scheme}: the title, subtitle and trailing detail of a selected macOS row are excepted, and found without the exception`, async () => {
    await selectedContrastPage(SELECTED_PAGE(), scheme);
    expect(await contrast()).toEqual([]);
    const found = await contrast([]);
    // Without the exception the title, the subtitle and the detail are each reported (the title only in light: 3.52 there).
    expect(found.some((entry) => entry.includes('[slot="subtitle"]'))).toBe(true);
    expect(found.some((entry) => entry.includes('[slot="trailing"]'))).toBe(true);
  }, 60_000);

  test(`L-14f ${scheme}: a low contrast link, button or coloured text inside a selected macOS row is still reported`, async () => {
    for (const extra of [
      '<a slot="trailing" href="#x" style="color: #ccc">Link</a>',
      '<button slot="trailing" style="color: #ccc; background: none; border: 0">Button</button>',
      '<span slot="trailing" style="color: #ccc">Pale</span>',
      '<span slot="subtitle"><a href="#x" style="color: #ccc">Inner link</a></span>',
    ]) {
      await selectedContrastPage(SELECTED_PAGE(extra), scheme);
      expect({ scheme, extra, found: (await contrast()).length > 0 }).toEqual({ scheme, extra, found: true });
    }
  }, 120_000);
}

test('L-15 importing the modules defines nothing and adds nothing to the page', async () => {
  const state = await page.evaluate(() => ({
    defined: ['glass-list', 'glass-list-section', 'glass-list-row'].map((tag) => customElements.get(tag) !== undefined),
    body: document.body.childElementCount,
  }));
  expect(state).toEqual({ defined: [false, false, false], body: 0 });
  await page.evaluate(() => window.glassList.defineAll());
  expect(await page.evaluate(() => ['glass-list', 'glass-list-section', 'glass-list-row'].every((tag) => customElements.get(tag) !== undefined))).toBe(true);
});
