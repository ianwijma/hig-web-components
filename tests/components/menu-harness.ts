// Shared browser harness of the menu tests: bundles menu-fixture.ts, opens a fresh page per test and mounts markup.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

const TEST_TIMEOUT_MS = 30_000;

export interface MenuHarness {
  /** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
  test(name: string, run: () => Promise<void>, options?: BrowserContextOptions): void;
  /** Defines the elements and puts markup on the page. Waits for every menu element to render. */
  mount(markup: string): Promise<void>;
  /** The page of the running test. */
  page(): Page;
}

/** Creates a harness. Call it once per test file. */
export function menuHarness(): MenuHarness {
  let browser: Browser;
  let context: BrowserContext | undefined;
  let page: Page;
  let code: string;
  let ready: Promise<void> | undefined;

  const launch = async (): Promise<void> => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./menu-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    browser = await { chromium, webkit, firefox }[engineName].launch(
      engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
    );
  };

  const open = async (options: BrowserContextOptions): Promise<void> => {
    await (ready ??= launch());
    await context?.close();
    context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
    page = await context.newPage();
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
  };

  return {
    page: () => page,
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
      await page.evaluate(async (html) => {
        window.glassMenuComponent.defineAll();
        // Page-level rules of axe: a title and a language.
        document.title = 'Menu';
        document.documentElement.lang = 'en';
        document.body.innerHTML = html;
        await Promise.all(
          [...document.querySelectorAll('glass-menu, glass-menu-item, glass-menu-section')].map(
            (element) => (element as unknown as { updateComplete: Promise<unknown> }).updateComplete,
          ),
        );
      }, markup);
    },
  };
}

/**
 * A menu with an invoker, in the page. `items` is the markup of the menu content, `attrs` go on the menu. The platform is
 * `ios` unless a test is about macOS: macOS flashes the chosen row before the menu closes, which a test of the state does not want to wait for.
 */
export function menuMarkup(items: string, platform: 'ios' | 'macos' = 'ios', attrs = ''): string {
  return `<div style="position:relative;block-size:900px;inline-size:900px">
    <button id="before" style="position:absolute;left:10px;top:10px">Before</button>
    <glass-button id="inv" style="position:absolute;left:300px;top:200px" commandfor="m" command="toggle-popover">Actions</glass-button>
    <glass-menu id="m" label="Actions" platform="${platform}" ${attrs}>${items}</glass-menu>
    <button id="after" style="position:absolute;left:600px;top:10px">After</button>
  </div>`;
}
