// Runs the roving focus, listbox, typeahead and invoker code in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassCommandTest, GlassListboxTest } from './listbox-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

/** Builds the fixture and launches Chromium once, on first use, inside the timeout of that test. */
let ready: Promise<void> | undefined;
const setup = (): Promise<void> => (ready ??= launch());

async function launch(): Promise<void> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./listbox-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // One engine per run, like tests/layout and tests/glass (G21): BROWSER=webkit or BROWSER=firefox runs the same tests
  // in that engine. Default: chromium. CI runs all three.
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

/** Opens a fresh page that counts the calls a side-effect-free import must not make, and the events the code dispatches. */
async function open(options: { hasTouch?: boolean } = {}): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext(options);
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    window.__dispatched = [];
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      // Every listener added while the bundle loads counts. The test tool's own listeners come from other tasks.
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
    const dispatch = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, event: Event) {
      window.__dispatched.push(`${event.type}${event instanceof CustomEvent ? ':custom' : ''}`);
      return dispatch.call(this, event);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

/** How long one test may take, page setup and the first build included. A loaded machine needs more than 5s. */
const TEST_TIMEOUT_MS = 30_000;

/** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
const test = (name: string, run: () => Promise<void>): void => {
  bunTest(
    name,
    async () => {
      await open();
      try {
        await run();
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

// There is deliberately no afterAll that closes `browser`. Bun runs several test files in one process, and closing this
// file's Chromium before interaction.test.ts runs made the touch contexts there hang (boundingBox timeouts from the first
// hasTouch page on), so the browser is left to Playwright, which stops it when the process exits. Each test closes its own context.

const FRUIT = ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Chestnut', 'Date'];

/** Markup of a listbox with slotted options. `disabled` lists the labels that are disabled, `selected` the preselected ones. */
function listbox(
  labels: string[] = FRUIT,
  attrs = '',
  { disabled = [], selected = [] }: { disabled?: string[]; selected?: string[] } = {},
): string {
  const options = labels
    .map(
      (label) =>
        `<div role="option"${disabled.includes(label) ? ' aria-disabled="true"' : ''}${selected.includes(label) ? ' aria-selected="true"' : ''}>${label}</div>`,
    )
    .join('');
  return `<glass-listbox-test id="lb" ${attrs}>${options}</glass-listbox-test>`;
}

/** Defines the fixture elements and puts markup on the page. */
async function mount(markup: string): Promise<void> {
  await page.evaluate((html) => {
    window.glassListbox.define();
    document.body.innerHTML = `<div style="padding:60px">${html}</div>`;
  }, markup);
  await page.evaluate(() => (document.getElementById('lb') as GlassListboxTest | null)?.updateComplete);
}

/** Mounts a listbox whose options live in its shadow root. */
async function mountShadow(labels: string[], attrs = ''): Promise<void> {
  await mount(`<glass-listbox-test id="lb" ${attrs}></glass-listbox-test>`);
  await page.evaluate(async (list) => {
    const el = document.getElementById('lb') as GlassListboxTest;
    el.shadowItems = list;
    await el.updateComplete;
  }, labels);
}

/** The selected labels, the focused label, the labels with tabindex 0 and the native events seen on the host. */
async function read(): Promise<{ selected: string[]; focused: string | undefined; tabbable: string[]; events: string[] }> {
  return page.evaluate(() => {
    const el = document.getElementById('lb') as GlassListboxTest;
    const options = [...(el.shadowRoot?.querySelectorAll<HTMLElement>('[role="option"]') ?? []), ...el.querySelectorAll<HTMLElement>('[role="option"]')];
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return {
      selected: options.filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent!),
      focused: active && options.includes(active as HTMLElement) ? active.textContent! : undefined,
      tabbable: options.filter((o) => o.getAttribute('tabindex') === '0').map((o) => o.textContent!),
      events: el.events,
    };
  });
}

const option = (label: string) => page.locator('#lb [role="option"]', { hasText: new RegExp(`^${label}$`) });

test('importing the listbox module registers, listens and queries nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    listeners: window.__listenerCalls,
    dispatched: window.__dispatched,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [], dispatched: [] });
});

// Keyboard, single

test('keyboard single: Tab lands on the first option, arrows move focus and select, only one option is tabbable', async () => {
  await mount(listbox(FRUIT, '', { disabled: ['Blueberry'] }));
  await page.keyboard.press('Tab');
  expect(await read()).toEqual({ selected: [], focused: 'Apple', tabbable: ['Apple'], events: [] });
  await page.keyboard.press('ArrowDown');
  let now = await read();
  expect(now.focused).toBe('Banana');
  expect(now.selected).toEqual(['Banana']);
  expect(now.tabbable).toEqual(['Banana']);
  // The disabled option is skipped.
  await page.keyboard.press('ArrowDown');
  expect((await read()).focused).toBe('Cherry');
  await page.keyboard.press('ArrowUp');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('End');
  expect((await read()).focused).toBe('Date');
  await page.keyboard.press('Home');
  now = await read();
  expect(now.focused).toBe('Apple');
  expect(now.selected).toEqual(['Apple']);
  // Five moves that changed the selection, each sends input then change.
  expect(now.events).toEqual(Array(5).fill(['input', 'change']).flat());
});

test('keyboard single: Tab lands on the selected option', async () => {
  await mount(listbox(FRUIT, '', { selected: ['Cherry'] }));
  expect((await read()).tabbable).toEqual(['Cherry']);
  await page.keyboard.press('Tab');
  expect((await read()).focused).toBe('Cherry');
});

test('keyboard single: Space and Enter select the focused option, once', async () => {
  await mount(listbox(FRUIT));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  let now = await read();
  expect(now.selected).toEqual(['Apple']);
  expect(now.events).toEqual(['input', 'change']);
  await page.keyboard.press('Enter');
  now = await read();
  expect(now.selected).toEqual(['Apple']);
  expect(now.events).toEqual(['input', 'change']);
});

test('keyboard single: wrap off stops at the ends, wrap on goes around', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry']));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowUp');
  // Focus stays and the focused option is selected, because selection follows focus. One change only.
  expect((await read()).focused).toBe('Apple');
  expect((await read()).events).toEqual(['input', 'change']);
  await page.keyboard.press('ArrowUp');
  expect((await read()).events).toEqual(['input', 'change']);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  expect((await read()).focused).toBe('Cherry');
  await page.evaluate(() => ((document.getElementById('lb') as GlassListboxTest).wrap = true));
  await page.keyboard.press('ArrowDown');
  expect((await read()).focused).toBe('Apple');
  await page.keyboard.press('ArrowUp');
  expect((await read()).focused).toBe('Cherry');
});

// Keyboard, multiple

test('keyboard multiple: Space toggles, arrows only move, Shift+Arrow toggles the new option', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date', 'Elder'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  expect((await read()).selected).toEqual(['Apple']);
  await page.keyboard.press('ArrowDown');
  let now = await read();
  expect(now.focused).toBe('Banana');
  expect(now.selected).toEqual(['Apple']);
  await page.keyboard.press('Shift+ArrowDown');
  now = await read();
  expect(now.focused).toBe('Cherry');
  expect(now.selected).toEqual(['Apple', 'Cherry']);
  await page.keyboard.press('Space');
  expect((await read()).selected).toEqual(['Apple']);
  // Three changes, input then change each time.
  expect((await read()).events).toEqual(Array(3).fill(['input', 'change']).flat());
});

test('keyboard multiple: Shift+Space selects the range from the anchor', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date', 'Elder'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+Space');
  const now = await read();
  expect(now.selected).toEqual(['Banana', 'Cherry', 'Date']);
  expect(now.focused).toBe('Date');
});

test('keyboard multiple: primary+A selects all, again deselects all', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ControlOrMeta+a');
  expect((await read()).selected).toEqual(['Apple', 'Banana', 'Cherry']);
  await page.keyboard.press('ControlOrMeta+a');
  const now = await read();
  expect(now.selected).toEqual([]);
  expect(now.events).toEqual(Array(2).fill(['input', 'change']).flat());
});

test('keyboard multiple: primary+Shift+End selects to the last, primary+Arrow moves without selecting', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ControlOrMeta+Shift+End');
  let now = await read();
  expect(now.selected).toEqual(['Banana', 'Cherry', 'Date']);
  expect(now.focused).toBe('Date');
  const events = now.events.length;
  await page.keyboard.press('ControlOrMeta+ArrowUp');
  now = await read();
  expect(now.focused).toBe('Cherry');
  expect(now.selected).toEqual(['Banana', 'Cherry', 'Date']);
  expect(now.events.length).toBe(events);
  await page.keyboard.press('ControlOrMeta+Shift+Home');
  expect((await read()).selected).toEqual(['Apple', 'Banana', 'Cherry', 'Date']);
});

test('keyboard multiple: Shift+Arrow at an end with wrap off does nothing', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  let now = await read();
  expect(now.focused).toBe('Cherry');
  expect(now.selected).toEqual([]);
  expect(now.events).toEqual([]);
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowUp');
  now = await read();
  expect(now.selected).toEqual([]);
  expect(now.events).toEqual([]);
});

// Direction

test('orientation: horizontal uses left and right, vertical arrows do nothing', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'orientation="horizontal"'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  expect((await read()).focused).toBe('Apple');
  await page.keyboard.press('ArrowRight');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('ArrowLeft');
  expect((await read()).focused).toBe('Apple');
});

test('orientation: in a right-to-left ancestor ArrowLeft is next', async () => {
  await mount(`<div dir="rtl">${listbox(['Apple', 'Banana', 'Cherry'], 'orientation="horizontal"')}</div>`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowLeft');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('ArrowRight');
  expect((await read()).focused).toBe('Apple');
});

test('orientation: both accepts all four arrows', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date'], 'orientation="both"'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('ArrowRight');
  expect((await read()).focused).toBe('Cherry');
  await page.keyboard.press('ArrowUp');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('ArrowLeft');
  expect((await read()).focused).toBe('Apple');
});

// Shadow DOM options

test('shadow options: arrows, selection and click work like slotted options', async () => {
  await mountShadow(['Apple', 'Banana', 'Cherry']);
  await page.keyboard.press('Tab');
  expect((await read()).focused).toBe('Apple');
  await page.keyboard.press('ArrowDown');
  let now = await read();
  expect(now.focused).toBe('Banana');
  expect(now.selected).toEqual(['Banana']);
  expect(now.tabbable).toEqual(['Banana']);
  await option('Cherry').click();
  now = await read();
  expect(now.selected).toEqual(['Cherry']);
  expect(now.focused).toBe('Cherry');
  expect(now.events).toEqual(['input', 'change', 'input', 'change']);
});

// Pointer

test('pointer single: a click selects and sends one input and one change', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry']));
  await option('Banana').click();
  let now = await read();
  expect(now.selected).toEqual(['Banana']);
  expect(now.focused).toBe('Banana');
  expect(now.tabbable).toEqual(['Banana']);
  expect(now.events).toEqual(['input', 'change']);
  // Clicking the selected option again changes nothing.
  await option('Banana').click();
  now = await read();
  expect(now.events).toEqual(['input', 'change']);
});

test('pointer multiple: click replaces, primary+click toggles, Shift+click selects the range', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date', 'Elder'], 'multiple'));
  await option('Banana').click();
  expect((await read()).selected).toEqual(['Banana']);
  await option('Date').click({ modifiers: ['ControlOrMeta'] });
  expect((await read()).selected).toEqual(['Banana', 'Date']);
  await option('Banana').click({ modifiers: ['ControlOrMeta'] });
  expect((await read()).selected).toEqual(['Date']);
  await option('Apple').click();
  expect((await read()).selected).toEqual(['Apple']);
  await option('Cherry').click({ modifiers: ['Shift'] });
  expect((await read()).selected).toEqual(['Apple', 'Banana', 'Cherry']);
  expect((await read()).events).toEqual(Array(5).fill(['input', 'change']).flat());
});

test('pointer multiple: Shift+click ranges from the last selected option and keeps the anchor', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date', 'Elder'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await option('Date').click({ modifiers: ['Shift'] });
  let now = await read();
  expect(now.selected).toEqual(['Banana', 'Cherry', 'Date']);
  // The anchor is still Banana.
  await option('Elder').click({ modifiers: ['Shift'] });
  now = await read();
  expect(now.selected).toEqual(['Banana', 'Cherry', 'Date', 'Elder']);
});

test('pointer multiple: with nothing selected, Shift+click ranges from the option that was active', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date', 'Elder'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  expect((await read()).selected).toEqual([]);
  await option('Date').click({ modifiers: ['Shift'] });
  expect((await read()).selected).toEqual(['Banana', 'Cherry', 'Date']);
});

test('pointer multiple: a touch tap toggles', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple'));
  for (const label of ['Apple', 'Cherry']) {
    const box = (await option(label).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  }
  expect((await read()).selected).toEqual(['Apple', 'Cherry']);
  const box = (await option('Apple').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  expect((await read()).selected).toEqual(['Cherry']);
});

test('pointer: a click on a disabled option does nothing', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], '', { disabled: ['Banana'] }));
  // Playwright waits for an enabled target, and aria-disabled counts as disabled, so the click is forced.
  await option('Banana').click({ force: true });
  const now = await read();
  expect(now.selected).toEqual([]);
  expect(now.events).toEqual([]);
  expect(now.tabbable).toEqual(['Apple']);
});

test('pointer: a click on a disabled option keeps focus and the active option where they were', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple', { disabled: ['Banana'] }));
  await page.keyboard.press('Tab');
  await option('Banana').click({ force: true });
  let now = await read();
  expect(now.focused).toBe('Apple');
  expect(now.tabbable).toEqual(['Apple']);
  // Space acts on the option that is still focused.
  await page.keyboard.press('Space');
  now = await read();
  expect(now.selected).toEqual(['Apple']);
});

test('roving focus alone: arrows, Home and End move focus, disabled items are skipped, other keys are left alone', async () => {
  await page.evaluate(() => {
    window.glassListbox.define();
    document.body.innerHTML =
      '<glass-roving-test id="rv"><button>One</button><button aria-disabled="true">Two</button><button>Three</button></glass-roving-test>';
  });
  const state = () =>
    page.evaluate(() => {
      const buttons = [...document.querySelectorAll('#rv button')];
      return { focused: document.activeElement?.textContent, tabbable: buttons.filter((b) => b.getAttribute('tabindex') === '0').map((b) => b.textContent) };
    });
  await page.keyboard.press('Tab');
  expect(await state()).toEqual({ focused: 'One', tabbable: ['One'] });
  await page.keyboard.press('ArrowDown');
  expect((await state()).focused).toBe('Three');
  await page.keyboard.press('ArrowDown');
  expect((await state()).focused).toBe('Three');
  await page.keyboard.press('Home');
  expect((await state()).focused).toBe('One');
  await page.keyboard.press('End');
  expect(await state()).toEqual({ focused: 'Three', tabbable: ['Three'] });
  // A modified arrow is not handled.
  await page.keyboard.press('ControlOrMeta+ArrowUp');
  expect((await state()).focused).toBe('Three');
});

// Keys from other elements, IME, hidden options

test('keys from a filter input inside the listbox stay in the input', async () => {
  await mount(
    `<glass-listbox-test id="lb" multiple><input id="filter" aria-label="Filter"><div role="option">Apple</div><div role="option">Banana</div><div role="option">Cherry</div></glass-listbox-test>`,
  );
  await page.locator('#filter').focus();
  await page.keyboard.type('b a');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+a');
  const now = await page.evaluate(() => ({
    value: (document.getElementById('filter') as HTMLInputElement).value,
    inInput: document.activeElement?.id === 'filter',
    selected: [...document.querySelectorAll('#lb [role="option"][aria-selected="true"]')].length,
    // Select all inside the input selects its text.
    selection: (document.getElementById('filter') as HTMLInputElement).selectionEnd! - (document.getElementById('filter') as HTMLInputElement).selectionStart!,
  }));
  expect(now).toEqual({ value: 'b a', inInput: true, selected: 0, selection: 3 });
});

test('keys during IME composition never navigate, search or select', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple'));
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    const focused = document.activeElement!;
    for (const init of [{ key: 'b' }, { key: 'ArrowDown' }, { key: ' ' }, { key: 'Enter' }, { key: 'b', keyCode: 229 }]) {
      const composing = init.keyCode === 229 ? {} : { isComposing: true };
      focused.dispatchEvent(new KeyboardEvent('keydown', { ...init, ...composing, bubbles: true, composed: true, cancelable: true }));
    }
  });
  const now = await read();
  expect(now.focused).toBe('Apple');
  expect(now.selected).toEqual([]);
  expect(now.events).toEqual([]);
});

test('hidden options are skipped by Tab, arrows and typeahead', async () => {
  await mount(
    `<glass-listbox-test id="lb"><div role="option" hidden>Apple</div><div role="option">Avocado</div><div role="option">Banana</div></glass-listbox-test>`,
  );
  expect((await read()).tabbable).toEqual(['Avocado']);
  await page.keyboard.press('Tab');
  expect((await read()).focused).toBe('Avocado');
  await page.keyboard.press('ArrowUp');
  expect((await read()).focused).toBe('Avocado');
  await page.keyboard.press('a');
  expect((await read()).focused).toBe('Avocado');
  await page.keyboard.press('Home');
  expect((await read()).focused).toBe('Avocado');
});

test('inert options are skipped', async () => {
  await mount(`<glass-listbox-test id="lb"><div role="option" inert>Apple</div><div role="option">Banana</div></glass-listbox-test>`);
  expect((await read()).tabbable).toEqual(['Banana']);
});

test('options that are not rendered are skipped', async () => {
  await mount(`<glass-listbox-test id="lb"><div role="option" style="display:none">Apple</div><div role="option">Banana</div></glass-listbox-test>`);
  expect((await read()).tabbable).toEqual(['Banana']);
});

test('a move continues from the last known position when the active option is no longer usable', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date']));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  // Style changes are not observed, so no resync has run when the move starts.
  const moved = await page.evaluate(() => {
    const el = document.getElementById('lb') as GlassListboxTest;
    const banana = el.children[1] as HTMLElement;
    banana.style.display = 'none';
    return [el.listbox.roving.move('next')?.textContent, el.listbox.roving.move('previous')?.textContent];
  });
  expect(moved).toEqual(['Cherry', 'Apple']);
});

test('removing the focused option moves focus to the nearest option', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry', 'Date']));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.remove());
  await page.waitForFunction(() => document.activeElement?.textContent === 'Cherry');
  expect((await read()).tabbable).toEqual(['Cherry']);
});

test('disabling the focused option moves focus to the nearest option', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry']));
  await page.keyboard.press('Tab');
  await page.keyboard.press('End');
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(3)')!.setAttribute('aria-disabled', 'true'));
  await page.waitForFunction(() => document.activeElement?.textContent === 'Banana');
  expect((await read()).tabbable).toEqual(['Banana']);
});

test('an option that becomes hidden or enabled again is picked up without a call', async () => {
  await mount(listbox(['Apple', 'Banana'], '', { disabled: ['Apple'] }));
  expect((await read()).tabbable).toEqual(['Banana']);
  await page.evaluate(() => document.querySelector('#lb [role="option"]')!.removeAttribute('aria-disabled'));
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.setAttribute('hidden', ''));
  await page.waitForFunction(() => document.querySelector('#lb [role="option"]')!.getAttribute('tabindex') === '0');
  expect((await read()).tabbable).toEqual(['Apple']);
});

// PageUp and PageDown

const ITEMS = Array.from({ length: 20 }, (_, i) => `Item${i}`);

test('PageDown and PageUp move by the options that fit the scroll area and clamp at the ends', async () => {
  await mount(listbox(ITEMS));
  await page.evaluate(() => {
    const el = document.getElementById('lb') as HTMLElement;
    el.style.cssText = 'height:100px;overflow:auto';
    for (const o of el.children) (o as HTMLElement).style.cssText = 'flex:none;height:25px;box-sizing:border-box;padding:0';
  });
  // Firefox puts a scrollable container in the Tab order, so focus the first option directly.
  await option('Item0').focus();
  await page.keyboard.press('PageDown');
  expect((await read()).focused).toBe('Item4');
  await page.keyboard.press('PageDown');
  // Scrolling the first page into view can leave a partly hidden option at the top, so the step is three or four.
  expect(['Item7', 'Item8']).toContain((await read()).focused ?? '');
  await page.keyboard.press('End');
  await page.keyboard.press('PageDown');
  expect((await read()).focused).toBe('Item19');
  await page.keyboard.press('PageUp');
  expect((await read()).focused).toBe('Item15');
  await page.keyboard.press('Home');
  await page.keyboard.press('PageUp');
  expect((await read()).focused).toBe('Item0');
});

test('PageDown moves by ten when there is no scroll area', async () => {
  await mount(listbox(ITEMS));
  await page.keyboard.press('Tab');
  await page.keyboard.press('PageDown');
  expect((await read()).focused).toBe('Item10');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  expect((await read()).focused).toBe('Item19');
});

test('Shift+PageDown and Shift+PageUp extend the selection in a multiple listbox', async () => {
  await mount(listbox(ITEMS, 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+PageDown');
  let now = await read();
  expect(now.focused).toBe('Item11');
  expect(now.selected).toEqual(ITEMS.slice(1, 12));
  await page.keyboard.press('Shift+PageUp');
  now = await read();
  expect(now.focused).toBe('Item1');
  expect(now.selected).toEqual(['Item1']);
});

test('PageDown finds a scroll area inside the shadow root of the listbox', async () => {
  await mount(listbox(ITEMS, 'scroller'));
  await page.evaluate(() => {
    for (const o of document.getElementById('lb')!.children) (o as HTMLElement).style.cssText = 'flex:none;height:25px;box-sizing:border-box;padding:0';
  });
  await option('Item0').focus();
  await page.keyboard.press('PageDown');
  expect((await read()).focused).toBe('Item4');
});

test('a standalone roving group leaves PageDown and PageUp to the page', async () => {
  await page.evaluate(() => {
    window.glassListbox.define();
    document.body.innerHTML = '<glass-roving-test id="rv"><button>One</button><button>Two</button><button>Three</button></glass-roving-test>';
  });
  await page.keyboard.press('Tab');
  // The document listener runs after the group's own listener, so it sees whether the key was prevented.
  await page.evaluate(() => {
    const seen: boolean[] = [];
    (window as unknown as { __seen: boolean[] }).__seen = seen;
    document.addEventListener('keydown', (event) => seen.push(event.defaultPrevented));
  });
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageUp');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('One');
  expect(await page.evaluate(() => (window as unknown as { __seen: boolean[] }).__seen)).toEqual([false, false]);
});

test('an inert wrapper above the listbox does not take its Tab stop for good', async () => {
  await mount(`<div id="wrap" inert>${listbox(['Apple', 'Banana'])}</div>`);
  await page.evaluate(() => document.getElementById('wrap')!.removeAttribute('inert'));
  await page.keyboard.press('Tab');
  expect((await read()).focused).toBe('Apple');
});

test('removing or disabling the option when the listbox has no focus leaves focus where it was', async () => {
  await mount(`<button id="other">Other</button>${listbox(['Apple', 'Banana', 'Cherry'])}`);
  await page.locator('#other').focus();
  await page.evaluate(() => document.querySelector('#lb [role="option"]')!.setAttribute('aria-disabled', 'true'));
  await page.waitForFunction(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.getAttribute('tabindex') === '0');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('other');
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.remove());
  await page.waitForFunction(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.getAttribute('tabindex') === '0');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('other');
});

test('a listbox that lost focus does not take it back when its focused option is removed or disabled', async () => {
  await mount(`<button id="other">Other</button>${listbox(['Apple', 'Banana', 'Cherry', 'Date'])}`);
  const activeId = () => page.evaluate(() => document.activeElement?.id);
  await option('Banana').focus();
  await page.locator('#other').focus();
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.remove());
  await page.waitForFunction(() => document.querySelector('#lb [role="option"]:nth-child(2)')!.getAttribute('tabindex') === '0');
  expect(await activeId()).toBe('other');
  await option('Date').focus();
  await page.locator('#other').focus();
  await page.evaluate(() => document.querySelector('#lb [role="option"]:nth-child(3)')!.setAttribute('aria-disabled', 'true'));
  await page.waitForFunction(() => document.querySelector('#lb [role="option"]:nth-child(3)')!.getAttribute('tabindex') === '-1');
  expect(await activeId()).toBe('other');
});

test('PageDown in a single listbox selects the option it lands on', async () => {
  await mount(listbox(ITEMS));
  await page.keyboard.press('Tab');
  await page.keyboard.press('PageDown');
  expect((await read()).selected).toEqual(['Item10']);
});

// Typeahead

test('typeahead: a letter jumps to the first match, more letters narrow the search', async () => {
  await mount(listbox());
  await page.keyboard.press('Tab');
  await page.keyboard.press('c');
  let now = await read();
  expect(now.focused).toBe('Cherry');
  expect(now.selected).toEqual(['Cherry']);
  await page.keyboard.type('hes');
  now = await read();
  expect(now.focused).toBe('Chestnut');
  expect(now.selected).toEqual(['Chestnut']);
});

test('typeahead: the same letter again cycles through the matches', async () => {
  await mount(listbox());
  await page.keyboard.press('Tab');
  await page.keyboard.press('b');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('b');
  expect((await read()).focused).toBe('Blueberry');
  await page.keyboard.press('b');
  expect((await read()).focused).toBe('Banana');
});

test('typeahead: after the timeout a new search starts', async () => {
  await mount(listbox());
  await page.keyboard.press('Tab');
  await page.keyboard.press('c');
  expect((await read()).focused).toBe('Cherry');
  await page.waitForTimeout(1150);
  // A search that kept "c" would look for "cd" and find nothing.
  await page.keyboard.press('d');
  expect((await read()).focused).toBe('Date');
});

test('typeahead: Space during a search does not toggle, after the pause it does', async () => {
  await mount(listbox(FRUIT, 'multiple'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('b');
  expect((await read()).focused).toBe('Banana');
  await page.keyboard.press('Space');
  expect((await read()).selected).toEqual([]);
  await page.waitForTimeout(1150);
  await page.keyboard.press('Space');
  expect((await read()).selected).toEqual(['Banana']);
});

// Programmatic

test('select() sets the selection and fires no input or change', async () => {
  await mount(listbox(['Apple', 'Banana', 'Cherry'], 'multiple'));
  const result = await page.evaluate(() => {
    const el = document.getElementById('lb') as GlassListboxTest;
    const items = [...el.children] as HTMLElement[];
    el.listbox.select([items[1]!, items[2]!]);
    return { selected: el.listbox.selected.map((i) => i.textContent), events: el.events, dispatched: window.__dispatched };
  });
  expect(result).toEqual({ selected: ['Banana', 'Cherry'], events: [], dispatched: [] });
  expect((await read()).tabbable).toEqual(['Banana']);
});

// Invokers

const KNOWN = ['input', 'change'];

test('invoker: a button with commandfor and a custom command opens the target by click and by keyboard', async () => {
  await mount(
    `<button id="open" commandfor="t" command="--open">Open</button>
     <button id="close" commandfor="t" command="--close">Close</button>
     <glass-command-test id="t">Target</glass-command-test>`,
  );
  const target = () => page.evaluate(() => (document.getElementById('t') as GlassCommandTest).open);
  await page.click('#open');
  expect(await target()).toBe(true);
  expect(await page.evaluate(() => document.getElementById('t')!.matches(':state(open)'))).toBe(true);
  await page.focus('#close');
  await page.keyboard.press('Enter');
  expect(await target()).toBe(false);
  await page.focus('#open');
  await page.keyboard.press('Space');
  expect(await target()).toBe(true);
  expect(await page.evaluate(() => (document.getElementById('t') as GlassCommandTest).received)).toEqual(['--open', '--close', '--open']);
  const dispatched = await page.evaluate(() => window.__dispatched);
  expect(dispatched.filter((type) => type.endsWith(':custom'))).toEqual([]);
  expect(dispatched.filter((type) => !KNOWN.includes(type))).toEqual([]);
});

test('invoker: show-popover opens a native popover with no library code', async () => {
  await mount(`<button id="b" commandfor="p" command="show-popover">Show</button><div id="p" popover>Hello</div>`);
  await page.click('#b');
  expect(await page.evaluate(() => document.getElementById('p')!.matches(':popover-open'))).toBe(true);
  expect(await page.evaluate(() => window.__dispatched)).toEqual([]);
});

test('invoker: setInvoker reaches a target across a shadow boundary', async () => {
  await mount(`<glass-command-test id="t">Target</glass-command-test><div id="host"></div>`);
  await page.evaluate(() => {
    const host = document.getElementById('host')!;
    const button = document.createElement('button');
    button.id = 'inner';
    button.textContent = 'Open';
    host.attachShadow({ mode: 'open' }).append(button);
    window.glassListbox.setInvoker(button, document.getElementById('t'), '--open');
  });
  await page.click('#inner');
  expect(await page.evaluate(() => (document.getElementById('t') as GlassCommandTest).open)).toBe(true);
  expect(await page.evaluate(() => window.__dispatched.filter((type) => type.endsWith(':custom')))).toEqual([]);
});

// Axe

test('axe is clean on single, multiple and horizontal listboxes', async () => {
  await mount(
    `<main>
       <h1>Test page</h1>
       <glass-listbox-test id="lb">${'<div role="option">One</div><div role="option" aria-selected="true">Two</div>'}</glass-listbox-test>
       <glass-listbox-test multiple>${'<div role="option" aria-selected="true">Three</div><div role="option" aria-disabled="true">Four</div>'}</glass-listbox-test>
       <glass-listbox-test orientation="horizontal">${'<div role="option">Five</div><div role="option">Six</div>'}</glass-listbox-test>
     </main>`,
  );
  await page.evaluate(() => {
    // The page rules are not the subject of this test.
    document.documentElement.lang = 'en';
    document.title = 'listbox test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
