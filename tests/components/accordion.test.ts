// glass-accordion (S18, C3-13, extra): one name per accordion, at most one panel open, late children, released names, own names, RTL, axe.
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
    await Promise.all([...document.querySelectorAll('glass-accordion, glass-disclosure-group')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const group = (id: string, extra = '') => `<glass-disclosure-group id="${id}" label="${id}" ${extra}>Content ${id}</glass-disclosure-group>`;
const ACCORDION = `<glass-accordion id="acc">${group('a')}${group('b')}${group('c')}</glass-accordion>`;

const names = () => page.evaluate(() => [...document.querySelectorAll('glass-disclosure-group')].map((g) => g.getAttribute('name')));
const openIds = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement & { open: boolean }>('glass-disclosure-group')].filter((g) => g.open).map((g) => g.id));

test('every child gets the same accordion name', async () => {
  await mount(ACCORDION);
  await until(() => document.querySelectorAll('glass-disclosure-group[name]').length === 3);
  const list = await names();
  expect(list[0]).toMatch(/^glass-accordion-\d+$/);
  expect(new Set(list).size).toBe(1);
});

test('two accordions use two names', async () => {
  await mount(ACCORDION + ACCORDION.replace(/id="([abc])"/g, 'id="$1$1"').replace('id="acc"', 'id="acc2"'));
  await until(() => document.querySelectorAll('glass-disclosure-group[name]').length === 6);
  expect(new Set(await names()).size).toBe(2);
});

test('opening one panel closes the other', async () => {
  await mount(ACCORDION);
  await page.locator('#a summary').click();
  await until(() => document.getElementById('a')!.hasAttribute('open'));
  await page.locator('#b summary').click();
  await until(() => document.getElementById('b')!.hasAttribute('open') && !document.getElementById('a')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['b']);
  await page.locator('#b summary').click();
  await until(() => !document.getElementById('b')!.hasAttribute('open'));
  expect(await openIds()).toEqual([]);
});

test('two panels open at the start leave the first open', async () => {
  await mount(`<glass-accordion>${group('a', 'open')}${group('b', 'open')}</glass-accordion>`);
  await until(() => !document.getElementById('b')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a']);
});

test('a panel added later gets the name and takes part', async () => {
  await mount(ACCORDION);
  await page.evaluate(() => {
    document.getElementById('acc')!.insertAdjacentHTML('beforeend', '<glass-disclosure-group id="d" label="d" open>Content d</glass-disclosure-group>');
  });
  await until(() => document.getElementById('d')!.getAttribute('name') === document.getElementById('a')!.getAttribute('name'));
  await page.locator('#a summary').click();
  await until(() => document.getElementById('a')!.hasAttribute('open') && !document.getElementById('d')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a']);
});

test('a panel with its own name keeps it and stays out of the exclusive set', async () => {
  await mount(`<glass-accordion>${group('a', 'name="mine"')}${group('b')}${group('c')}</glass-accordion>`);
  await until(() => document.getElementById('b')!.hasAttribute('name'));
  expect(await page.evaluate(() => document.getElementById('a')!.getAttribute('name'))).toBe('mine');
  await page.locator('#a summary').click();
  await until(() => document.getElementById('a')!.hasAttribute('open'));
  await page.locator('#b summary').click();
  await until(() => document.getElementById('b')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a', 'b']);
});

test('a panel that leaves loses the name the accordion gave it', async () => {
  await mount(ACCORDION);
  await until(() => document.getElementById('c')!.hasAttribute('name'));
  await page.evaluate(() => document.body.append(document.getElementById('c')!));
  await until(() => !document.getElementById('c')!.hasAttribute('name'));
  expect(await page.evaluate(() => document.getElementById('a')!.hasAttribute('name'))).toBe(true);
});

test('a line separates the panels, none above the first', async () => {
  await mount(ACCORDION);
  const widths = await page.evaluate(() => ['a', 'b', 'c'].map((id) => getComputedStyle(document.getElementById(id)!).borderBlockStartWidth));
  expect(widths[0]).toBe('0px');
  expect(widths[1]).not.toBe('0px');
  expect(widths[2]).not.toBe('0px');
});

test('axe finds nothing', async () => {
  await mount(`<main><h1>Test</h1>${ACCORDION}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'accordion test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
