// glass-form-row (S14), definition of done: Increase Contrast, Reduce Transparency and the G3 settings at the four resolution steps
// (component, area, global, default). `contrast` and `transparency` are global-only settings: their four steps are the root attribute,
// `configure()`, the media query and the default (D: Q7).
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
      lib: { entry: fileURLToPath(new URL('./form-row-settings-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type El = HTMLElement & { updateComplete: Promise<unknown> };

const ROW = (extra = '') => `<glass-form-row ${extra}><label slot="label">Name</label><input name="name"><span slot="help">Help.</span><span slot="error">Enter a name.</span></glass-form-row>`;
/** A plain iOS list of two form rows: the first has the line under it. */
const LIST = (attributes = '', row = '') => `<glass-list aria-label="Form" variant="plain" platform="ios" ${attributes}>${ROW(row)}${ROW()}</glass-list>`;

/** Defines the tags, sets the markup and waits until everything has rendered. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassFormRowSettings.defineAll();
    document.body.innerHTML = m;
    await settle();
    async function settle() {
      const all = [...document.querySelectorAll('*')].filter((el) => el.localName.startsWith('glass-')) as El[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
    }
  }, markup);
}

/** Waits for every glass element to finish its update, after a change from the test. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('*')].filter((el) => el.localName.startsWith('glass-')) as El[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The colour of the line under the first form row (the one that is not last), and its width. */
const line = () =>
  page.evaluate(() => {
    const main = document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.main') as HTMLElement;
    const style = getComputedStyle(main);
    return { color: style.borderBlockEndColor, width: style.borderBlockEndWidth };
  });

/** The alpha of a computed colour (`rgb(...)` has none: 1). */
function alpha(colour: string): number {
  const match = colour.match(/rgba?\([^)]*?(?:,|\/)\s*([\d.]+)\s*\)/) ?? colour.match(/\/\s*([\d.]+)\s*\)/);
  return match ? Number(match[1]) : 1;
}

const hasState = (selector: string, state: string) => page.evaluate(([s, st]) => (document.querySelector(s!) as HTMLElement).matches(`:state(${st})`), [selector, state]);
const listHas = (state: string) => page.waitForFunction((st) => (document.querySelector('glass-list') as HTMLElement).matches(`:state(${st})`), state);

// --- Increase Contrast and Reduce Transparency ---

test('FR-IC the line under a row is the strong line with Increase Contrast, in every step of the setting', async () => {
  await page.emulateMedia({ contrast: 'no-preference' });
  await mount(LIST());
  const normal = await line();
  expect(normal.width).not.toBe('0px');
  expect(alpha(normal.color)).toBeLessThan(0.2);

  // Step 3 (media query): `auto` follows `prefers-contrast`.
  await page.emulateMedia({ contrast: 'more' });
  await listHas('more-contrast');
  const query = await line();
  expect(alpha(query.color)).toBeGreaterThan(alpha(normal.color));
  expect(query.width).toBe(normal.width);
  await page.emulateMedia({ contrast: 'no-preference' });
  await page.waitForFunction(() => !(document.querySelector('glass-list') as HTMLElement).matches(':state(more-contrast)'));
  expect(await line()).toEqual(normal);

  // Step 2 (configure): the global setting.
  await page.evaluate(() => window.glassFormRowSettings.configure({ contrast: 'more' }));
  await listHas('more-contrast');
  expect(await line()).toEqual(query);

  // Step 1 (the root attribute) wins over configure(): `auto` follows the media query, which is off.
  await page.evaluate(() => document.documentElement.setAttribute('contrast', 'auto'));
  await page.evaluate(() => window.glassFormRowSettings.configure({ contrast: 'more' }));
  await page.evaluate(() => window.glassFormRowSettings.configure({ contrast: 'auto' }));
  await page.waitForFunction(() => !(document.querySelector('glass-list') as HTMLElement).matches(':state(more-contrast)'));
  expect(await line()).toEqual(normal);
  await page.evaluate(() => document.documentElement.setAttribute('contrast', 'more'));
  await listHas('more-contrast');
  expect(await line()).toEqual(query);

  // Step 4 (default): reset gives the plain line again.
  await page.evaluate(() => {
    document.documentElement.removeAttribute('contrast');
    window.glassFormRowSettings.resetConfig();
  });
  await page.waitForFunction(() => !(document.querySelector('glass-list') as HTMLElement).matches(':state(more-contrast)'));
  expect(await line()).toEqual(normal);
});

test('FR-IC the red line of an invalid row stays under Increase Contrast and is not the grey line', async () => {
  await mount(LIST('', 'invalid'));
  const read = () =>
    page.evaluate(() => {
      const main = document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.main') as HTMLElement;
      const style = getComputedStyle(main);
      return { color: style.borderBlockEndColor, width: parseFloat(style.borderBlockEndWidth), red: getComputedStyle(document.querySelector('glass-form-row')!).getPropertyValue('--glass-color-red-text') };
    });
  const normal = await read();
  expect(normal.width).toBeGreaterThan(0);
  await page.evaluate(() => window.glassFormRowSettings.configure({ contrast: 'more' }));
  await listHas('more-contrast');
  const more = await read();
  expect(more.width).toBeGreaterThanOrEqual(normal.width);
  // The same system red: the grey line of the list (stronger or not) does not take its place.
  expect(more.color).toBe(normal.color);
  expect(more.color).not.toBe(await page.evaluate(() => getComputedStyle(document.querySelectorAll('glass-form-row')[1]!.shadowRoot!.querySelector('.main')!).borderBlockEndColor));
});

test('FR-RT the line is the strong line with Reduce Transparency, in every step of the setting', async () => {
  await mount(LIST());
  const normal = await line();
  expect(alpha(normal.color)).toBeLessThan(0.2);

  // Step 2 (configure).
  await page.evaluate(() => window.glassFormRowSettings.configure({ transparency: 'reduced' }));
  await listHas('reduced-transparency');
  const reduced = await line();
  expect(alpha(reduced.color)).toBeGreaterThan(alpha(normal.color));
  expect(reduced.width).toBe(normal.width);

  // Step 1 (the root attribute) wins over configure(): `auto` follows the media query, which is off.
  await page.evaluate(() => document.documentElement.setAttribute('transparency', 'auto'));
  await page.evaluate(() => window.glassFormRowSettings.configure({ transparency: 'reduced' }));
  await page.waitForFunction(() => !(document.querySelector('glass-list') as HTMLElement).matches(':state(reduced-transparency)'));
  expect(await line()).toEqual(normal);
  await page.evaluate(() => document.documentElement.setAttribute('transparency', 'reduced'));
  await listHas('reduced-transparency');
  expect(await line()).toEqual(reduced);

  // Step 4 (default).
  await page.evaluate(() => {
    document.documentElement.removeAttribute('transparency');
    window.glassFormRowSettings.resetConfig();
  });
  await page.waitForFunction(() => !(document.querySelector('glass-list') as HTMLElement).matches(':state(reduced-transparency)'));
  expect(await line()).toEqual(normal);
});

test('FR-RT nothing of a form row is translucent glass: no backdrop filter, the same box with Reduce Transparency', async () => {
  await mount(LIST());
  const read = () =>
    page.evaluate(() => {
      const row = document.querySelector('glass-form-row') as HTMLElement;
      return ['.row', '.main', '.error', '.help'].map((selector) => {
        const style = getComputedStyle(row.shadowRoot!.querySelector(selector)!);
        return { selector, backdrop: style.backdropFilter || 'none', background: style.backgroundColor };
      });
    });
  const normal = await read();
  for (const part of normal) expect(part.backdrop).toBe('none');
  await page.evaluate(() => window.glassFormRowSettings.configure({ transparency: 'reduced' }));
  await listHas('reduced-transparency');
  // The fills do not change: there was nothing translucent to make opaque.
  expect(await read()).toEqual(normal);
});

// --- G3 settings at the four resolution steps ---

test('FR-G3 platform resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  // Step 4, the default: the desktop browser of the test is macOS.
  await mount(
    `<glass-list id="free" aria-label="A" variant="plain">${ROW('id="free-row"')}</glass-list>` +
      `<glass-config platform="macos"><glass-list id="area" aria-label="B" variant="plain">${ROW('id="area-row"')}${ROW('id="own-row" platform="ios"')}</glass-list></glass-config>`,
  );
  expect(await hasState('#free-row', 'platform-macos')).toBe(true);
  expect(await hasState('#area-row', 'platform-macos')).toBe(true);
  // Step 1, the component: the row's own platform beats the area.
  expect(await hasState('#own-row', 'platform-ios')).toBe(true);
  // Step 3, the global setting: the free row follows it, the area still wins over it.
  await page.evaluate(() => window.glassFormRowSettings.configure({ platform: 'ios' }));
  await page.waitForFunction(() => document.querySelector('#free-row')!.matches(':state(platform-ios)'));
  await settled();
  expect(await hasState('#area-row', 'platform-macos')).toBe(true);
  expect(await hasState('#own-row', 'platform-ios')).toBe(true);
  // Step 2, the area: an area with another platform beats the global one.
  await page.evaluate(() => document.querySelector('glass-config')!.setAttribute('platform', 'ios'));
  await page.evaluate(() => window.glassFormRowSettings.configure({ platform: 'macos' }));
  await page.waitForFunction(() => document.querySelector('#free-row')!.matches(':state(platform-macos)'));
  await settled();
  expect(await hasState('#area-row', 'platform-ios')).toBe(true);
  // The platform changes the size: an iOS row is higher than a macOS one.
  const heights = await page.evaluate(() => ['#free-row', '#area-row'].map((s) => document.querySelector(s)!.getBoundingClientRect().height));
  expect(heights[1]).toBeGreaterThan(heights[0]!);
  // The list takes part as well: its attribute is the component step of the rows inside.
  await page.evaluate(() => document.querySelector('#free')!.setAttribute('platform', 'ios'));
  await page.waitForFunction(() => document.querySelector('#free-row')!.matches(':state(platform-ios)'));
});

test('FR-G3 motion resolves in four steps: the error fade follows the component, the glass-config area, configure() and the default', async () => {
  const duration = (selector: string) =>
    page.evaluate((s) => parseFloat(getComputedStyle(document.querySelector(s)!.shadowRoot!.querySelector('.error')!).transitionDuration), selector);
  await mount(`<glass-list id="free" aria-label="A" variant="plain">${ROW('id="free-row"')}</glass-list>`);
  // Step 4, the default: the fade runs.
  expect(await duration('#free-row')).toBeGreaterThan(0);
  // Step 3, the global setting: no motion, the fade has no time.
  await page.evaluate(() => window.glassFormRowSettings.configure({ motion: 'none' }));
  await page.waitForFunction(() => document.querySelector('#free-row')!.matches(':state(motion-none)'));
  expect(await duration('#free-row')).toBe(0);
  // Step 2, the area beats the global setting; step 1, the component beats the area.
  await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), `<glass-config motion="full"><glass-list aria-label="B" variant="plain">${ROW('id="area-row"')}${ROW('id="own-row" motion="none"')}</glass-list></glass-config>`);
  await settled();
  expect(await duration('#area-row')).toBeGreaterThan(0);
  expect(await duration('#own-row')).toBe(0);
  // Reduce Motion (the media query, `auto`) keeps the fade: it is a fade already.
  await page.evaluate(() => window.glassFormRowSettings.resetConfig());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('#free-row')!.matches(':state(motion-reduced)'));
  expect(await duration('#free-row')).toBeGreaterThan(0);
});
