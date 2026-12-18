// GlassProgressBase (S41): native progress model, value / max / indeterminate, clamping, naming, the --glass-progress
// channel, the indeterminate custom state and the missing-name warning. Runs through a tiny test subclass.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassProgressTest } from './progress-base-fixture';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./progress-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  page.setDefaultTimeout(3000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    // Lit prints its own dev mode notice as a warning.
    if (message.type() === 'warning' && !message.text().startsWith('Lit is in dev mode')) warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Progress = GlassProgressTest;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassProgress.define();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Progress>('glass-progress-test')].map((el) => el.updateComplete));
  }, markup);
}

/** Runs a function on the first test element in the page, then waits for its update. */
function onEl<T, A = undefined>(fn: (el: Progress, arg: A) => T, arg?: A): Promise<Awaited<T>> {
  // `arg` is a JSON value (`undefined` becomes null); NaN is passed as the string "NaN" and turned back below.
  return page.evaluate(
    `(async () => { const el = document.querySelector('glass-progress-test'); const arg = ${JSON.stringify(arg ?? null)}; const r = await (${fn.toString()})(el, arg === 'NaN' ? NaN : arg); await el.updateComplete; return r; })()`,
  ) as Promise<Awaited<T>>;
}

/** What the inner `<progress>` shows: attributes and the native position (-1 while indeterminate). */
const inner = () =>
  onEl((el) => {
    const progress = el.shadowRoot!.querySelector('progress')!;
    return {
      value: progress.getAttribute('value'),
      max: progress.getAttribute('max'),
      valuetext: progress.getAttribute('aria-valuetext'),
      label: progress.getAttribute('aria-label'),
      position: progress.position,
    };
  });

/** The accessibility tree node of the inner progress: role, name and value properties, as the browser exposes them. */
async function axNode(): Promise<{ role: string; name: string; props: Record<string, unknown> } | undefined> {
  // Chromium only: the accessibility tree comes from the DevTools protocol.
  const client = await context.newCDPSession(page);
  await client.send('Accessibility.enable');
  const { nodes } = (await client.send('Accessibility.getFullAXTree')) as {
    nodes: { role?: { value: string }; name?: { value: string }; value?: { value: unknown }; properties?: { name: string; value: { value: unknown } }[] }[];
  };
  const node = nodes.find((candidate) => candidate.role?.value === 'progressbar');
  if (!node) return undefined;
  const props = Object.fromEntries((node.properties ?? []).map((property) => [property.name, property.value.value]));
  // Chromium puts the current value of a progressbar in the `value` of the node, not in the properties.
  if (node.value) props.valuenow = node.value.value;
  return { role: node.role!.value, name: node.name?.value ?? '', props };
}

const settle = (): Promise<unknown> => page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 60)));

// Value, max and indeterminate

test('a value makes it determinate: native progressbar with a value', async () => {
  await mount('<glass-progress-test label="Upload" value="0.25"></glass-progress-test>');
  expect(await inner()).toMatchObject({ value: '0.25', max: '1', position: 0.25 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
  expect(await onEl((el) => el.indeterminate)).toBe(false);
});

test('max scales the value; a value above max is clamped to max, a negative value to 0', async () => {
  await mount('<glass-progress-test label="Upload" value="3" max="8"></glass-progress-test>');
  expect(await inner()).toMatchObject({ value: '3', max: '8', position: 3 / 8 });
  await onEl((el) => (el.value = 20));
  expect(await inner()).toMatchObject({ value: '8', position: 1 });
  await onEl((el) => (el.value = -5));
  expect(await inner()).toMatchObject({ value: '0', position: 0 });
});

test('no value is indeterminate: no value attribute, native position -1, :state(indeterminate)', async () => {
  await mount('<glass-progress-test label="Loading"></glass-progress-test>');
  expect(await inner()).toMatchObject({ value: null, position: -1 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(true);
  expect(await onEl((el) => el.indeterminate)).toBe(true);
});

test('aria-valuenow is exposed only while determinate (accessibility tree)', async () => {
  if (engineName !== 'chromium') return;
  await mount('<glass-progress-test label="Upload" value="0.5"></glass-progress-test>');
  const determinate = await axNode();
  expect(determinate?.role).toBe('progressbar');
  expect(determinate?.props.valuemin).toBe(0);
  expect(determinate?.props.valuemax).toBe(1);
  expect(determinate?.props.valuenow).toBe(0.5);
  await onEl((el) => el.removeAttribute('value'));
  const indeterminate = await axNode();
  expect(indeterminate?.role).toBe('progressbar');
  expect('valuenow' in (indeterminate?.props ?? {})).toBe(false);
});

test('value that is not a number is indeterminate: null, NaN, empty and text', async () => {
  await mount('<glass-progress-test label="Upload" value="0.5"></glass-progress-test>');
  for (const input of [null, 'NaN']) {
    await onEl((el) => (el.value = 0.5));
    await onEl((el, next) => (el.value = next as number | null), input);
    expect((await inner()).value).toBeNull();
    expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(true);
  }
  await onEl((el) => (el.value = 0.5));
  await onEl((el) => (el.value = undefined));
  expect((await inner()).value).toBeNull();
  for (const text of ['', 'abc']) {
    await onEl((el) => el.setAttribute('value', '0.5'));
    await onEl((el, next) => el.setAttribute('value', next), text);
    expect((await inner()).value).toBeNull();
  }
});

test('value of Infinity is full and -Infinity is empty, from the attribute and from code (NaN stays indeterminate)', async () => {
  await mount('<glass-progress-test label="Upload" value="0.5" max="8"></glass-progress-test>');
  await onEl((el) => el.setAttribute('value', '1e400'));
  expect(await inner()).toMatchObject({ value: '8', max: '8' });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
  await onEl((el) => el.setAttribute('value', '-1e400'));
  expect(await inner()).toMatchObject({ value: '0', max: '8' });
  await onEl((el) => (el.value = Infinity));
  expect((await inner()).value).toBe('8');
  await onEl((el) => (el.value = -Infinity));
  expect((await inner()).value).toBe('0');
  await onEl((el) => (el.value = NaN));
  expect((await inner()).value).toBeNull();
  await onEl((el) => el.setAttribute('value', 'Infinity'));
  expect((await inner()).value).toBe('8');
  // A max of Infinity is still not a usable max: 1.
  await onEl((el) => el.setAttribute('max', '1e400'));
  expect((await inner()).max).toBe('1');
});

test('removing value or max never throws: back to indeterminate and to max 1', async () => {
  await mount('<glass-progress-test label="Upload" value="3" max="8"></glass-progress-test>');
  await onEl((el) => el.removeAttribute('value'));
  await onEl((el) => el.removeAttribute('max'));
  expect(await inner()).toMatchObject({ value: null, max: '1', position: -1 });
  await onEl((el) => el.setAttribute('value', '0.5'));
  expect(await inner()).toMatchObject({ value: '0.5', max: '1' });
});

test('max that is zero, negative, null or text is 1', async () => {
  await mount('<glass-progress-test label="Upload" value="0.5"></glass-progress-test>');
  for (const bad of ['0', '-3', 'abc', '']) {
    await onEl((el) => el.setAttribute('max', '4'));
    await onEl((el, next) => el.setAttribute('max', next), bad);
    expect((await inner()).max).toBe('1');
  }
  await onEl((el) => (el.max = null));
  expect((await inner()).max).toBe('1');
});

test('pre-upgrade properties win over the markup', async () => {
  await page.evaluate(async () => {
    document.body.innerHTML = '<glass-progress-test label="Upload" value="0.1"></glass-progress-test>';
    (document.querySelector('glass-progress-test') as Progress).value = 0.6;
    window.glassProgress.define();
    await customElements.whenDefined('glass-progress-test');
    await (document.querySelector('glass-progress-test') as Progress).updateComplete;
  });
  expect((await inner()).value).toBe('0.6');
});

// Value text

test('value-text becomes aria-valuetext and goes away with the attribute', async () => {
  await mount('<glass-progress-test label="Upload" value="3" max="8" value-text="3 of 8 files"></glass-progress-test>');
  expect((await inner()).valuetext).toBe('3 of 8 files');
  await onEl((el) => el.removeAttribute('value-text'));
  expect((await inner()).valuetext).toBeNull();
  await onEl((el) => (el.valueText = null));
  expect((await inner()).valuetext).toBeNull();
});

// Name

test('the label attribute names the inner progress', async () => {
  await mount('<glass-progress-test label="Upload" value="0.5"></glass-progress-test>');
  expect((await inner()).label).toBe('Upload');
  expect(warnings).toEqual([]);
  await onEl((el) => (el.label = 'Download'));
  await settle();
  expect((await inner()).label).toBe('Download');
});

test('the host aria-label wins over label', async () => {
  await mount('<glass-progress-test label="Own" aria-label="From host" value="0.5"></glass-progress-test>');
  expect((await inner()).label).toBe('From host');
});

test('aria-labelledby and an outer <label for> win over label', async () => {
  await mount(
    '<span id="t">Storage used</span><glass-progress-test id="p" label="Own" aria-labelledby="t" value="0.5"></glass-progress-test>',
  );
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Storage used');
  expect((await inner()).label).toBeNull();
  await page.evaluate(() => {
    document.body.innerHTML = '<label for="p">Disk</label><glass-progress-test id="p" label="Own" value="0.5"></glass-progress-test>';
  });
  await page.evaluate(() => (document.querySelector('glass-progress-test') as Progress).updateComplete);
  await settle();
  expect((await inner()).label).toBeNull();
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Disk');
});

test('no name at all warns once in development and the progress is still exposed', async () => {
  await mount('<glass-progress-test value="0.5"></glass-progress-test>');
  expect(warnings.filter((text) => text.includes('no accessible name')).length).toBe(1);
  if (engineName === 'chromium') expect((await axNode())?.role).toBe('progressbar');
});

test('aria-hidden="true" on the host says nothing warns', async () => {
  await mount('<glass-progress-test aria-hidden="true" value="0.5"></glass-progress-test>');
  expect(warnings).toEqual([]);
});

test('removing label or the host aria-label never throws and clears the name', async () => {
  await mount('<glass-progress-test label="Upload" value="0.5"></glass-progress-test>');
  await onEl((el) => el.removeAttribute('label'));
  await settle();
  expect((await inner()).label).toBeNull();
  await onEl((el) => (el.label = null));
  await onEl((el) => el.setAttribute('aria-label', 'Now named'));
  await settle();
  expect((await inner()).label).toBe('Now named');
  await onEl((el) => el.removeAttribute('aria-label'));
  await settle();
  expect((await inner()).label).toBeNull();
});

// The --glass-progress channel

const channel = (): Promise<number> =>
  onEl((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.base')!).getPropertyValue('--glass-progress')));

test('--glass-progress is on .base: set at once on the first render, 0 while indeterminate', async () => {
  await mount('<glass-progress-test label="Upload" value="0.4"></glass-progress-test>');
  expect(await channel()).toBeCloseTo(0.4, 5);
  await page.evaluate(() => {
    document.body.innerHTML = '<glass-progress-test label="Upload"></glass-progress-test>';
  });
  await page.evaluate(() => (document.querySelector('glass-progress-test') as Progress).updateComplete);
  expect(await channel()).toBe(0);
});

test('a value change animates to the new fraction (state), and jumps with motion="none"', async () => {
  await mount('<glass-progress-test label="Upload" value="0"></glass-progress-test>');
  await onEl((el) => (el.value = 1));
  // Waits for the end of the spring.
  await page.waitForFunction(
    () => parseFloat(getComputedStyle(document.querySelector('glass-progress-test')!.shadowRoot!.querySelector('.base')!).getPropertyValue('--glass-progress')) === 1,
  );
  await mount('<glass-progress-test label="Upload" motion="none" value="0"></glass-progress-test>');
  await onEl((el) => (el.value = 0.75));
  expect(await channel()).toBe(0.75);
});

test('the fraction is clamped: a value above max is 1', async () => {
  await mount('<glass-progress-test label="Upload" motion="none" value="5" max="2"></glass-progress-test>');
  expect(await channel()).toBe(1);
});

test('removing the element mid-change leaves no error', async () => {
  await mount('<glass-progress-test label="Upload" value="0"></glass-progress-test>');
  await onEl((el) => {
    el.value = 1;
    el.remove();
  });
  await settle();
});
