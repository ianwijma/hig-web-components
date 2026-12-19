// glass-tab-view (S35): roles and ARIA, the selection model, keyboard (automatic and manual, RTL), input and change,
// panes and focus, platform looks, Reduce Motion, tidiness, axe in light and dark.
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
      lib: { entry: fileURLToPath(new URL('./tab-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

async function open(options: Parameters<Browser['newContext']>[0] = {}) {
  context = await browser.newContext(options);
  page = await context.newPage();
  warnings = [];
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  await open();
});

afterEach(async () => {
  await context.close();
});

type ViewEl = HTMLElement & { updateComplete: Promise<unknown>; value: string; activation: string; isUpdatePending: boolean };

/** Defines the tag, sets the page markup and waits until the view has rendered. Records `input` and `change` in `window.events`. */
async function mount(markup: string, define = true) {
  await page.evaluate(
    async ([m, shouldDefine]) => {
      if (shouldDefine) window.glassTabView.defineAll();
      document.body.innerHTML = m;
      const events: string[] = [];
      (window as unknown as { events: string[] }).events = events;
      for (const view of document.querySelectorAll('glass-tab-view')) {
        for (const type of ['input', 'change']) {
          view.addEventListener(type, (event) => events.push(`${type}${event.bubbles ? ':bubbles' : ''}${event.composed ? ':composed' : ''}`));
        }
      }
      if (!shouldDefine) return;
      const all = [...document.querySelectorAll('glass-tab-view')] as ViewEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    },
    [markup, define] as const,
  );
}

/** Waits for the view to render after a change. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-tab-view')] as ViewEl[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events.slice());
const clearEvents = () => page.evaluate(() => ((window as unknown as { events: string[] }).events.length = 0));
const tab = (index: number) => page.locator('glass-tab-view .segment').nth(index);
const value = () => page.evaluate(() => (document.querySelector('glass-tab-view') as ViewEl).value);
/** Per tab: aria-selected. */
const selection = () => page.evaluate(() => [...document.querySelector('glass-tab-view')!.shadowRoot!.querySelectorAll('.segment')].map((el) => el.getAttribute('aria-selected') === 'true'));
/** Per tab: the tabindex. */
const tabindexes = () => page.evaluate(() => [...document.querySelector('glass-tab-view')!.shadowRoot!.querySelectorAll('.segment')].map((el) => el.getAttribute('tabindex')));
/** The id of the element in the shadow root that has focus, `host` for the host itself with focus outside, or `null`. */
const focusedInShadow = () => page.evaluate(() => document.querySelector('glass-tab-view')!.shadowRoot!.activeElement?.id ?? null);
/** Per panel: whether it is hidden. */
const panelsHidden = () => page.evaluate(() => [...document.querySelector('glass-tab-view')!.shadowRoot!.querySelectorAll('.panel')].map((el) => (el as HTMLElement).hidden));

const SEG = (v: string, extra = '') => `<glass-segment value="${v}" ${extra}>${v.toUpperCase()}</glass-segment>`;
const SEGS = (extra: string[] = ['', '', '']) => ['a', 'b', 'c'].map((v, i) => SEG(v, extra[i])).join('');
const PANES = ['a', 'b', 'c'].map((v) => `<div slot="panel" id="pane-${v}">Pane ${v.toUpperCase()} <button id="btn-${v}">Go</button></div>`).join('');
const VIEW = (attributes = '', segments = SEGS(), panes = PANES) =>
  `<glass-tab-view platform="macos" aria-label="Settings" style="inline-size: 360px" ${attributes}>${segments}${panes}</glass-tab-view>`;

// ---------------------------------------------------------------------------------------------------------------------
// Roles and ARIA

test('TV-1 roles: a named tablist of tabs with aria-selected and aria-controls, each pane in a tabpanel named by its tab', async () => {
  await mount(VIEW());
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-tab-view')!.shadowRoot!;
    const list = root.querySelector('[role="tablist"]')!;
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = [...root.querySelectorAll('[role="tabpanel"]')];
    return {
      hostRole: document.querySelector('glass-tab-view')!.getAttribute('role'),
      orientation: list.getAttribute('aria-orientation'),
      name: list.getAttribute('aria-label'),
      selected: tabs.map((el) => el.getAttribute('aria-selected')),
      controls: tabs.map((el) => root.getElementById(el.getAttribute('aria-controls')!)?.getAttribute('role')),
      labelledby: panels.map((el) => root.getElementById(el.getAttribute('aria-labelledby')!) === tabs[panels.indexOf(el)]),
      tabindex: panels.map((el) => el.getAttribute('tabindex')),
      names: tabs.map((el) => el.textContent?.trim() ?? ''),
    };
  });
  expect(info.hostRole).toBeNull();
  expect(info.orientation).toBe('horizontal');
  expect(info.name).toBe('Settings');
  expect(info.selected).toEqual(['true', 'false', 'false']);
  expect(info.controls).toEqual(['tabpanel', 'tabpanel', 'tabpanel']);
  expect(info.labelledby).toEqual([true, true, true]);
  expect(info.tabindex).toEqual(['0', '0', '0']);
  expect(await panelsHidden()).toEqual([false, true, true]);
});

test('TV-2 manual slot assignment: each pane sits in its own tabpanel and the author DOM is not changed', async () => {
  await mount(VIEW());
  const info = await page.evaluate(() => {
    const view = document.querySelector('glass-tab-view')!;
    const panels = [...view.shadowRoot!.querySelectorAll('.panel')];
    return {
      owners: ['a', 'b', 'c'].map((v) => (document.getElementById(`pane-${v}`)!.assignedSlot?.parentElement as HTMLElement | null)?.id ?? null),
      slots: panels.map((panel) => panel.querySelector('slot')!.assignedElements().map((el) => el.id)),
      children: view.children.length,
      attributes: ['a', 'b', 'c'].map((v) => document.getElementById(`pane-${v}`)!.getAttributeNames().sort().join(',')),
      segmentAttributes: [...view.querySelectorAll('glass-segment')].map((el) => el.getAttributeNames().sort().join(',')),
    };
  });
  expect(info.owners).toEqual(['panel-0', 'panel-1', 'panel-2']);
  expect(info.slots).toEqual([['pane-a'], ['pane-b'], ['pane-c']]);
  expect(info.children).toBe(6);
  expect(info.attributes).toEqual(['id,slot', 'id,slot', 'id,slot']);
  // The segments keep their own attributes (`label` is the segment's own reflected property); the view adds nothing.
  expect(info.segmentAttributes.map((names) => names.split(',').filter((name) => name !== 'label').join(','))).toEqual(['value', 'value', 'value']);
});

test('TV-3 an icon-only tab is named by the label attribute of its segment; a hidden segment has no tab and its pane is not shown', async () => {
  await mount(VIEW('', '<glass-segment value="a" label="Alpha"></glass-segment><glass-segment value="b" hidden>B</glass-segment>' + SEG('c')));
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-tab-view')!.shadowRoot!;
    return {
      names: [...root.querySelectorAll('[role="tab"]')].map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim()),
      panels: root.querySelectorAll('[role="tabpanel"]').length,
      paneB: !!document.getElementById('pane-b')!.assignedSlot,
    };
  });
  expect(info.names).toEqual(['Alpha', 'C']);
  expect(info.panels).toBe(2);
  expect(info.paneB).toBe(false);
});

test('TV-4 extra panes beyond the tabs are not shown; a tab without a pane has an empty panel', async () => {
  await mount(VIEW('', SEGS(), PANES + '<div slot="panel" id="pane-d">D</div>'));
  expect(await page.evaluate(() => !!document.getElementById('pane-d')!.assignedSlot)).toBe(false);
  expect(await panelsHidden()).toEqual([false, true, true]);
  await mount(VIEW('value="c"', SEGS(), '<div slot="panel" id="pane-a">A</div>'));
  const info = await page.evaluate(() => {
    const panel = document.querySelector('glass-tab-view')!.shadowRoot!.querySelectorAll('.panel')[2] as HTMLElement;
    return { hidden: panel.hidden, assigned: panel.querySelector('slot')!.assignedNodes().length };
  });
  expect(info).toEqual({ hidden: false, assigned: 0 });
});

// ---------------------------------------------------------------------------------------------------------------------
// Selection

test('TV-5 selection: the first enabled tab by default, value by key or by index, a disabled first tab is skipped', async () => {
  await mount(VIEW());
  expect(await selection()).toEqual([true, false, false]);
  expect(await value()).toBe('a');
  await mount(VIEW('value="b"'));
  expect(await selection()).toEqual([false, true, false]);
  await mount(VIEW('', SEGS(['disabled', '', ''])));
  expect(await selection()).toEqual([false, true, false]);
  expect(await value()).toBe('b');
  await mount(VIEW('value="2"', '<glass-segment>One</glass-segment><glass-segment>Two</glass-segment><glass-segment>Three</glass-segment>'));
  expect(await selection()).toEqual([false, false, true]);
  expect(await value()).toBe('2');
});

test('TV-6 value from code selects without an event; a value with no match is kept and selects when its tab arrives', async () => {
  await mount(VIEW());
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'c'));
  await settled();
  expect(await selection()).toEqual([false, false, true]);
  expect(await panelsHidden()).toEqual([true, true, false]);
  expect(await events()).toEqual([]);
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'later'));
  await settled();
  expect(await value()).toBe('later');
  expect((await selection()).filter(Boolean).length).toBe(1);
  await page.evaluate(() => {
    const segment = document.createElement('glass-segment');
    segment.setAttribute('value', 'later');
    segment.textContent = 'Later';
    document.querySelector('glass-tab-view')!.append(segment);
  });
  await settled();
  expect(await selection()).toEqual([false, false, false, true]);
  expect(await events()).toEqual([]);
});

test('TV-7 a click selects and fires input then change once; a click on the selected tab fires nothing', async () => {
  await mount(VIEW());
  await tab(1).click();
  expect(await selection()).toEqual([false, true, false]);
  expect(await value()).toBe('b');
  expect(await panelsHidden()).toEqual([true, false, true]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await clearEvents();
  await tab(1).click();
  expect(await events()).toEqual([]);
});

test('TV-8 the view has no custom event and is not form-associated', async () => {
  await mount(VIEW());
  const info = await page.evaluate(() => {
    const view = document.querySelector('glass-tab-view')!;
    return { associated: !!(window.glassTabView.GlassTabView as unknown as { formAssociated?: boolean }).formAssociated, form: (view as unknown as { form?: unknown }).form ?? null };
  });
  expect(info).toEqual({ associated: false, form: null });
  // Everything that fires on a change is one of the two native events.
  const types = await page.evaluate(async () => {
    const view = document.querySelector('glass-tab-view')!;
    const seen = new Set<string>();
    const original = view.dispatchEvent.bind(view);
    view.dispatchEvent = (event: Event) => (seen.add(event.type), original(event));
    (view.shadowRoot!.querySelectorAll('.segment')[1] as HTMLElement).click();
    return [...seen];
  });
  expect(types).toEqual(['input', 'change']);
});

test('TV-9 a disabled selected tab and a removed selected tab hand the selection to the next enabled tab, without an event; the Tab stop follows', async () => {
  await mount(VIEW('value="a"'));
  expect(await tabindexes()).toEqual(['0', '-1', '-1']);
  await page.evaluate(() => document.querySelector('glass-segment[value="a"]')!.setAttribute('disabled', ''));
  await settled();
  expect(await selection()).toEqual([false, true, false]);
  expect(await value()).toBe('b');
  expect(await tabindexes()).toEqual(['-1', '0', '-1']);
  expect(await events()).toEqual([]);
  await page.evaluate(() => document.querySelector('glass-segment[value="b"]')!.remove());
  await settled();
  expect(await selection()).toEqual([false, true]);
  expect(await value()).toBe('c');
  expect(await tabindexes()).toEqual(['-1', '0']);
  expect(await events()).toEqual([]);
  // The last tab goes: the selection wraps to the first enabled one.
  await page.evaluate(() => document.querySelector('glass-segment[value="c"]')!.remove());
  await settled();
  expect(await selection()).toEqual([false]);
  expect(await tabindexes()).toEqual(['-1']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Keyboard

test('TV-10 automatic activation: Left, Right, Home and End move focus and select (wrapping); Up and Down do nothing; input then change once per change', async () => {
  await mount(VIEW());
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-1');
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await page.keyboard.press('End');
  expect(await focusedInShadow()).toBe('tab-2');
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-0');
  await page.keyboard.press('ArrowLeft');
  expect(await focusedInShadow()).toBe('tab-2');
  await page.keyboard.press('Home');
  expect(await focusedInShadow()).toBe('tab-0');
  expect(await selection()).toEqual([true, false, false]);
  await clearEvents();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  expect(await focusedInShadow()).toBe('tab-0');
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  // Home on the first tab changes nothing: no event.
  await page.keyboard.press('Home');
  expect(await events()).toEqual([]);
});

test('TV-11 disabled tabs are skipped by the keys and cannot be selected by a click', async () => {
  await mount(VIEW('', SEGS(['', 'disabled', ''])));
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-2');
  expect(await selection()).toEqual([false, false, true]);
  await clearEvents();
  await tab(1).click({ force: true });
  expect(await selection()).toEqual([false, false, true]);
  expect(await events()).toEqual([]);
});

test('TV-12 manual activation: the arrow keys only move focus; Space and Enter select', async () => {
  await mount(VIEW('activation="manual"'));
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-1');
  expect(await selection()).toEqual([true, false, false]);
  expect(await events()).toEqual([]);
  // The Tab stop stays on the selected tab.
  expect(await tabindexes()).toEqual(['0', '-1', '-1']);
  await page.keyboard.press('Space');
  expect(await selection()).toEqual([false, true, false]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await page.keyboard.press('ArrowRight');
  await clearEvents();
  await page.keyboard.press('Enter');
  expect(await selection()).toEqual([false, false, true]);
  expect(await events()).toEqual(['input:bubbles:composed', 'change:bubbles']);
});

test('TV-13 activation set after render reaches the keys', async () => {
  await mount(VIEW());
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).activation = 'manual'));
  await settled();
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await selection()).toEqual([true, false, false]);
  await page.evaluate(() => document.querySelector('glass-tab-view')!.removeAttribute('activation'));
  await settled();
  await page.keyboard.press('ArrowRight');
  expect(await selection()).toEqual([false, false, true]);
});

test('TV-14 right-to-left: ArrowLeft is next and ArrowRight is previous, and the tabs run from the right', async () => {
  await mount('<div dir="rtl">' + VIEW() + '</div>');
  const lefts = await page.evaluate(() => [...document.querySelector('glass-tab-view')!.shadowRoot!.querySelectorAll('.segment')].map((el) => el.getBoundingClientRect().left));
  expect(lefts[0]! > lefts[1]! && lefts[1]! > lefts[2]!).toBe(true);
  await tab(0).focus();
  await page.keyboard.press('ArrowLeft');
  expect(await focusedInShadow()).toBe('tab-1');
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-0');
});

test('TV-15 Tab goes from the selected tab to its panel; a hidden panel is never a Tab stop', async () => {
  await mount('<button id="before">before</button>' + VIEW('value="b"') + '<button id="after">after</button>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await focusedInShadow()).toBe('tab-1');
  await page.keyboard.press('Tab');
  expect(await focusedInShadow()).toBe('panel-1');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('btn-b');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  // Backwards: nothing of the hidden panels (a, c) is on the way.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  expect(await focusedInShadow()).toBe('tab-1');
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

test('TV-16 value changed from code while the focus is inside the pane it hides: the focus moves to the selected tab', async () => {
  await mount(VIEW('value="a"'));
  await page.locator('#btn-a').focus();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('btn-a');
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'c'));
  await settled();
  expect(await focusedInShadow()).toBe('tab-2');
  // The focus was not in the pane: it is not taken.
  await page.evaluate(() => (document.body.insertAdjacentHTML('beforeend', '<input id="field">'), document.getElementById('field')!.focus()));
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'b'));
  await settled();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
});

test('TV-16b focus on the panel wrapper itself (Tab from the tab): value set from code moves the focus to the selected tab, not to the page', async () => {
  await mount(VIEW('value="a"'));
  await page.evaluate(() => (document.querySelector('glass-tab-view')!.shadowRoot!.getElementById('panel-0') as HTMLElement).focus());
  expect(await focusedInShadow()).toBe('panel-0');
  await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'c'));
  await settled();
  expect(await focusedInShadow()).toBe('tab-2');
});

for (const attribute of ['disabled', 'hidden']) {
  test(`TV-16c a focused tab that becomes ${attribute} hands the focus to the selected tab, not to the page`, async () => {
    await mount(VIEW('activation="manual"'));
    await tab(0).focus();
    await page.keyboard.press('ArrowRight');
    expect(await focusedInShadow()).toBe('tab-1');
    expect(await value()).toBe('a');
    await page.evaluate((name) => document.querySelector('glass-segment[value="b"]')!.setAttribute(name, ''), attribute);
    await settled();
    expect(await focusedInShadow()).toBe('tab-0');
    // The focus on a tab that stays valid is left alone.
    await page.keyboard.press('ArrowRight');
    expect(await focusedInShadow()).toBe('tab-2');
    await page.evaluate(() => ((document.querySelector('glass-tab-view') as ViewEl).value = 'b'));
    await settled();
    expect(await focusedInShadow()).toBe('tab-2');
  });
}

test('TV-16d tabs without a value: removing the focused tab hands the focus to the selected tab (the ids shift, the element is what counts)', async () => {
  const bare = ['A', 'B', 'C'].map((text) => `<glass-segment>${text}</glass-segment>`).join('');
  await mount(VIEW('activation="manual"', bare));
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await focusedInShadow()).toBe('tab-1');
  await page.evaluate(() => document.querySelectorAll('glass-segment')[1]!.remove());
  await settled();
  expect(await focusedInShadow()).toBe('tab-0');
});

test('TV-16e the focus on the selected panel stays there when a tab is inserted before it (the ids shift)', async () => {
  await mount(VIEW('value="b"'));
  await page.evaluate(() => (document.querySelector('glass-tab-view')!.shadowRoot!.getElementById('panel-1') as HTMLElement).focus());
  expect(await focusedInShadow()).toBe('panel-1');
  await page.evaluate(() => document.querySelector('glass-tab-view')!.insertAdjacentHTML('afterbegin', '<glass-segment value="z">Z</glass-segment>'));
  await settled();
  expect(await value()).toBe('b');
  expect(await focusedInShadow()).toBe('panel-2');
});

test('TV-30 forced colours: the box does not stop the forced colours of the pane (forced-color-adjust is not none inside it)', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(VIEW());
  // WebKit has no forced-color-adjust property: there is nothing to stop, so the check is for the engines that have it.
  const supported = await page.evaluate(() => CSS.supports('forced-color-adjust', 'auto'));
  if (!supported) return;
  const adjust = await page.evaluate(() => ({
    box: getComputedStyle(document.querySelector('glass-tab-view')!.shadowRoot!.querySelector('.box')!).forcedColorAdjust,
    pane: getComputedStyle(document.getElementById('pane-a')!).forcedColorAdjust,
  }));
  expect(adjust).toEqual({ box: 'auto', pane: 'auto' });
});

// ---------------------------------------------------------------------------------------------------------------------
// Looks

test('TV-17 macOS: the tab row is centred and straddles the top edge of the box; iOS: it is centred above the box', async () => {
  await mount(VIEW());
  const rects = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-tab-view')!.shadowRoot!;
      const read = (selector: string) => {
        const rect = root.querySelector(selector)!.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
      };
      return { row: read('.base'), box: read('.box') };
    });
  const macos = await rects();
  expect(macos.row.top).toBeLessThan(macos.box.top);
  expect(macos.row.bottom).toBeGreaterThan(macos.box.top);
  expect(Math.abs((macos.row.left + macos.row.right) / 2 - (macos.box.left + macos.box.right) / 2)).toBeLessThan(1);
  await page.evaluate(() => document.querySelector('glass-tab-view')!.setAttribute('platform', 'ios'));
  await settled();
  const ios = await rects();
  expect(ios.row.bottom).toBeLessThanOrEqual(ios.box.top);
  expect(Math.abs((ios.row.left + ios.row.right) / 2 - (ios.box.left + ios.box.right) / 2)).toBeLessThan(1);
  // The pane starts below the row on macOS too.
  await page.evaluate(() => document.querySelector('glass-tab-view')!.setAttribute('platform', 'macos'));
  await settled();
  const paneTop = await page.evaluate(() => document.getElementById('pane-a')!.getBoundingClientRect().top);
  expect(paneTop).toBeGreaterThanOrEqual(macos.row.bottom);
});

test('TV-18 the tab row has the segmented sizes: 24 high on macOS, 32 on iOS', async () => {
  await mount(VIEW());
  const height = () => page.evaluate(() => document.querySelector('glass-tab-view')!.shadowRoot!.querySelector('.base')!.getBoundingClientRect().height);
  expect(await height()).toBe(24);
  await page.evaluate(() => document.querySelector('glass-tab-view')!.setAttribute('platform', 'ios'));
  await settled();
  expect(await height()).toBe(32);
});

test('TV-19 touch: the hit area of a tab is 44 high and centred, without growing the row', async () => {
  await context.close();
  await open({ hasTouch: true, isMobile: true });
  await mount(VIEW('platform="ios"'));
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-tab-view')!.shadowRoot!;
    const button = root.querySelector('.segment')!;
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const hit = (y: number) => (root.elementFromPoint(x, y) as HTMLElement | null)?.closest('.segment')?.id ?? null;
    return { height: rect.height, above: hit(rect.top - 5), below: hit(rect.bottom + 5), far: hit(rect.top - 30) };
  });
  expect(info.height).toBeLessThan(44);
  expect(info.above).toBe('tab-0');
  expect(info.below).toBe('tab-0');
  expect(info.far).not.toBe('tab-0');
});

test('TV-20 Reduce Motion: the thumb jumps to the selected tab at once; with motion on it is not there yet', async () => {
  await page.evaluate(() => window.glassTabView.configure({ motion: 'reduced' }));
  await mount(VIEW());
  const thumbGap = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-tab-view')!.shadowRoot!;
      const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
      const selected = root.querySelector('.segment.selected')!.getBoundingClientRect();
      return Math.abs(thumb.left - selected.left);
    });
  await tab(2).click();
  expect(await thumbGap()).toBeLessThan(1);
  await page.evaluate(() => window.glassTabView.configure({ motion: 'full' }));
  await tab(0).click();
  expect(await thumbGap()).toBeGreaterThan(1);
});

test('TV-21 Increase Contrast and Reduce Transparency: states are set, the box gets a line and an opaque fill', async () => {
  await mount(VIEW());
  await page.evaluate(() => window.glassTabView.configure({ contrast: 'more', transparency: 'reduced' }));
  await settled();
  await page.waitForFunction(() => document.querySelector('glass-tab-view')!.matches(':state(more-contrast):state(reduced-transparency)'));
  const info = await page.evaluate(() => {
    const box = getComputedStyle(document.querySelector('glass-tab-view')!.shadowRoot!.querySelector('.box')!);
    return { outline: box.outlineStyle, fill: box.backgroundColor };
  });
  expect(info.outline).toBe('solid');
  expect(info.fill).not.toMatch(/rgba\(.*, 0\.\d+\)$/);
});

test('TV-22 forced colours: the selected tab is drawn differently from the others', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(VIEW());
  const info = await page.evaluate(() => {
    const root = document.querySelector('glass-tab-view')!.shadowRoot!;
    const tabs = [...root.querySelectorAll('.segment')].map((el) => getComputedStyle(el).color);
    return { selected: tabs[0], other: tabs[1], fill: getComputedStyle(root.querySelector('.fill')!).backgroundColor, track: getComputedStyle(root.querySelector('.base')!).backgroundColor };
  });
  expect(info.selected).not.toBe(info.other);
  expect(info.fill).not.toBe(info.track);
});

// ---------------------------------------------------------------------------------------------------------------------
// Tidiness

test('TV-23 properties set before define() and before the first render are kept', async () => {
  await mount(VIEW(), false);
  await page.evaluate(() => {
    const view = document.querySelector('glass-tab-view') as ViewEl;
    // Not upgraded yet: this is an own property that the element must pick up.
    view.value = 'c';
    view.activation = 'manual';
  });
  await page.evaluate(async () => {
    window.glassTabView.defineAll();
    await (document.querySelector('glass-tab-view') as ViewEl).updateComplete;
  });
  await settled();
  expect(await value()).toBe('c');
  expect(await selection()).toEqual([false, false, true]);
  expect(await page.evaluate(() => (document.querySelector('glass-tab-view') as ViewEl).activation)).toBe('manual');
  // Set after connect but before the first render.
  await mount('<div id="host"></div>');
  const result = await page.evaluate(async () => {
    const view = document.createElement('glass-tab-view') as ViewEl;
    view.innerHTML = '<glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment><div slot="panel">a</div><div slot="panel">b</div>';
    document.getElementById('host')!.append(view);
    view.value = 'b';
    await view.updateComplete;
    return view.value;
  });
  expect(result).toBe('b');
});

test('TV-24 removing attributes or setting properties to null does not throw or warn, and the view still works', async () => {
  await mount(VIEW('activation="manual" value="b"', SEGS(['label="A"', 'disabled', ''])));
  await page.evaluate(async () => {
    const view = document.querySelector('glass-tab-view') as ViewEl;
    for (const name of ['activation', 'value', 'aria-label', 'platform']) view.removeAttribute(name);
    for (const segment of document.querySelectorAll('glass-segment')) for (const name of ['value', 'label', 'disabled']) segment.removeAttribute(name);
    (view as unknown as Record<string, unknown>).value = null;
    (view as unknown as Record<string, unknown>).activation = null;
    await view.updateComplete;
  });
  await settled();
  expect(errors).toEqual([]);
  expect(warnings.filter((text) => !text.startsWith('Lit is in dev mode'))).toEqual([]);
  await tab(2).click();
  expect((await selection()).filter(Boolean).length).toBe(1);
  expect(await selection()).toEqual([false, false, true]);
});

test('TV-25 an unknown activation warns and works as automatic', async () => {
  await mount(VIEW('activation="sideways"'));
  expect(warnings.some((text) => text.includes('Invalid activation "sideways"'))).toBe(true);
  await tab(0).focus();
  await page.keyboard.press('ArrowRight');
  expect(await selection()).toEqual([false, true, false]);
});

test('TV-26 disconnect: the observer is released, and the view works again when it comes back', async () => {
  await mount(VIEW());
  const pendingAfterChange = await page.evaluate(async () => {
    const view = document.querySelector('glass-tab-view') as ViewEl;
    view.remove();
    await view.updateComplete;
    view.querySelector('glass-segment')!.setAttribute('disabled', '');
    await new Promise((resolve) => setTimeout(resolve, 0));
    return view.isUpdatePending;
  });
  expect(pendingAfterChange).toBe(false);
  expect(errors).toEqual([]);
});

test('TV-26b changes made while the view was out of the DOM are seen when it comes back (the same element)', async () => {
  await mount(VIEW());
  await page.evaluate(async () => {
    const view = document.querySelector('glass-tab-view') as ViewEl;
    view.remove();
    await view.updateComplete;
    // Selected tab disabled, a tab hidden and a tab added, all while detached.
    view.querySelector('glass-segment[value="a"]')!.setAttribute('disabled', '');
    view.querySelector('glass-segment[value="c"]')!.setAttribute('hidden', '');
    document.body.append(view);
    await view.updateComplete;
  });
  await settled();
  // Tab A is disabled, C is hidden: only A and B draw, and B is selected.
  expect(await selection()).toEqual([false, true]);
  expect(await value()).toBe('b');
  expect(await panelsHidden()).toEqual([true, false]);
  expect(errors).toEqual([]);
});

test('TV-27 hidden hides the view', async () => {
  await mount(VIEW('hidden'));
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-tab-view')!).display)).toBe('none');
});

// ---------------------------------------------------------------------------------------------------------------------
// Accessibility

for (const scheme of ['light', 'dark'] as const) {
  test(`TV-28 axe (${scheme}): macOS and iOS views with a disabled tab and an icon-only tab are clean, contrast included`, async () => {
    await page.emulateMedia({ colorScheme: scheme });
    await mount(
      '<div id="storybook-root"><main><h1>Tabs</h1>' +
        VIEW('aria-label="Mac"', SEGS(['', '', 'disabled'])) +
        VIEW('platform="ios" aria-label="Pad"', '<glass-segment value="a" label="Alpha">A</glass-segment>' + SEG('b') + SEG('c')) +
        '</main></div>',
    );
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'tab view test';
      document.documentElement.style.colorScheme = 'light dark';
      // The page the app draws the view on: the translucent macOS fill needs a real background under it (the colour tokens live in the shadow roots, so the page uses the system canvas).
      document.body.style.background = 'Canvas';
      // The buttons in the panes are the app's: WebKit draws a plain button in dark mode with a grey that fails contrast on `Canvas`, so the page colours them.
      const style = document.createElement('style');
      style.textContent = 'button { color: CanvasText; background-color: Canvas; }';
      document.head.append(style);
    });
    await settled();
    const found = (await axeViolations(page)).filter((entry) => !entry.endsWith(': h1'));
    expect(found).toEqual([]);
  });
}

// The Default story: one bare view, drawn on the page background of the story wrapper (`--glass-color-background`, black in dark). The row's
// text is the label colour over the translucent track: without a page background under it, a dark story would be white on white.
for (const platform of ['macos', 'ios'] as const) {
  test(`TV-29 axe (dark, story page background, ${platform}): the unselected tabs of a bare view keep their contrast`, async () => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await mount(`<div id="storybook-root"><main>${VIEW().replace('platform="macos"', `platform="${platform}"`)}</main></div>`);
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'tab view test';
      document.documentElement.style.colorScheme = 'light dark';
      // The story wrapper's background in dark: the token is `light-dark(white, black)`.
      document.body.style.background = 'rgb(0 0 0)';
      // The buttons in the panes are the app's: WebKit draws a plain button in dark mode with a grey that fails contrast, so the page colours them.
      const style = document.createElement('style');
      style.textContent = 'button { color: CanvasText; background-color: Canvas; }';
      document.head.append(style);
    });
    await settled();
    expect(await axeViolations(page)).toEqual([]);
  });
}
