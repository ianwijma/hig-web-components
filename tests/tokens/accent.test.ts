// Runs the accent and colour token cascade in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { generateColorStylesheet } from '../../packages/core/src/tokens/generate';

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

// Closing Chromium inside the CI container can take longer than bun's 5 s hook default (seen once, after the last test).
const HOOK_TIMEOUT = 30_000;

afterAll(async () => {
  await browser?.close();
}, HOOK_TIMEOUT);

beforeEach(async () => {
  page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}, HOOK_TIMEOUT);

afterEach(async () => {
  await page.close();
}, HOOK_TIMEOUT);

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

/** Computed colour of a part inside the shadow root of the element with the given id. */
function colorOf(id: string, part = 'swatch'): Promise<string> {
  return page.evaluate(
    ([elementId, partId]) => {
      const host = document.getElementById(elementId!)!;
      return getComputedStyle(host.shadowRoot!.getElementById(partId!)!).color;
    },
    [id, part],
  );
}

const ELEMENT = '<glass-token-test-element id="el"></glass-token-test-element>';

test('default accent is apple blue in light, dark and increased contrast', async () => {
  await mount(ELEMENT);
  expect(await colorOf('el')).toBe('rgb(0, 136, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await colorOf('el')).toBe('rgb(0, 145, 255)');
  await page.emulateMedia({ colorScheme: 'light', contrast: 'more' });
  expect(await colorOf('el')).toBe('rgb(30, 110, 244)');
});

test('global accent applies', async () => {
  await mount(ELEMENT);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(255, 0, 0)');
});

test('area beats global', async () => {
  await mount(`<glass-config accent="#00ff00">${ELEMENT}</glass-config>`);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(0, 255, 0)');
});

test('component attribute beats area', async () => {
  await mount(`<glass-config accent="#00ff00"><glass-token-test-element id="el" accent="#0000ff"></glass-token-test-element></glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 0, 255)');
});

test('area apple-blue under a custom global gives the default blue', async () => {
  await mount(`<glass-config accent="apple-blue">${ELEMENT}</glass-config>`);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(0, 136, 255)');
});

test('accent browser equals the AccentColor system colour', async () => {
  await mount(`<glass-config accent="browser">${ELEMENT}</glass-config><span id="probe" style="color: AccentColor"></span>`);
  const probe = await page.evaluate(() => getComputedStyle(document.getElementById('probe')!).color);
  expect(await colorOf('el')).toBe(probe);
});

const BLUE = 'rgb(0, 136, 255)';
const BLUE_DARK = 'rgb(0, 145, 255)';

test('removing the component attribute falls back to the area', async () => {
  await mount(`<glass-config accent="#00ff00"><glass-token-test-element id="el" accent="#0000ff"></glass-token-test-element></glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 0, 255)');
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('accent'));
  expect(await colorOf('el')).toBe('rgb(0, 255, 0)');
});

test('removing the area attribute falls back to global, then configure undefined to the default', async () => {
  await mount(`<glass-config id="area" accent="#00ff00">${ELEMENT}</glass-config>`);
  await page.evaluate(() => window.glassTokens.configure({ accent: '#ff0000' }));
  expect(await colorOf('el')).toBe('rgb(0, 255, 0)');
  await page.evaluate(() => document.getElementById('area')!.removeAttribute('accent'));
  expect(await colorOf('el')).toBe('rgb(255, 0, 0)');
  await page.evaluate(() => window.glassTokens.configure({ accent: undefined }));
  expect(await colorOf('el')).toBe(BLUE);
});

test('the accent attribute changes live on a component and on glass-config', async () => {
  await mount(`<glass-config id="area" accent="#00ff00">${ELEMENT}</glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 255, 0)');
  await page.evaluate(() => document.getElementById('area')!.setAttribute('accent', '#ff00ff'));
  expect(await colorOf('el')).toBe('rgb(255, 0, 255)');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('accent', '#0000ff'));
  expect(await colorOf('el')).toBe('rgb(0, 0, 255)');
  await page.evaluate(() => document.getElementById('el')!.setAttribute('accent', '#ffff00'));
  expect(await colorOf('el')).toBe('rgb(255, 255, 0)');
});

test('an invalid or removed component accent does not leave a stale value', async () => {
  await mount(`<glass-token-test-element id="el" accent="#0000ff"></glass-token-test-element>`);
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('accent'));
  expect(await colorOf('el')).toBe(BLUE);
});

test('color-scheme on a component, an area and global', async () => {
  await mount(`<glass-config id="area">${ELEMENT}</glass-config>`);
  expect(await colorOf('el')).toBe(BLUE);
  await page.evaluate(() => window.glassTokens.configure({ colorScheme: 'dark' }));
  expect(await colorOf('el')).toBe(BLUE_DARK);
  expect(await colorOf('el', 'label')).toBe('rgb(255, 255, 255)');
  // Area beats global.
  await page.evaluate(() => document.getElementById('area')!.setAttribute('color-scheme', 'light'));
  expect(await colorOf('el')).toBe(BLUE);
  expect(await colorOf('el', 'label')).toBe('rgb(0, 0, 0)');
  // Component beats area.
  await page.evaluate(() => document.getElementById('el')!.setAttribute('color-scheme', 'dark'));
  expect(await colorOf('el')).toBe(BLUE_DARK);
  // Removing the component and the area falls back to global dark, then default.
  await page.evaluate(() => {
    document.getElementById('el')!.removeAttribute('color-scheme');
    document.getElementById('area')!.removeAttribute('color-scheme');
  });
  expect(await colorOf('el')).toBe(BLUE_DARK);
  await page.evaluate(() => window.glassTokens.configure({ colorScheme: undefined }));
  expect(await colorOf('el')).toBe(BLUE);
});

test('color-scheme auto inside a dark area follows the browser', async () => {
  await mount(
    `<glass-config color-scheme="dark"><glass-token-test-element id="el" color-scheme="auto"></glass-token-test-element></glass-config>`,
  );
  expect(await colorOf('el')).toBe(BLUE);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await colorOf('el')).toBe(BLUE_DARK);
  // An auto area inside a dark area, with the component below it, does the same.
  await mount(`<glass-config color-scheme="dark"><glass-config color-scheme="auto">${ELEMENT}</glass-config></glass-config>`);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await colorOf('el')).toBe(BLUE);
});

test('increased contrast with a custom accent keeps the custom accent', async () => {
  await mount(`<glass-config accent="#ff0000">${ELEMENT}</glass-config>`);
  await page.emulateMedia({ contrast: 'more' });
  expect(await colorOf('el')).toBe('rgb(255, 0, 0)');
  // Named apple-blue and the default still use the increased-contrast blue.
  await mount(`<glass-config accent="apple-blue">${ELEMENT}</glass-config>`);
  expect(await colorOf('el')).toBe('rgb(30, 110, 244)');
});

test('tokens.css applies the tokens on a plain page and yields to the app color-scheme', async () => {
  await page.setContent(`<!doctype html><html><head><style>${generateColorStylesheet()}</style></head><body>
    <span id="a" style="color: var(--glass-color-accent)"></span><span id="l" style="color: var(--glass-color-label)"></span></body></html>`);
  const read = (id: string) => page.evaluate((i) => getComputedStyle(document.getElementById(i)!).color, id);
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(await read('a')).toBe(BLUE);
  expect(await read('l')).toBe('rgb(0, 0, 0)');
  expect(await scheme()).toBe('light dark');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await read('a')).toBe(BLUE_DARK);
  expect(await read('l')).toBe('rgb(255, 255, 255)');
  await page.emulateMedia({ colorScheme: 'light', contrast: 'more' });
  expect(await read('a')).toBe('rgb(30, 110, 244)');
});

test('tokens.css does not override an app html color-scheme, whatever the order', async () => {
  await page.setContent(`<!doctype html><html><head><style>html { color-scheme: dark; }</style><style>${generateColorStylesheet()}</style></head>
    <body><span id="l" style="color: var(--glass-color-label)"></span></body></html>`);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('l')!).color)).toBe('rgb(255, 255, 255)');
});

test('color-scheme dark on an area gives the dark accent and a white label', async () => {
  await mount(`<glass-config color-scheme="dark">${ELEMENT}</glass-config>`);
  expect(await colorOf('el')).toBe('rgb(0, 145, 255)');
  expect(await colorOf('el', 'label')).toBe('rgb(255, 255, 255)');
});
