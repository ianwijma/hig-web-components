// Shared browser harness of nav-bar.test.ts and nav-stack.test.ts: bundles nav-fixture.ts, opens a fresh page per test on a real URL
// (the navigation stack writes history entries, which about:blank cannot take) and mounts markup.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

export const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

export interface NavHarness {
  test(name: string, run: () => Promise<void>, options?: BrowserContextOptions): void;
  /** Defines the elements, puts markup on the page and waits until everything has rendered. */
  mount(markup: string): Promise<void>;
  /** Waits for the updates and two frames. */
  settle(): Promise<void>;
  page(): Page;
  /** Console errors and page errors of the running test. */
  errors(): string[];
  warnings(): string[];
}

export function navHarness(): NavHarness {
  let browser: Browser;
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
        lib: { entry: fileURLToPath(new URL('./nav-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
  };

  const settle = async (): Promise<void> => {
    await page.evaluate(async () => {
      const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
      for (let round = 0; round < 2; round += 1) {
        await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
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
          await (ready ??= launch());
          const context: BrowserContext = await browser.newContext({ viewport: { width: 800, height: 700 }, ...options });
          try {
            page = await context.newPage();
            errors = [];
            warnings = [];
            page.on('console', (message) => {
              if (message.type() === 'error') errors.push(message.text());
              if (message.type() === 'warning' && !message.text().startsWith('Lit is in dev mode')) warnings.push(message.text());
            });
            page.on('pageerror', (error) => errors.push(error.message));
            await context.route('https://glass.test/**', (route) =>
              route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><head><title>Navigation</title></head><body id="storybook-root" style="margin: 0"></body></html>' }),
            );
            await page.goto('https://glass.test/start');
            await page.addScriptTag({ content: code });
            await run();
          } finally {
            await context.close();
          }
        },
        60_000,
      );
    },
    async mount(markup) {
      await page.evaluate((html) => {
        window.glassNavigation.defineAll();
        document.body.innerHTML = html;
      }, markup);
      await settle();
    },
  };
}
