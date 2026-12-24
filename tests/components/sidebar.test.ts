// glass-sidebar and glass-sidebar-item (S37): registration, not form-associated, native elements and roles in both modes (a tree of
// items and a nav of links), the APG tree keyboard with groups, selection and its native events, links (Tab stops, aria-current),
// width and the handle (keys, pointer drag, clamping, right-to-left), collapse (methods, handle, toggle event, hidden and inert,
// Reduce Motion), sizes, drop targets (native highlight and keyboard drop through DragAndDrop), glass levels and axe.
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
      lib: { entry: fileURLToPath(new URL('./sidebar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
async function start() {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  page = await context.newPage();
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await page.addStyleTag({ content: 'body { margin: 0; }' });
}

beforeEach(async () => {
  await start();
});

afterEach(async () => {
  await context.close();
});

type SideEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  selection: string;
  width: number | null;
  minWidth: number | null;
  maxWidth: number | null;
  fixed: boolean;
  collapsed: boolean;
  label: string;
  resolvedWidth: number;
  sidebarLinkMode: boolean;
  collapse(): void;
  expand(): void;
  toggleCollapsed(): void;
  dragAndDrop: unknown;
};
type ItemEl = HTMLElement & { updateComplete: Promise<unknown>; selected: boolean; disabled: boolean; href: string; dropTarget: boolean };
type Internals = { internals: ElementInternals };

const TREE =
  '<glass-sidebar id="s" label="Mail" platform="macos" style="block-size: 400px">' +
  '<glass-sidebar-item id="inbox" value="inbox">Inbox</glass-sidebar-item>' +
  '<glass-sidebar-item id="sent" value="sent">Sent</glass-sidebar-item>' +
  '<glass-disclosure-group id="g" label="Folders" open motion="none">' +
  '<glass-sidebar-item id="work" value="work">Work</glass-sidebar-item>' +
  '<glass-sidebar-item id="home" value="home">Home</glass-sidebar-item>' +
  '</glass-disclosure-group>' +
  '<glass-sidebar-item id="trash" value="trash">Trash</glass-sidebar-item>' +
  '</glass-sidebar>';

const LINKS =
  '<glass-sidebar id="s" label="Pages" platform="macos" style="block-size: 400px">' +
  '<glass-sidebar-item id="l1" href="#one" selected>One</glass-sidebar-item>' +
  '<glass-sidebar-item id="l2" href="#two">Two</glass-sidebar-item>' +
  '<glass-disclosure-group id="g" label="More" open motion="none">' +
  '<glass-sidebar-item id="l3" href="#three">Three</glass-sidebar-item>' +
  '</glass-disclosure-group>' +
  '</glass-sidebar>';

/** Defines the tags, sets the markup, waits until everything has rendered and records `input`, `change` and `toggle` of the sidebar. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSidebar.defineAll();
    document.body.innerHTML = m;
    await settle();
    const events: string[] = [];
    (window as unknown as { events: string[] }).events = events;
    for (const sidebar of document.querySelectorAll('glass-sidebar')) {
      for (const type of ['input', 'change', 'toggle']) sidebar.addEventListener(type, () => events.push(type));
    }
    async function settle() {
      const all = [...document.querySelectorAll('glass-sidebar, glass-sidebar-item, glass-disclosure-group')] as SideEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  }, markup);
}

/** Waits a little for the rendering and the motion to settle. */
function settled(ms = 100) {
  return page.evaluate(async (wait) => {
    const all = [...document.querySelectorAll('glass-sidebar, glass-sidebar-item, glass-disclosure-group')] as SideEl[];
    await new Promise((resolve) => setTimeout(resolve, wait));
    await Promise.all(all.map((el) => el.updateComplete));
  }, ms);
}

function events() {
  return page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
}

/** Where the focus is, as a path: the id of the element, then the parts of the shadow roots it goes through. */
function focused() {
  return page.evaluate(() => {
    let active: Element | null = document.activeElement;
    let path = active?.id || active?.localName || '';
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
      path += '>' + (active.getAttribute('part') ?? active.localName);
    }
    return path;
  });
}

/** The ids of the selected items, in order. */
function selectedIds() {
  return page.evaluate(() => [...document.querySelectorAll<ItemEl>('glass-sidebar-item')].filter((item) => item.selected).map((item) => item.id));
}

function focusItem(id: string) {
  return page.evaluate((itemId) => document.getElementById(itemId)!.focus(), id);
}

/** Focuses the native link of an item (in a sidebar of links the link is the focus target, not the host). */
function focusLink(id: string) {
  return page.evaluate((itemId) => document.getElementById(itemId)!.shadowRoot!.querySelector<HTMLElement>('a')!.focus(), id);
}

/** Waits until the glass surface of the sidebar has rendered (it sets its own radius then). */
function surfaceReady() {
  return page.evaluate(async () => {
    const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { updateComplete: Promise<unknown> };
    await surface.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await surface.updateComplete;
  });
}

/** A page the way a story has it: a main landmark with a heading, for axe. */
const a11yPage = (markup: string) => `<div id="storybook-root"><main><h1>Sidebar</h1>${markup}</main></div>`;

function role(id: string) {
  return page.evaluate((itemId) => (document.getElementById(itemId) as unknown as Internals).internals.role, id);
}

function sidebarState(id = 's') {
  return page.evaluate((sidebarId) => {
    const side = document.getElementById(sidebarId) as SideEl;
    const divider = side.shadowRoot!.querySelector('[part="divider"]');
    const content = side.shadowRoot!.querySelector<HTMLElement>('[part="content"]')!;
    return {
      width: side.width,
      resolved: side.resolvedWidth,
      box: Math.round(side.getBoundingClientRect().width),
      attribute: side.getAttribute('width'),
      collapsed: side.collapsed,
      now: divider?.getAttribute('aria-valuenow') ?? null,
      min: divider?.getAttribute('aria-valuemin') ?? null,
      max: divider?.getAttribute('aria-valuemax') ?? null,
      hidden: content.hidden,
      inert: content.inert,
    };
  }, id);
}

function dividerCentre(id = 's') {
  return page.evaluate((sidebarId) => {
    const rect = document.getElementById(sidebarId)!.shadowRoot!.querySelector('[part="divider"]')!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, id);
}

async function drag(dx: number, id = 's') {
  const { x, y } = await dividerCentre(id);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 4 });
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
  await settled(50);
}

function focusDivider(id = 's') {
  return page.evaluate((sidebarId) => document.getElementById(sidebarId)!.shadowRoot!.querySelector<HTMLElement>('[part="divider"]')!.focus(), id);
}

// S37-1: registration, not form-associated.
test('S37-1 defining the sidebar registers the glass surface it draws; the tags are not defined before', async () => {
  const before = await page.evaluate(() => ['glass-sidebar', 'glass-sidebar-item', 'glass-surface'].map((tag) => customElements.get(tag) !== undefined));
  expect(before).toEqual([false, false, false]);
  await page.evaluate(() => window.glassSidebar.defineSidebar());
  const after = await page.evaluate(() => ['glass-sidebar', 'glass-sidebar-item', 'glass-surface'].map((tag) => customElements.get(tag) !== undefined));
  expect(after).toEqual([true, false, true]);
});

test('S37-2 the sidebar is not form-associated: no name, value or reset, nothing in the form data', async () => {
  await mount(`<form id="f">${TREE}</form>`);
  const result = await page.evaluate(() => {
    const side = document.getElementById('s') as unknown as Record<string, unknown>;
    return {
      formAssociated: (window.glassSidebar.GlassSidebar as unknown as { formAssociated?: boolean }).formAssociated === true,
      hasName: 'name' in side,
      hasValue: 'value' in side,
      hasReset: 'formResetCallback' in side,
      hasForm: side.form !== undefined,
      data: [...new FormData(document.getElementById('f') as HTMLFormElement).keys()],
    };
  });
  expect(result).toEqual({ formAssociated: false, hasName: false, hasValue: false, hasReset: false, hasForm: false, data: [] });
});

// S37-3: native elements and roles.
test('S37-3 the shadow root has a nav named by the label, a tree box with the items and a glass surface', async () => {
  await mount(TREE);
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const nav = root.querySelector('nav')!;
    return {
      nav: nav.getAttribute('part'),
      name: nav.getAttribute('aria-label'),
      list: root.querySelector('[part="list"]')!.getAttribute('role'),
      surface: root.querySelector('glass-surface')?.getAttribute('part'),
      listInNav: nav.contains(root.querySelector('[part="list"]')),
      handleInNav: nav.contains(root.querySelector('[part="divider"]')),
      hostRole: (document.getElementById('s') as unknown as Internals).internals.role,
    };
  });
  expect(result).toEqual({ nav: 'nav', name: 'Mail', list: 'tree', surface: 'surface', listInNav: true, handleInNav: true, hostRole: null });
});

test('S37-4 aria-label on the host names the nav and wins over the label', async () => {
  await mount(TREE.replace('id="s"', 'id="s" aria-label="Mailboxes"'));
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('nav')!.getAttribute('aria-label'))).toBe('Mailboxes');
});

test('S37-5 tree mode: the items are treeitems with aria-level, a group header is a treeitem with aria-expanded and its content is a group', async () => {
  await mount(TREE);
  expect(await role('inbox')).toBe('treeitem');
  const result = await page.evaluate(() => {
    const level = (id: string) => (document.getElementById(id) as unknown as Internals).internals.ariaLevel;
    const group = document.getElementById('g')!;
    const summary = group.shadowRoot!.querySelector('summary')!;
    return {
      levels: [level('inbox'), level('work'), level('trash')],
      summary: [summary.getAttribute('role'), summary.getAttribute('aria-level'), summary.getAttribute('aria-expanded')],
      content: group.shadowRoot!.querySelector('[part="content"]')!.getAttribute('role'),
      details: group.shadowRoot!.querySelector('details')!.getAttribute('role'),
    };
  });
  expect(result).toEqual({ levels: ['1', '2', '1'], summary: ['treeitem', '1', 'true'], content: 'group', details: 'none' });
});

test('S37-6 aria-selected on the items, aria-multiselectable only with selection="multiple"', async () => {
  await mount(TREE.replace('<glass-sidebar-item id="sent"', '<glass-sidebar-item id="sent" selected'));
  const single = await page.evaluate(() => ({
    inbox: document.getElementById('inbox')!.getAttribute('aria-selected'),
    sent: document.getElementById('sent')!.getAttribute('aria-selected'),
    group: document.getElementById('g')!.shadowRoot!.querySelector('summary')!.hasAttribute('aria-selected'),
    multi: document.getElementById('s')!.shadowRoot!.querySelector('[part="list"]')!.getAttribute('aria-multiselectable'),
  }));
  expect(single).toEqual({ inbox: 'false', sent: 'true', group: false, multi: null });
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.selection = 'multiple';
    await side.updateComplete;
  });
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('[part="list"]')!.getAttribute('aria-multiselectable'))).toBe('true');
});

test('S37-7 the selection is single by default', async () => {
  await mount(TREE);
  expect(await page.evaluate(() => (document.getElementById('s') as SideEl).selection)).toBe('single');
});

// S37-8: the tree keyboard.
test('S37-8 one Tab stop: Tab enters the tree on one item and the next Tab leaves it', async () => {
  await mount(`<button id="before">Before</button>${TREE}<button id="after">After</button>`);
  await focusItem('before');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('inbox');
  await page.keyboard.press('Tab');
  // The next stop is the handle of the sidebar, then the page continues.
  expect(await focused()).toBe('s>divider');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('after');
});

test('S37-9 Up and Down move through the items and the group headers, and the selection follows the items', async () => {
  await mount(TREE);
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('sent');
  expect(await selectedIds()).toEqual(['sent']);
  await page.keyboard.press('ArrowDown');
  // The group header is a tree item that takes focus but is not selected.
  expect(await focused()).toBe('g>summary');
  expect(await selectedIds()).toEqual(['sent']);
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('work');
  expect(await selectedIds()).toEqual(['work']);
  await page.keyboard.press('ArrowUp');
  expect(await focused()).toBe('g>summary');
  await page.keyboard.press('Home');
  expect(await focused()).toBe('inbox');
  await page.keyboard.press('End');
  expect(await focused()).toBe('trash');
});

test('S37-10 Right opens a closed group, then moves to its first child; Left goes back to the parent and closes an open group', async () => {
  await mount(TREE.replace(' open motion="none"', ' motion="none"'));
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(false);
  await focusItem('sent');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('g>summary');
  // A closed group is skipped by Down: its items are not shown.
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('trash');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(true);
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getAttribute('aria-expanded'))).toBe('true');
  expect(await focused()).toBe('g>summary');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('work');
  // Right on a leaf does nothing.
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('work');
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('g>summary');
  await page.keyboard.press('ArrowLeft');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(false);
  // Left on a closed top group does nothing more.
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('g>summary');
});

test('S37-11 Enter and Space on a group header toggle it and do not select it', async () => {
  await mount(TREE);
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('g>summary');
  expect(await selectedIds()).toEqual(['sent']);
  await page.keyboard.press('Enter');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(false);
  await page.keyboard.press('Space');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(true);
  expect(await selectedIds()).toEqual(['sent']);
  expect(await events()).toEqual(['input', 'change']);
});

test('S37-12 right-to-left swaps Left and Right', async () => {
  await mount(TREE.replace('id="s"', 'id="s" dir="rtl"').replace(' open motion="none"', ' motion="none"'));
  await focusItem('sent');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(false);
  await page.keyboard.press('ArrowLeft');
  await settled(100);
  expect(await page.evaluate(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open)).toBe(true);
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('work');
});

test('S37-13 type-ahead finds an item, also inside an open group, and skips disabled items', async () => {
  await mount(TREE.replace('id="home"', 'id="home" disabled').replace('id="trash"', 'id="trash"'));
  await focusItem('inbox');
  await page.keyboard.press('w');
  expect(await focused()).toBe('work');
  expect(await selectedIds()).toEqual(['work']);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1100);
  await page.keyboard.press('h');
  // `home` is disabled: nothing matches, the focus stays.
  expect(await focused()).toBe('work');
});

test('S37-14 an item that is disabled is skipped by the arrows', async () => {
  await mount(TREE.replace('id="sent"', 'id="sent" disabled'));
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('g>summary');
});

// S37-15: selection and events.
test('S37-15 a click selects the item and fires input then change, once; setting selected from code fires nothing', async () => {
  await mount(TREE);
  await page.click('#sent');
  expect(await selectedIds()).toEqual(['sent']);
  expect(await events()).toEqual(['input', 'change']);
  await page.evaluate(async () => {
    const item = document.getElementById('trash') as ItemEl;
    item.selected = true;
    await item.updateComplete;
  });
  await settled();
  expect(await selectedIds()).toEqual(['trash']);
  expect(await events()).toEqual(['input', 'change']);
  // Clicking the selected item again changes nothing.
  await page.click('#trash');
  expect(await events()).toEqual(['input', 'change']);
});

test('S37-16 input is composed and bubbles; change bubbles and is not composed', async () => {
  await mount(`<div id="outer">${TREE}</div>`);
  const result = await page.evaluate(async () => {
    const seen: Record<string, boolean> = {};
    const sidebar = document.getElementById('s')!;
    sidebar.addEventListener('input', (event) => (seen.input = event.composed && event.bubbles));
    sidebar.addEventListener('change', (event) => (seen.change = !event.composed && event.bubbles));
    document.getElementById('sent')!.click();
    return seen;
  });
  expect(result).toEqual({ input: true, change: true });
});

test('S37-17 selection="multiple": Space toggles and the selection can hold several items', async () => {
  await mount(TREE.replace('id="s"', 'id="s" selection="multiple"'));
  await focusItem('inbox');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  expect(await selectedIds()).toEqual(['inbox', 'sent']);
});

test('S37-18 selection="none": the items take focus but a click, Enter and Space select nothing, fire no event and set no aria-selected', async () => {
  await mount(TREE.replace('id="s"', 'id="s" selection="none"'));
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('sent');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.locator('#trash').click();
  await page.locator('#work').click();
  expect(await selectedIds()).toEqual([]);
  expect(await events()).toEqual([]);
  const aria = await page.evaluate(() =>
    [...document.querySelectorAll('glass-sidebar-item')].map((item) => [item.id, item.hasAttribute('aria-selected'), (item as unknown as Internals).internals.ariaSelected]),
  );
  expect(aria.filter(([, attribute, internal]) => attribute || internal)).toEqual([]);
});

// S37-19: links.
test('S37-19 links: the items render native links, the current one has aria-current="page" and the host has no role', async () => {
  await mount(LINKS);
  const result = await page.evaluate(() => {
    const link = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('a')!;
    const root = document.getElementById('s')!.shadowRoot!;
    return {
      link: link('l1').getAttribute('part'),
      current: [link('l1').getAttribute('aria-current'), link('l2').getAttribute('aria-current')],
      hrefs: [link('l1').getAttribute('href'), link('l3').getAttribute('href')],
      itemRole: (document.getElementById('l1') as unknown as Internals).internals.role,
      itemSelected: (document.getElementById('l1') as unknown as Internals).internals.ariaSelected,
      list: root.querySelector('[part="list"]')!.getAttribute('role'),
      nav: root.querySelector('nav')!.localName,
      group: [document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getAttribute('role'), document.getElementById('g')!.shadowRoot!.querySelector('details')!.getAttribute('role')],
    };
  });
  expect(result).toEqual({
    link: 'row link',
    current: ['page', null],
    hrefs: ['#one', '#three'],
    itemRole: 'none',
    itemSelected: null,
    list: null,
    nav: 'nav',
    group: [null, null],
  });
});

test('S37-20 links: every link is a Tab stop, the arrows do not move focus', async () => {
  await mount(LINKS);
  await focusLink('l1');
  expect(await focused()).toBe('l1>row link');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('l1>row link');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('l2>row link');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('g>summary');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('l3>row link');
  const tabindex = await page.evaluate(() => [...document.querySelectorAll('glass-sidebar-item')].map((item) => item.getAttribute('tabindex')));
  expect(tabindex).toEqual([null, null, null]);
});

test('S37-21 links: a click makes that item the current one and fires input and change once, like the tab bar', async () => {
  await mount(LINKS);
  await page.click('#l2');
  expect(await selectedIds()).toEqual(['l2']);
  expect(await page.evaluate(() => [document.getElementById('l1')!.shadowRoot!.querySelector('a')!.getAttribute('aria-current'), document.getElementById('l2')!.shadowRoot!.querySelector('a')!.getAttribute('aria-current')])).toEqual([null, 'page']);
  expect(await events()).toEqual(['input', 'change']);
  // The current link again, or a click with a modifier, changes nothing.
  await page.click('#l2');
  await page.click('#l1', { modifiers: ['Control'] });
  expect(await events()).toEqual(['input', 'change']);
});

test('S37-22 an item that gets href turns the sidebar into links, and back; the roles follow and the tab stops change', async () => {
  await mount(TREE);
  expect(await role('inbox')).toBe('treeitem');
  await page.evaluate(async () => {
    (document.getElementById('sent') as ItemEl).href = '#sent';
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await settled();
  expect(await role('inbox')).toBe('none');
  expect(await page.evaluate(() => (document.getElementById('s') as SideEl).sidebarLinkMode)).toBe(true);
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('[part="list"]')!.getAttribute('role'))).toBeNull();
  expect(await page.evaluate(() => [document.getElementById('inbox')!.getAttribute('tabindex'), document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getAttribute('tabindex')])).toEqual([null, null]);
  await page.evaluate(async () => {
    (document.getElementById('sent') as ItemEl).href = '';
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await settled();
  expect(await role('inbox')).toBe('treeitem');
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('[part="list"]')!.getAttribute('role'))).toBe('tree');
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('sent');
});

// S37-23: width and the handle.
test('S37-23 the default width is the token: macOS 240, iOS 320; min and max are the tokens', async () => {
  await mount(TREE);
  expect(await sidebarState()).toMatchObject({ box: 240, resolved: 240, now: '240', min: '180', max: '360', width: null });
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.setAttribute('platform', 'ios');
    await side.updateComplete;
  });
  await settled();
  expect(await sidebarState()).toMatchObject({ box: 320, now: '320', min: '240', max: '420' });
});

test('S37-24 the handle is a vertical separator that controls the nav and is named by the label', async () => {
  await mount(TREE);
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const handle = root.querySelector('[part="divider"]')!;
    return {
      role: handle.getAttribute('role'),
      orientation: handle.getAttribute('aria-orientation'),
      tabindex: handle.getAttribute('tabindex'),
      name: handle.getAttribute('aria-label'),
      controls: root.getElementById(handle.getAttribute('aria-controls')!)?.localName,
    };
  });
  expect(result).toEqual({ role: 'separator', orientation: 'vertical', tabindex: '0', name: 'Mail', controls: 'nav' });
});

test('S37-25 arrow keys change the width by 10 (Shift 50), Home and End jump, and the width clamps; the keys fire no event', async () => {
  await mount(TREE);
  await focusDivider();
  await page.keyboard.press('ArrowRight');
  expect(await sidebarState()).toMatchObject({ width: 250, box: 250, now: '250', attribute: '250' });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await sidebarState()).toMatchObject({ width: 230 });
  await page.keyboard.press('Shift+ArrowRight');
  expect(await sidebarState()).toMatchObject({ width: 280 });
  await page.keyboard.press('End');
  expect(await sidebarState()).toMatchObject({ width: 360, box: 360 });
  await page.keyboard.press('ArrowRight');
  expect(await sidebarState()).toMatchObject({ width: 360 });
  await page.keyboard.press('Home');
  expect(await sidebarState()).toMatchObject({ width: 180, box: 180 });
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await sidebarState()).toMatchObject({ width: 180 });
  expect(await events()).toEqual([]);
});

test('S37-26 right-to-left flips the keys and the drag: the handle is on the left and a drag to the left widens', async () => {
  await mount(`<div dir="rtl">${TREE}</div>`);
  await focusDivider();
  await page.keyboard.press('ArrowLeft');
  expect(await sidebarState()).toMatchObject({ width: 250 });
  await page.keyboard.press('ArrowRight');
  expect(await sidebarState()).toMatchObject({ width: 240 });
  // The sidebar sits at the right edge; its handle is on its left (inline-end in right-to-left text).
  const handle = await dividerCentre();
  const left = await page.evaluate(() => Math.round(document.getElementById('s')!.getBoundingClientRect().left));
  expect(Math.round(handle.x)).toBeLessThan(left + 8);
  expect(Math.round(handle.x)).toBeGreaterThan(left - 8);
  await drag(-40);
  expect(await sidebarState()).toMatchObject({ width: 280 });
});

test('S37-27 a pointer drag follows the pointer and clamps to the minimum and the maximum', async () => {
  await mount(TREE);
  await drag(40);
  expect(await sidebarState()).toMatchObject({ width: 280, box: 280 });
  await drag(500);
  expect(await sidebarState()).toMatchObject({ width: 360 });
  await drag(-60);
  expect(await sidebarState()).toMatchObject({ width: 300 });
  expect(await events()).toEqual([]);
});

test('S37-28 gestures off: no pointer drag, the keys still work', async () => {
  await mount(TREE);
  await page.evaluate(() => window.glassSidebar.configure({ gestures: false }));
  await drag(60);
  expect(await sidebarState()).toMatchObject({ width: null, box: 240 });
  await focusDivider();
  await page.keyboard.press('ArrowRight');
  expect(await sidebarState()).toMatchObject({ width: 250 });
});

test('S37-29 width, min-width and max-width attributes are used; a width outside them is clamped', async () => {
  await mount(TREE.replace('id="s"', 'id="s" width="500" min-width="150" max-width="300"'));
  expect(await sidebarState()).toMatchObject({ box: 300, now: '300', min: '150', max: '300' });
  await page.evaluate(() => (document.getElementById('s') as SideEl).setAttribute('width', '100'));
  await settled();
  expect(await sidebarState()).toMatchObject({ box: 150, now: '150' });
});

test('S37-30 fixed: no handle', async () => {
  await mount(TREE.replace('id="s"', 'id="s" fixed'));
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('[part="divider"]'))).toBeNull();
});

test('S37-31 a minimum above the maximum warns and uses the minimum', async () => {
  await mount(TREE.replace('id="s"', 'id="s" min-width="300" max-width="200"'));
  expect(warnings.some((text) => text.includes('min-width 300 above max-width 200'))).toBe(true);
  expect(await sidebarState()).toMatchObject({ box: 300 });
});

// S37-32: collapse.
test('S37-32 collapse(), expand() and toggleCollapsed() change collapsed and fire no event', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.collapse();
    await side.updateComplete;
  });
  await settled();
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0, now: '0', hidden: true, inert: true });
  expect(await page.evaluate(() => document.getElementById('s')!.hasAttribute('collapsed'))).toBe(true);
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.expand();
    await side.updateComplete;
  });
  await settled();
  expect(await sidebarState()).toMatchObject({ collapsed: false, box: 240, now: '240', hidden: false, inert: false });
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.toggleCollapsed();
    await side.updateComplete;
  });
  await settled();
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0 });
  expect(await events()).toEqual([]);
});

test('S37-33 a sidebar that starts collapsed has no width, hidden and inert content, and the handle at the leading edge', async () => {
  await mount(TREE.replace('id="s"', 'id="s" collapsed'));
  expect(await sidebarState()).toMatchObject({ box: 0, now: '0', hidden: true, inert: true });
  const handle = await dividerCentre();
  expect(handle.x).toBeLessThan(10);
  expect(handle.x).toBeGreaterThan(0);
});

test('S37-34 Enter on the handle collapses and opens, and the user change fires a native toggle with open and closed', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { toggles: string[] }).toggles = seen;
    document.getElementById('s')!.addEventListener('toggle', (event) => {
      const toggle = event as ToggleEvent;
      seen.push(`${toggle.oldState}>${toggle.newState}:${event.bubbles}:${event instanceof ToggleEvent}`);
    });
  });
  await focusDivider();
  await page.keyboard.press('Enter');
  await settled();
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0, now: '0' });
  await page.keyboard.press('Enter');
  await settled();
  expect(await sidebarState()).toMatchObject({ collapsed: false, box: 240 });
  expect(await page.evaluate(() => (window as unknown as { toggles: string[] }).toggles)).toEqual(['open>closed:false:true', 'closed>open:false:true']);
  // Only the toggle events: no input and no change.
  expect(await events()).toEqual(['toggle', 'toggle']);
});

test('S37-35 a collapsed sidebar ignores the arrow keys on its handle', async () => {
  await mount(TREE.replace('id="s"', 'id="s" collapsed'));
  await focusDivider();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('End');
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0, width: null });
});

test('S37-36 letting go of the handle below half of the minimum collapses; above it the sidebar keeps the minimum', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  // The minimum is 180, half is 90: a drag to 120 stays open at the minimum.
  await drag(-120);
  expect(await sidebarState()).toMatchObject({ collapsed: false, width: 180 });
  await drag(-150);
  await settled(100);
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0, hidden: true });
  expect(await events()).toEqual(['toggle']);
});

test('S37-37 dragging a collapsed handle out past half of the minimum opens it', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none" collapsed'));
  await drag(60);
  await settled(100);
  // 60 is below 90: still collapsed.
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0 });
  await drag(130);
  await settled(100);
  expect(await sidebarState()).toMatchObject({ collapsed: false, width: 180, box: 180, hidden: false, inert: false });
  expect(await events()).toEqual(['toggle']);
});

test('S37-38 collapsing with the focus inside the list moves the focus to the handle', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  await focusItem('sent');
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.collapse();
    await side.updateComplete;
  });
  await settled();
  expect(await focused()).toBe('s>divider');
});

test('S37-39 collapse and open animate the width; the content slides toward the leading edge', async () => {
  await mount(TREE);
  const widths = await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    const lefts: number[] = [];
    const seen: number[] = [];
    side.collapse();
    const start = performance.now();
    // Until it is closed, not for a fixed time: a slow engine still has the last pixel to go after the nominal duration.
    while (seen.at(-1) !== 0 && performance.now() - start < 5000) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      seen.push(Math.round(side.getBoundingClientRect().width));
      lefts.push(Math.round(document.getElementById('inbox')!.getBoundingClientRect().right));
    }
    return { seen, lefts };
  });
  expect(widths.seen.some((width) => width > 0 && width < 240)).toBe(true);
  expect(widths.seen.at(-1)).toBe(0);
  // The row slides: its trailing edge goes from where it was to the leading edge, never to the other side.
  expect(Math.min(...widths.lefts)).toBeLessThanOrEqual(240);
  expect(Math.max(...widths.lefts)).toBeLessThanOrEqual(240);
});

test('S37-40 Reduce Motion: collapsing only fades, the width stays until the fade is over; the handle still follows the pointer', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(TREE);
  const sample = await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.collapse();
    const widths = new Set<number>();
    let lowest = 1;
    const start = performance.now();
    while (performance.now() - start < 700) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      widths.add(Math.round(side.getBoundingClientRect().width));
      lowest = Math.min(lowest, Number(getComputedStyle(side).opacity));
    }
    return { widths: [...widths].sort((a, b) => a - b), lowest, opacity: Number(getComputedStyle(side).opacity) };
  });
  // No width between the two ends: movement jumps (D: Q12). The fade ran, and the opacity is whole again at rest.
  expect(sample.widths).toEqual([0, 240]);
  expect(sample.lowest).toBeLessThan(1);
  expect(sample.opacity).toBe(1);
  // The drag still follows the pointer 1:1 under Reduce Motion.
  await page.evaluate(() => (document.getElementById('s') as SideEl).expand());
  await settled(700);
  await drag(40);
  expect(await sidebarState()).toMatchObject({ width: 280, box: 280 });
});

test('S37-41 motion="none": collapse and open are instant', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  const widths = await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.collapse();
    await side.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const collapsed = Math.round(side.getBoundingClientRect().width);
    side.expand();
    await side.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { collapsed, open: Math.round(side.getBoundingClientRect().width) };
  });
  expect(widths).toEqual({ collapsed: 0, open: 240 });
});

// S37-42: sizes and looks.
test('S37-42 macOS rows are 24, 32 and 36 high with the radius 5, 5 and 8; the default is medium', async () => {
  await mount(TREE);
  const measure = () =>
    page.evaluate(() => {
      const item = document.getElementById('inbox')!;
      const row = item.shadowRoot!.querySelector('.row')!;
      return { height: Math.round(item.getBoundingClientRect().height), radius: getComputedStyle(row).borderTopLeftRadius };
    });
  expect(await measure()).toEqual({ height: 32, radius: '5px' });
  const sizes: Record<string, unknown> = {};
  for (const size of ['small', 'medium', 'large']) {
    await page.evaluate(async (value) => {
      const side = document.getElementById('s') as SideEl;
      side.setAttribute('control-size', value);
      await side.updateComplete;
    }, size);
    await settled();
    sizes[size] = await measure();
  }
  expect(sizes).toEqual({
    small: { height: 24, radius: '5px' },
    medium: { height: 32, radius: '5px' },
    large: { height: 36, radius: '8px' },
  });
});

test('S37-43 iOS has one size: rows are 44 high and a capsule for all three control sizes', async () => {
  await mount(TREE.replace('platform="macos"', 'platform="ios"'));
  for (const size of ['small', 'medium', 'large']) {
    await page.evaluate(async (value) => {
      const side = document.getElementById('s') as SideEl;
      side.setAttribute('control-size', value);
      await side.updateComplete;
    }, size);
    await settled();
    const result = await page.evaluate(() => {
      const item = document.getElementById('inbox')!;
      return { height: Math.round(item.getBoundingClientRect().height), radius: getComputedStyle(item.shadowRoot!.querySelector('.row')!).borderTopLeftRadius };
    });
    expect(result).toEqual({ height: 44, radius: '1000px' });
  }
});

test('S37-44 the list is inset from the glass (macOS 14 inline, 10 block), the glass has the sheet radius, a group indents by one level', async () => {
  await mount(TREE);
  await surfaceReady();
  const mac = await page.evaluate(() => {
    const side = document.getElementById('s')!.getBoundingClientRect();
    const first = document.getElementById('inbox')!.getBoundingClientRect();
    const nested = document.getElementById('work')!.getBoundingClientRect();
    const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface')!;
    return { left: first.left - side.left, top: first.top - side.top, indent: nested.left - first.left, radius: getComputedStyle(surface).borderTopLeftRadius };
  });
  expect(mac).toEqual({ left: 14, top: 10, indent: 12, radius: '16px' });
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.setAttribute('platform', 'ios');
    await side.updateComplete;
  });
  await settled();
  await surfaceReady();
  const ios = await page.evaluate(() => {
    const side = document.getElementById('s')!.getBoundingClientRect();
    const first = document.getElementById('inbox')!.getBoundingClientRect();
    const nested = document.getElementById('work')!.getBoundingClientRect();
    const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface')!;
    return { left: first.left - side.left, top: first.top - side.top, indent: nested.left - first.left, radius: getComputedStyle(surface).borderTopLeftRadius };
  });
  expect(ios).toEqual({ left: 10, top: 10, indent: 20, radius: '38px' });
});

test('S37-45 the icon follows the accent colour unless the author colours it; the badge slot is after the label', async () => {
  await mount(
    TREE.replace(
      '<glass-sidebar-item id="inbox" value="inbox">Inbox</glass-sidebar-item>',
      '<glass-sidebar-item id="inbox" value="inbox"><span slot="icon" id="i1">*</span>Inbox<span slot="badge" id="b1">3</span></glass-sidebar-item>' +
        '<glass-sidebar-item id="own" value="own"><span slot="icon" id="i2" style="color: rgb(255, 0, 0)">*</span>Own</glass-sidebar-item>',
    ),
  );
  const result = await page.evaluate(() => {
    const color = (id: string) => getComputedStyle(document.getElementById(id)!).color;
    // The accent colour as the browser computes it: a probe that takes `color` from the token.
    const probe = document.createElement('span');
    probe.style.color = 'var(--glass-color-accent)';
    document.getElementById('inbox')!.append(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    const label = getComputedStyle(document.getElementById('sent')!).color;
    const icon = document.getElementById('i1')!.getBoundingClientRect();
    const badge = document.getElementById('b1')!.getBoundingClientRect();
    return { icon: color('i1'), own: color('i2'), accent, label, badgeAfter: badge.left > icon.right };
  });
  expect(result.own).toBe('rgb(255, 0, 0)');
  // The icon has the accent colour, which is not the colour of the label.
  expect(result.icon).toBe(result.accent);
  expect(result.icon).not.toBe(result.label);
  expect(result.badgeAfter).toBe(true);
});

// S37-46: glass.
test('S37-46 the glass is a regular surface by default and follows every glass level', async () => {
  await mount(TREE);
  const level = (name?: string) =>
    page.evaluate(async (value) => {
      const side = document.getElementById('s') as SideEl;
      if (value) side.setAttribute('glass-level', value);
      await side.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 0));
      const surface = document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { updateComplete: Promise<unknown> };
      await surface.updateComplete;
      return ['frosted', 'thick', 'regular', 'thin', 'clear'].filter((candidate) => surface.matches(`:state(glass-level-${candidate})`));
    }, name);
  expect(await level()).toEqual(['regular']);
  for (const name of ['frosted', 'thick', 'regular', 'thin', 'clear']) expect(await level(name)).toEqual([name]);
});

test('S37-47 the clear level lays a dim under the content: the labels take the light colours', async () => {
  await mount(TREE.replace('id="s"', 'id="s" glass-level="clear"'));
  const result = await page.evaluate(() => {
    const side = document.getElementById('s')!;
    return {
      dimmed: side.matches(':state(glass-dimmed)'),
      clear: side.matches(':state(glass-level-clear)'),
      label: getComputedStyle(side).getPropertyValue('--glass-color-label').trim(),
      item: getComputedStyle(document.getElementById('inbox')!).color,
      itemLabel: getComputedStyle(document.getElementById('inbox')!).getPropertyValue('--glass-color-label').trim(),
    };
  });
  expect(result.dimmed).toBe(true);
  // The label of the item is the light colour of the clear level, the label of the sidebar too.
  expect(result.label).toBe('rgb(255 255 255)');
  expect(result.item).toBe('rgb(255, 255, 255)');
});

test('S37-48 Increase Contrast: the sidebar sets its state and the edge of the glass gets a line', async () => {
  await page.emulateMedia({ contrast: 'more' });
  await mount(TREE);
  const result = await page.evaluate(() => {
    const side = document.getElementById('s')!;
    const content = side.shadowRoot!.querySelector('[part="content"]')!;
    return { state: side.matches(':state(more-contrast)'), outline: getComputedStyle(content).outlineStyle };
  });
  expect(result).toEqual({ state: true, outline: 'solid' });
});

// S37-49: drop targets.
const DROP_TREE = TREE.replace('<glass-sidebar-item id="sent"', '<glass-sidebar-item id="sent" drop-target');

/** Dispatches a drag event on an item with a shared data transfer and reports whether it was prevented. */
function dragEvent(id: string, type: string, withData = false) {
  return page.evaluate(
    ([itemId, kind, data]) => {
      const w = window as unknown as { __dt?: DataTransfer };
      w.__dt ??= new DataTransfer();
      if (data) w.__dt.setData('text/plain', 'hello');
      const event = new DragEvent(kind!, { bubbles: true, cancelable: true, dataTransfer: w.__dt });
      document.getElementById(itemId!)!.dispatchEvent(event);
      return event.defaultPrevented;
    },
    [id, type, withData] as const,
  );
}

const dropActive = (id: string) => page.evaluate((itemId) => document.getElementById(itemId)!.matches(':state(drop-active)'), id);

test('S37-49 a drop-target item accepts native drags with the drop look; dragleave and drop end it; the drop reaches the app untouched', async () => {
  await mount(DROP_TREE);
  await page.evaluate(() => {
    (window as unknown as { drops: boolean[] }).drops = [];
    document.getElementById('s')!.addEventListener('drop', (event) => (window as unknown as { drops: boolean[] }).drops.push(event.defaultPrevented));
  });
  expect(await dragEvent('sent', 'dragenter')).toBe(true);
  expect(await dropActive('sent')).toBe(true);
  expect(await dragEvent('sent', 'dragover')).toBe(true);
  await dragEvent('sent', 'dragleave');
  expect(await dropActive('sent')).toBe(false);
  await dragEvent('sent', 'dragenter');
  expect(await dropActive('sent')).toBe(true);
  // The drop is not prevented by the item and bubbles to the sidebar.
  await dragEvent('sent', 'drop');
  expect(await dropActive('sent')).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { drops: boolean[] }).drops)).toEqual([false]);
  // An item without drop-target and a disabled one take nothing.
  expect(await dragEvent('inbox', 'dragenter')).toBe(false);
  expect(await dropActive('inbox')).toBe(false);
});

test('S37-50 the drop look has an accent ring, and a stronger one with Increase Contrast', async () => {
  await mount(DROP_TREE);
  await dragEvent('sent', 'dragenter');
  const ring = () => page.evaluate(() => getComputedStyle(document.getElementById('sent')!.shadowRoot!.querySelector('.row')!).boxShadow);
  const normal = await ring();
  expect(normal).not.toBe('none');
  await page.emulateMedia({ contrast: 'more' });
  await settled();
  const stronger = await ring();
  expect(stronger).not.toBe('none');
  expect(stronger).not.toBe(normal);
});

test('S37-51 nested children of a drop target do not end the look early (dragenter and dragleave pair up)', async () => {
  await mount(DROP_TREE);
  await dragEvent('sent', 'dragenter');
  await dragEvent('sent', 'dragenter');
  await dragEvent('sent', 'dragleave');
  expect(await dropActive('sent')).toBe(true);
  await dragEvent('sent', 'dragleave');
  expect(await dropActive('sent')).toBe(false);
});

/** A source button, the helper with the app's messages and the sidebar wired to it. */
async function mountKeyboardDrop(markup = DROP_TREE) {
  await mount(`<button id="src">Source</button>${markup}`);
  await page.evaluate(() => {
    const dnd = new window.glassSidebar.DragAndDrop({
      messages: { pickedUp: (source) => `picked up ${source}`, dropped: (source, target) => `dropped ${source} on ${target}`, cancelled: (source) => `cancelled ${source}` },
    });
    dnd.source(document.getElementById('src')!, { label: () => 'Source', data: () => ({ 'text/plain': 'hello' }) });
    (window as unknown as { dnd: unknown }).dnd = dnd;
    (document.getElementById('s') as SideEl).dragAndDrop = dnd;
    const received: string[] = [];
    (window as unknown as { received: string[] }).received = received;
    document.getElementById('s')!.addEventListener('drop', (event) => {
      const drop = event as DragEvent;
      received.push(`${(drop.target as HTMLElement).id}:${drop.dataTransfer?.getData('text/plain')}`);
    });
  });
  await settled();
}

const received = () => page.evaluate(() => (window as unknown as { received: string[] }).received.slice());

test('S37-52 keyboard drop: pick up a source, move to a drop-target item, Enter drops through the helper as a native drop event', async () => {
  await mountKeyboardDrop();
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => (window as unknown as { dnd: { active: HTMLElement | null } }).dnd.active?.id)).toBe('src');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('sent');
  // Moving to the target while carrying an item is not a choice: nothing is selected and no event fires on the way.
  expect(await selectedIds()).toEqual([]);
  expect(await events()).toEqual([]);
  await page.keyboard.press('Enter');
  expect(await received()).toEqual(['sent:hello']);
  // The key was the drop: it did not select either.
  expect(await selectedIds()).toEqual([]);
  expect(await events()).toEqual([]);
  // The announcement names the item by its visible label, not by its value.
  await page.waitForFunction(() => document.querySelector('[data-glass-announcer]')?.textContent?.includes('dropped Source on Sent') ?? false);
  // Carrying is over: the selection follows the focus again.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await selectedIds()).toEqual(['work']);
  expect(await page.evaluate(() => (window as unknown as { dnd: { active: HTMLElement | null } }).dnd.active)).toBeNull();
});

test('S37-53 keyboard drop with Space, and Escape cancels the pick up', async () => {
  await mountKeyboardDrop();
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Space');
  await focusItem('sent');
  await page.keyboard.press('Space');
  expect(await received()).toEqual(['sent:hello']);
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('[data-glass-announcer]')?.textContent?.includes('cancelled Source') ?? false);
  await focusItem('sent');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual(['sent:hello']);
});

test('S37-54 only drop-target items are targets; the attribute and the item can come and go', async () => {
  await mountKeyboardDrop();
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('inbox');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual([]);
  // The attribute is added later: the item becomes a target.
  await page.evaluate(async () => {
    const item = document.getElementById('inbox') as ItemEl;
    item.dropTarget = true;
    await item.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('inbox');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual(['inbox:hello']);
  // Removed again: no target any more.
  await page.evaluate(async () => {
    const item = document.getElementById('inbox') as ItemEl;
    item.dropTarget = false;
    await item.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('inbox');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual(['inbox:hello']);
});

test('S37-55 a removed drop-target item and a replaced helper leave no stale target', async () => {
  await mountKeyboardDrop();
  await page.evaluate(async () => {
    document.getElementById('sent')!.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    (document.getElementById('s') as SideEl).dragAndDrop = null;
    await (document.getElementById('s') as SideEl).updateComplete;
  });
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('inbox');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual([]);
});

test('S37-56 keyboard drop works in a sidebar of links', async () => {
  await mountKeyboardDrop(LINKS.replace('id="l2"', 'id="l2" drop-target'));
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusLink('l2');
  await page.keyboard.press('Enter');
  expect(await received()).toEqual(['l2:hello']);
});

// S37-57: axe and robustness.
test('S37-57 axe: the tree, the links, a collapsed sidebar and a drop target', async () => {
  await mount(a11yPage(TREE));
  expect(await axeViolations(page)).toEqual([]);
  await mount(a11yPage(LINKS));
  expect(await axeViolations(page)).toEqual([]);
  await mount(a11yPage(DROP_TREE.replace('id="s"', 'id="s" collapsed')));
  expect(await axeViolations(page)).toEqual([]);
  await page.evaluate(() => (document.getElementById('s') as SideEl).expand());
  await settled(700);
  expect(await axeViolations(page)).toEqual([]);
});

test('S37-58 removing attributes or setting odd values never throws', async () => {
  await mount(TREE);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    for (const name of ['width', 'min-width', 'max-width', 'fixed', 'collapsed', 'label', 'selection']) {
      side.setAttribute(name, 'x');
      await side.updateComplete;
      side.removeAttribute(name);
      await side.updateComplete;
    }
    (document.getElementById('g') as HTMLElement).remove();
    await side.updateComplete;
  });
  expect(errors).toEqual([]);
});

test('S37-59 items added and removed later join the tree: levels, roles and the keyboard follow', async () => {
  await mount(TREE);
  await page.evaluate(async () => {
    const item = document.createElement('glass-sidebar-item') as ItemEl;
    item.id = 'late';
    item.textContent = 'Late';
    document.getElementById('g')!.append(item);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await item.updateComplete;
  });
  await settled();
  expect(await role('late')).toBe('treeitem');
  expect(await page.evaluate(() => (document.getElementById('late') as unknown as Internals).internals.ariaLevel)).toBe('2');
  await focusItem('home');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('late');
});

// S37-60 and after: focus, leftovers, removed attributes and settings that change after the first render.
test('S37-60 collapsing with the focus on a group header or on a link moves the focus to the handle', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none"'));
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('g>summary');
  await page.evaluate(() => (document.getElementById('s') as SideEl).collapse());
  await settled();
  expect(await focused()).toBe('s>divider');
  await mount(LINKS.replace('id="s"', 'id="s" motion="none"'));
  await focusLink('l2');
  expect(await focused()).toBe('l2>row link');
  await page.evaluate(() => (document.getElementById('s') as SideEl).collapse());
  await settled();
  expect(await focused()).toBe('s>divider');
});

test('S37-61 closing a group from code while one of its items has the focus moves the focus to the header of the group', async () => {
  await mount(TREE);
  await focusItem('work');
  await page.evaluate(async () => {
    const group = document.getElementById('g') as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
    group.open = false;
    await group.updateComplete;
  });
  await settled(200);
  expect(await focused()).toBe('g>summary');
  // The header is the one Tab stop of the tree now, and the closed items are not.
  expect(await page.evaluate(() => [document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getAttribute('tabindex'), document.getElementById('work')!.getAttribute('tabindex')])).toEqual(['0', '-1']);
});

test('S37-62 a group that leaves the sidebar is a plain disclosure again: no tree roles, no roving tabindex', async () => {
  await mount(TREE);
  const before = await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getAttribute('role'));
  expect(before).toBe('treeitem');
  await page.evaluate(async () => {
    document.body.append(document.getElementById('g')!);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await settled();
  const after = await page.evaluate(() => {
    const root = document.getElementById('g')!.shadowRoot!;
    const summary = root.querySelector('summary')!;
    return [summary.getAttribute('role'), summary.getAttribute('tabindex'), summary.getAttribute('aria-expanded'), root.querySelector('details')!.getAttribute('role'), root.querySelector('[part="content"]')!.getAttribute('role')];
  });
  expect(after).toEqual([null, null, null, null, null]);
});

test('S37-63 removing selection, href, control-size, width, min-width and max-width brings the defaults back', async () => {
  await mount(TREE);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    const sent = document.getElementById('sent') as ItemEl;
    for (const [name, value] of [['selection', 'multiple'], ['width', '300'], ['min-width', '200'], ['max-width', '320'], ['control-size', 'large']] as const) {
      side.setAttribute(name, value);
      await side.updateComplete;
      side.removeAttribute(name);
      await side.updateComplete;
    }
    sent.setAttribute('href', '#sent');
    sent.setAttribute('target', '_blank');
    sent.setAttribute('rel', 'noopener');
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const name of ['target', 'rel', 'href']) sent.removeAttribute(name);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await sent.updateComplete;
  });
  await settled();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (document.getElementById('s') as SideEl).selection)).toBe('single');
  expect(await sidebarState()).toMatchObject({ box: 240, min: '180', max: '360' });
  expect(await page.evaluate(() => Math.round(document.getElementById('inbox')!.getBoundingClientRect().height))).toBe(32);
  // Back in tree mode with the single selection that follows focus.
  expect(await role('inbox')).toBe('treeitem');
  await focusItem('inbox');
  await page.keyboard.press('ArrowDown');
  expect(await selectedIds()).toEqual(['sent']);
});

test('S37-64 label and control-size set on the sidebar after the first render reach the nav, the handle and the items', async () => {
  await mount(TREE);
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.label = 'Folders';
    side.setAttribute('control-size', 'large');
    await side.updateComplete;
  });
  await settled();
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    return {
      nav: root.querySelector('nav')!.getAttribute('aria-label'),
      handle: root.querySelector('[part="divider"]')!.getAttribute('aria-label'),
      item: Math.round(document.getElementById('inbox')!.getBoundingClientRect().height),
      nested: Math.round(document.getElementById('work')!.getBoundingClientRect().height),
      header: Math.round(document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getBoundingClientRect().height),
    };
  });
  expect(result).toEqual({ nav: 'Folders', handle: 'Folders', item: 36, nested: 36, header: 36 });
});

test('S37-65 a value set before the tags are defined is not lost: collapsed, width, selected and dragAndDrop', async () => {
  const result = await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    const side = document.getElementById('s') as SideEl;
    const sent = document.getElementById('sent') as ItemEl;
    const marker = {};
    side.width = 300;
    side.collapsed = true;
    side.dragAndDrop = marker;
    sent.selected = true;
    window.glassSidebar.defineAll();
    await customElements.whenDefined('glass-sidebar');
    const all = [...document.querySelectorAll('glass-sidebar, glass-sidebar-item, glass-disclosure-group')] as SideEl[];
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { width: side.width, collapsed: side.collapsed, box: Math.round(side.getBoundingClientRect().width), dnd: side.dragAndDrop === marker, selected: sent.selected, attribute: side.hasAttribute('collapsed') };
  }, TREE);
  expect(result).toEqual({ width: 300, collapsed: true, box: 0, dnd: true, selected: true, attribute: true });
});

// Review findings (S37 round 2).
test('S37-66 with a DragAndDrop on the sidebar the native drop still reaches the app uncancelled, and the drop look still works', async () => {
  await mountKeyboardDrop();
  await page.evaluate(() => {
    (window as unknown as { drops: boolean[] }).drops = [];
    document.getElementById('s')!.addEventListener('drop', (event) => (window as unknown as { drops: boolean[] }).drops.push(event.defaultPrevented));
  });
  expect(await dragEvent('sent', 'dragenter')).toBe(true);
  expect(await dragEvent('sent', 'dragover')).toBe(true);
  expect(await dropActive('sent')).toBe(true);
  await dragEvent('sent', 'drop');
  expect(await dropActive('sent')).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { drops: boolean[] }).drops)).toEqual([false]);
  // The app's one listener got the native drop (no data in this synthetic one); the helper's keyboard callback made no second event.
  expect(await received()).toEqual(['sent:']);
});

test('S37-67 the drop announcement says the visible label of the item, and its value when it has no text', async () => {
  const markup = DROP_TREE.replace('<glass-sidebar-item id="sent" drop-target value="sent">Sent</glass-sidebar-item>', '<glass-sidebar-item id="sent" drop-target value="sent">Sent <b>mail</b></glass-sidebar-item><glass-sidebar-item id="star" drop-target value="starred"><span slot="icon">*</span></glass-sidebar-item>');
  await mountKeyboardDrop(markup);
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('sent');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-glass-announcer]')?.textContent?.includes('dropped Source on Sent mail') ?? false);
  await page.evaluate(() => document.getElementById('src')!.focus());
  await page.keyboard.press('Enter');
  await focusItem('star');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-glass-announcer]')?.textContent?.includes('dropped Source on starred') ?? false);
});

test('S37-68 the sidebar fills the height it is given by default, and block-size overrides it', async () => {
  await mount(`<div style="display: flex; block-size: 300px">${TREE.replace(' style="block-size: 400px"', '')}</div>`);
  expect(await page.evaluate(() => Math.round(document.getElementById('s')!.getBoundingClientRect().height))).toBe(300);
  await page.evaluate(() => document.getElementById('s')!.style.setProperty('block-size', '200px'));
  expect(await page.evaluate(() => Math.round(document.getElementById('s')!.getBoundingClientRect().height))).toBe(200);
});

test('S37-69 a sidebar narrower than its width keeps the icons at the leading edge in view', async () => {
  const markup = TREE.replace(' style="block-size: 400px"', ' style="block-size: 400px; inline-size: 100px"').replace(
    '<glass-sidebar-item id="inbox" value="inbox">',
    '<glass-sidebar-item id="inbox" value="inbox"><span slot="icon" id="ico" style="display: inline-block; inline-size: 16px; block-size: 16px"></span>',
  );
  await mount(markup);
  for (const dir of ['ltr', 'rtl']) {
    await page.evaluate((d) => document.getElementById('s')!.setAttribute('dir', d), dir);
    await settled(50);
    const result = await page.evaluate(() => {
      const side = document.getElementById('s')!.getBoundingClientRect();
      const icon = document.getElementById('ico')!.getBoundingClientRect();
      return { width: Math.round(side.width), inside: icon.left >= side.left - 0.5 && icon.right <= side.right + 0.5 };
    });
    expect(result).toEqual({ width: 100, inside: true });
  }
});

test('S37-70 the tree and the handle are named by aria-label, aria-labelledby or label', async () => {
  const names = () =>
    page.evaluate(() => {
      const root = document.getElementById('s')!.shadowRoot!;
      const label = (element: Element) => element.getAttribute('aria-label') ?? ((element as HTMLElement & { ariaLabelledByElements?: Element[] }).ariaLabelledByElements ?? []).map((e) => e.textContent).join(' ');
      return { tree: label(root.querySelector('[part="list"]')!), handle: label(root.querySelector('[part="divider"]')!) };
    });
  await mount(TREE);
  expect(await names()).toEqual({ tree: 'Mail', handle: 'Mail' });
  await mount(TREE.replace(' label="Mail"', ' aria-label="Boxes"'));
  expect(await names()).toEqual({ tree: 'Boxes', handle: 'Boxes' });
  await mount(`<h2 id="t">Places</h2>${TREE.replace(' label="Mail"', ' aria-labelledby="t"')}`);
  expect(await names()).toEqual({ tree: 'Places', handle: 'Places' });
  // A sidebar of links names its nav; the plain box has no role and no name of its own.
  await mount(LINKS);
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('[part="list"]')!.hasAttribute('aria-label'))).toBe(false);
});

test('S37-71 a fixed sidebar that collapses with the focus inside keeps the focus on itself, and gives it back when it opens', async () => {
  await mount(TREE.replace('id="s"', 'id="s" fixed motion="none"'));
  await focusItem('sent');
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.collapse();
    await side.updateComplete;
  });
  await settled();
  expect(await focused()).toBe('s>nav');
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('nav')!.hasAttribute('tabindex'))).toBe(true);
  await page.evaluate(async () => {
    const side = document.getElementById('s') as SideEl;
    side.expand();
    await side.updateComplete;
  });
  await settled();
  expect(await focused()).toBe('sent');
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('nav')!.hasAttribute('tabindex'))).toBe(false);
});

test('S37-73 a drag that ends in a collapse gives the width back: opening again returns to the width the user had', async () => {
  await mount(TREE.replace('id="s"', 'id="s" motion="none" width="300"'));
  await drag(-260);
  await settled(100);
  expect(await sidebarState()).toMatchObject({ collapsed: true, box: 0, width: 300 });
  await focusDivider();
  await page.keyboard.press('Enter');
  await settled(100);
  expect(await sidebarState()).toMatchObject({ collapsed: false, width: 300, box: 300 });
});

test('S37-74 a group tag defined after the sidebar still becomes a tree item: role, level, no extra Tab stop, Up and Down reach it', async () => {
  await page.evaluate(async (markup) => {
    window.glassSidebar.defineSidebarAndItems();
    document.body.innerHTML = markup;
    await new Promise((resolve) => setTimeout(resolve, 50));
    window.glassSidebar.defineGroup();
    await customElements.whenDefined('glass-disclosure-group');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }, TREE);
  await settled();
  const summary = () =>
    page.evaluate(() => {
      const summary = document.getElementById('g')!.shadowRoot!.querySelector('summary')!;
      return { role: summary.getAttribute('role'), level: summary.getAttribute('aria-level'), tabindex: summary.getAttribute('tabindex') };
    });
  expect(await summary()).toEqual({ role: 'treeitem', level: '1', tabindex: '-1' });
  await focusItem('sent');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('g>summary');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('work');
  await page.keyboard.press('ArrowUp');
  expect(await focused()).toBe('g>summary');
});

test('S37-75 the group header is named by its own label, not by the items it owns', async () => {
  // The accessibility tree is read with CDP: Chromium only.
  if (engineName !== 'chromium') return;
  await mount(TREE);
  const client = await context.newCDPSession(page);
  await client.send('Accessibility.enable');
  const { nodes } = (await client.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string } }[] };
  const names = nodes.filter((node) => node.role?.value === 'treeitem').map((node) => node.name?.value ?? '');
  expect(names).toContain('Folders');
  expect(names.filter((name) => name.includes('Work'))).toEqual(['Work']);
});

test('S37-76 a sidebar in a parent of auto height still has room for a few rows', async () => {
  // The test page has no doctype (quirks mode resolves percentages through auto parents), so the default is read as a style.
  await mount(TREE.replace('block-size: 400px', 'block-size: auto'));
  const least = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('s')!).minBlockSize));
  expect(await least()).toBeGreaterThan(100);
  await page.evaluate(() => document.getElementById('s')!.style.setProperty('min-block-size', '0'));
  expect(await least()).toBe(0);
});

test('S37-72 a group header owns its content in tree mode; a plain disclosure and a group in links mode have no aria-owns', async () => {
  await mount(`<glass-disclosure-group id="plain" label="Plain" open></glass-disclosure-group>${TREE}`);
  const owns = (id: string) =>
    page.evaluate((groupId) => {
      const root = document.getElementById(groupId)!.shadowRoot!;
      const summary = root.querySelector('summary')!;
      const target = summary.getAttribute('aria-owns');
      return { owns: target, found: target ? root.getElementById(target)?.getAttribute('role') ?? null : null };
    }, id);
  const tree = await owns('g');
  expect(tree.owns).not.toBeNull();
  expect(tree.found).toBe('group');
  expect(await owns('plain')).toEqual({ owns: null, found: null });
  await mount(LINKS);
  expect((await owns('g')).owns).toBeNull();
});
