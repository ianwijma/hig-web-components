// The menu trigger helper (S19, interaction/menu-trigger.ts) in a real browser: the three open paths, their opt-outs, delegation with
// `targets`, `canOpen`, the protection styles and a trigger that is rendered later. The quick actions test covers the whole menu.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, beforeAll, expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext | undefined;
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
      lib: { entry: fileURLToPath(new URL('./menu-trigger-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 30000);

afterAll(async () => {
  await context?.close();
  await browser?.close();
});

/** Runs a test on a fresh page. */
function test(name: string, run: () => Promise<void>): void {
  bunTest(
    name,
    async () => {
      await context?.close();
      context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
      page = await context.newPage();
      await page.goto('about:blank');
      await page.addScriptTag({ content: code });
      await run();
    },
    30_000,
  );
}

async function mount(html: string): Promise<void> {
  await page.evaluate((markup) => {
    window.glassMenuTrigger.defineAll();
    document.body.innerHTML = markup;
  }, html);
}

const opens = (): Promise<{ id: string; reason: string; x: number; y: number }[]> => page.evaluate(() => window.__opens);

/** Records whether the last `contextmenu` event of the page was cancelled once every listener ran. */
async function watchContextMenu(): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { cancelled: boolean | null };
    w.cancelled = null;
    // Last in the bubble phase on the window: after the helper's listener on the trigger.
    window.addEventListener('contextmenu', (event) => void (w.cancelled = event.defaultPrevented));
  });
}
const cancelled = (): Promise<boolean | null> => page.evaluate(() => (window as unknown as { cancelled: boolean | null }).cancelled);

/** A delegation root with a header that is not a target, two rows, and a field in the second row. */
const LIST = `
  <ul id="list" style="margin:40px;padding:0;list-style:none;width:300px">
    <li id="head" style="height:30px">Header</li>
    <li id="row1" class="row" tabindex="0" style="height:40px"><span id="inner1">One</span></li>
    <li id="row2" class="row" tabindex="0" style="height:40px"><span id="inner2">Two</span> <input id="field" aria-label="Field"></li>
  </ul>`;

/** Holds the mouse on an element longer than the 500 ms of a long press. */
async function hold(selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
}

test('without targets the bound element is the trigger: a right click reports the pointer position and cancels the browser menu', async () => {
  await mount(`<button id="btn" style="margin:100px">Press</button><glass-trigger-host for="btn"></glass-trigger-host>`);
  const box = (await page.locator('#btn').boundingBox())!;
  await watchContextMenu();
  await page.mouse.click(box.x + 10, box.y + 5, { button: 'right' });
  const [open] = await opens();
  expect(open).toEqual({ id: 'btn', reason: 'pointer', x: Math.round(box.x + 10), y: Math.round(box.y + 5) });
  expect(await cancelled()).toBe(true);
});

test('a host that does not open keeps the browser menu and the key', async () => {
  await mount(`<button id="btn" style="margin:100px">Press</button><glass-trigger-host for="btn" stays-closed></glass-trigger-host>`);
  await watchContextMenu();
  await page.click('#btn', { button: 'right' });
  expect(await opens()).toHaveLength(1);
  expect(await cancelled()).toBe(false);
  const prevented = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
    document.getElementById('btn')!.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(await opens()).toHaveLength(2);
  expect(prevented).toBe(false);
});

test('targets: the row that was hit becomes the trigger, also when a child of it was hit; a hit outside every row opens nothing and keeps the browser menu', async () => {
  await mount(`${LIST}<glass-trigger-host for="list" targets=".row"></glass-trigger-host>`);
  await page.click('#inner2', { button: 'right' });
  await page.click('#row1', { button: 'right', position: { x: 5, y: 5 } });
  expect((await opens()).map((open) => [open.id, open.reason])).toEqual([
    ['row2', 'pointer'],
    ['row1', 'pointer'],
  ]);
  // The header is inside the list but is no target: nothing opens, and the event is not cancelled.
  await watchContextMenu();
  await page.click('#head', { button: 'right' });
  expect(await opens()).toHaveLength(2);
  expect(await cancelled()).toBe(false);
});

test('targets: Shift+F10 and the ContextMenu key on a focused row open it with that row as the trigger, and the centre of the row as the position', async () => {
  await mount(`${LIST}<glass-trigger-host for="list" targets=".row"></glass-trigger-host>`);
  await page.focus('#row2');
  await page.keyboard.press('Shift+F10');
  await page.focus('#row1');
  await page.keyboard.press('ContextMenu');
  const list = await opens();
  expect(list.map((open) => [open.id, open.reason])).toEqual([
    ['row2', 'keyboard'],
    ['row1', 'keyboard'],
  ]);
  const row = (await page.locator('#row1').boundingBox())!;
  expect(list[1]).toMatchObject({ x: Math.round(row.x + row.width / 2), y: Math.round(row.y + row.height / 2) });
});

test("keyboard: a key from a field inside the trigger is the field's own", async () => {
  // The contextmenu path is off: the browser also fires a `contextmenu` event for Shift+F10 in a field, which is that path's
  // business (a host that wants the browser menu in fields refuses it in `canOpen`, where the event is its second argument).
  await mount(`${LIST}<glass-trigger-host for="list" targets=".row" no-context-menu></glass-trigger-host>`);
  await page.focus('#field');
  await page.keyboard.press('Shift+F10');
  expect(await opens()).toEqual([]);
});

test('a long press opens it with reason long-press, and a short press does not', async () => {
  await mount(`<button id="btn" style="margin:100px">Press</button><glass-trigger-host for="btn"></glass-trigger-host>`);
  await page.click('#btn');
  expect(await opens()).toEqual([]);
  await hold('#btn');
  const [open] = await opens();
  expect(open).toMatchObject({ id: 'btn', reason: 'long-press' });
});

test('targets: a long press on a child of a row opens it for that row', async () => {
  await mount(`${LIST}<glass-trigger-host for="list" targets=".row"></glass-trigger-host>`);
  await hold('#inner1');
  expect((await opens()).map((open) => [open.id, open.reason])).toEqual([['row1', 'long-press']]);
});

test('opt-out: without long press a held press opens nothing, and without protection the trigger keeps its own styles', async () => {
  await mount(`<button id="btn" style="margin:100px;user-select:text">Press</button><glass-trigger-host for="btn" no-long-press no-protect></glass-trigger-host>`);
  await hold('#btn');
  expect(await opens()).toEqual([]);
  expect(await page.evaluate(() => document.getElementById('btn')!.style.getPropertyValue('user-select'))).toBe('text');
  // The other paths still work.
  await page.click('#btn', { button: 'right' });
  expect((await opens()).map((open) => open.reason)).toEqual(['pointer']);
});

test('opt-out: without the contextmenu path the browser menu stays, without the keyboard path Shift+F10 does nothing', async () => {
  await mount(`<button id="btn" style="margin:100px">Press</button><glass-trigger-host for="btn" no-context-menu no-keyboard></glass-trigger-host>`);
  await watchContextMenu();
  await page.click('#btn', { button: 'right' });
  await page.focus('#btn');
  await page.keyboard.press('Shift+F10');
  expect(await opens()).toEqual([]);
  expect(await cancelled()).toBe(false);
});

test('canOpen: a refusal opens nothing and leaves the event alone, per trigger', async () => {
  await mount(`${LIST}<glass-trigger-host for="list" targets=".row"></glass-trigger-host>`);
  await page.evaluate(() => document.getElementById('row1')!.setAttribute('data-nope', ''));
  await watchContextMenu();
  await page.click('#row1', { button: 'right', position: { x: 5, y: 5 } });
  expect(await opens()).toEqual([]);
  expect(await cancelled()).toBe(false);
  await page.click('#row2', { button: 'right', position: { x: 5, y: 5 } });
  expect((await opens()).map((open) => open.id)).toEqual(['row2']);
});

test('protection: the bound element gets the callout and selection styles, and the earlier inline values come back on disconnect', async () => {
  await mount(`<button id="btn" style="margin:100px;user-select:text">Press</button><glass-trigger-host for="btn"></glass-trigger-host>`);
  const read = () => page.evaluate(() => document.getElementById('btn')!.style.getPropertyValue('user-select'));
  expect(await read()).toBe('none');
  await page.evaluate(() => document.querySelector('glass-trigger-host')!.remove());
  expect(await read()).toBe('text');
});

test('a trigger rendered later is bound, and a replaced one loses its protection', async () => {
  await mount(`<glass-trigger-host for="late"></glass-trigger-host>`);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<button id="late" style="margin:100px">Late</button>');
  });
  await page.waitForFunction(() => document.getElementById('late')!.style.getPropertyValue('user-select') === 'none');
  await page.click('#late', { button: 'right' });
  expect((await opens()).map((open) => open.id)).toEqual(['late']);
  // The element is replaced under the same id: the old one is free again, the new one is bound.
  await page.evaluate(() => {
    document.getElementById('late')!.id = 'old';
    document.body.insertAdjacentHTML('beforeend', '<button id="late" style="margin:200px">New</button>');
  });
  await page.waitForFunction(() => document.getElementById('late')!.style.getPropertyValue('user-select') === 'none');
  expect(await page.evaluate(() => document.getElementById('old')!.style.getPropertyValue('user-select'))).toBe('');
});
