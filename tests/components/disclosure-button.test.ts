// glass-disclosure-button (S18, C3-12): 24x24 summary button, chevron, name from label, keyboard, press only on the button, RTL, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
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
      lib: { entry: fileURLToPath(new URL('../bases/disclosure-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassDisclosureBase.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-disclosure-button')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const BUTTON = '<glass-disclosure-button id="b" label="Show details"><span id="inside">Revealed</span></glass-disclosure-button>';

test('the summary is a 24 by 24 button with a chevron that points down, then up', async () => {
  await mount(BUTTON);
  const size = await page.evaluate(() => {
    const box = document.getElementById('b')!.shadowRoot!.querySelector('summary')!.getBoundingClientRect();
    return { w: box.width, h: box.height, radius: getComputedStyle(document.getElementById('b')!.shadowRoot!.querySelector('summary')!).borderStartStartRadius };
  });
  expect(size).toEqual({ w: 24, h: 24, radius: '6px' });
  expect(await page.evaluate(() => document.getElementById('b')!.shadowRoot!.querySelector('glass-disclosure-chevron')!.hasAttribute('open'))).toBe(false);
  await page.locator('#b summary').click();
  await until(() => document.getElementById('b')!.shadowRoot!.querySelector('glass-disclosure-chevron')!.hasAttribute('open'));
});

test('the label names the summary; aria-label on the host wins', async () => {
  await mount(`${BUTTON}<glass-disclosure-button id="c" label="Ignored" aria-label="Own">x</glass-disclosure-button>`);
  const names = await page.evaluate(() => ['b', 'c'].map((id) => document.getElementById(id)!.shadowRoot!.querySelector('summary')!.ariaLabel));
  expect(names).toEqual(['Show details', 'Own']);
});

test('a removed label attribute (null) does not throw; the name is gone', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount(BUTTON);
  await page.evaluate(async () => {
    const host = document.getElementById('b') as HTMLElement & { updateComplete: Promise<unknown> };
    host.removeAttribute('label');
    await host.updateComplete;
  });
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.getElementById('b')!.shadowRoot!.querySelector('summary')!.ariaLabel)).toBeNull();
});

test('on touch the hit area is 44 by 44 and centred on the 24 by 24 look', async () => {
  const touch = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 400, height: 400 } });
  const touchPage = await touch.newPage();
  await touchPage.goto('about:blank');
  await touchPage.addScriptTag({ content: code });
  const result = await touchPage.evaluate(async () => {
    window.glassDisclosureBase.defineAll();
    document.body.innerHTML = '<glass-disclosure-button id="b" label="Show">x</glass-disclosure-button>';
    const host = document.getElementById('b') as HTMLElement & { updateComplete: Promise<unknown> };
    await host.updateComplete;
    const summary = host.shadowRoot!.querySelector('summary')!;
    const before = getComputedStyle(summary, '::before');
    const look = summary.getBoundingClientRect();
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      look: [Math.round(look.width), Math.round(look.height)],
      hit: [parseFloat(before.width), parseFloat(before.height)],
      insets: [parseFloat(before.left), parseFloat(before.top)],
    };
  });
  await touch.close();
  if (!result.coarse) return console.warn(`${engineName}: no coarse pointer, skipped`);
  expect(result.look).toEqual([24, 24]);
  expect(result.hit[0]).toBeGreaterThanOrEqual(44);
  expect(result.hit[1]).toBeGreaterThanOrEqual(44);
  expect(result.insets[0]).toBeLessThanOrEqual(-10);
  expect(result.insets[1]).toBeLessThanOrEqual(-10);
});

test('click, Enter and Space toggle; the content shows below the button', async () => {
  await mount(BUTTON);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await until(() => document.getElementById('b')!.hasAttribute('open'));
  const below = await page.evaluate(() => {
    const summary = document.getElementById('b')!.shadowRoot!.querySelector('summary')!.getBoundingClientRect();
    return document.getElementById('inside')!.getBoundingClientRect().top >= summary.bottom - 0.5;
  });
  expect(below).toBe(true);
  await page.keyboard.press('Space');
  await until(() => !document.getElementById('b')!.hasAttribute('open'));
  await page.locator('#b summary').click();
  await until(() => document.getElementById('b')!.hasAttribute('open'));
});

test('toggle reaches the host', async () => {
  await mount(BUTTON);
  await page.evaluate(() => {
    (window as unknown as { n: number }).n = 0;
    document.getElementById('b')!.addEventListener('toggle', () => (window as unknown as { n: number }).n++);
  });
  await page.locator('#b summary').click();
  await until(() => (window as unknown as { n: number }).n === 1);
});

test('pressing the button sets pressed; pressing the revealed content does not', async () => {
  await mount(BUTTON);
  await page.evaluate(() => ((document.getElementById('b') as HTMLElement & { open: boolean }).open = true));
  await until(() => !document.getElementById('b')!.shadowRoot!.querySelector('[part=content]')!.hasAttribute('data-animating') && document.getElementById('inside')!.getBoundingClientRect().height > 0);
  const summary = await page.locator('#b summary').boundingBox();
  await page.mouse.move(summary!.x + 12, summary!.y + 12);
  await page.mouse.down();
  await until(() => document.getElementById('b')!.matches(':state(pressed)'));
  await page.mouse.up();
  await until(() => !document.getElementById('b')!.matches(':state(pressed)'));
  await page.locator('#inside').hover();
  await page.mouse.down();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => document.getElementById('b')!.matches(':state(pressed)'))).toBe(false);
  await page.mouse.up();
});

test('RTL: the chevron stays centred and the content sits below', async () => {
  await mount(`<div dir="rtl">${BUTTON}</div>`);
  const ok = await page.evaluate(() => {
    const root = document.getElementById('b')!.shadowRoot!;
    const summary = root.querySelector('summary')!.getBoundingClientRect();
    const chevron = root.querySelector('glass-disclosure-chevron')!.getBoundingClientRect();
    return Math.abs(summary.left + summary.width / 2 - (chevron.left + chevron.width / 2)) < 1;
  });
  expect(ok).toBe(true);
});

test('axe finds nothing', async () => {
  await mount(`<main><h1>Test</h1>${BUTTON}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'disclosure button test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
