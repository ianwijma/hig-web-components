// Touch hit area and keys of glass-switch and glass-button (G24b): a tap in the enlarged hit area counts, Enter does not press a switch.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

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
      lib: { entry: fileURLToPath(new URL('./touch-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  // Touch emulation: a coarse pointer, so the enlarged hit areas are on. Firefox has no `isMobile`.
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTouch.defineAll();
    document.body.innerHTML = `<div style="padding:60px">${m}</div>`;
    await Promise.all(
      [...document.querySelectorAll('glass-switch, glass-button')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Skips a test where the engine reports no coarse pointer (no touch emulation), so the hit areas are not enlarged. */
async function coarse(): Promise<boolean> {
  return page.evaluate(() => matchMedia('(pointer: coarse)').matches);
}

const SWITCH = '<glass-switch platform="ios" control-size="small"></glass-switch>';
const FORM = '<form id="f"><glass-button type="submit" platform="ios" control-size="small">Go</glass-button></form>';

async function box(selector: string) {
  return (await page.locator(selector).first().boundingBox())!;
}

const checked = (): Promise<boolean> => page.evaluate(() => (document.querySelector('glass-switch') as HTMLInputElement).checked);

/** Counts submits of the form, and stops them (the page must stay). */
function countSubmits(): Promise<void> {
  return page.evaluate(() => {
    (window as unknown as { submits: number }).submits = 0;
    document.getElementById('f')!.addEventListener('submit', (event) => {
      event.preventDefault();
      (window as unknown as { submits: number }).submits++;
    });
  });
}

const submits = (): Promise<number> => page.evaluate(() => (window as unknown as { submits: number }).submits);

test('switch: a tap 8px above the box, in the enlarged hit area, toggles it', async () => {
  await mount(SWITCH);
  if (!(await coarse())) return console.warn(`${engineName}: no coarse pointer, skipped`);
  const b = await box('glass-switch');
  await page.touchscreen.tap(b.x + b.width / 2, b.y - 8);
  expect(await checked()).toBe(true);
});

test('switch: a tap beyond the hit area does nothing', async () => {
  await mount(SWITCH);
  if (!(await coarse())) return console.warn(`${engineName}: no coarse pointer, skipped`);
  const b = await box('glass-switch');
  await page.touchscreen.tap(b.x + b.width / 2, b.y - 30);
  expect(await checked()).toBe(false);
});

test('button: a tap 5px above the box, in the enlarged hit area, submits the form', async () => {
  await mount(FORM);
  if (!(await coarse())) return console.warn(`${engineName}: no coarse pointer, skipped`);
  await countSubmits();
  const b = await box('glass-button');
  await page.touchscreen.tap(b.x + b.width / 2, b.y - 5);
  expect(await submits()).toBe(1);
});

test('button: a tap beyond the hit area submits nothing', async () => {
  await mount(FORM);
  if (!(await coarse())) return console.warn(`${engineName}: no coarse pointer, skipped`);
  await countSubmits();
  const b = await box('glass-button');
  await page.touchscreen.tap(b.x + b.width / 2, b.y - 30);
  expect(await submits()).toBe(0);
});

test('button: a mouse drag out of the box and release outside submits nothing', async () => {
  await mount(FORM);
  await countSubmits();
  const b = await box('glass-button');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y - 60, { steps: 6 });
  await page.mouse.up();
  expect(await submits()).toBe(0);
});

test('switch: Enter does not press it, shows no lens and does not toggle; Space does', async () => {
  await mount(SWITCH);
  await page.keyboard.press('Tab');
  const look = () =>
    page.evaluate(() => {
      const sw = document.querySelector('glass-switch')!;
      return { pressed: sw.matches(':state(pressed)'), lens: !!sw.shadowRoot!.querySelector('glass-surface') };
    });
  await page.keyboard.down('Enter');
  expect(await look()).toEqual({ pressed: false, lens: false });
  await page.keyboard.up('Enter');
  expect(await checked()).toBe(false);
  await page.keyboard.down('Space');
  expect((await look()).pressed).toBe(true);
  await page.keyboard.up('Space');
  expect(await checked()).toBe(true);
});
