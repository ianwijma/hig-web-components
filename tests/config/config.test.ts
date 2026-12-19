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

test('glass level: a class default (static defaultGlassLevel) sits below own, area and global values', async () => {
  await mount(
    `<glass-config id="area"><glass-config-thick-element id="thick"></glass-config-thick-element></glass-config>
     <glass-config-test-element id="plain"></glass-config-test-element>
     <glass-config-bad-level-element id="bad"></glass-config-bad-level-element>`,
  );
  const result = await page.evaluate(() => {
    const thick = document.getElementById('thick') as TestElement;
    const plain = document.getElementById('plain') as TestElement;
    const bad = document.getElementById('bad') as TestElement;
    const area = document.getElementById('area')!;
    const level = (el: TestElement) => el.resolve('glassLevel');
    const out: Record<string, unknown> = {
      classDefault: level(thick),
      plainStaysRegular: level(plain),
      invalidClassDefault: level(bad),
    };
    window.glassTest.configure({ glassLevel: 'thin' });
    out.globalWins = level(thick);
    window.glassTest.resetConfig();
    area.setAttribute('glass-level', 'clear');
    out.areaWins = level(thick);
    thick.setAttribute('glass-level', 'frosted');
    out.ownWins = level(thick);
    thick.removeAttribute('glass-level');
    area.removeAttribute('glass-level');
    out.backToClassDefault = level(thick);
    return out;
  });
  expect(result).toEqual({
    classDefault: 'thick',
    plainStaysRegular: 'regular',
    invalidClassDefault: 'regular',
    globalWins: 'thin',
    areaWins: 'clear',
    ownWins: 'frosted',
    backToClassDefault: 'thick',
  });
});

test('per-key motion settings: default auto, global, area, component, invalid value skipped', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const keys = ['Enter', 'Exit', 'Press', 'State', 'Drag', 'Scroll', 'Morph', 'Loop'] as const;
    const out: Record<string, unknown> = {
      defaults: keys.map((key) => el.resolve(`motion${key}`)),
    };
    window.glassTest.configure({ motionPress: 'snappy' });
    out.global = el.resolve('motionPress');
    area.setAttribute('motion-press', 'none');
    out.area = el.resolve('motionPress');
    el.setAttribute('motion-press', 'bouncy');
    out.component = el.resolve('motionPress');
    el.setAttribute('motion-press', 'wobbly');
    out.invalid = el.resolve('motionPress'); // falls through to the area
    area.setAttribute('motion-loop', 'smooth');
    out.otherKey = [el.resolve('motionLoop'), el.resolve('motionEnter')];
    return out;
  });
  expect(result).toEqual({
    defaults: ['auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
    global: 'snappy',
    area: 'none',
    component: 'bouncy',
    invalid: 'none',
    otherKey: ['smooth', 'auto'],
  });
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

test('a shadow host acts as an area for its shadow tree: nearest first, live, not for its siblings (G3)', async () => {
  await mount(
    `<glass-config renderer="webgl"><glass-shadow-host id="host"></glass-shadow-host><glass-config-test-element id="sibling"></glass-config-test-element></glass-config>`,
  );
  const result = await page.evaluate(() => {
    const host = document.getElementById('host')!;
    const inner = host.shadowRoot!.getElementById('inner') as TestElement;
    const sibling = document.getElementById('sibling') as TestElement;
    const out: Record<string, unknown> = { before: inner.resolve('renderer') };
    host.setAttribute('renderer', 'svg');
    out.hostWinsOverArea = inner.resolve('renderer');
    out.sibling = sibling.resolve('renderer');
    host.setAttribute('renderer', 'css');
    out.live = inner.resolve('renderer');
    inner.setAttribute('renderer', 'auto');
    out.ownWins = inner.resolve('renderer');
    inner.removeAttribute('renderer');
    host.removeAttribute('renderer');
    out.removed = inner.resolve('renderer');
    host.setAttribute('renderer', 'bogus');
    out.invalidFallsThrough = inner.resolve('renderer');
    return out;
  });
  expect(result).toEqual({
    before: 'webgl',
    hostWinsOverArea: 'svg',
    sibling: 'webgl',
    live: 'css',
    ownWins: 'auto',
    removed: 'webgl',
    invalidFallsThrough: 'webgl',
  });
});

test('a plain GlassElement in a shadow root follows the setting attributes of its host live (G24b)', async () => {
  await mount(`<glass-shadow-host id="host"></glass-shadow-host>`);
  const result = await page.evaluate(async () => {
    const host = document.getElementById('host')!;
    const inner = host.shadowRoot!.getElementById('inner') as TestElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await inner.updateComplete;
    };
    await inner.updateComplete;
    const out: Record<string, unknown> = { before: inner.metricStates() };
    host.setAttribute('platform', 'ios');
    host.setAttribute('control-size', 'large');
    await settle();
    out.ios = inner.metricStates();
    host.setAttribute('platform', 'macos');
    host.setAttribute('control-size', 'small');
    await settle();
    out.macos = inner.metricStates();
    // Disconnected: the observer is gone, nothing renders or syncs.
    const rendersBefore = inner.renders;
    inner.remove();
    host.setAttribute('platform', 'ios');
    await settle();
    out.rendersAfterRemove = inner.renders - rendersBefore;
    return out;
  });
  expect(result.before).toEqual(['platform-macos', 'control-size-medium']);
  expect(result.ios).toEqual(['platform-ios', 'control-size-large']);
  expect(result.macos).toEqual(['platform-macos', 'control-size-small']);
  expect(result.rendersAfterRemove).toBe(0);
});

test('a host\'s setting attributes reach its shadow tree only, not its slotted light children, live (G24b)', async () => {
  await mount(
    `<glass-shadow-host id="host" platform="ios" renderer="svg"><glass-config-test-element id="slotted"></glass-config-test-element></glass-shadow-host>`,
  );
  const result = await page.evaluate(async () => {
    const host = document.getElementById('host')!;
    const inner = host.shadowRoot!.getElementById('inner') as TestElement;
    const slotted = document.getElementById('slotted') as TestElement;
    await Promise.all([inner.updateComplete, slotted.updateComplete]);
    const out: Record<string, unknown> = {
      innerStates: inner.metricStates(),
      slottedStates: slotted.metricStates(),
      innerRenderer: inner.resolve('renderer'),
      slottedRenderer: slotted.resolve('renderer'),
    };
    host.setAttribute('platform', 'macos');
    host.setAttribute('renderer', 'css');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all([inner.updateComplete, slotted.updateComplete]);
    out.liveInner = inner.metricStates();
    out.liveSlotted = slotted.metricStates();
    out.liveSlottedRenderer = slotted.resolve('renderer');
    return out;
  });
  expect(result).toEqual({
    innerStates: ['platform-ios', 'control-size-medium'],
    slottedStates: ['platform-macos', 'control-size-medium'],
    innerRenderer: 'svg',
    slottedRenderer: 'css',
    liveInner: ['platform-macos', 'control-size-medium'],
    liveSlotted: ['platform-macos', 'control-size-medium'],
    liveSlottedRenderer: 'css',
  });
});

test('findConfigArea still returns only <glass-config> areas, not a shadow host (G3)', async () => {
  await mount(`<glass-shadow-host id="host" renderer="svg"></glass-shadow-host>`);
  const found = await page.evaluate(() => {
    const inner = document.getElementById('host')!.shadowRoot!.getElementById('inner')!;
    return window.glassTest.findConfigArea(inner);
  });
  expect(found).toBeNull();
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

test('keyStyle: default auto, global, area, component, invalid value falls through (S03-f)', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const out: Record<string, unknown> = { default: el.resolve('keyStyle') };
    window.glassTest.configure({ keyStyle: 'pc' });
    out.global = el.resolve('keyStyle');
    area.setAttribute('key-style', 'apple');
    out.area = el.resolve('keyStyle');
    el.setAttribute('key-style', 'auto');
    out.component = el.resolve('keyStyle');
    el.setAttribute('key-style', 'windows');
    out.invalid = el.resolve('keyStyle'); // falls through to the area
    return out;
  });
  expect(result).toEqual({ default: 'auto', global: 'pc', area: 'apple', component: 'auto', invalid: 'apple' });
});

test('long press: defaults 500 ms and 10 px, global, area, component, invalid values fall through (S46-i)', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const both = () => [el.resolve('longPressDuration'), el.resolve('longPressMovement')];
    const out: Record<string, unknown> = { default: both() };
    window.glassTest.configure({ longPressDuration: 800, longPressMovement: 20 });
    out.global = both();
    area.setAttribute('long-press-duration', '300');
    area.setAttribute('long-press-movement', '5');
    out.area = both();
    el.setAttribute('long-press-duration', '1200');
    el.setAttribute('long-press-movement', '0');
    out.component = both();
    el.setAttribute('long-press-duration', '0');
    el.setAttribute('long-press-movement', '-3');
    out.invalid = both(); // falls through to the area
    return out;
  });
  expect(result).toEqual({
    default: [500, 10],
    global: [800, 20],
    area: [300, 5],
    component: [1200, 0],
    invalid: [300, 5],
  });
});

test('keyNames: global only, default empty, keeps known keys with text, ignores area and component attributes (S03-h)', async () => {
  await mount(`<glass-config id="area"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const out: Record<string, unknown> = { default: el.resolve('keyNames') };
    window.glassTest.configure({ keyNames: { shift: 'Umschalt', command: '  ', bogus: 'x', tab: 5, plus: 'Plus-Taste' } as never });
    out.global = el.resolve('keyNames');
    window.glassTest.configure({ keyNames: 'shift' as never });
    out.invalid = el.resolve('keyNames'); // a string is not a map: the last good map stays
    document.getElementById('area')!.setAttribute('key-names', '{"tab":"x"}');
    el.setAttribute('key-names', '{"tab":"x"}');
    out.attributesIgnored = el.resolve('keyNames');
    window.glassTest.configure({ keyNames: undefined });
    out.removed = el.resolve('keyNames');
    return out;
  });
  expect(result).toEqual({
    default: {},
    global: { shift: 'Umschalt', plus: 'Plus-Taste' },
    invalid: { shift: 'Umschalt', plus: 'Plus-Taste' },
    attributesIgnored: { shift: 'Umschalt', plus: 'Plus-Taste' },
    removed: {},
  });
  // The area and the component attribute each warn as global only.
  expect(warnings.filter((w) => w.includes('key-names')).length).toBe(2);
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

test('global-only warning is silent in a production build', async () => {
  await mount(`<glass-config-test-element id="el"></glass-config-test-element>`);
  await page.evaluate(() => {
    // The code detects a production build with `process.env.NODE_ENV`.
    (window as unknown as { process: unknown }).process = { env: { NODE_ENV: 'production' } };
    document.getElementById('el')!.setAttribute('focus-ring', 'apple');
    document.getElementById('el')!.setAttribute('renderer', 'bogus');
    window.glassTest.configure({ renderer: 'nope' as never });
  });
  expect(warnings.filter((w) => w.startsWith('[glass]'))).toEqual([]);
});

test('two nested areas: the inner one wins', async () => {
  await mount(
    `<glass-config id="outer" renderer="svg"><glass-config id="inner" renderer="webgl"><glass-config-test-element id="el"></glass-config-test-element></glass-config></glass-config>`,
  );
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const out: Record<string, unknown> = { both: el.resolve('renderer') };
    document.getElementById('inner')!.removeAttribute('renderer');
    out.innerRemoved = el.resolve('renderer');
    return out;
  });
  expect(result).toEqual({ both: 'webgl', innerRemoved: 'svg' });
});

test('moving an element between areas updates it', async () => {
  await mount(
    `<glass-config id="none" motion="none"><glass-config-test-element id="el"></glass-config-test-element></glass-config>
     <glass-config id="full" motion="full"></glass-config>`,
  );
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    const out: Record<string, unknown> = { before: el.resolve('motion') };
    const rendersBefore = el.renders;
    document.getElementById('full')!.append(el);
    await el.updateComplete;
    out.after = el.resolve('motion');
    out.rendered = el.renders > rendersBefore;
    // The new area is now the one that is watched.
    document.getElementById('full')!.setAttribute('motion', 'reduced');
    await el.updateComplete;
    out.changed = el.resolve('motion');
    return out;
  });
  expect(result).toEqual({ before: 'none', after: 'full', rendered: true, changed: 'reduced' });
});

test('an area defined after its children are connected: JS and CSS agree', async () => {
  const result = await page.evaluate(async () => {
    document.body.innerHTML = `<glass-config id="area" accent="#ff0000" motion="none" color-scheme="dark"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`;
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    // The child is defined and connected first; the area is still an unknown element.
    customElements.define('glass-config-test-element', window.glassTest.GlassConfigTestElement);
    await el.updateComplete;
    const before = { motion: el.resolve('motion'), accentCss: getComputedStyle(el).getPropertyValue('--glass-accent').trim() };
    const rendersBefore = el.renders;
    window.glassTest.defineAll();
    await el.updateComplete;
    const prop = (name: string) => getComputedStyle(el).getPropertyValue(name).trim();
    const out: Record<string, unknown> = {
      before,
      upgraded: area instanceof window.glassTest.GlassConfig,
      rendered: el.renders > rendersBefore,
      motion: el.resolve('motion'),
      accent: el.resolve('accent'),
      accentCss: prop('--glass-accent'),
      schemeCss: prop('--glass-color-scheme'),
    };
    area.setAttribute('accent', '#00ff00');
    area.setAttribute('motion', 'reduced');
    await el.updateComplete;
    out.laterMotion = el.resolve('motion');
    out.laterAccent = el.resolve('accent');
    out.laterAccentCss = prop('--glass-accent');
    return out;
  });
  expect(result).toEqual({
    before: { motion: 'none', accentCss: '' },
    upgraded: true,
    rendered: true,
    motion: 'none',
    accent: '#ff0000',
    accentCss: '#ff0000',
    schemeCss: 'dark',
    laterMotion: 'reduced',
    laterAccent: '#00ff00',
    laterAccentCss: '#00ff00',
  });
});

test('removing a CSS attribute from an area falls back to the next step', async () => {
  await mount(`<glass-config id="area" accent="#ff0000"><glass-config-test-element id="el"></glass-config-test-element></glass-config>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    const area = document.getElementById('area')!;
    const prop = (name: string) => getComputedStyle(el).getPropertyValue(name).trim();
    const out: Record<string, unknown> = { set: { value: el.resolve('accent'), css: prop('--glass-accent') } };
    window.glassTest.configure({ accent: 'browser' });
    area.removeAttribute('accent');
    out.global = { value: el.resolve('accent'), css: prop('--glass-accent'), areaStyle: area.style.getPropertyValue('--glass-accent') };
    window.glassTest.resetConfig();
    out.default = { value: el.resolve('accent'), css: prop('--glass-accent') };
    return out;
  });
  expect(result).toEqual({
    set: { value: '#ff0000', css: '#ff0000' },
    global: { value: 'browser', css: 'AccentColor', areaStyle: '' },
    default: { value: 'apple-blue', css: '' },
  });
});

test('invalid component value falls through to the area and warns', async () => {
  await mount(
    `<glass-config renderer="webgl"><glass-config-test-element id="el" renderer="bogus"></glass-config-test-element></glass-config>`,
  );
  const value = await page.evaluate(() => (document.getElementById('el') as TestElement).resolve('renderer'));
  expect(value).toBe('webgl');
  expect(warnings.some((w) => w.includes('renderer') && w.includes('bogus'))).toBe(true);
});
