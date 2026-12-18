// glass-tab-accessory (S34): the section and its name, the glass surface, the inline placement while the bar is minimised,
// hiding with the bar, enter and exit, Reduce Motion, axe.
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
      lib: { entry: fileURLToPath(new URL('./tab-bar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Updating = HTMLElement & { updateComplete: Promise<unknown> };
type BarEl = Updating & { minimised: boolean };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTabs.defineAll();
    document.body.innerHTML = m;
    const all = () => [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-tab-accessory, glass-surface')] as Updating[];
    await Promise.all(all().map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all().map((el) => el.updateComplete));
  }, markup);
}

const settled = () =>
  page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-tab-accessory')] as Updating[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const WITH_ACCESSORY = (accessory = '<glass-tab-accessory slot="accessory" label="Now playing"><span id="song">Song</span></glass-tab-accessory>', attributes = '') =>
  `<glass-tab-bar platform="ios" aria-label="Sections" style="inline-size: 360px" ${attributes}>` +
  accessory +
  '<glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-tab-bar-item value="b">B</glass-tab-bar-item></glass-tab-bar>';

const box = (selector: string) =>
  page.evaluate((s) => {
    const rect = document.querySelector(s)!.getBoundingClientRect();
    return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  }, selector);

test('TA-1 the accessory is a section with a glass surface and the slotted content; a label names it, without one it has no name', async () => {
  await mount(WITH_ACCESSORY() + WITH_ACCESSORY('<glass-tab-accessory slot="accessory">Plain</glass-tab-accessory>'));
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('glass-tab-accessory')].map((el) => {
        const section = el.shadowRoot!.querySelector('section')!;
        return {
          part: section.getAttribute('part'),
          name: section.getAttribute('aria-label'),
          role: section.getAttribute('role'),
          surface: el.shadowRoot!.querySelector('glass-surface') !== null,
          content: (section.querySelector('slot') as HTMLSlotElement).assignedNodes().map((n) => n.textContent),
        };
      }),
    ),
  ).toEqual([
    { part: 'base', name: 'Now playing', role: null, surface: true, content: ['Song'] },
    { part: 'base', name: null, role: null, surface: true, content: ['Plain'] },
  ]);
  await page.evaluate(() => ((document.querySelector('glass-tab-accessory') as HTMLElement & { label: string }).label = ''));
  await settled();
  expect(await page.evaluate(() => document.querySelector('glass-tab-accessory')!.shadowRoot!.querySelector('section')!.hasAttribute('aria-label'))).toBe(false);
});

test('TA-2 the accessory sits above the bar, as wide as the bar; with no accessory there is no gap', async () => {
  await mount(WITH_ACCESSORY());
  const accessory = await box('glass-tab-accessory');
  const bar = await page.evaluate(() => {
    const rect = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar')!.getBoundingClientRect();
    return { y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  });
  expect(accessory.y + accessory.height).toBeLessThanOrEqual(bar.y);
  expect(accessory.width).toBe(bar.width);
  expect(accessory.height).toBeGreaterThanOrEqual(52);
  await mount(WITH_ACCESSORY(''));
  expect(await page.evaluate(() => document.querySelector('glass-tab-bar')!.getBoundingClientRect().height)).toBe(62);
});

test('TA-3 while the bar is minimised the accessory is inline beside the compact bar; restoring puts it back above', async () => {
  await page.evaluate(() => window.glassTabs.configure({ motion: 'none' }));
  await mount(WITH_ACCESSORY());
  const state = () => page.evaluate(() => document.querySelector('glass-tab-accessory')!.matches(':state(inline)'));
  expect(await state()).toBe(false);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = true));
  await page.waitForFunction(() => document.querySelector('glass-tab-accessory')!.matches(':state(inline)'), undefined, { polling: 'raf' });
  await settled();
  const bar = await page.evaluate(() => {
    const rect = document.querySelector('glass-tab-bar')!.shadowRoot!.querySelector('.bar')!.getBoundingClientRect();
    return { x: Math.round(rect.x), right: Math.round(rect.right), y: Math.round(rect.y), height: Math.round(rect.height) };
  });
  const accessory = await box('glass-tab-accessory');
  // Beside the compact bar, on the same row, after it in the inline direction.
  expect(accessory.x).toBeGreaterThanOrEqual(bar.right);
  expect(Math.abs(accessory.y + accessory.height / 2 - (bar.y + bar.height / 2))).toBeLessThanOrEqual(2);
  expect(accessory.height).toBe(62);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as BarEl).minimised = false));
  await page.waitForFunction(() => !document.querySelector('glass-tab-accessory')!.matches(':state(inline)'), undefined, { polling: 'raf' });
  await settled();
  expect((await box('glass-tab-accessory')).height).toBe(52);
});

test('TA-4 the accessory is hidden and shown with the bar', async () => {
  await mount(WITH_ACCESSORY('<glass-tab-accessory slot="accessory" label="Now playing">Song</glass-tab-accessory>').replace('style="inline-size: 360px"', ''));
  const visible = () => page.evaluate(() => document.querySelector('glass-tab-accessory')!.checkVisibility());
  expect(await visible()).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as HTMLElement).hidden = true));
  expect(await visible()).toBe(false);
  await page.evaluate(() => ((document.querySelector('glass-tab-bar') as HTMLElement).hidden = false));
  expect(await visible()).toBe(true);
});

test('TA-5 an accessory added later enters; exit() removes it; Reduce Motion: only a fade', async () => {
  await mount(WITH_ACCESSORY(''));
  const seen = await page.evaluate(async () => {
    const bar = document.querySelector('glass-tab-bar')!;
    bar.insertAdjacentHTML('afterbegin', '<glass-tab-accessory slot="accessory" id="late">Late</glass-tab-accessory>');
    const el = document.getElementById('late') as Updating & { exit(): Promise<void> };
    await el.updateComplete;
    const entering = el.getAnimations().length > 0 || getComputedStyle(el).opacity !== '1' || getComputedStyle(el).scale !== 'none';
    // The enter animation runs to its end (the time depends on the engine).
    const until = performance.now() + 4000;
    while (getComputedStyle(el).opacity !== '1' && performance.now() < until) await new Promise((resolve) => requestAnimationFrame(resolve));
    const done = getComputedStyle(el).opacity;
    await el.exit();
    return { entering, done, removed: !el.isConnected };
  });
  expect(seen).toEqual({ entering: true, done: '1', removed: true });
  await page.evaluate(() => window.glassTabs.configure({ motion: 'reduced' }));
  await mount(WITH_ACCESSORY());
  const reduced = await page.evaluate(async () => {
    const el = document.querySelector('glass-tab-accessory') as Updating & { exit(): Promise<void> };
    const scales: string[] = [];
    const watch = (): void => {
      scales.push(getComputedStyle(el).scale);
      if (el.isConnected) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    await el.exit();
    return scales.every((scale) => scale === 'none' || scale === '1');
  });
  expect(reduced).toBe(true);
});

test('TA-6 axe: a bar with an accessory is clean, also minimised', async () => {
  await mount('<main><h1>Tabs</h1>' + WITH_ACCESSORY() + WITH_ACCESSORY('<glass-tab-accessory slot="accessory" label="Compact player">Song</glass-tab-accessory>', 'minimised').replace('aria-label="Sections"', 'aria-label="Compact"') + '</main>');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'tab accessory test';
  });
  const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`TA-7 the accessory is outside the tablist: axe is clean and the accessibility tree keeps only tabs in the tablist (${scheme})`, async () => {
    await page.emulateMedia({ colorScheme: scheme });
    await mount('<main><h1>Tabs</h1>' + WITH_ACCESSORY() + '</main>');
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'tab accessory test';
    });
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    // The tablist holds the tabs only (its text is "A B"); the accessory is a region next to it, at the same depth.
    const lines = (await page.locator('main').ariaSnapshot()).split('\n');
    const indent = (line: string) => line.length - line.trimStart().length;
    const tablist = lines.find((line) => line.includes('- tablist'))!;
    const region = lines.find((line) => line.includes('- region'))!;
    expect(tablist).toContain('"Sections": A B');
    expect(tablist).not.toContain('Song');
    expect(region).toContain('"Now playing"');
    expect(indent(region)).toBe(indent(tablist));
  });
}
