// GlassCardBase (S46): the article skeleton with a glass surface, label wiring, padding and radius tokens, the glass
// setting passthrough, the motion map and the content cross-fade. Runs through a concrete test card.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassCardTest } from './card-base-fixture';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./card-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  page = await context.newPage();
  page.setDefaultTimeout(3000);
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Card = GlassCardTest;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassCardBase.define();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Card>('glass-card-test')].map((el) => el.updateComplete));
  }, markup);
}

const onCard = <T>(fn: (el: Card) => T): Promise<Awaited<T>> =>
  page.evaluate(`(async () => { const el = document.querySelector('glass-card-test'); return (${fn.toString()})(el); })()`) as Promise<Awaited<T>>;

test('renders an article with a glass surface and a content box', async () => {
  await mount('<glass-card-test platform="ios">Hello</glass-card-test>');
  expect(await onCard((el) => el.shadowRoot!.querySelector('[part="base"]')!.localName)).toBe('article');
  expect(await onCard((el) => el.shadowRoot!.querySelector('[part="base"] > glass-surface[part="surface"]') !== null)).toBe(true);
  expect(await onCard((el) => el.shadowRoot!.querySelector('[part="content"] > slot') !== null)).toBe(true);
  expect(await page.getByRole('article').count()).toBe(1);
});

test('the padding and the radius are the card tokens, and the surface gets the radius in px', async () => {
  await mount('<glass-card-test platform="ios">x</glass-card-test>');
  expect(await onCard((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="content"]')!).paddingTop)).toBe('16px');
  expect(await onCard((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="base"]')!).borderTopLeftRadius)).toBe('20px');
  expect(await onCard((el) => el.radiusPx)).toBe(20);
  expect(await onCard((el) => String((el.shadowRoot!.querySelector('glass-surface') as unknown as { radius: unknown }).radius))).toBe('20');
});

test('macOS sizes: padding 20 and radius 12', async () => {
  await mount('<glass-card-test platform="macos">x</glass-card-test>');
  expect(await onCard((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="content"]')!).paddingTop)).toBe('20px');
  expect(await onCard((el) => el.radiusPx)).toBe(12);
});

test('label names the article; aria-label wins over it', async () => {
  await mount('<glass-card-test label="Weather">x</glass-card-test>');
  expect(await page.getByRole('article', { name: 'Weather' }).count()).toBe(1);
  await onCard(async (el) => {
    el.setAttribute('aria-label', 'Forecast');
    await el.updateComplete;
  });
  await page.waitForFunction(() => document.querySelector('glass-card-test')!.shadowRoot!.querySelector('[part="base"]')!.getAttribute('aria-label') === 'Forecast');
  expect(await page.getByRole('article', { name: 'Forecast' }).count()).toBe(1);
});

test('removing the label attribute leaves the article unnamed and throws nothing', async () => {
  await mount('<glass-card-test label="Weather">x</glass-card-test>');
  await onCard(async (el) => {
    el.removeAttribute('label');
    await el.updateComplete;
  });
  expect(await onCard((el) => el.label)).toBeNull();
  expect(await page.getByRole('article', { name: 'Weather' }).count()).toBe(0);
  expect(await page.getByRole('article').count()).toBe(1);
});

test('glass-level and renderer of the host go to the surface', async () => {
  await mount('<glass-card-test glass-level="thin" renderer="css">x</glass-card-test>');
  expect(await onCard((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel: string }).glassLevel)).toBe('thin');
  expect(await onCard((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { renderer: string }).renderer)).toBe('css');
  await onCard(async (el) => {
    el.setAttribute('glass-level', 'clear');
    await el.updateComplete;
  });
  expect(await onCard((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel: string }).glassLevel)).toBe('clear');
});

test('the motion map declares enter, exit and state', async () => {
  await mount('<glass-card-test>x</glass-card-test>');
  expect(await onCard((el) => Object.keys((el.constructor as unknown as { motion: object }).motion).sort())).toEqual(['enter', 'exit', 'state']);
});

test('changing the slotted content cross-fades; the first content does not', async () => {
  await mount('<glass-card-test><span>one</span></glass-card-test>');
  expect(await onCard((el) => el.fades)).toBe(0);
  await onCard((el) => {
    el.append(document.createElement('b'));
  });
  await page.waitForFunction(() => document.querySelector<Card>('glass-card-test')!.fades === 1);
  // A change of text inside a slotted element is no slot change.
  await onCard((el) => {
    el.querySelector('span')!.textContent = 'two';
  });
  expect(await onCard((el) => el.fades)).toBe(1);
});

test('the cross-fade fades the content in from transparent and ends opaque', async () => {
  await mount('<glass-card-test>x</glass-card-test>');
  expect(await onCard((el) => el.runCrossFade())).toBe(true);
  expect(await onCard((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="content"]')!).opacity)).toBe('1');
});

test('motion="none": the cross-fade jumps and ends opaque', async () => {
  await mount('<glass-card-test motion="none">x</glass-card-test>');
  expect(await onCard((el) => el.runCrossFade())).toBe(true);
  expect(await onCard((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="content"]')!).opacity)).toBe('1');
});

test('Increase Contrast sets the more-contrast state', async () => {
  await mount('<glass-card-test>x</glass-card-test>');
  expect(await onCard((el) => el.matches(':state(more-contrast)'))).toBe(false);
  await page.emulateMedia({ contrast: 'more' });
  await page.waitForFunction(() => document.querySelector('glass-card-test')!.matches(':state(more-contrast)'));
});
