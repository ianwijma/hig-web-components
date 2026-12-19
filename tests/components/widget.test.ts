// glass-widget (S46 C7-01): families and their sizes, size overrides, radii, rendering modes (full-color, accented, vibrant),
// the accessory default, the background slot, the widget-accentable attribute and the label.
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
let pageErrors: string[];
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./widget-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 30000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  page = await context.newPage();
  page.setDefaultTimeout(3000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassWidget.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-widget')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

/** The border box of the first widget, rounded. */
const box = () =>
  page.evaluate(() => {
    const rect = document.querySelector('glass-widget')!.getBoundingClientRect();
    return [Math.round(rect.width), Math.round(rect.height)];
  });

const hasState = (state: string) => page.evaluate((s) => document.querySelector('glass-widget')!.matches(`:state(${s})`), state);

/** A computed style value of an inner part of the first widget. */
const partStyle = (part: string, property: string) =>
  page.evaluate(
    ([p, prop]) => getComputedStyle(document.querySelector('glass-widget')!.shadowRoot!.querySelector(`[part="${p}"]`)!).getPropertyValue(prop!),
    [part, property],
  );

const hasPart = (part: string) => page.evaluate((p) => document.querySelector('glass-widget')!.shadowRoot!.querySelector(`[part="${p}"]`) !== null, part);

const IOS_SIZES: Record<string, number[]> = {
  'system-small': [158, 158],
  'system-medium': [338, 158],
  'system-large': [338, 354],
  'system-extra-large': [716, 342], // 715.5 x 342 (iPad 820x1180 canvas), rounded by box()
  'accessory-circular': [72, 72],
  'accessory-rectangular': [160, 72],
  'accessory-inline': [234, 26],
};

const MACOS_SIZES: Record<string, number[]> = {
  'system-small': [170, 170],
  'system-medium': [364, 170],
  'system-large': [364, 382],
  'system-extra-large': [750, 382],
  'accessory-circular': [72, 72],
  'accessory-rectangular': [160, 72],
  'accessory-inline': [234, 26],
};

// Families and sizes

test('the default family is system-small and the host is an article', async () => {
  await mount('<glass-widget platform="ios">Hi</glass-widget>');
  expect(await page.evaluate(() => (document.querySelector('glass-widget') as HTMLElement & { family: string }).family)).toBe('system-small');
  expect(await box()).toEqual([158, 158]);
  expect(await page.getByRole('article').count()).toBe(1);
  expect(await page.evaluate(() => document.querySelector('glass-widget')!.hasAttribute('tabindex'))).toBe(false);
});

for (const [family, size] of Object.entries(IOS_SIZES)) {
  test(`iOS size of ${family}`, async () => {
    await mount(`<glass-widget platform="ios" family="${family}">Hi</glass-widget>`);
    expect(await box()).toEqual(size);
  });
}

for (const [family, size] of Object.entries(MACOS_SIZES)) {
  test(`macOS size of ${family}`, async () => {
    await mount(`<glass-widget platform="macos" family="${family}">Hi</glass-widget>`);
    expect(await box()).toEqual(size);
  });
}

test('--glass-widget-width and --glass-widget-height override the size', async () => {
  await mount('<glass-widget platform="ios" family="system-medium" style="--glass-widget-width: 200px; --glass-widget-height: 90px">Hi</glass-widget>');
  expect(await box()).toEqual([200, 90]);
});

test('an unknown family warns and draws system-small', async () => {
  await mount('<glass-widget platform="ios" family="gigantic">Hi</glass-widget>');
  expect(await box()).toEqual([158, 158]);
  expect(warnings.some((text) => text.includes('gigantic'))).toBe(true);
});

test('changing the family changes the size', async () => {
  await mount('<glass-widget platform="ios">Hi</glass-widget>');
  await page.evaluate(async () => {
    const el = document.querySelector('glass-widget') as Updatable;
    el.setAttribute('family', 'system-large');
    await el.updateComplete;
  });
  expect(await box()).toEqual([338, 354]);
});

// Radius and padding

test('radius: iOS 22, macOS 20, rectangular accessory 12, circular is a circle', async () => {
  await mount('<glass-widget platform="ios">Hi</glass-widget>');
  expect(await partStyle('base', 'border-top-left-radius')).toBe('22px');
  await mount('<glass-widget platform="macos">Hi</glass-widget>');
  expect(await partStyle('base', 'border-top-left-radius')).toBe('20px');
  await mount('<glass-widget platform="ios" family="accessory-rectangular">Hi</glass-widget>');
  expect(await partStyle('base', 'border-top-left-radius')).toBe('12px');
  await mount('<glass-widget platform="ios" family="accessory-circular">Hi</glass-widget>');
  expect(parseFloat(await partStyle('base', 'border-top-left-radius'))).toBeGreaterThanOrEqual(36);
});

test('the content margin is 16 on a system family and none on an accessory', async () => {
  await mount('<glass-widget platform="ios">Hi</glass-widget>');
  expect(await partStyle('content', 'padding-top')).toBe('16px');
  await mount('<glass-widget platform="ios" family="accessory-circular">Hi</glass-widget>');
  expect(await partStyle('content', 'padding-top')).toBe('0px');
});

// Rendering modes

test('the default mode is full-color; the accessory families default to vibrant', async () => {
  await mount('<glass-widget>Hi</glass-widget>');
  expect(await hasState('rendering-full-color')).toBe(true);
  await mount('<glass-widget family="accessory-circular">Hi</glass-widget>');
  expect(await hasState('rendering-vibrant')).toBe(true);
  expect(await hasState('rendering-full-color')).toBe(false);
  await mount('<glass-widget family="accessory-circular" rendering-mode="full-color">Hi</glass-widget>');
  expect(await hasState('rendering-full-color')).toBe(true);
});

test('an unknown rendering mode warns and the default applies', async () => {
  await mount('<glass-widget rendering-mode="neon">Hi</glass-widget>');
  expect(await hasState('rendering-full-color')).toBe(true);
  expect(warnings.some((text) => text.includes('neon'))).toBe(true);
});

test('full-color shows the background slot and no tint', async () => {
  await mount('<glass-widget platform="ios"><div slot="background" style="background: red"></div>Hi</glass-widget>');
  expect(await partStyle('background', 'display')).toBe('block');
  expect(await partStyle('tint', 'display')).toBe('none');
  expect(await hasPart('surface')).toBe(true);
});

test('accented: the background slot is hidden, the glass is tinted, content is monochrome and [widget-accentable] keeps its colour', async () => {
  await mount('<glass-widget platform="ios" rendering-mode="accented"><div slot="background"></div><p id="plain">Plain</p><p id="hot" widget-accentable>Hot</p></glass-widget>');
  expect(await hasState('rendering-accented')).toBe(true);
  expect(await partStyle('background', 'display')).toBe('none');
  expect(await partStyle('tint', 'display')).toBe('block');
  expect(await partStyle('tint', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('plain')!).filter)).toBe('grayscale(1)');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('hot')!).filter)).toBe('none');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('hot')!).color)).not.toBe(
    await page.evaluate(() => getComputedStyle(document.getElementById('plain')!).color),
  );
});

test('accented tint follows the accent setting (the accent lightened 25 percent towards white)', async () => {
  await mount('<glass-widget platform="ios" rendering-mode="accented" accent="rgb(255, 0, 0)"><p id="hot" widget-accentable>Hot</p></glass-widget>');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('hot')!).color)).toBe('color(srgb 1 0.25 0.25)');
});

test('vibrant: clear glass, no background, no tint, monochrome content', async () => {
  await mount('<glass-widget platform="ios" rendering-mode="vibrant" glass-level="frosted"><p id="plain">Plain</p></glass-widget>');
  expect(await page.evaluate(() => (document.querySelector('glass-widget')!.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel: string }).glassLevel)).toBe('clear');
  expect(await partStyle('background', 'display')).toBe('none');
  expect(await partStyle('tint', 'display')).toBe('none');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('plain')!).filter)).toBe('grayscale(1)');
});

test('full-color uses the glass level of the host', async () => {
  await mount('<glass-widget glass-level="thin">Hi</glass-widget>');
  expect(await page.evaluate(() => (document.querySelector('glass-widget')!.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel: string }).glassLevel)).toBe('thin');
});

test('accessory-inline has no surface and one line of text', async () => {
  await mount('<glass-widget platform="ios" family="accessory-inline">A rather long line of text that must not wrap at all</glass-widget>');
  expect(await hasPart('surface')).toBe(false);
  expect(await partStyle('content', 'white-space')).toBe('nowrap');
  expect(await box()).toEqual([234, 26]);
});

// Name

test('label names the article', async () => {
  await mount('<glass-widget label="Tasks today">Hi</glass-widget>');
  expect(await page.getByRole('article', { name: 'Tasks today' }).count()).toBe(1);
});

test('removing the label, family and rendering-mode attributes throws nothing and warns nothing', async () => {
  await mount('<glass-widget platform="ios" label="Tasks" family="system-large" rendering-mode="accented">Hi</glass-widget>');
  await page.evaluate(async () => {
    const el = document.querySelector('glass-widget') as Updatable;
    el.removeAttribute('label');
    el.removeAttribute('family');
    el.removeAttribute('rendering-mode');
    await el.updateComplete;
  });
  expect(await box()).toEqual([158, 158]);
  expect(await hasState('rendering-full-color')).toBe(true);
  expect(warnings.filter((text) => !text.startsWith('Lit is in dev mode'))).toEqual([]);
});

test('properties set before define() are kept', async () => {
  await page.evaluate(async () => {
    const el = document.createElement('glass-widget') as Updatable & { family: string; renderingMode: string; label: string };
    el.family = 'system-medium';
    el.renderingMode = 'accented';
    el.label = 'Early';
    el.setAttribute('platform', 'ios');
    document.body.append(el);
    window.glassWidget.defineAll();
    await el.updateComplete;
  });
  expect(await box()).toEqual([338, 158]);
  expect(await hasState('rendering-accented')).toBe(true);
  expect(await page.getByRole('article', { name: 'Early' }).count()).toBe(1);
});

test('the height is a minimum: taller content makes the card taller, the circle keeps its shape', async () => {
  await mount('<glass-widget platform="ios"><div style="height: 300px">Tall</div></glass-widget>');
  const [, tall] = await box();
  expect(tall).toBeGreaterThanOrEqual(300 + 32);
  expect(await page.evaluate(() => Math.round(document.querySelector('glass-widget')!.shadowRoot!.querySelector('[part="surface"]')!.getBoundingClientRect().height))).toBe(tall!);
  await mount('<glass-widget platform="ios" family="accessory-circular"><div style="height: 300px">Tall</div></glass-widget>');
  expect(await box()).toEqual([72, 72]);
});

test('forced colours: the three rendering modes differ by the edge of the card', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  const styles: string[] = [];
  for (const mode of ['full-color', 'accented', 'vibrant']) {
    await mount(`<glass-widget platform="ios" rendering-mode="${mode}">Hi</glass-widget>`);
    styles.push(await partStyle('base', 'border-top-style'));
  }
  expect(styles).toEqual(['solid', 'dashed', 'dotted']);
});

test('the surface radius follows a family set as a property', async () => {
  await mount('<glass-widget platform="ios">Hi</glass-widget>');
  const radius = await page.evaluate(async () => {
    const el = document.querySelector('glass-widget') as Updatable & { family: string };
    el.family = 'accessory-rectangular';
    await el.updateComplete;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await el.updateComplete;
    return (el.shadowRoot!.querySelector('glass-surface') as unknown as { radius: number }).radius;
  });
  expect(radius).toBe(12);
});
