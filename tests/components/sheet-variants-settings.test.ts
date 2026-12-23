// glass-page-sheet, glass-form-sheet and glass-full-screen-cover (S20), definition of done: the G3 settings at the four resolution
// steps (component, `<glass-config>` area, global `configure()`, default). The cover is not glass and has no drag, so only platform,
// colour scheme and motion apply to it. `contrast` and `transparency` are global-only settings: their steps are the root attribute,
// `configure()`, the media query (contrast only: no engine emulates Reduce Transparency here) and the default (D: Q7).
// `renderer` is checked as the setting the surface resolves, not as the renderer that draws: without WebGL (CI Firefox) a surface
// that asks for `webgl` draws with CSS.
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

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./sheet-variants-settings-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 60_000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A phone width without touch: the default platform is macOS, and the two sheets are bottom sheets with a drag.
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Setting = 'platform' | 'colorScheme' | 'motion' | 'renderer' | 'glassLevel' | 'gestures';

const ATTRIBUTE: Record<Setting, string> = {
  platform: 'platform',
  colorScheme: 'color-scheme',
  motion: 'motion',
  renderer: 'renderer',
  glassLevel: 'glass-level',
  gestures: 'gestures',
};

/** The values of the steps: each differs from the step below it. `expected` is what is observed at default, global, area, component. */
const STEPS: Record<Setting, { global: unknown; area: string; component: string; expected: [string, string, string, string] }> = {
  platform: { global: 'ios', area: 'macos', component: 'ios', expected: ['macos', 'ios', 'macos', 'ios'] },
  colorScheme: { global: 'dark', area: 'light', component: 'dark', expected: ['light', 'dark', 'light', 'dark'] },
  motion: { global: 'none', area: 'reduced', component: 'none', expected: ['full', 'none', 'reduced', 'none'] },
  renderer: { global: 'webgl', area: 'css', component: 'webgl', expected: ['css', 'webgl', 'css', 'webgl'] },
  glassLevel: { global: 'clear', area: 'frosted', component: 'thin', expected: ['regular', 'clear', 'frosted', 'thin'] },
  gestures: { global: false, area: 'on', component: 'off', expected: ['drags', 'still', 'drags', 'still'] },
};

async function mount(tag: string): Promise<void> {
  await page.evaluate(async (tag) => {
    window.glassSheetVariantsSettings.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = `<glass-config id="area"><${tag} id="s" aria-label="Test" grabber-label="Resize sheet" detents="medium large"><p>Text of the sheet.</p></${tag}></glass-config>`;
    const element = document.getElementById('s') as HTMLElement & { show(): Promise<boolean> };
    await element.show();
  }, tag);
  await rest();
}

/** Waits until the dialog stands still. */
async function rest(): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const dialog = document.getElementById('s')!.shadowRoot!.querySelector('dialog')!;
        let last = '';
        let same = 0;
        const step = (): void => {
          const r = dialog.getBoundingClientRect();
          const now = `${r.top.toFixed(2)}|${r.height.toFixed(2)}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 6) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

/** Drags the text of the sheet down a little, slowly, and tells whether the sheet followed. */
async function drag(): Promise<string> {
  await rest();
  const box = (await page.locator('#s p').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 40, { steps: 8 });
  const dragging = await page.evaluate(() => document.getElementById('s')!.matches(':state(dragging)'));
  // Back to the start before the release: the last movement is upward, so the release can never dismiss the sheet.
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.up();
  return dragging ? 'drags' : 'still';
}

function observe(setting: Setting): Promise<string> {
  if (setting === 'gestures') return drag();
  return page.evaluate((setting) => {
    const el = document.getElementById('s')!;
    const shadow = el.shadowRoot!;
    const surface = shadow.querySelector('glass-surface');
    const state = (host: Element, prefix: string, names: string[]): string => names.filter((name) => host.matches(`:state(${prefix}-${name})`)).join();
    if (setting === 'platform') return state(el, 'platform', ['ios', 'macos']);
    if (setting === 'motion') return state(el, 'motion', ['full', 'reduced', 'none']);
    if (setting === 'renderer') return window.glassSheetVariantsSettings.resolveSetting(surface!, 'renderer');
    if (setting === 'glassLevel') return state(surface!, 'glass-level', ['frosted', 'thick', 'regular', 'thin', 'clear']);
    // The colour scheme shows in the background: of the large look of a sheet, of the dialog of the cover.
    const background = getComputedStyle(shadow.querySelector('.opaque') ?? shadow.querySelector('dialog')!).backgroundColor;
    const [r, g, b] = background.match(/[\d.]+/g)!.map(Number);
    return r! + g! + b! > (background.startsWith('color(') ? 1.5 : 382) ? 'light' : 'dark';
  }, setting);
}

/** Lets the elements finish the update that a change of a setting asked for, then asserts the value. */
async function expectValue(setting: Setting, expected: string, step: string): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    await (document.getElementById('s') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  expect(`${step}: ${await observe(setting)}`).toBe(`${step}: ${expected}`);
}

const attribute = (id: 'area' | 's', name: string, value: string | null): Promise<void> =>
  page.evaluate(
    ([id, name, value]) => {
      const element = document.getElementById(id!)!;
      if (value === null) element.removeAttribute(name!);
      else element.setAttribute(name!, value!);
    },
    [id, name, value] as const,
  );

async function fourSteps(setting: Setting): Promise<void> {
  const { global, area, component, expected } = STEPS[setting];
  const name = ATTRIBUTE[setting];
  await expectValue(setting, expected[0], 'default');
  await page.evaluate(([key, value]) => window.glassSheetVariantsSettings.configure({ [key as string]: value }), [setting, global] as const);
  await expectValue(setting, expected[1], 'global');
  await attribute('area', name, area);
  await expectValue(setting, expected[2], 'area');
  await attribute('s', name, component);
  await expectValue(setting, expected[3], 'component');
  // And back down: each step shows again when the one above it goes.
  await attribute('s', name, null);
  await expectValue(setting, expected[2], 'area again');
  await attribute('area', name, null);
  await expectValue(setting, expected[1], 'global again');
  await page.evaluate(() => window.glassSheetVariantsSettings.resetConfig());
  await expectValue(setting, expected[0], 'default again');
}

const TAGS: Array<{ tag: string; settings: Setting[] }> = [
  { tag: 'glass-page-sheet', settings: ['platform', 'colorScheme', 'motion', 'renderer', 'glassLevel', 'gestures'] },
  { tag: 'glass-form-sheet', settings: ['platform', 'colorScheme', 'motion', 'renderer', 'glassLevel', 'gestures'] },
  { tag: 'glass-full-screen-cover', settings: ['platform', 'colorScheme', 'motion'] },
];

for (const { tag, settings } of TAGS) {
  for (const setting of settings) {
    test(`${tag}: ${setting} resolves in four steps (component, glass-config area, configure(), default)`, async () => {
      await mount(tag);
      await fourSteps(setting);
    }, 90_000);
  }
}

for (const tag of ['glass-page-sheet', 'glass-form-sheet']) {
  for (const { setting, on, query } of [
    { setting: 'contrast', on: 'more', query: true },
    { setting: 'transparency', on: 'reduced', query: false },
  ]) {
    const mode = setting === 'contrast' ? 'more-contrast' : 'reduced-transparency';
    test(`${tag}: ${setting} resolves in its global steps (root attribute, configure()${query ? ', media query' : ''}, default)`, async () => {
      await mount(tag);
      const expectOn = async (value: boolean): Promise<void> => {
        await page.waitForFunction(
          ([mode, value]) =>
            document.getElementById('s')!.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelector(`.${mode as string}`) !== null === value,
          [mode, value] as const,
        );
      };
      const configure = (value: string): Promise<void> =>
        page.evaluate(([key, value]) => window.glassSheetVariantsSettings.configure({ [key!]: value }), [setting, value] as const);
      const root = (value: string | null): Promise<void> =>
        page.evaluate(([name, value]) => (value === null ? document.documentElement.removeAttribute(name!) : document.documentElement.setAttribute(name!, value!)), [
          setting,
          value,
        ] as const);
      await expectOn(false);
      if (query) {
        await page.emulateMedia({ contrast: 'more' });
        await expectOn(true);
        await page.emulateMedia({ contrast: 'no-preference' });
        await expectOn(false);
      }
      await configure(on);
      await expectOn(true);
      // The root attribute wins over configure(): `auto` follows the media query, which is off. The two calls make the elements read again.
      await root('auto');
      await configure('auto');
      await configure(on);
      await expectOn(false);
      await root(on);
      await expectOn(true);
      await root(null);
      await page.evaluate(() => window.glassSheetVariantsSettings.resetConfig());
      await expectOn(false);
    }, 60_000);
  }
}
