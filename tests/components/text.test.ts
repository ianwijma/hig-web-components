// glass-text (S03 part A): text styles per platform, text sizing, colour, contrast weight, line limit, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { TEXT_STYLES } from '../../packages/core/src/tokens/metrics';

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
      lib: { entry: fileURLToPath(new URL('./text-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassText.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-text')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** A computed style of the `part="base"` span of the first (or `index`th) glass-text. */
function baseStyle(property: string, index = 0): Promise<string> {
  return page.evaluate(
    ([p, i]) => getComputedStyle(document.querySelectorAll('glass-text')[i as number]!.shadowRoot!.querySelector('[part=base]')!).getPropertyValue(p as string),
    [property, index] as const,
  );
}

test('T1: every text style sets its token size, line height and weight per platform', async () => {
  for (const platform of ['ios', 'macos'] as const) {
    for (const style of TEXT_STYLES) {
      const metrics = style[platform];
      await mount(`<glass-text platform="${platform}" text-style="${style.name}">Text</glass-text>`);
      expect(await baseStyle('font-size')).toBe(`${metrics.size}px`);
      expect(await baseStyle('line-height')).toBe(`${metrics.lineHeight}px`);
      expect(Number(await baseStyle('font-weight'))).toBe(metrics.weight);
    }
  }
});

test('T1: the default style is body and emphasized uses the emphasized weight', async () => {
  await mount('<glass-text platform="ios">Text</glass-text><glass-text platform="ios" emphasized>Text</glass-text>');
  const body = TEXT_STYLES.find((style) => style.name === 'body')!;
  expect(await baseStyle('font-size')).toBe(`${body.ios.size}px`);
  expect(Number(await baseStyle('font-weight'))).toBe(body.ios.weight);
  expect(Number(await baseStyle('font-weight', 1))).toBe(body.ios.emphasizedWeight!);
});

test('T2: textSizing fixed keeps px, scalable follows the root font size, textScale scales both', async () => {
  await mount('<glass-text platform="ios">Text</glass-text>');
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  // Scalable (default): 17 px at a 16 px root is 1.0625 rem, so a 32 px root doubles it.
  expect(await baseStyle('font-size')).toBe('34px');
  await page.evaluate(() => window.glassText.configure({ textSizing: 'fixed' }));
  expect(await baseStyle('font-size')).toBe('17px');
  await page.evaluate(() => window.glassText.configure({ textScale: 1.5 }));
  expect(await baseStyle('font-size')).toBe('25.5px');
  await page.evaluate(() => window.glassText.configure({ textSizing: 'scalable' }));
  expect(await baseStyle('font-size')).toBe('51px');
});

test('T3: without color the text inherits the colour of its container', async () => {
  await mount(`
    <div style="color: rgb(255, 0, 0)">
      <glass-text>Inherit</glass-text>
      <glass-text color="secondary">Secondary</glass-text>
      <glass-text style="--glass-text-color: rgb(0, 0, 255)">Custom</glass-text>
      <glass-text color="secondary" style="--glass-text-color: rgb(0, 0, 255)">Custom wins</glass-text>
    </div>`);
  expect(await baseStyle('color', 0)).toBe('rgb(255, 0, 0)');
  expect(await baseStyle('color', 1)).not.toBe('rgb(255, 0, 0)');
  expect(await baseStyle('color', 2)).toBe('rgb(0, 0, 255)');
  expect(await baseStyle('color', 3)).toBe('rgb(0, 0, 255)');
});

test('T3: color steps map to the label colours', async () => {
  await mount(
    ['primary', 'secondary', 'tertiary', 'quaternary'].map((color) => `<glass-text color="${color}">Text</glass-text>`).join(''),
  );
  const colors = [await baseStyle('color', 0), await baseStyle('color', 1), await baseStyle('color', 2), await baseStyle('color', 3)];
  expect(new Set(colors).size).toBe(4);
});

test('T4: Increase Contrast uses the emphasized weight', async () => {
  await mount('<glass-text platform="macos">Text</glass-text>');
  expect(Number(await baseStyle('font-weight'))).toBe(400);
  await page.evaluate(async () => {
    window.glassText.configure({ contrast: 'more' });
    await (document.querySelector('glass-text') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  expect(Number(await baseStyle('font-weight'))).toBe(600);
});

test('T8: line-limit 1 shows an ellipsis, 2 clamps to two lines, none is not cut', async () => {
  const long = 'The quick brown fox jumps over the lazy dog and keeps running across the field';
  await mount(`
    <div style="inline-size: 120px">
      <glass-text platform="macos" line-limit="1">${long}</glass-text>
      <glass-text platform="macos" line-limit="2">${long}</glass-text>
      <glass-text platform="macos">${long}</glass-text>
    </div>`);
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('glass-text')].map((element) => element.getBoundingClientRect().height),
  );
  // macOS body line height is 16 px.
  expect(heights[0]).toBe(16);
  expect(heights[1]).toBe(32);
  expect(heights[2]!).toBeGreaterThan(32);
  expect(await baseStyle('text-overflow', 0)).toBe('ellipsis');
  expect(await baseStyle('text-overflow', 2)).toBe('clip');
});

test('T8: an invalid line-limit is ignored', async () => {
  await mount('<glass-text line-limit="0">Text</glass-text><glass-text line-limit="abc">Text</glass-text>');
  expect(await baseStyle('text-overflow', 0)).toBe('clip');
  expect(await baseStyle('text-overflow', 1)).toBe('clip');
});

test('the text stays in the light DOM and is part of the accessibility tree', async () => {
  await mount('<h1><glass-text text-style="large-title">Heading</glass-text></h1>');
  const snapshot = await page.locator('h1').ariaSnapshot();
  expect(snapshot).toContain('heading "Heading"');
  expect(await page.evaluate(() => document.querySelector('glass-text')!.textContent)).toBe('Heading');
});

test('properties set before the element is defined are applied on upgrade', async () => {
  await page.evaluate(() => {
    const element = document.createElement('glass-text') as HTMLElement & Record<string, unknown>;
    element.textContent = 'Early';
    element.setAttribute('platform', 'ios');
    // Not defined yet: these are plain own properties until the upgrade.
    element.textStyle = 'title-1';
    element.emphasized = true;
    element.lineLimit = 2;
    document.body.append(element);
    window.glassText.defineAll();
  });
  await page.evaluate(() => (document.querySelector('glass-text') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  const title1 = TEXT_STYLES.find((style) => style.name === 'title-1')!;
  expect(await baseStyle('font-size')).toBe(`${title1.ios.size}px`);
  expect(Number(await baseStyle('font-weight'))).toBe(title1.ios.emphasizedWeight!);
  expect(await page.evaluate(() => document.querySelector('glass-text')!.getAttribute('text-style'))).toBe('title-1');
  expect(await baseStyle('-webkit-line-clamp')).toBe('2');
});

test('T9: axe is clean', async () => {
  await mount(`
    <main>
      <h1><glass-text text-style="large-title">Title</glass-text></h1>
      <p><glass-text color="primary" emphasized>Body text</glass-text></p>
    </main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'text test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
