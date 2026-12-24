// Shared by the browser tests of the wheel pickers and the Date base (S27): starts the engine, loads the fixture, and reads a picker.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

/** What the tests use of a picker. */
export type Picker = HTMLElement & {
  value: string;
  values: string[];
  valueAsNumber: number;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
};

export const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

/** Sets up one page per test. The page is `harness.page`. */
export function wheelHarness(options: BrowserContextOptions = {}) {
  let browser: Browser;
  let context: BrowserContext;
  let code: string;
  const harness = {
    page: undefined as unknown as Page,

    /** Puts markup in the page and waits until every picker stands still. */
    async mount(markup: string): Promise<void> {
      await harness.page.evaluate(async (html) => {
        window.glassWheels.defineAll();
        document.body.innerHTML = html;
        await Promise.all([...document.querySelectorAll('*')].map((element) => (element as Picker).updateComplete));
        // The first frame ends the start of a picker: from then on a new value turns the wheel.
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, markup);
    },

    value: (selector = '#p') => harness.page.locator(selector).evaluate((element) => (element as Picker).value),

    /** Records `input` and `change` of `#p` with the value at that moment. */
    record: () =>
      harness.page.evaluate(() => {
        const log: string[] = [];
        (window as unknown as { log: string[] }).log = log;
        for (const type of ['input', 'change']) {
          document.querySelector('#p')!.addEventListener(type, (event) => log.push(`${type}:${(event.target as Picker).value}`));
        }
      }),
    log: () => harness.page.evaluate(() => (window as unknown as { log: string[] }).log),

    formData: () => harness.page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()].map(([name, value]) => [name, String(value)])),

    /** The text of the row nearest to the middle of each wheel, measured on the screen. */
    centred: (selector = '#p') =>
      harness.page.locator(selector).evaluate((host) =>
        [...host.shadowRoot!.querySelectorAll('.wheel')].map((wheel) => {
          const box = wheel.getBoundingClientRect();
          const middle = box.top + box.height / 2;
          const away = (row: Element) => {
            const rect = row.getBoundingClientRect();
            return Math.abs(rect.top + rect.height / 2 - middle);
          };
          const row = [...wheel.querySelectorAll('.row')].sort((a, b) => away(a) - away(b))[0];
          return row ? row.textContent!.trim() : '';
        }),
      ),

    /** How far each wheel is from standing exactly on a row, in rows. */
    offset: (selector = '#p', index = 0) =>
      harness.page.locator(selector).evaluate((host, at) => {
        const wheel = host.shadowRoot!.querySelectorAll<HTMLElement>('.wheel')[at]!;
        const box = wheel.getBoundingClientRect();
        const row = wheel.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
        return (row.top + row.height / 2 - (box.top + box.height / 2)) / host.shadowRoot!.querySelector('.band')!.getBoundingClientRect().height;
      }, index),

    /** Waits until no wheel moves any more: the chosen row is exactly in the middle for 20 frames, so the choice is committed too. */
    settle: (selector = '#p') =>
      harness.page.waitForFunction(
        (query) => {
          const host = document.querySelector(query)!;
          const still = [...host.shadowRoot!.querySelectorAll('.wheel')].every((wheel) => {
            const row = wheel.querySelector('[aria-selected="true"]');
            if (!row) return true;
            const [a, b] = [row.getBoundingClientRect(), wheel.getBoundingClientRect()];
            return Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < 0.2;
          });
          const store = window as unknown as { stillFrames?: number };
          store.stillFrames = still ? (store.stillFrames ?? 0) + 1 : 0;
          if (store.stillFrames < 20) return false;
          store.stillFrames = 0;
          return true;
        },
        selector,
        { polling: 'raf' },
      ),

    /** The middle of a wheel, in page px. */
    middle: async (index = 0, selector = '#p') => {
      const box = (await harness.page.locator(`${selector} .wheel`).nth(index).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    },

    /** The live region, name and state of the chosen row of each wheel, as assistive technology gets them. */
    active: (selector = '#p') =>
      harness.page.locator(selector).evaluate((host) =>
        [...host.shadowRoot!.querySelectorAll('.wheel')].map((wheel) => {
          const row = wheel.querySelector(`#${CSS.escape(wheel.getAttribute('aria-activedescendant') ?? 'none')}`);
          return row && row.getAttribute('aria-selected') === 'true' ? (row.getAttribute('aria-label') ?? row.textContent!.trim()) : null;
        }),
      ),
  };

  beforeAll(async () => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./wheel-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    // The software rasteriser lets headless Chromium make a WebGL 2 context (the renderer test).
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
  });

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(async () => {
    context = await browser.newContext(options);
    harness.page = await context.newPage();
    await harness.page.goto('about:blank');
    await harness.page.addScriptTag({ content: code });
  });

  afterEach(async () => {
    await context.close();
  });

  return harness;
}
