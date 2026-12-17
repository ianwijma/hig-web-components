// glass-separator (S04): hr, line, inset, vertical, first frame, forced colours, contrast, renderers, axe.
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
      lib: { entry: fileURLToPath(new URL('./separator-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context (the `renderer="webgl"` test).
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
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

type Sep = HTMLElement & { updateComplete: Promise<unknown>; inset: string; orientation: string };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSeparator.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-separator')].map((e) => (e as Sep).updateComplete));
  }, markup);
}

/** Boxes of the host and its `<hr>`, and the computed border of the line. */
function geometry(index = 0) {
  return page.evaluate((i) => {
    const host = document.querySelectorAll('glass-separator')[i]!;
    const hr = host.shadowRoot!.querySelector('hr')!;
    const h = host.getBoundingClientRect();
    const r = hr.getBoundingClientRect();
    const style = getComputedStyle(hr);
    return {
      host: { x: h.x, y: h.y, width: h.width, height: h.height },
      hr: { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom },
      blockStart: style.borderBlockStartWidth,
      inlineStart: style.borderInlineStartWidth,
    };
  }, index);
}

/** Computed colour of the line as [r, g, b, a] (0 to 255, alpha 0 to 1), whatever syntax the engine prints. */
function lineColour(property: 'borderBlockStartColor' | 'borderInlineStartColor' = 'borderBlockStartColor') {
  return page.evaluate((p) => {
    const hr = document.querySelector('glass-separator')!.shadowRoot!.querySelector('hr')!;
    const text = getComputedStyle(hr)[p];
    const nums = (text.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
    const srgb = text.startsWith('color(');
    const [r = 0, g = 0, b = 0, a = 1] = nums;
    return srgb ? [r * 255, g * 255, b * 255, a] : [r, g, b, a];
  }, property);
}

function expectColour(actual: number[], expected: number[]) {
  actual.forEach((value, index) => expect(Math.abs(value - expected[index]!)).toBeLessThan(index === 3 ? 0.02 : 1.5));
}

test('P-1 renders one hr with part base; the accessibility tree has one separator', async () => {
  await mount('<glass-separator></glass-separator>');
  const shape = await page.evaluate(() => {
    const root = document.querySelector('glass-separator')!.shadowRoot!;
    return { hr: root.querySelectorAll('hr').length, base: root.querySelectorAll('hr[part="base"]').length, aria: root.querySelector('hr')!.getAttribute('aria-orientation') };
  });
  expect(shape).toEqual({ hr: 1, base: 1, aria: null });
  expect(await page.getByRole('separator').count()).toBe(1);
});

test('P-2 line: 1px thick, light and dark token colours', async () => {
  await mount('<glass-separator></glass-separator>');
  expect((await geometry()).blockStart).toBe('1px');
  expectColour(await lineColour(), [0, 0, 0, 0.12]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expectColour(await lineColour(), [255, 255, 255, 0.17]);
});

test('P-2b the colour can be overridden with --glass-separator-color', async () => {
  await mount('<glass-separator style="--glass-separator-color: rgb(255, 0, 0)"></glass-separator>');
  expectColour(await lineColour(), [255, 0, 0, 1]);
});

const INSETS = [
  ['none', 0, 0],
  ['leading', 16, 0],
  ['trailing', 0, 16],
  ['both', 16, 16],
] as const;

for (const [inset, start, end] of INSETS) {
  test(`P-3 inset="${inset}" on iOS: ${start}px at the leading side, ${end}px at the trailing side, LTR and RTL`, async () => {
    await mount(
      `<div style="inline-size: 200px"><glass-separator platform="ios" inset="${inset}"></glass-separator></div>` +
        `<div style="inline-size: 200px" dir="rtl"><glass-separator platform="ios" inset="${inset}"></glass-separator></div>`,
    );
    const ltr = await geometry(0);
    expect(ltr.hr.x - ltr.host.x).toBe(start);
    expect(ltr.host.x + ltr.host.width - ltr.hr.right).toBe(end);
    // Right-to-left: leading is the right side.
    const rtl = await geometry(1);
    expect(rtl.host.x + rtl.host.width - rtl.hr.right).toBe(start);
    expect(rtl.hr.x - rtl.host.x).toBe(end);
  });
}

test('P-3b on macOS the amount is 20px', async () => {
  await mount('<div style="inline-size: 200px"><glass-separator platform="macos" inset="both"></glass-separator></div>');
  const g = await geometry();
  expect(g.hr.x - g.host.x).toBe(20);
  expect(g.host.x + g.host.width - g.hr.right).toBe(20);
});

test('P-3c --glass-separator-inset overrides the amount', async () => {
  await mount('<div style="inline-size: 200px"><glass-separator inset="leading" style="--glass-separator-inset: 7px"></glass-separator></div>');
  const g = await geometry();
  expect(g.hr.x - g.host.x).toBe(7);
});

test('P-4 vertical in a flex row of height 40: 40 tall, 1 wide, aria-orientation vertical', async () => {
  await mount('<div style="display: flex; block-size: 40px"><glass-separator orientation="vertical"></glass-separator></div>');
  const g = await geometry();
  expect(g.hr.height).toBe(40);
  expect(g.hr.width).toBe(1);
  expect(g.inlineStart).toBe('1px');
  expect(await page.evaluate(() => document.querySelector('glass-separator')!.shadowRoot!.querySelector('hr')!.getAttribute('aria-orientation'))).toBe('vertical');
});

test('P-4b vertical inset is on the block axis: leading is the top, trailing the bottom', async () => {
  await mount(
    '<div style="display: flex; block-size: 100px"><glass-separator platform="ios" orientation="vertical" inset="both"></glass-separator></div>',
  );
  const g = await geometry();
  expect(g.hr.y - g.host.y).toBe(16);
  expect(g.host.y + g.host.height - g.hr.bottom).toBe(16);
  expect(g.hr.height).toBe(68);
});

test('P-5 properties set before define() and in the same task as append: the first frame is already right', async () => {
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<div id="row" style="display: flex; block-size: 60px"></div>';
    const el = document.createElement('glass-separator') as Sep;
    // Not defined yet: these are plain own properties until the upgrade.
    el.inset = 'both';
    el.orientation = 'vertical';
    window.glassSeparator.defineAll();
    document.querySelector('#row')!.append(el);
    // Same task: no await has happened since the append. Read the first frame the browser would paint.
    const first = await new Promise<{ aria: string | null; width: number; height: number; reflected: string[] }>((resolve) => {
      requestAnimationFrame(() => {
        const hr = el.shadowRoot!.querySelector('hr');
        const box = hr?.getBoundingClientRect();
        resolve({
          aria: hr?.getAttribute('aria-orientation') ?? null,
          width: box?.width ?? -1,
          height: box?.height ?? -1,
          reflected: [el.getAttribute('orientation') ?? '', el.getAttribute('inset') ?? ''],
        });
      });
    });
    return first;
  });
  expect(result.aria).toBe('vertical');
  expect(result.width).toBe(1);
  expect(result.height).toBeGreaterThan(0);
  expect(result.reflected).toEqual(['vertical', 'both']);
});

test('P-6 forced colours: the line is still drawn, in a system colour', async () => {
  if (engineName !== 'chromium') return;
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-separator></glass-separator><span id="probe" style="color: CanvasText">x</span>');
  const colour = await lineColour();
  const probe = await page.evaluate(() => getComputedStyle(document.querySelector('#probe')!).color);
  expect(colour[3]).toBe(1);
  expect(`rgb(${colour.slice(0, 3).join(', ')})`).toBe(probe);
  expect((await geometry()).blockStart).toBe('1px');
});

test('P-7 Increase Contrast (setting and media query) and Reduce Transparency (setting): the tertiary label colour', async () => {
  await mount('<glass-separator></glass-separator>');
  const normal = await lineColour();
  expectColour(normal, [0, 0, 0, 0.12]);
  // Light tertiary label colour: rgb(60 60 67 / 0.3).
  const tertiary = [60, 60, 67, 0.3];
  const state = (name: string) => page.evaluate((n) => document.querySelector('glass-separator')!.matches(`:state(${n})`), name);

  await page.evaluate(async () => {
    window.glassSeparator.configure({ contrast: 'more' });
    await (document.querySelector('glass-separator') as Sep).updateComplete;
  });
  expectColour(await lineColour(), tertiary);
  expect(await state('more-contrast')).toBe(true);
  await page.evaluate(async () => {
    window.glassSeparator.resetConfig();
    await (document.querySelector('glass-separator') as Sep).updateComplete;
  });
  expectColour(await lineColour(), [0, 0, 0, 0.12]);

  await page.evaluate(async () => {
    window.glassSeparator.configure({ transparency: 'reduced' });
    await (document.querySelector('glass-separator') as Sep).updateComplete;
  });
  expectColour(await lineColour(), tertiary);
  expect(await state('reduced-transparency')).toBe(true);
  await page.evaluate(async () => {
    window.glassSeparator.resetConfig();
    await (document.querySelector('glass-separator') as Sep).updateComplete;
  });

  await page.emulateMedia({ contrast: 'more' });
  await page.waitForFunction(() => document.querySelector('glass-separator')!.matches(':state(more-contrast)'));
  expectColour(await lineColour(), tertiary);
});

test('P-7b an own --glass-separator-color wins under Increase Contrast', async () => {
  await mount('<glass-separator style="--glass-separator-color: rgb(255, 0, 0)"></glass-separator>');
  await page.evaluate(async () => {
    window.glassSeparator.configure({ contrast: 'more' });
    await (document.querySelector('glass-separator') as Sep).updateComplete;
  });
  expectColour(await lineColour(), [255, 0, 0, 1]);
});

// WebGL is probed in Chromium only here (software GL); the other engines ignore the attribute for a separator all the same.
for (const renderer of ['css', 'svg', 'webgl'] as const) {
  test(`P-8 the same pixels under renderer="${renderer}" (horizontal, inset, vertical)`, async () => {
    await page.evaluate(() => window.glassSeparator.useWebgl());
    const markup = (r: string) =>
      `<div style="inline-size: 120px; padding: 8px; background: white"><glass-separator ${r} inset="both" platform="ios"></glass-separator></div>` +
      `<div style="display: flex; block-size: 40px; padding: 8px; background: white"><glass-separator ${r} orientation="vertical"></glass-separator></div>`;
    await mount(markup(''));
    const reference = await page.screenshot();
    await mount(markup(`renderer="${renderer}"`));
    const shot = await page.screenshot();
    expect(shot.equals(reference)).toBe(true);
    // And it is not blank: the line is there.
    expect((await geometry()).blockStart).toBe('1px');
  });
}

test('P-9 axe: horizontal, vertical and inset are clean', async () => {
  await mount(
    '<main><h1>Separators</h1><glass-separator></glass-separator><glass-separator inset="both"></glass-separator>' +
      '<div style="display: flex; block-size: 40px"><glass-separator orientation="vertical"></glass-separator></div></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'separator test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('P-10 importing the module defines nothing and adds nothing to the page', async () => {
  // The bundle was loaded in beforeEach and nobody called define().
  const state = await page.evaluate(() => ({ defined: customElements.get('glass-separator') !== undefined, body: document.body.childElementCount }));
  expect(state).toEqual({ defined: false, body: 0 });
  await page.evaluate(() => window.glassSeparator.defineAll());
  expect(await page.evaluate(() => customElements.get('glass-separator') !== undefined)).toBe(true);
});
