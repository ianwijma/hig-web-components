// G2: a form-associated host names its wrapped native control from `<label for>` and a wrapping `<label>`.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type CDPSession, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type Field = InstanceType<typeof window.glassA11y.GlassA11yFieldTestElement>;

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
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassA11y.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-a11y-field-test-element')].map((e) => (e as Field).updateComplete));
  }, markup);
}

async function settle() {
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));
}

/** The texts of the elements that name the inner input (element reflection), per field id. */
async function namedBy(): Promise<Record<string, string[]>> {
  return page.evaluate(() => {
    const result: Record<string, string[]> = {};
    for (const el of document.querySelectorAll<Field>('glass-a11y-field-test-element')) {
      result[el.id] = (el.input.ariaLabelledByElements ?? []).map((label) => label.textContent!.trim());
    }
    return result;
  });
}

/** Accessible names of the checkboxes in the browser's own tree. Chromium only (CDP). */
async function checkboxNames(): Promise<string[] | undefined> {
  if (engineName !== 'chromium') return undefined;
  const session: CDPSession = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
    nodes: { ignored?: boolean; role?: { value: string }; name?: { value: string } }[];
  };
  return nodes.filter((n) => !n.ignored && n.role?.value === 'checkbox').map((n) => n.name?.value ?? '');
}

test('label for names the inner control of a form-associated host', async () => {
  await mount(`<label for="x">Wi-Fi</label><glass-a11y-field-test-element id="x"></glass-a11y-field-test-element>`);
  expect(await namedBy()).toEqual({ x: ['Wi-Fi'] });
  const names = await checkboxNames();
  if (names) expect(names).toEqual(['Wi-Fi']);
});

test('a wrapping label names the inner control of a form-associated host', async () => {
  await mount(`<label>Bluetooth <glass-a11y-field-test-element id="y"></glass-a11y-field-test-element></label>`);
  expect((await namedBy()).y?.length).toBe(1);
  const names = await checkboxNames();
  if (names) expect(names[0]).toContain('Bluetooth');
});

test('host aria-label still wins over label elements', async () => {
  await mount(`<label for="z">Label</label><glass-a11y-field-test-element id="z" aria-label="Own"></glass-a11y-field-test-element>`);
  expect(await namedBy()).toEqual({ z: [] });
  const names = await checkboxNames();
  if (names) expect(names).toEqual(['Own']);
});

test('a label added or removed later is followed', async () => {
  await mount(`<glass-a11y-field-test-element id="w"></glass-a11y-field-test-element>`);
  expect(await namedBy()).toEqual({ w: [] });
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<label for="w">Late</label>'));
  await settle();
  expect(await namedBy()).toEqual({ w: ['Late'] });
  await page.evaluate(() => document.querySelector('label')!.remove());
  await settle();
  expect(await namedBy()).toEqual({ w: [] });
});
