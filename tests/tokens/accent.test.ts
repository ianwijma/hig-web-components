// Runs the accent and colour token cascade in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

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
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

/** Defines the elements and renders the markup into the body. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTokens.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('*')].map((e) => (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Computed colour of a part inside the shadow root of the element with the given id. */
function colorOf(id: string, part = 'swatch'): Promise<string> {
  return page.evaluate(
    ([elementId, partId]) => {
      const host = document.getElementById(elementId!)!;
      return getComputedStyle(host.shadowRoot!.getElementById(partId!)!).color;
    },
    [id, part],
  );
}

const ELEMENT = '<glass-token-test-element id="el"></glass-token-test-element>';

test('default accent is apple blue in light, dark and increased contrast', async () => {
  await mount(ELEMENT);
  expect(await colorOf('el')).toBe('rgb(0, 136, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await colorOf('el')).toBe('rgb(0, 145, 255)');
  await page.emulateMedia({ colorScheme: 'light', contrast: 'more' });
  expect(await colorOf('el')).toBe('rgb(30, 110, 244)');
});

test('global accent applies', async () => {
  await mount(ELEMENT);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(255, 0, 0)');
});

test('area beats global', async () => {
  await mount(`<glass-config accent="#00ff00">${ELEMENT}</glass-config>`);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(0, 255, 0)');
});

test('component attribute beats area', async () => {
  await mount(`<glass-config accent="#00ff00"><glass-token-test-element id="el" accent="#0000ff"></glass-token-test-element></glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 0, 255)');
});

test('area apple-blue under a custom global gives the default blue', async () => {
  await mount(`<glass-config accent="apple-blue">${ELEMENT}</glass-config>`);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(0, 136, 255)');
});

test('accent browser equals the AccentColor system colour', async () => {
  await mount(`<glass-config accent="browser">${ELEMENT}</glass-config><span id="probe" style="color: AccentColor"></span>`);
  const probe = await page.evaluate(() => getComputedStyle(document.getElementById('probe')!).color);
  expect(await colorOf('el')).toBe(probe);
});

test('color-scheme dark on an area gives the dark accent and a white label', async () => {
  await mount(`<glass-config color-scheme="dark">${ELEMENT}</glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 145, 255)');
  expect(await colorOf('el', 'label')).toBe('rgb(255, 255, 255)');
});
