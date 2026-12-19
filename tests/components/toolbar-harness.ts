// Shared browser harness of the toolbar tests: bundles toolbar-fixture.ts, opens a fresh page per test and mounts markup.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

const TEST_TIMEOUT_MS = 60_000;

export interface ToolbarHarness {
  /** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
  test(name: string, run: () => Promise<void>, options?: BrowserContextOptions): void;
  /** Defines the elements and puts markup on the page. Waits for every element to render and for the bars to lay out. */
  mount(markup: string): Promise<void>;
  /** Waits until the glass of the page is quiet and every element has rendered. */
  settle(): Promise<void>;
  /** The page of the running test. */
  page(): Page;
  /** Errors (console errors and page errors) of the running test. */
  errors(): string[];
  /** Warnings of the running test. */
  warnings(): string[];
}

/** Creates a harness. Call it once per test file. */
export function toolbarHarness(): ToolbarHarness {
  let browser: Browser;
  let context: BrowserContext | undefined;
  let page: Page;
  let code: string;
  let ready: Promise<void> | undefined;
  let errors: string[] = [];
  let warnings: string[] = [];

  const launch = async (): Promise<void> => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./toolbar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization'] } : {},
    );
  };

  const open = async (options: BrowserContextOptions): Promise<void> => {
    await (ready ??= launch());
    await context?.close();
    context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
    page = await context.newPage();
    errors = [];
    warnings = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
      if (message.type() === 'warning') warnings.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
  };

  const settle = async (): Promise<void> => {
    await page.evaluate(async () => {
      const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
      await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
      // The bars lay their items out in a microtask after the first render and again on a resize.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
      let quiet = 0;
      for (let frame = 0; frame < 400 && quiet < 3; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        quiet = window.glassToolbar.pendingFrameClients() === 0 ? quiet + 1 : 0;
      }
    });
  };

  return {
    page: () => page,
    errors: () => errors,
    warnings: () => warnings,
    settle,
    test(name, run, options = {}) {
      bunTest(
        name,
        async () => {
          await open(options);
          try {
            await run();
          } finally {
            await context?.close();
          }
        },
        TEST_TIMEOUT_MS,
      );
    },
    async mount(markup) {
      await page.evaluate((html) => {
        window.glassToolbar.defineAll();
        // Page-level rules of axe: a title and a language.
        document.title = 'Toolbar';
        document.documentElement.lang = 'en';
        document.body.innerHTML = html;
        window.glassToolbar.giveIcons();
      }, markup);
      await settle();
    },
  };
}

/** `count` glass buttons with the ids `b0`, `b1`, ... and the labels "Item 0", "Item 1", ... */
export function buttons(count: number, extra: (index: number) => string = () => ''): string {
  return Array.from({ length: count }, (_, index) => `<glass-button id="b${index}" type="button" variant="glass" ${extra(index)}>Item ${index}</glass-button>`).join('');
}
