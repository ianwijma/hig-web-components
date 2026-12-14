// Runs the config system in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type TestElement = InstanceType<typeof window.glassTest.GlassConfigTestElement>;

declare global {
  interface Window {
    __defineCalls: number;
  }
}

let browser: Browser;
let page: Page;
let code: string;
let warnings: string[];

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
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    const original = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      original(...args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

/** Defines the elements and renders the markup into the body. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTest.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('*')].map((e) => (e as TestElement).updateComplete));
  }, markup);
}

test('renderer: default, global, area, component, nested areas', async () => {
  await mount(
    `<glass-config id="outer"><glass-config id="inner"><glass-config-test-element id="el"></glass-config-test-element></glass-config></glass-config>`,
  );
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const outer = document.getElementById('outer')!;
    const r = () => el.resolve('renderer');
    const out = { default: r() } as Record<string, unknown>;
    window.glassTest.configure({ renderer: 'svg' });
    out.global = r();
    outer.setAttribute('renderer', 'webgl');
    out.areaWinsOverGlobal = r(); // inner area has none, outer wins
    el.setAttribute('renderer', 'auto');
    out.componentWinsOverArea = r();
    return out;
  });
  expect(result).toEqual({ default: 'css', global: 'svg', areaWinsOverGlobal: 'webgl', componentWinsOverArea: 'auto' });
});

test('lookup crosses shadow roots and slots (flat tree)', async () => {
  await mount(
    `<glass-config renderer="webgl"><glass-shadow-host><glass-config-test-element id="slotted"></glass-config-test-element></glass-shadow-host></glass-config>
     <glass-shadow-host id="bare"></glass-shadow-host>`,
  );
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-config glass-shadow-host')!;
    const inner = host.shadowRoot!.getElementById('inner') as TestElement;
    const slotted = document.getElementById('slotted') as TestElement;
    const bare = document.getElementById('bare')!.shadowRoot!.getElementById('inner') as TestElement;
    return { inner: inner.resolve('renderer'), slotted: slotted.resolve('renderer'), bare: bare.resolve('renderer') };
  });
  expect(result).toEqual({ inner: 'webgl', slotted: 'webgl', bare: 'css' });
});

test('css settings: accent and colorScheme through custom properties', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const prop = (name: string) => getComputedStyle(el).getPropertyValue(name).trim();
    const step = () => ({ value: el.resolve('accent'), css: prop('--glass-accent') });
    const out = { default: step() } as Record<string, unknown>;
    window.glassTest.configure({ accent: 'browser' });
    out.global = { ...step(), root: document.documentElement.style.getPropertyValue('--glass-accent') };
    area.setAttribute('accent', '#ff0000');
    out.area = step();
    el.setAttribute('accent', '#00ff00');
    out.component = step();
    area.setAttribute('color-scheme', 'dark');
    out.scheme = { value: el.resolve('colorScheme'), css: prop('--glass-color-scheme') };
    return out;
  });
  expect(result).toEqual({
    default: { value: 'apple-blue', css: '' },
    global: { value: 'browser', css: 'AccentColor', root: 'AccentColor' },
    area: { value: '#ff0000', css: '#ff0000' },
    component: { value: '#00ff00', css: '#00ff00' },
    scheme: { value: 'dark', css: 'dark' },
  });
});

test('global-only settings ignore areas and components and warn', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const out = { default: el.resolve('focusRing') } as Record<string, unknown>;
    window.glassTest.configure({ focusRing: 'apple', font: 'Georgia' });
    out.global = el.resolve('focusRing');
    out.font = document.documentElement.style.getPropertyValue('--glass-font');
    window.glassTest.resetConfig();
    document.getElementById('area')!.setAttribute('focus-ring', 'apple');
    el.setAttribute('focus-ring', 'apple');
    out.ignored = el.resolve('focusRing');
    out.rootAfterReset = document.documentElement.style.getPropertyValue('--glass-font');
    return out;
  });
  expect(result).toEqual({ default: 'browser', global: 'apple', font: 'Georgia', ignored: 'browser', rootAfterReset: '' });
  expect(warnings.filter((w) => w.includes('focusRing')).length).toBe(2);
});

test('live update: configure, area attribute, removal, reset, disconnect', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const out: Record<string, unknown> = {};
    const check = async (label: string, change: () => void) => {
      const before = el.renders;
      change();
      await el.updateComplete;
      out[label] = { rose: el.renders > before, value: el.resolve('motion') };
    };
    await check('configure', () => window.glassTest.configure({ motion: 'reduced' }));
    await check('area', () => area.setAttribute('motion', 'none'));
    await check('removed', () => area.removeAttribute('motion'));
    await check('reset', () => window.glassTest.resetConfig());
    el.remove();
    const after = el.renders;
    window.glassTest.configure({ motion: 'full' });
    await Promise.resolve();
    out.disconnectedRenders = el.renders - after;
    return out;
  });
  expect(result).toEqual({
    configure: { rose: true, value: 'reduced' },
    area: { rose: true, value: 'none' },
    removed: { rose: true, value: 'reduced' },
    reset: { rose: true, value: 'auto' },
    disconnectedRenders: 0,
  });
});

test('platform: an area sets resolvedPlatform for a child without an attribute', async () => {
  await mount(
    `<glass-config platform="ios"><glass-config-test-element id="a"></glass-config-test-element></glass-config>
     <glass-config-test-element id="b" platform="macos"></glass-config-test-element>`,
  );
  const result = await page.evaluate(() => {
    const a = document.getElementById('a') as TestElement;
    const b = document.getElementById('b') as TestElement;
    document.querySelector('glass-config')!.setAttribute('platform', 'macos');
    const flipped = a.resolvedPlatform;
    document.querySelector('glass-config')!.setAttribute('platform', 'ios');
    return { a: a.resolvedPlatform, flipped, b: b.resolvedPlatform };
  });
  expect(result).toEqual({ a: 'ios', flipped: 'macos', b: 'macos' });
});

test('importing is side-effect free; define registers the area', async () => {
  const result = await page.evaluate(() => {
    const afterImport = {
      defineCalls: window.__defineCalls,
      area: customElements.get('glass-config'),
      style: document.documentElement.getAttribute('style'),
    };
    window.glassTest.defineAll();
    return { afterImport, registered: customElements.get('glass-config') === window.glassTest.GlassConfig };
  });
  expect(result.afterImport.defineCalls).toBe(0);
  expect(result.afterImport.area).toBeUndefined();
  expect(result.afterImport.style ?? '').toBe('');
  expect(result.registered).toBe(true);
});

test('invalid component value falls through to the area and warns', async () => {
  await mount(
    `<glass-config renderer="webgl"><glass-config-test-element id="el" renderer="bogus"></glass-config-test-element></glass-config>`,
  );
  const value = await page.evaluate(() => (document.getElementById('el') as TestElement).resolve('renderer'));
  expect(value).toBe('webgl');
  expect(warnings.some((w) => w.includes('renderer') && w.includes('bogus'))).toBe(true);
});
