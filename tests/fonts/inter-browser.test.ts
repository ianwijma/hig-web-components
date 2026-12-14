// Runs the Inter add-on in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { generateTokenStylesheet } from '../../packages/core/src/tokens/generate';

const interDir = fileURLToPath(new URL('../../packages/core/src/fonts/inter/', import.meta.url));
const BASE = 'http://glass.test/fonts/';
const SYSTEM_START = 'system-ui';

let browser: Browser;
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
      lib: { entry: fileURLToPath(new URL('../tokens/fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  // Serves the generated files for the page that stands on http://glass.test.
  await page.route(`${BASE}*`, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!;
    const body = readFileSync(resolve(interDir, name));
    return route.fulfill({
      body,
      contentType: name.endsWith('.css') ? 'text/css' : 'font/woff2',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.route('http://glass.test/', (route) => route.fulfill({ body: '<!doctype html><body></body>', contentType: 'text/html' }));
  await page.goto('http://glass.test/');
  await page.addStyleTag({ content: generateTokenStylesheet() });
  await page.addScriptTag({ content: code });
  await page.evaluate(() => {
    document.body.innerHTML = '<p id="p">Hamburgefonstiv 0123</p>';
  });
});

afterEach(async () => {
  await page.evaluate(() => window.glassTokens.resetConfig());
  await page.close();
});

const family = () => page.evaluate(() => getComputedStyle(document.getElementById('p')!).fontFamily);
const useSans = () => page.evaluate(() => (document.getElementById('p')!.style.fontFamily = 'var(--glass-font-sans)'));
const addInter = () => page.addStyleTag({ url: `${BASE}inter.css` });
const interFaces = () =>
  page.evaluate(() => [...document.fonts].filter((face) => face.family.replaceAll('"', '') === 'Inter Variable').map((face) => face.status));

test('without the add-on the sans token is the system stack and no Inter face exists', async () => {
  await useSans();
  expect((await family()).startsWith(SYSTEM_START)).toBe(true);
  expect(await interFaces()).toEqual([]);
});

test('with inter.css the sans token starts with Inter Variable and the face loads', async () => {
  await useSans();
  await addInter();
  expect((await family()).startsWith('"Inter Variable"')).toBe(true);
  expect((await interFaces()).length).toBe(readdirSync(interDir).filter((name) => name.endsWith('.woff2')).length);
  const loaded = await page.evaluate(async () => {
    await document.fonts.load('16px "Inter Variable"', 'Hamburgefonstiv');
    await document.fonts.ready;
    return document.fonts.check('16px "Inter Variable"', 'Hamburgefonstiv');
  });
  expect(loaded).toBe(true);
  expect(await interFaces()).toContain('loaded');
});

test('configure({ font }) wins over the add-on; "system" gives the system stack back', async () => {
  await useSans();
  await addInter();
  // A plain app rule on html beats the add-on's :where(:root) rule.
  await page.addStyleTag({ content: 'html { --glass-font: Verdana; }' });
  expect((await family()).startsWith('Verdana')).toBe(true);
  await page.evaluate(() => window.glassTokens.configure({ font: 'Georgia' }));
  expect((await family()).startsWith('Georgia')).toBe(true);
  await page.evaluate(() => window.glassTokens.configure({ font: 'system' }));
  expect((await family()).startsWith(SYSTEM_START)).toBe(true);
});
