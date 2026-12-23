// Runs the grid focus controller in real Chromium (or the engine in BROWSER). Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassGridTest } from './grid-focus-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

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
      lib: { entry: fileURLToPath(new URL('./grid-focus-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

/** Opens a fresh page that counts what a side-effect-free import must not do. */
async function open(): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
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
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

const TEST_TIMEOUT_MS = 30_000;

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

/** Names 1..count; `disabled` lists the disabled ones. */
function cells(count: number, disabled: number[] = []): string {
  return Array.from({ length: count }, (_, i) => `<div role="gridcell"${disabled.includes(i + 1) ? ' aria-disabled="true"' : ''}>${i + 1}</div>`).join('');
}

/** Puts a grid on the page. `columns` is the CSS column count, `style` goes on the host. */
async function mount(count: number, { columns = 4, disabled = [], style = '', dir = '' }: { columns?: number; disabled?: number[]; style?: string; dir?: string } = {}): Promise<void> {
  const markup = `<glass-grid-test id="g" ${dir ? `dir="${dir}"` : ''} style="--columns:${columns};${style}">${cells(count, disabled)}</glass-grid-test>`;
  await page.evaluate((html) => {
    window.glassGrid.define();
    document.body.innerHTML = html;
  }, markup);
  await page.evaluate(() => (document.getElementById('g') as GlassGridTest).updateComplete);
  // The ResizeObserver reports once after the first layout.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function focused(): Promise<string | undefined> {
  return page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    const active = document.activeElement;
    return active && active.parentElement === el ? active.textContent! : undefined;
  });
}

async function tabbable(): Promise<string[]> {
  return page.evaluate(() => [...document.querySelectorAll('#g [role="gridcell"]')].filter((c) => c.getAttribute('tabindex') === '0').map((c) => c.textContent!));
}

/** Focuses a cell by its label. */
async function focus(label: string): Promise<void> {
  await page.evaluate((text) => {
    const el = document.getElementById('g') as GlassGridTest;
    el.grid.focusItem([...el.children].find((c) => c.textContent === text) as HTMLElement);
  }, label);
}

/** Presses keys one after the other and returns the label focused after each. */
async function press(...keys: string[]): Promise<(string | undefined)[]> {
  const seen: (string | undefined)[] = [];
  for (const key of keys) {
    await page.keyboard.press(key);
    seen.push(await focused());
  }
  return seen;
}

test('importing the grid focus module registers, listens and queries nothing', async () => {
  const counts = await page.evaluate(() => ({ define: window.__defineCalls, matchMedia: window.__matchMediaCalls, listeners: window.__listenerCalls }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [] });
});

test('columns are measured from the layout and rows() groups the items', async () => {
  await mount(10, { columns: 4 });
  const result = await page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    return { columns: el.grid.columnCount, rows: el.grid.rows().map((row) => row.map((item) => item.textContent)) };
  });
  expect(result.columns).toBe(4);
  expect(result.rows).toEqual([['1', '2', '3', '4'], ['5', '6', '7', '8'], ['9', '10']]);
});

test('one Tab stop: Tab lands on the first item, Tab again leaves the grid', async () => {
  await mount(8);
  expect(await tabbable()).toEqual(['1']);
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('1');
  await page.keyboard.press('Tab');
  expect(await focused()).toBeUndefined();
});

test('arrows move by cell and by column, and stop at the edges (no wrap)', async () => {
  await mount(12, { columns: 4 });
  await page.keyboard.press('Tab');
  expect(await press('ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp')).toEqual(['2', '6', '5', '1']);
  // Edges: left at the row start, up at the first row stay.
  expect(await press('ArrowLeft', 'ArrowUp')).toEqual(['1', '1']);
  await focus('4');
  // Right at the row end does not go to the next row.
  expect(await press('ArrowRight')).toEqual(['4']);
  await focus('12');
  expect(await press('ArrowDown', 'ArrowRight')).toEqual(['12', '12']);
  expect(await tabbable()).toEqual(['12']);
});

test('Home and End go to the row ends, Ctrl+Home and Ctrl+End to the first and last item', async () => {
  await mount(12, { columns: 4 });
  await focus('7');
  expect(await press('Home', 'End')).toEqual(['5', '8']);
  expect(await press('Control+Home', 'Control+End')).toEqual(['1', '12']);
});

test('a ragged last row: Down from a column beyond its length goes to its last item', async () => {
  await mount(10, { columns: 4 });
  await focus('4');
  // Row 3 has two items (9, 10): column 4 is past the end.
  expect(await press('ArrowDown', 'ArrowDown')).toEqual(['8', '10']);
  // Up goes by the column of item 10 (the second), not the one the move started from.
  expect(await press('ArrowUp')).toEqual(['6']);
  await focus('1');
  expect(await press('ArrowDown', 'ArrowDown')).toEqual(['5', '9']);
});

test('disabled items are skipped for focus but stay in the rows', async () => {
  await mount(12, { columns: 4, disabled: [2, 6, 10] });
  await focus('1');
  // Right skips 2.
  expect(await press('ArrowRight')).toEqual(['3']);
  await focus('1');
  expect(await press('ArrowDown', 'ArrowDown')).toEqual(['5', '9']);
  // The disabled items still count: 4 columns and 12 items.
  const counted = await page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    return { columns: el.grid.columnCount, items: el.grid.rows().flat().length };
  });
  expect(counted).toEqual({ columns: 4, items: 12 });
});

test('Up and Down pass a disabled cell in the same direction', async () => {
  await mount(16, { columns: 4, disabled: [5] });
  await focus('1');
  // Row 2 is disabled in column 1: Down goes on to row 3.
  expect(await press('ArrowDown')).toEqual(['9']);
  expect(await press('ArrowUp')).toEqual(['1']);
  // Nothing usable beyond: stay.
  await mount(12, { columns: 4, disabled: [5, 9] });
  await focus('1');
  expect(await press('ArrowDown')).toEqual(['1']);
});

test('a move onto only disabled items stays where it is', async () => {
  await mount(8, { columns: 4, disabled: [5, 6, 7, 8] });
  await focus('2');
  expect(await press('ArrowDown', 'End')).toEqual(['2', '4']);
});

test('PageDown and PageUp move by the visible rows, and by the fallback without a scroll area', async () => {
  // 40 items in 4 columns = 10 rows of 40px + 4px gap. A scroller of 130px shows 3 rows fully.
  await mount(40, { columns: 4, style: 'height:130px;overflow:auto' });
  await focus('1');
  expect(await press('PageDown')).toEqual(['13']);
  expect(await press('PageUp')).toEqual(['1']);
  await focus('1');
  expect(await press('PageDown', 'PageDown', 'PageDown', 'PageDown')).toEqual(['13', '25', '37', '37']);
});

test('PageDown without a scroll area moves by the fallback of 10 rows, clamped at the last row', async () => {
  await mount(24, { columns: 4 });
  await focus('2');
  expect(await press('PageDown')).toEqual(['22']);
  expect(await press('PageUp')).toEqual(['2']);
});

test('RTL: Left and Right are flipped, Up and Down are not', async () => {
  await mount(8, { columns: 4, dir: 'rtl' });
  await page.keyboard.press('Tab');
  expect(await press('ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp')).toEqual(['2', '6', '5', '1']);
  expect(await press('End', 'Home')).toEqual(['4', '1']);
});

test('the columns are measured again when the host resizes, and onRowsChange reports the new rows', async () => {
  await mount(6, { columns: 3 });
  await page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    el.rowChanges = [];
    el.style.setProperty('--columns', '2');
  });
  // The host did not change its size: the rows are measured again on `refresh()`.
  const before = await page.evaluate(() => (document.getElementById('g') as GlassGridTest).grid.columnCount);
  expect(before).toBe(3);
  await page.evaluate(() => (document.getElementById('g') as GlassGridTest).grid.refresh());
  const after = await page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    return { columns: el.grid.columnCount, changes: el.rowChanges };
  });
  expect(after.columns).toBe(2);
  expect(after.changes).toEqual([[['1', '2'], ['3', '4'], ['5', '6']]]);
  // A resize of the host reports without a call.
  await page.evaluate(() => {
    const el = document.getElementById('g') as GlassGridTest;
    el.rowChanges = [];
    el.style.setProperty('--columns', '3');
    el.style.width = '300px';
  });
  await page.waitForFunction(() => (document.getElementById('g') as GlassGridTest).rowChanges.length > 0);
  expect(await page.evaluate(() => (document.getElementById('g') as GlassGridTest).grid.columnCount)).toBe(3);
});

test('onRowsChange fires when items are added, and not when nothing changed', async () => {
  await mount(4, { columns: 4 });
  const changes = await page.evaluate(async () => {
    const el = document.getElementById('g') as GlassGridTest;
    el.rowChanges = [];
    el.grid.refresh();
    const same = el.rowChanges.length;
    const cell = document.createElement('div');
    cell.setAttribute('role', 'gridcell');
    cell.textContent = '5';
    el.append(cell);
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { same, after: el.rowChanges.at(-1) };
  });
  expect(changes.same).toBe(0);
  expect(changes.after).toEqual([['1', '2', '3', '4'], ['5']]);
});

test('the key hook sees every key first and can take it; Alt and Meta keys do not navigate', async () => {
  await mount(8, { columns: 4 });
  await focus('1');
  expect(await press('Alt+ArrowRight')).toEqual(['1']);
  expect(await press('Meta+ArrowDown')).toEqual(['1']);
  expect(await press('ArrowRight')).toEqual(['2']);
  // The modifier keys themselves reach the hook too.
  const keys = await page.evaluate(() => (document.getElementById('g') as GlassGridTest).hookKeys);
  expect(keys.filter((key) => key.startsWith('Arrow'))).toEqual(['ArrowRight', 'ArrowDown', 'ArrowRight']);
});

test('removing the focused item moves focus to a usable item and keeps one Tab stop', async () => {
  await mount(8, { columns: 4 });
  await focus('5');
  await page.evaluate(() => document.querySelector('#g [role="gridcell"]:nth-child(5)')!.remove());
  await page.waitForFunction(() => document.querySelectorAll('#g [role="gridcell"][tabindex="0"]').length === 1);
  expect((await tabbable()).length).toBe(1);
  expect(await focused()).toBeDefined();
});

test('focusItem ignores a disabled item and focus moves with the Tab stop', async () => {
  await mount(8, { columns: 4, disabled: [3] });
  await focus('3');
  expect(await focused()).toBeUndefined();
  await focus('6');
  expect(await focused()).toBe('6');
  expect(await tabbable()).toEqual(['6']);
});
