// Shared by action-sheet.test.ts, activity-view.test.ts and panel.test.ts: the bundle, the page and small helpers. BROWSER picks the engine (default chromium).
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassDialogBase } from '../../packages/core/src/index';

export const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

/** A phone with touch, so the platform is iOS and the width compact by itself. */
export const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };
/** A tablet: iOS in regular width. */
export const TABLET: BrowserContextOptions = { viewport: { width: 1000, height: 800 }, hasTouch: true };
export const DESKTOP: BrowserContextOptions = { viewport: { width: 1000, height: 800 } };

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

/** Sets up a page per test. Read `page` and `warnings` from the returned object inside a test. */
export function useDialogs() {
  setDefaultTimeout(30_000);
  let browser: Browser;
  let context: BrowserContext | undefined;
  let code: string;
  let errors: string[] = [];

  const h = {
    page: undefined as unknown as Page,
    warnings: [] as string[],

    async openPage(options: BrowserContextOptions = PHONE): Promise<void> {
      await context?.close();
      context = await browser.newContext(options);
      h.page = await context.newPage();
      h.page.setDefaultTimeout(10_000);
      errors = [];
      h.warnings = [];
      h.page.on('pageerror', (error) => errors.push(String(error)));
      h.page.on('console', (message) => {
        if (message.type() === 'warning') h.warnings.push(message.text());
      });
      await h.page.goto('about:blank');
      await h.page.addScriptTag({ content: code });
    },

    /** Defines the elements, puts markup on the page and logs the events of `#d` on `window.__log`. */
    async mount(markup: string): Promise<void> {
      await h.page.evaluate(async (m) => {
        window.glassDialogs.defineAll();
        document.body.style.margin = '0';
        document.body.innerHTML = m;
        const host = document.getElementById('d') as GlassDialogBase;
        await host.updateComplete;
        const log: string[] = [];
        (window as unknown as { __log: string[] }).__log = log;
        for (const name of ['cancel', 'close', 'beforetoggle', 'toggle']) {
          host.addEventListener(name, () => log.push(name === 'close' ? `close:${host.returnValue}` : name));
        }
      }, markup);
    },

    log: (): Promise<string[]> => h.page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]),

    /** Waits until the dialog is open and stands still. */
    async rest(): Promise<void> {
      await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('dialog')!.open);
      await h.page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const dialog = document.getElementById('d')!.shadowRoot!.querySelector('dialog')!;
            let last = '';
            let same = 0;
            const step = (): void => {
              const r = dialog.getBoundingClientRect();
              const now = [r.left, r.top, r.width, r.height].map((n) => n.toFixed(2)).join('|') + getComputedStyle(dialog).opacity;
              same = now === last ? same + 1 : 0;
              last = now;
              if (same >= 6) resolve();
              else requestAnimationFrame(step);
            };
            step();
          }),
      );
    },

    async closed(): Promise<string> {
      await h.page.waitForFunction(() => {
        const host = document.getElementById('d') as GlassDialogBase;
        return !host.shadowRoot!.querySelector('dialog')!.open && !host.open;
      });
      return h.page.evaluate(() => (document.getElementById('d') as GlassDialogBase).returnValue);
    },

    /** Whether the host has a custom state. */
    state: (name: string): Promise<boolean> => h.page.evaluate((s) => document.getElementById('d')!.matches(`:state(${s})`), name),

    /** The box of an element, or of a part inside the shadow root of `#d`. */
    box: (selector: string, inside = false): Promise<Box> =>
      h.page.evaluate(
        ([s, shadow]) => {
          const root: ParentNode = shadow ? document.getElementById('d')!.shadowRoot! : document;
          const { left, right, top, bottom, width, height } = root.querySelector(s as string)!.getBoundingClientRect();
          return { left, right, top, bottom, width, height };
        },
        [selector, inside] as const,
      ),

    /** The text or value of the element that has focus, looking into the shadow root of `#d`. */
    active: (): Promise<string> =>
      h.page.evaluate(() => {
        const host = document.activeElement;
        const inner = host?.id === 'd' ? host.shadowRoot!.activeElement : host;
        return (inner?.getAttribute('value') || inner?.id || inner?.textContent?.trim() || inner?.localName) ?? '';
      }),
  };

  beforeAll(async () => {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [babelDecorators()],
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('./anchored-dialog-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
      },
    });
    const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
    code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
    browser = await { chromium, webkit, firefox }[engineName].launch(engineName === 'chromium' ? { args: ['--disable-gpu-rasterization'] } : {});
  });
  afterAll(async () => {
    await browser?.close();
  });
  beforeEach(async () => {
    await h.openPage();
  });
  afterEach(async () => {
    expect(errors).toEqual([]);
    await context?.close();
    context = undefined;
  });
  return h;
}
