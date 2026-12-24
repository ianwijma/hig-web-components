// Shared set-up of the colour picker, colour well and image well tests (S30): one bundle, one page per test, an event log.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

export const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

export type Control = HTMLElement & {
  value: string;
  file: File | null;
  view: string;
  strings: unknown;
  validity: ValidityState;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formStateRestoreCallback(state: unknown, mode: 'restore' | 'autocomplete'): void;
};

export interface Harness {
  readonly page: Page;
  /** Starts again with a page on a touch device (a coarse pointer). Call it before `mount`. */
  touch(): Promise<void>;
  /** Puts the markup in the page and waits for every component in it. */
  mount(markup: string): Promise<void>;
  /** Records `input`, `change` and `invalid` that reach the form or body, with the value (or file name) at that moment. */
  record(selector: string): Promise<void>;
  log(): Promise<string[]>;
  value(selector: string): Promise<string>;
  /** The entries of the first form; a file as `name:type`. */
  formData(): Promise<[string, string][]>;
  axe(): Promise<string[]>;
}

/** Registers the bun hooks and returns the harness. Call it once at the top of a test file. */
export function colorImageHarness(): Harness {
  // The CI machine is several times slower than a desktop; a test that hits the default 5 s also takes the ones after it down.
  setDefaultTimeout(60_000);
  let browser: Browser;
  let context: BrowserContext;
  let page: Page;
  let code: string;
  let errors: string[];

  beforeAll(async () => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./color-image-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    // The software rasteriser lets headless Chromium make a WebGL 2 context.
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
  });

  afterAll(async () => {
    await browser?.close();
  });

  const newPage = async (options: BrowserContextOptions = {}): Promise<void> => {
    // Wide enough for the popover presentation. A context is needed because axe opens its own pages.
    context = await browser.newContext({ viewport: { width: 1000, height: 800 }, ...options });
    page = await context.newPage();
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
  };

  beforeEach(async () => {
    errors = [];
    await newPage();
  });

  afterEach(async () => {
    await context.close();
    expect(errors).toEqual([]);
  });

  return {
    get page() {
      return page;
    },
    touch: async () => {
      await context.close();
      await newPage({ hasTouch: true, isMobile: engineName !== 'firefox' });
      // Without it a mobile browser lays the page out 980 wide.
      await page.evaluate(() => {
        document.head.innerHTML += '<meta name="viewport" content="width=device-width, initial-scale=1">';
      });
    },
    mount: (markup) =>
      page.evaluate(async (html) => {
        window.glassColorImage.defineAll();
        document.body.innerHTML = html;
        await Promise.all([...document.body.querySelectorAll('glass-color-picker, glass-color-well, glass-image-well')].map((e) => (e as Control).updateComplete));
      }, markup),
    record: (selector) =>
      page.evaluate((s) => {
        const el = document.querySelector(s) as Control;
        const log: string[] = [];
        (window as unknown as { log: string[] }).log = log;
        for (const type of ['input', 'change', 'invalid']) el.addEventListener(type, (event) => log.push(`${event.type}:${(event.target as Control).value}`));
      }, selector),
    log: () => page.evaluate(() => (window as unknown as { log: string[] }).log),
    value: (selector) => page.evaluate((s) => (document.querySelector(s) as Control).value, selector),
    formData: () =>
      page.evaluate(() =>
        ([...new FormData(document.querySelector('form')!).entries()] as unknown as [string, string | File][]).map(([name, entry]): [string, string] => [
          name,
          typeof entry === 'string' ? entry : `${entry.name}:${entry.type}`,
        ]),
      ),
    axe: async () => (await new AxeBuilder({ page }).include('body').disableRules(['region', 'page-has-heading-one', 'landmark-one-main', 'document-title', 'html-has-lang']).analyze()).violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`)),
  };
}
