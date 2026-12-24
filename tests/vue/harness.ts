// Shared set-up of the Vue browser tests: bundles tests/vue/fixture.ts once, opens a fresh page per test.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach } from 'bun:test';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { browserBundle } from './bundle';
import type { FixtureState } from './fixtures/state';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

export interface Harness {
  page: Page;
  /** Console warnings, console errors and uncaught page errors of the current test. */
  messages: string[];
  /** Mounts a fixture component. The wrapped elements, and the ones they are made of, are registered by the
   *  wrappers, unless `appDefines` makes the app do it first. The page registers nothing. */
  mount(name: 'AlertValue' | 'ButtonForms' | 'Code' | 'ColorImage' | 'Dialogs' | 'Events' | 'Fake' | 'Hierarchy' | 'Model' | 'Navigation' | 'Palette' | 'PopUpButtonValue' | 'Props' | 'Scroll' | 'Slots' | 'Unmount' | 'Wheels', init?: Partial<FixtureState>, appDefines?: boolean): Promise<void>;
  /** Loads the fixture again on a real URL, for a component that writes history entries (about:blank cannot take them). Before `mount`. */
  realUrl(): Promise<void>;
  /** Waits for every element to finish rendering and for Vue to flush. */
  settle(): Promise<void>;
  /** Reads the shared state (a copy). */
  state(): Promise<FixtureState>;
}

export function useFixture(entry = './fixture.ts'): Harness {
  let browser: Browser;
  let context: BrowserContext;
  let code: string;
  const harness = { messages: [] as string[] } as Harness;

  beforeAll(async () => {
    code = await browserBundle(entry);
    browser = await { chromium, webkit, firefox }[engineName].launch();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
  });
  beforeEach(async () => {
    context = await browser.newContext();
    harness.page = await context.newPage();
    harness.messages = [];
    harness.page.on('console', (message) => {
      if (message.text().startsWith('Lit is in dev mode')) return;
      if (message.type() === 'warning' || message.type() === 'error') harness.messages.push(`${message.type()}: ${message.text()}`);
    });
    harness.page.on('pageerror', (error) => harness.messages.push(`pageerror: ${error.message}`));
    await harness.page.goto('about:blank');
    await harness.page.addScriptTag({ content: code });
  });
  afterEach(async () => {
    await context.close();
  });

  harness.mount = async (name, init = {}, appDefines = false) => {
    await harness.page.evaluate(
      ([n, i, d]) => {
        if (d) window.vueFixture.defineApp();
        window.vueFixture.mount(n as 'Model', i as never);
      },
      [name, init, appDefines] as const,
    );
    await harness.settle();
  };
  harness.realUrl = async () => {
    await context.route('https://glass.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
    await harness.page.goto('https://glass.test/');
    await harness.page.addScriptTag({ content: code });
  };
  harness.settle = async () => {
    await harness.page.evaluate(async () => {
      const pending = [...document.querySelectorAll('*')]
        .map((e) => (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete)
        .filter(Boolean);
      await Promise.all(pending);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });
  };
  harness.state = () => harness.page.evaluate(() => JSON.parse(JSON.stringify(window.vueFixture.state)) as FixtureState);
  return harness;
}
