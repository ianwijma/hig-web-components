// Runs GlassElement in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';

type RolldownOutput = Rollup.RollupOutput;

let browser: Browser;
let page: Page;

beforeAll(async () => {
  // The fixture is bundled with Vite, the same tool as the package build.
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as RolldownOutput;
  const code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.setContent('<body></body>');
  await page.addScriptTag({ content: code });
});

afterAll(async () => {
  await browser?.close();
});

test('importing registers nothing; define registers once', async () => {
  const before = await page.evaluate(() => customElements.get('glass-test-element') === undefined);
  expect(before).toBe(true);
  const after = await page.evaluate(() => {
    window.defineTestElement();
    window.defineTestElement();
    return customElements.get('glass-test-element') === window.GlassTestElement;
  });
  expect(after).toBe(true);
});

test('an empty test element extends GlassElement and renders', async () => {
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    await el.updateComplete;
    return {
      isGlass: Object.getPrototypeOf(window.GlassTestElement).name === 'GlassElement',
      hasShadow: !!el.shadowRoot,
    };
  });
  expect(result).toEqual({ isGlass: true, hasShadow: true });
});

test('attributes reflect to properties and back', async () => {
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    el.setAttribute('label', 'Hi');
    el.setAttribute('control-size', 'large');
    el.setAttribute('active', '');
    await el.updateComplete;
    const fromAttr = [el.label, el.controlSize, el.active, el.platform];
    el.label = 'Bye';
    el.controlSize = 'small';
    el.active = false;
    el.platform = 'macos';
    await el.updateComplete;
    return {
      fromAttr,
      toAttr: [
        el.getAttribute('label'),
        el.getAttribute('control-size'),
        el.hasAttribute('active'),
        el.getAttribute('platform'),
      ],
    };
  });
  expect(result.fromAttr).toEqual(['Hi', 'large', true, 'auto']);
  expect(result.toAttr).toEqual(['Bye', 'small', false, 'macos']);
});

test('custom states show in :state()', async () => {
  const result = await page.evaluate(() => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    const off = el.matches(':state(busy)');
    el.toggleState('busy', true);
    const on = el.matches(':state(busy)');
    el.toggleState('busy', false);
    return { off, on, offAgain: el.matches(':state(busy)') };
  });
  expect(result).toEqual({ off: false, on: true, offAgain: false });
});

test('shadow root uses delegatesFocus', async () => {
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    await el.updateComplete;
    el.focus();
    return {
      delegates: el.shadowRoot!.delegatesFocus,
      innerFocused: el.shadowRoot!.activeElement?.id,
    };
  });
  expect(result).toEqual({ delegates: true, innerFocused: 'inner' });
});

test('platform hook: auto follows the pointer, explicit wins', async () => {
  const result = await page.evaluate(() => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    const auto = el.resolvedPlatform;
    const coarse = matchMedia('(pointer: coarse)').matches;
    el.platform = 'ios';
    const ios = el.resolvedPlatform;
    el.platform = 'macos';
    return { auto, coarse, ios, macos: el.resolvedPlatform, size: el.resolvedControlSize };
  });
  expect(result.auto).toBe(result.coarse ? 'ios' : 'macos');
  expect(result.ios).toBe('ios');
  expect(result.macos).toBe('macos');
  expect(result.size).toBe('medium');
});

test('config hook subscribes on connect and unsubscribes on disconnect', async () => {
  const result = await page.evaluate(() => {
    const el = document.createElement('glass-test-element') as InstanceType<typeof window.GlassTestElement>;
    document.body.append(el);
    const connected = [el.configSubscribed, el.configUnsubscribed];
    el.remove();
    return { connected, disconnected: [el.configSubscribed, el.configUnsubscribed] };
  });
  expect(result.connected).toEqual([1, 0]);
  expect(result.disconnected).toEqual([1, 1]);
});
