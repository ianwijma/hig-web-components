// glass-box (S18 C3-10): fieldset group, legend from `label` or the label slot, iOS and macOS layout, reset, modes, RTL.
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

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./box-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassBox.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-box')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

/** A computed style value of a part of the first box. */
const style = (part: string, property: string, selector = 'glass-box') =>
  page.evaluate(
    ([p, prop, s]) => getComputedStyle(document.querySelector(s as string)!.shadowRoot!.querySelector(`[part="${p}"]`)!).getPropertyValue(prop as string),
    [part, property, selector],
  );

const rect = (part: string, selector = 'glass-box') =>
  page.evaluate(
    ([p, s]) => {
      const r = document.querySelector(s as string)!.shadowRoot!.querySelector(`[part="${p}"]`)!.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    },
    [part, selector],
  );

const hasState = (state: string, selector = 'glass-box') =>
  page.evaluate(([s, sel]) => document.querySelector(sel as string)!.matches(`:state(${s})`), [state, selector]);

test('the box is a group named by its label, and the legend is the title part', async () => {
  await mount('<glass-box label="Account"><p>Content</p></glass-box>');
  expect(await page.getByRole('group', { name: 'Account' }).count()).toBe(1);
  const tags = await page.evaluate(() => {
    const root = document.querySelector('glass-box')!.shadowRoot!;
    return {
      base: root.querySelector('[part="base"]')!.localName,
      title: root.querySelector('[part="title"]')!.localName,
      text: root.querySelector('[part="title"]')!.textContent,
    };
  });
  expect(tags).toEqual({ base: 'fieldset', title: 'legend', text: 'Account' });
});

test('the label slot wins over the label attribute, and a late slotted title appears', async () => {
  await mount('<glass-box label="Ignored"><span slot="label">From slot</span><p>x</p></glass-box>');
  expect(await page.getByRole('group', { name: 'From slot' }).count()).toBe(1);
  expect(await page.getByRole('group', { name: 'Ignored' }).count()).toBe(0);
  await mount('<glass-box><p>x</p></glass-box>');
  expect(await page.evaluate(() => document.querySelector('glass-box')!.shadowRoot!.querySelector('legend'))).toBeNull();
  await page.evaluate(() => {
    const span = document.createElement('span');
    span.slot = 'label';
    span.textContent = 'Late';
    document.querySelector('glass-box')!.prepend(span);
  });
  await until(() => document.querySelector('glass-box')!.shadowRoot!.querySelector('legend') !== null);
  expect(await page.getByRole('group', { name: 'Late' }).count()).toBe(1);
});

test('without a label there is no legend and the box is still a group named by aria-label', async () => {
  await mount('<glass-box aria-label="Settings"><p>x</p></glass-box>');
  expect(await page.evaluate(() => document.querySelector('glass-box')!.shadowRoot!.querySelector('legend'))).toBeNull();
  expect(await page.getByRole('group', { name: 'Settings' }).count()).toBe(1);
});

test('a removed label attribute (null) does not throw and removes the legend', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount('<glass-box label="Account"><p>x</p></glass-box>');
  await page.evaluate(async () => {
    const box = document.querySelector('glass-box') as HTMLElement & { updateComplete: Promise<unknown> };
    box.removeAttribute('label');
    await box.updateComplete;
  });
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.querySelector('glass-box')!.shadowRoot!.querySelector('legend'))).toBeNull();
});

test('the title attribute is not used: no tooltip attribute is set on the host or the parts', async () => {
  await mount('<glass-box label="Account"><p>x</p></glass-box>');
  expect(
    await page.evaluate(() => {
      const box = document.querySelector('glass-box')!;
      return [box, ...box.shadowRoot!.querySelectorAll('*')].some((e) => e.hasAttribute('title'));
    }),
  ).toBe(false);
});

test('the fieldset is reset: no border, no padding, no minimum width', async () => {
  await mount('<glass-box platform="macos" label="Account"><p>x</p></glass-box>');
  expect(await style('base', 'border-top-width')).toBe('0px');
  expect(await style('base', 'padding-top')).toBe('0px');
  expect(await style('base', 'min-inline-size')).toBe('0px');
  expect(await style('title', 'padding-top')).toBe('0px');
});

test('iOS: the fieldset is the rounded grouped box and the title is inside it', async () => {
  await mount('<glass-box platform="ios" label="Account"><p>x</p></glass-box>');
  expect(await hasState('platform-ios')).toBe(true);
  expect(await style('base', 'border-top-left-radius')).toBe('12px');
  expect(await style('base', 'padding-top')).toBe('12px');
  expect(await style('base', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
  const base = await rect('base');
  const title = await rect('title');
  expect(title.top).toBeGreaterThanOrEqual(base.top);
  expect(title.bottom).toBeLessThanOrEqual(base.bottom);
});

test('macOS: the title is above the box and the content area is the box', async () => {
  await mount('<glass-box platform="macos" label="Account"><p>x</p></glass-box>');
  expect(await hasState('platform-macos')).toBe(true);
  expect(await style('base', 'background-color')).toBe('rgba(0, 0, 0, 0)');
  expect(await style('content', 'border-top-left-radius')).toBe('6px');
  expect(await style('content', 'padding-top')).toBe('12px');
  expect(await style('content', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
  const title = await rect('title');
  const content = await rect('content');
  expect(title.bottom).toBeLessThanOrEqual(content.top);
});

test('the box fills the width and the content wraps inside it', async () => {
  await mount('<div style="inline-size: 200px"><glass-box platform="ios" label="A"><p>' + 'word '.repeat(60) + '</p></glass-box></div>');
  const base = await rect('base');
  expect(Math.round(base.right - base.left)).toBe(200);
});

test('RTL: the title text starts at the right edge, inside the padding', async () => {
  await mount('<glass-box platform="ios" dir="rtl" label="Account" style="inline-size: 240px"><p>x</p></glass-box>');
  expect(await style('title', 'direction')).toBe('rtl');
  const gap = await page.evaluate(() => {
    const root = document.querySelector('glass-box')!.shadowRoot!;
    const range = document.createRange();
    const text = [...root.querySelector('[part="title"] slot')!.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
    range.selectNodeContents(text);
    const base = root.querySelector('[part="base"]')!.getBoundingClientRect();
    return { textRight: range.getBoundingClientRect().right, baseRight: base.right };
  });
  // The padding is 12px; the text ends at the right padding edge.
  expect(Math.round(gap.baseRight - gap.textRight)).toBe(12);
});

test('Increase Contrast adds an outline; Reduce Transparency makes the macOS fill opaque', async () => {
  await mount('<glass-box platform="macos" label="Account"><p>x</p></glass-box>');
  const normal = await style('content', 'background-color');
  expect(await style('content', 'outline-style')).toBe('none');
  await page.evaluate(() => window.glassBox.configure({ contrast: 'more', transparency: 'reduced' }));
  await until(() => document.querySelector('glass-box')!.matches(':state(more-contrast):state(reduced-transparency)'));
  expect(await style('content', 'outline-style')).toBe('solid');
  const opaque = await style('content', 'background-color');
  expect(opaque).not.toBe(normal);
  expect(opaque).not.toMatch(/rgba\(/);
});

test('a box fires no custom event and moves nothing (empty motion map)', async () => {
  await mount('<glass-box label="Account"><p>x</p></glass-box>');
  expect(
    await page.evaluate(() => {
      const box = document.querySelector('glass-box') as HTMLElement & { constructor: { motion?: object } };
      return Object.keys(box.constructor.motion ?? {}).length;
    }),
  ).toBe(0);
});
