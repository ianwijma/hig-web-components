// Runs the metric tokens in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { generateTokenStylesheet } from '../../packages/core/src/tokens/generate';

declare global {
  interface Window {
    __defineCalls: number;
  }
}

let browser: Browser;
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
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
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
  await page.evaluate(() => window.glassTokens.resetConfig());
  await page.close();
});

/** Defines the elements and renders the markup into the body. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTokens.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('*')].map((e) => (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** One computed style property of a part inside the shadow root of the element with the id `el`. */
function computed(part: string, property: string): Promise<string> {
  return page.evaluate(
    ([partId, prop]) => {
      const host = document.getElementById('el')!;
      return getComputedStyle(host.shadowRoot!.getElementById(partId!)!).getPropertyValue(prop!);
    },
    [part, property],
  );
}

const el = (attributes = '') => `<glass-metric-test-element id="el" ${attributes}></glass-metric-test-element>`;

test('platform picks the type size: iOS body 17px, macOS body 13px', async () => {
  await mount(el('platform="ios"'));
  expect(await computed('body', 'font-size')).toBe('17px');
  expect(await computed('body', 'line-height')).toBe('22px');
  expect(await computed('body', 'font-weight')).toBe('400');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('platform', 'macos'));
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await computed('body', 'font-size')).toBe('13px');
  expect(await computed('body', 'line-height')).toBe('16px');
});

test('the platform custom states are exclusive', async () => {
  await mount(el('platform="ios"'));
  const states = () =>
    page.evaluate(() => {
      const host = document.getElementById('el')!;
      return ['platform-ios', 'platform-macos', 'control-size-small', 'control-size-medium', 'control-size-large'].filter((s) =>
        host.matches(`:state(${s})`),
      );
    });
  expect(await states()).toEqual(['platform-ios', 'control-size-medium']);
  await page.evaluate(() => {
    const host = document.getElementById('el')!;
    host.setAttribute('platform', 'macos');
    host.setAttribute('control-size', 'large');
  });
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await states()).toEqual(['platform-macos', 'control-size-large']);
});

test('scalable text follows the root font size; fixed uses Apple px; textScale multiplies', async () => {
  await mount(el('platform="ios"'));
  await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
  expect(await computed('body', 'font-size')).toBe('21.25px');
  await page.evaluate(() => window.glassTokens.configure({ textSizing: 'fixed' }));
  expect(await computed('body', 'font-size')).toBe('17px');
  await page.evaluate(() => window.glassTokens.configure({ textSizing: 'scalable', textScale: 2 }));
  expect(await computed('body', 'font-size')).toBe('42.5px');
  await page.evaluate(() => window.glassTokens.configure({ textSizing: 'fixed' }));
  expect(await computed('body', 'font-size')).toBe('34px');
});

test('control-size switches the control height alias (iOS 28 / 34 / 50)', async () => {
  await mount(el('platform="ios" control-size="small"'));
  expect(await computed('control', 'height')).toBe('28px');
  expect(await computed('control', 'padding-left')).toBe('10px');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('control-size', 'large'));
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await computed('control', 'height')).toBe('50px');
  expect(await computed('control', 'padding-left')).toBe('20px');
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('control-size'));
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await computed('control', 'height')).toBe('34px');
});

test('concentric radii: sheet inner is 38 - 16 on iOS and 16 - 20 -> 0 on macOS', async () => {
  await mount(el('platform="ios"'));
  expect(await computed('sheet', 'border-top-left-radius')).toBe('38px');
  expect(await computed('sheet-inner', 'border-top-left-radius')).toBe('22px');
  expect(await computed('menu-inner', 'border-top-left-radius')).toBe('24px');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('platform', 'macos'));
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await computed('sheet', 'border-top-left-radius')).toBe('16px');
  expect(await computed('sheet-inner', 'border-top-left-radius')).toBe('0px');
  expect(await computed('menu-inner', 'border-top-left-radius')).toBe('7px');
});

test('fine pointer hit targets are 28px and 20px, whatever the platform', async () => {
  await mount(el('platform="ios"'));
  expect(await computed('hit', 'width')).toBe('28px');
  expect(await computed('hit', 'height')).toBe('20px');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('platform', 'macos'));
  await page.evaluate(() => (document.getElementById('el') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  expect(await computed('hit', 'width')).toBe('28px');
});

test('tokens.css: macOS by default, iOS by attribute, derived radii follow the attribute', async () => {
  await page.setContent(`<!doctype html><html><head><style>${generateTokenStylesheet()}
    .probe { border-radius: var(--glass-radius-sheet-inner); height: var(--glass-size-control-height); font-size: var(--glass-font-body-size); }
  </style></head><body>
    <div id="a" class="probe"></div>
    <div platform="ios"><div id="b" class="probe"></div></div>
    <div platform="ios" control-size="large"><div id="c" class="probe"></div></div>
  </body></html>`);
  const read = (id: string, prop: string) => page.evaluate(([i, p]) => getComputedStyle(document.getElementById(i!)!).getPropertyValue(p!), [id, prop]);
  expect(await read('a', 'height')).toBe('24px');
  expect(await read('a', 'font-size')).toBe('13px');
  expect(await read('a', 'border-top-left-radius')).toBe('0px');
  expect(await read('b', 'height')).toBe('34px');
  expect(await read('b', 'font-size')).toBe('17px');
  expect(await read('b', 'border-top-left-radius')).toBe('22px');
  expect(await read('c', 'height')).toBe('50px');
});

/** Reads a computed property of a light-DOM element by id. */
const readLight = (id: string, prop: string) =>
  page.evaluate(([i, p]) => getComputedStyle(document.getElementById(i!)!).getPropertyValue(p!), [id, prop]);

const settle = () =>
  page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('*')].map((e) => (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete),
    ),
  );

test('tokens.css does not override glass hosts: configure() control size wins over a [platform] attribute', async () => {
  await page.addStyleTag({ content: generateTokenStylesheet() });
  // iOS heights differ per step (28 / 34 / 50), so a stale medium alias would show as 34px.
  await mount(el('platform="ios"'));
  await page.evaluate(() => window.glassTokens.configure({ controlSize: 'small' }));
  await settle();
  expect(await computed('control', 'height')).toBe('28px');
  await page.evaluate(() => window.glassTokens.configure({ controlSize: 'large' }));
  await settle();
  expect(await computed('control', 'height')).toBe('50px');
});

test('tokens.css does not override glass hosts: an area platform beats a page [platform] ancestor', async () => {
  await page.addStyleTag({ content: generateTokenStylesheet() });
  await mount(`<div platform="ios"><glass-config platform="macos">${el()}</glass-config></div>`);
  expect(await computed('body', 'font-size')).toBe('13px');
  expect(await computed('control', 'height')).toBe('24px');
});

test('tokens.css: control aliases follow the nearest [control-size] ancestor, even under a [platform] element', async () => {
  await page.setContent(`<!doctype html><html><head><style>${generateTokenStylesheet()}
    .probe { height: var(--glass-size-control-height); }
  </style></head><body>
    <div control-size="small"><div platform="ios"><span id="a" class="probe"></span></div></div>
    <div control-size="small"><div control-size="large"><div platform="ios"><span id="b" class="probe"></span></div></div></div>
    <div control-size="large"><div control-size="medium"><div platform="ios"><span id="c" class="probe"></span></div></div></div>
    <div platform="ios"><span id="d" class="probe"></span></div>
    <div platform="ios" control-size="small"><span id="e" class="probe"></span></div>
  </body></html>`);
  expect(await readLight('a', 'height')).toBe('28px');
  expect(await readLight('b', 'height')).toBe('50px');
  expect(await readLight('c', 'height')).toBe('34px');
  expect(await readLight('d', 'height')).toBe('34px');
  expect(await readLight('e', 'height')).toBe('28px');
});

const probe = (id = 'p') => `<p id="${id}" style="font-size:var(--glass-font-body-size);height:var(--glass-size-control-height)">a</p>`;

test('an area refreshes its metric tokens when configure() changes the platform', async () => {
  await mount(`<glass-config accent="red">${probe()}</glass-config>`);
  expect(await readLight('p', 'font-size')).toBe('13px');
  await page.evaluate(() => window.glassTokens.configure({ platform: 'ios' }));
  expect(await readLight('p', 'font-size')).toBe('17px');
});

test('a nested area follows the platform and control size of its outer area', async () => {
  await mount(`<glass-config platform="macos"><glass-config accent="red">${probe()}</glass-config></glass-config>`);
  expect(await readLight('p', 'font-size')).toBe('13px');
  await page.evaluate(() => document.querySelector('glass-config')!.setAttribute('platform', 'ios'));
  expect(await readLight('p', 'font-size')).toBe('17px');

  await page.evaluate(() => document.querySelector('glass-config')!.setAttribute('control-size', 'small'));
  expect(await readLight('p', 'height')).toBe('28px');
  await page.evaluate(() => document.querySelector('glass-config')!.setAttribute('control-size', 'large'));
  expect(await readLight('p', 'height')).toBe('50px');
});

test('an area without its own platform follows a page [platform] element above it', async () => {
  await page.addStyleTag({ content: generateTokenStylesheet() });
  await mount(`<div platform="ios" control-size="large"><glass-config accent="red">${probe()}</glass-config></div>`);
  expect(await isCoarse()).toBe(false);
  expect(await readLight('p', 'font-size')).toBe('17px');
  expect(await readLight('p', 'height')).toBe('50px');
});

/** Makes `(pointer: coarse)` true or false with Chromium's touch emulation. */
async function setTouch(enabled: boolean) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: 1 });
  await cdp.send('Emulation.setEmitTouchEventsForMouse', enabled ? { enabled: true, configuration: 'mobile' } : { enabled: false });
}

const isCoarse = () => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

test('platform auto: touch is iOS and mouse is macOS, and a live change updates a connected element', async () => {
  await mount(el('platform="auto"'));
  expect(await isCoarse()).toBe(false);
  const states = () =>
    page.evaluate(() => {
      const host = document.getElementById('el')!;
      return ['platform-ios', 'platform-macos'].filter((s) => host.matches(`:state(${s})`));
    });
  expect(await states()).toEqual(['platform-macos']);
  expect(await computed('body', 'font-size')).toBe('13px');
  expect(await computed('hit', 'width')).toBe('28px');
  expect(await computed('hit', 'height')).toBe('20px');

  await setTouch(true);
  expect(await isCoarse()).toBe(true);
  // The media query change event is asynchronous.
  await page.waitForFunction(() => document.getElementById('el')!.matches(':state(platform-ios)'));
  await settle();
  expect(await states()).toEqual(['platform-ios']);
  expect(await computed('body', 'font-size')).toBe('17px');
  expect(await computed('hit', 'width')).toBe('44px');
  expect(await computed('hit', 'height')).toBe('28px');

  await setTouch(false);
  expect(await isCoarse()).toBe(false);
  await page.waitForFunction(() => document.getElementById('el')!.matches(':state(platform-macos)'));
  await settle();
  expect(await states()).toEqual(['platform-macos']);
  expect(await computed('hit', 'width')).toBe('28px');
});

test('a fixed platform ignores the pointer, but hit targets still follow it', async () => {
  await mount(el('platform="macos"'));
  await setTouch(true);
  await settle();
  expect(await computed('body', 'font-size')).toBe('13px');
  expect(await computed('hit', 'width')).toBe('44px');
  expect(await computed('hit', 'height')).toBe('28px');
});

test('tokens.css: touch switches the root to iOS values', async () => {
  await page.setContent(`<!doctype html><html><head><style>${generateTokenStylesheet()}
    .probe { height: var(--glass-size-control-height); font-size: var(--glass-font-body-size); width: var(--glass-size-hit-target); }
  </style></head><body><div id="a" class="probe"></div></body></html>`);
  expect(await readLight('a', 'height')).toBe('24px');
  await setTouch(true);
  expect(await readLight('a', 'height')).toBe('34px');
  expect(await readLight('a', 'font-size')).toBe('17px');
  expect(await readLight('a', 'width')).toBe('44px');
});

test('importing the library registers nothing and leaves the document untouched', async () => {
  const result = await page.evaluate(() => ({
    defineCalls: window.__defineCalls,
    metric: customElements.get('glass-metric-test-element'),
    style: document.documentElement.getAttribute('style'),
    adopted: document.adoptedStyleSheets.length,
  }));
  expect(result.defineCalls).toBe(0);
  expect(result.metric).toBeUndefined();
  expect(result.style ?? '').toBe('');
  expect(result.adopted).toBe(0);
});
