// Runs the TV focus code (spatial focus, focus lift, tilt) in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassTvFocusTest } from './tv-focus-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

/** Builds the fixture and launches the browser once, on first use, inside the timeout of that test. */
let ready: Promise<void> | undefined;
const setup = (): Promise<void> => (ready ??= launch());

async function launch(): Promise<void> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./tv-focus-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // One engine per run, like the other browser tests: BROWSER=webkit or BROWSER=firefox. Default: chromium.
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

/** Opens a fresh page that counts the calls a side-effect-free import must not make, then loads the bundle. */
async function open(options: { reducedMotion?: 'reduce' | 'no-preference' } = {}): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext({ reducedMotion: options.reducedMotion });
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    window.__dispatched = [];
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      // Every listener added while the bundle loads counts.
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
    const dispatch = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, event: Event) {
      window.__dispatched.push(`${event.type}${event instanceof CustomEvent ? ':custom' : ''}`);
      return dispatch.call(this, event);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

/** How long one test may take, page setup and the first build included. A loaded machine needs more than 5s. */
const TEST_TIMEOUT_MS = 30_000;

/** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
const test = (name: string, run: () => Promise<void>, options: { reducedMotion?: 'reduce' } = {}): void => {
  bunTest(
    name,
    async () => {
      await open(options);
      try {
        await run();
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

// There is deliberately no afterAll that closes `browser`: Bun runs several browser test files in one process, and
// closing one file's browser early hangs the others (see listbox.test.ts). Each test closes its own context.

/** Defines the fixture and puts the grid on the page, followed by a button as the next Tab stop. */
async function mount(): Promise<void> {
  await page.evaluate(() => {
    window.glassTvFocus.define();
    document.body.innerHTML = '<div style="padding:60px"><glass-tv-focus-test id="tv"></glass-tv-focus-test><button id="after">after</button></div>';
  });
  await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).updateComplete);
}

/** The label of the focused tile, or undefined when focus is not on a tile. */
const focused = (): Promise<string | undefined> =>
  page.evaluate(() => {
    const root = document.getElementById('tv')!.shadowRoot!;
    return (root.activeElement as HTMLElement | null)?.textContent ?? undefined;
  });

/** The labels of the tiles with tabindex 0. */
const tabbable = (): Promise<string[]> =>
  page.evaluate(() =>
    [...document.getElementById('tv')!.shadowRoot!.querySelectorAll<HTMLElement>('button')].filter((b) => b.getAttribute('tabindex') === '0').map((b) => b.textContent!),
  );

/** What the lift controller wrote on a tile. */
const lifted = (label: string) =>
  page.evaluate((text) => {
    const tile = [...document.getElementById('tv')!.shadowRoot!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
    return {
      lifted: tile.hasAttribute('data-glass-lifted'),
      lift: Number.parseFloat(tile.style.getPropertyValue('--glass-lift') || '0'),
      scale: Number.parseFloat(tile.style.getPropertyValue('--glass-lift-scale') || '1'),
      tiltX: Number.parseFloat(tile.style.getPropertyValue('--glass-tilt-x') || '0'),
      tiltY: Number.parseFloat(tile.style.getPropertyValue('--glass-tilt-y') || '0'),
    };
  }, label);

/** Waits until the lift of a tile has settled at the given value. */
const settled = (label: string, lift: number) =>
  page.waitForFunction(
    ([text, value]) => {
      const tile = [...document.getElementById('tv')!.shadowRoot!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
      return Math.abs(Number.parseFloat(tile.style.getPropertyValue('--glass-lift') || '0') - (value as number)) < 0.01;
    },
    [label, lift] as const,
  );

/** Moves along a path of keys and returns the focused label after each. */
async function walk(keys: string[]): Promise<(string | undefined)[]> {
  const seen: (string | undefined)[] = [];
  for (const key of keys) {
    await page.keyboard.press(key);
    seen.push(await focused());
  }
  return seen;
}

test('importing the TV focus module registers, listens and queries nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    listeners: window.__listenerCalls,
    dispatched: window.__dispatched,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [], dispatched: [] });
});

test('the grid is one Tab stop and the tabindex follows focus', async () => {
  await mount();
  expect(await tabbable()).toEqual(['a']);
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('a');
  await page.keyboard.press('ArrowRight');
  expect(await tabbable()).toEqual(['b']);
  // Tab leaves the grid at once: one stop.
  await page.keyboard.press('Tab');
  expect(await focused()).toBeUndefined();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  // Shift+Tab comes back to the tile that was last focused.
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('b');
});

test('arrow keys move to the nearest tile, over uneven rows, and skip disabled and hidden tiles', async () => {
  await mount();
  await page.keyboard.press('Tab');
  // a to d along the row, then down to the nearest tile below (h, as g is hidden).
  expect(await walk(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown'])).toEqual(['b', 'c', 'd', 'h']);
  // Left from h skips the hidden g and the disabled f.
  expect(await walk(['ArrowLeft'])).toEqual(['e']);
  // Down from e reaches i of the offset row; right goes to j; up from j reaches h (the tile it overlaps).
  expect(await walk(['ArrowDown', 'ArrowRight', 'ArrowUp'])).toEqual(['i', 'j', 'h']);
  // Left from h reaches e; down to i; up from i reaches e, not the disabled f.
  expect(await walk(['ArrowLeft', 'ArrowDown', 'ArrowUp'])).toEqual(['e', 'i', 'e']);
});

test('at an edge focus stays and the key is left to the page', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    window.__keys = [];
    document.addEventListener('keydown', (event) => window.__keys.push(`${event.key}:${event.defaultPrevented}`));
  });
  // a has no tile to its left or above: nothing moves and the key is not consumed.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  expect(await focused()).toBe('a');
  // A move that works is consumed.
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe('b');
  expect(await page.evaluate(() => window.__keys)).toEqual(['ArrowLeft:false', 'ArrowUp:false', 'ArrowRight:true']);
});

test('other remote keys go to onAction and are not consumed', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await page.keyboard.press('MediaPlayPause');
  expect(await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).actions)).toEqual(['back', 'playPause']);
  expect(await focused()).toBe('a');
});

test('the focused tile is lifted and scaled, and goes back on blur', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  const on = await lifted('a');
  expect(on.lifted).toBe(true);
  expect(on.scale).toBeGreaterThan(1);
  // Focus moves on: the old tile settles back and loses its mark, the new one lifts.
  await page.keyboard.press('ArrowRight');
  await settled('b', 1);
  await settled('a', 0);
  await page.waitForFunction(() => !document.getElementById('tv')!.shadowRoot!.querySelector('button')!.hasAttribute('data-glass-lifted'));
  expect((await lifted('a')).scale).toBeCloseTo(1, 2);
  expect((await lifted('b')).lifted).toBe(true);
});

test('the pointer tilts the lifted tile and the tilt returns on leave', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  const box = (await page.locator('glass-tv-focus-test button', { hasText: /^a$/ }).boundingBox())!;
  // Near the right edge, in the middle of the height: a positive rotateY, no rotateX.
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
  await page.waitForFunction(() => {
    const tile = document.getElementById('tv')!.shadowRoot!.querySelector<HTMLElement>('button')!;
    return Number.parseFloat(tile.style.getPropertyValue('--glass-tilt-y') || '0') > 1;
  }, undefined, { timeout: 3000 });
  const tilted = await lifted('a');
  expect(tilted.tiltY).toBeGreaterThan(1);
  expect(tilted.tiltY).toBeLessThanOrEqual(8);
  expect(Math.abs(tilted.tiltX)).toBeLessThan(1);
  await page.mouse.move(box.x + box.width + 200, box.y + box.height + 200);
  await page.waitForFunction(() => {
    const tile = document.getElementById('tv')!.shadowRoot!.querySelector<HTMLElement>('button')!;
    return Math.abs(Number.parseFloat(tile.style.getPropertyValue('--glass-tilt-y') || '0')) < 0.05;
  });
});

test(
  'Reduce Motion: the scale stays 1, the tile never tilts and the lift still fades to 1',
  async () => {
    await mount();
    await page.keyboard.press('Tab');
    await settled('a', 1);
    const box = (await page.locator('glass-tv-focus-test button', { hasText: /^a$/ }).boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.9);
    await page.mouse.move(box.x + box.width * 0.99, box.y + box.height * 0.99);
    await page.waitForTimeout(150);
    const now = await lifted('a');
    expect(now.lifted).toBe(true);
    expect(now.lift).toBeCloseTo(1, 1);
    expect(now.scale).toBe(1);
    expect(now.tiltX).toBe(0);
    expect(now.tiltY).toBe(0);
    // A move to another tile keeps the same rules.
    await page.keyboard.press('ArrowRight');
    await settled('b', 1);
    expect((await lifted('b')).scale).toBe(1);
  },
  { reducedMotion: 'reduce' },
);
