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

/**
 * Waits until the lift of a tile has settled at the given value. The inline value is written at the end value at
 * once, so it proves nothing: the computed value (which follows the animation) must be there and no animation may run.
 */
const settled = (label: string, lift: number) =>
  page.waitForFunction(
    ([text, value]) => {
      const tile = [...document.getElementById('tv')!.shadowRoot!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
      const computed = Number.parseFloat(getComputedStyle(tile).getPropertyValue('--glass-lift') || '0');
      return Math.abs(computed - (value as number)) < 0.01 && tile.getAnimations().length === 0;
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

/** Tilts the focused tile a with the pointer and waits until the tilt shows. */
async function tiltA(): Promise<void> {
  await page.keyboard.press('Tab');
  await settled('a', 1);
  const box = (await page.locator('glass-tv-focus-test button', { hasText: /^a$/ }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
  await page.waitForFunction(() => Number.parseFloat(document.getElementById('tv')!.shadowRoot!.querySelector<HTMLElement>('button')!.style.getPropertyValue('--glass-tilt-y') || '0') > 1);
}

const tiltGone = () =>
  page.waitForFunction(() => Math.abs(Number.parseFloat(document.getElementById('tv')!.shadowRoot!.querySelector<HTMLElement>('button')!.style.getPropertyValue('--glass-tilt-y') || '0')) < 0.05, undefined, { timeout: 3000 });

test('turning on Reduce Motion (OS setting) while the pointer is over a tilted tile releases the tilt at once', async () => {
  await mount();
  await tiltA();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // No pointer move: the tilt must go by itself (Q12: no movement).
  await tiltGone();
});

test('turning on Reduce Motion (motion setting) while the pointer is over a tilted tile releases the tilt at once', async () => {
  await mount();
  await tiltA();
  await page.evaluate(() => window.glassTvFocus.configure({ motion: 'reduced' }));
  await tiltGone();
});

test('Reduce Motion toggled live: a tile that was lowered under Reduce Motion lifts again with full motion', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  expect((await lifted('a')).scale).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // a is lowered under Reduce Motion: its scale is written straight to 1.
  await page.keyboard.press('ArrowRight');
  await settled('b', 1);
  await settled('a', 0);
  expect((await lifted('a')).scale).toBe(1);
  expect((await lifted('b')).scale).toBe(1);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // The runner must not still believe a is at 1.1: coming back lifts it.
  await page.keyboard.press('ArrowLeft');
  await settled('a', 1);
  expect((await lifted('a')).scale).toBeGreaterThan(1);
});

test('Reduce Motion toggled live: from reduced to full and back to reduced', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  expect((await lifted('a')).scale).toBe(1);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.keyboard.press('ArrowRight');
  await settled('b', 1);
  await settled('a', 0);
  expect((await lifted('b')).scale).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('ArrowRight');
  await settled('c', 1);
  await settled('b', 0);
  expect((await lifted('b')).scale).toBe(1);
  expect((await lifted('c')).scale).toBe(1);
});

/** Makes the tiles 300 wide with a 10px gap, so the lift scale (1.1, 15px each side) is wider than the gap. */
async function bigTiles(): Promise<void> {
  await page.evaluate(() => {
    const root = document.getElementById('tv')!.shadowRoot!;
    for (const row of root.querySelectorAll<HTMLElement>('.row')) row.style.gap = '10px';
    for (const tile of root.querySelectorAll<HTMLElement>('button')) tile.style.inlineSize = '300px';
  });
}

test('big tiles with a small gap: a lifted tile does not make ArrowRight skip or stick', async () => {
  await page.setViewportSize({ width: 1600, height: 800 });
  await mount();
  await bigTiles();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  // Right away, while the tile before is still settling down.
  expect(await walk(['ArrowRight', 'ArrowRight', 'ArrowRight'])).toEqual(['b', 'c', 'd']);
  expect(await walk(['ArrowLeft', 'ArrowLeft'])).toEqual(['c', 'b']);
});

test('keys that do not come from one of the tiles are not reported', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    const tv = document.getElementById('tv') as GlassTvFocusTest;
    const outside = document.createElement('input');
    outside.id = 'outside';
    tv.shadowRoot!.append(outside);
    const light = document.createElement('input');
    light.id = 'light';
    tv.append(light);
    outside.focus();
  });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.evaluate(() => document.getElementById('light')!.focus());
  await page.keyboard.press('Escape');
  // A focusable div that is not a field and not a tile: only the "from a tile" check can stop it.
  await page.evaluate(() => {
    const tv = document.getElementById('tv') as GlassTvFocusTest;
    const div = document.createElement('div');
    div.id = 'plain';
    div.tabIndex = -1;
    tv.shadowRoot!.append(div);
    div.focus();
  });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.getElementById('tv')!.shadowRoot!.activeElement?.id)).toBe('plain');
  expect(await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).actions)).toEqual([]);
  // From a tile it is still reported.
  await page.evaluate(() => (document.getElementById('tv')!.shadowRoot!.querySelector('button') as HTMLElement).focus());
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).actions)).toEqual(['back']);
});

test('a nested grid reports an action once, not again from the outer grid', async () => {
  await mount();
  await page.evaluate(() => {
    const outer = document.getElementById('tv') as GlassTvFocusTest;
    const inner = document.createElement('glass-tv-focus-test') as GlassTvFocusTest;
    inner.id = 'inner';
    outer.shadowRoot!.querySelector('button')!.append(inner);
  });
  const inner = (): string => "document.getElementById('tv').shadowRoot.querySelector('#inner')";
  await page.evaluate(`${inner()}.updateComplete`);
  await page.evaluate(`${inner()}.shadowRoot.querySelector('button').focus()`);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(`${inner()}.actions`)).toEqual(['back']);
  expect(await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).actions)).toEqual([]);
});

test('the grid keeps one Tab stop when the active tile is removed, disabled or hidden', async () => {
  const oneStop = () => page.waitForFunction(() => [...document.getElementById('tv')!.shadowRoot!.querySelectorAll('button')].filter((b) => b.getAttribute('tabindex') === '0').length === 1);
  for (const change of ['remove', 'disabled', 'hidden']) {
    await mount();
    expect(await tabbable()).toEqual(['a']);
    // Outside a render, so only an observer can notice it.
    await page.evaluate((how) => {
      const tile = document.getElementById('tv')!.shadowRoot!.querySelector('button')!;
      if (how === 'remove') tile.remove();
      else tile.setAttribute(how, '');
    }, change);
    await oneStop();
    expect(await tabbable()).toEqual(['b']);
  }
});

test('a grid that starts hidden still has one Tab stop, also after it is shown', async () => {
  await page.evaluate(() => window.glassTvFocus.define());
  await page.evaluate(async () => {
    document.body.innerHTML = '<glass-tv-focus-test id="tv" style="display:none"></glass-tv-focus-test><button id="after">after</button>';
    await (document.getElementById('tv') as GlassTvFocusTest).updateComplete;
  });
  expect(await tabbable()).toEqual(['a']);
  await page.evaluate(() => document.getElementById('tv')!.style.removeProperty('display'));
  expect(await tabbable()).toEqual(['a']);
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('a');
});

test('Shift with an arrow, and arrows in a field inside a tile, do not move focus', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+ArrowRight');
  expect(await focused()).toBe('a');
  await page.evaluate(() => {
    const field = document.createElement('input');
    field.id = 'field';
    document.getElementById('tv')!.shadowRoot!.querySelector('button')!.append(field);
    field.focus();
  });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.getElementById('tv')!.shadowRoot!.activeElement?.id)).toBe('field');
  expect(await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).actions)).toEqual([]);
});

test('disconnecting resets the lift, so a reconnected tile is not still lifted', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await settled('a', 1);
  expect((await lifted('a')).scale).toBeGreaterThan(1);
  await page.evaluate(() => {
    const tv = document.getElementById('tv')!;
    tv.remove();
    document.body.append(tv);
  });
  await page.evaluate(() => (document.getElementById('tv') as GlassTvFocusTest).updateComplete);
  const now = await lifted('a');
  expect(now).toEqual({ lifted: false, lift: 0, scale: 1, tiltX: 0, tiltY: 0 });
  // And it lifts again when focused.
  await page.evaluate(() => document.getElementById('tv')!.shadowRoot!.querySelector('button')!.focus());
  await settled('a', 1);
  expect((await lifted('a')).scale).toBeGreaterThan(1);
});
