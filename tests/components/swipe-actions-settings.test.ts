// glass-swipe-actions (S14), definition of done: Reduce Transparency, Increase Contrast and the G3 settings at the four resolution steps
// (component, area, global, default). `transparency` and `contrast` are global-only settings: their four steps are the root attribute,
// `configure()`, the media query and the default (D: Q7). The wheel only reveals or closes (S14-h3), so with `gestures` off the test
// asserts only that a wheel stream does not reveal.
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
      lib: { entry: fileURLToPath(new URL('./swipe-actions-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext({ viewport: { width: 420, height: 700 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type SwipeEl = HTMLElement & { updateComplete: Promise<unknown>; open: string; show(edge: string): Promise<void>; close(): Promise<void> };

/** The actions of a row: a glass button on each side and a native button as the second trailing action. */
const ACTIONS = (swipe = '', native = false) =>
  `<glass-swipe-actions slot="swipe-actions" label="Actions" ${swipe}>` +
  '<glass-button slot="leading" type="button">Unread</glass-button>' +
  '<glass-button slot="trailing" type="button" button-role="destructive">Delete</glass-button>' +
  (native ? '<button slot="trailing" type="button">Flag</button>' : '<glass-button slot="trailing" type="button">Flag</glass-button>') +
  '</glass-swipe-actions>';
const ROW = (id: string, swipe = '', native = false) => `<glass-list-row id="${id}">Message ${id}${ACTIONS(swipe, native)}</glass-list-row>`;

/** Defines the tags, sets the markup and waits until everything has rendered. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSwipe.defineAll();
    document.body.innerHTML = m;
    await ready();
    async function ready() {
      const all = [...document.querySelectorAll('glass-list, glass-list-row, glass-swipe-actions, glass-button')] as SwipeEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  }, markup);
}

/** Waits for every glass element to finish its update, after a change from the test. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-list, glass-list-row, glass-swipe-actions, glass-button')] as SwipeEl[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

/** The offset of the row box from the host of the row `selector`, in px on the screen. */
const offset = (selector: string) =>
  page.evaluate((s) => {
    const row = document.querySelector(s)!;
    const box = row.shadowRoot!.querySelector('.row') as HTMLElement;
    return Math.round((box.getBoundingClientRect().left - row.getBoundingClientRect().left) * 10) / 10;
  }, selector);

/** Waits until the row box has not moved for a few frames. */
const rest = (selector: string) =>
  page.evaluate(async (s) => {
    const row = document.querySelector(s)!;
    const read = () => (row.shadowRoot!.querySelector('.row') as HTMLElement).getBoundingClientRect().left;
    let last = read();
    let same = 0;
    for (let frame = 0; frame < 240 && same < 8; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const now = read();
      same = Math.abs(now - last) < 0.01 ? same + 1 : 0;
      last = now;
    }
  }, selector);

const openOf = (selector: string) => page.evaluate((s) => (document.querySelector(`${s} glass-swipe-actions`) as SwipeEl).open, selector);
const closeAll = async () => {
  await page.evaluate(() => Promise.all([...document.querySelectorAll('glass-swipe-actions')].map((el) => (el as SwipeEl).close())));
  await settled();
};

/** A pointer swipe to the left over the row `selector`. */
async function swipeLeft(selector: string, dx = 120) {
  const box = (await page.locator(selector).boundingBox())!;
  const x = box.x + box.width - 4;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - dx, y, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await rest(selector);
}

/** A horizontal wheel stream to the left over the row `selector`; returns whether any event was prevented. */
async function wheelLeft(selector: string, total = 150) {
  const prevented = await page.evaluate(async (s) => {
    const row = document.querySelector(s)!;
    const out: boolean[] = [];
    for (let k = 0; k < 12; k += 1) {
      const event = new WheelEvent('wheel', { deltaX: 12.5, bubbles: true, cancelable: true, composed: true });
      row.dispatchEvent(event);
      out.push(event.defaultPrevented);
      await new Promise((resolve) => setTimeout(resolve, 8));
    }
    return out;
  }, selector);
  void total;
  await page.waitForTimeout(220);
  await rest(selector);
  return prevented.some(Boolean);
}

/** Alpha of a computed colour: `rgb()` has none (1), `rgba()` and `color(srgb ... / a)` have one. */
function alpha(colour: string): number {
  if (colour === 'transparent') return 0;
  const match = colour.startsWith('rgba(') || colour.includes('/') ? colour.match(/(?:,|\/)\s*([\d.]+)\s*\)$/) : null;
  return match ? Number(match[1]) : 1;
}

const hasState = (selector: string, state: string) => page.evaluate(([s, st]) => (document.querySelector(s!) as HTMLElement).matches(`:state(${st})`), [selector, state]);

// --- Reduce Transparency ---

/** The fill of the row box and of the destructive action, with the actions open. */
const fills = () =>
  page.evaluate(() => {
    const row = document.querySelector('glass-list-row') as HTMLElement;
    const swipe = row.querySelector('glass-swipe-actions') as HTMLElement;
    const button = swipe.querySelector('glass-button[slot="trailing"]') as HTMLElement;
    return {
      row: getComputedStyle(row.shadowRoot!.querySelector('.row')!).backgroundColor,
      rowBackdrop: getComputedStyle(row.shadowRoot!.querySelector('.row')!).backdropFilter || 'none',
      action: getComputedStyle(button.shadowRoot!.querySelector('.fill')!).backgroundColor,
    };
  });

test('SA-RT the row box and the actions are opaque with Reduce Transparency, in every step of the setting', async () => {
  await mount(`<glass-list aria-label="Inbox" variant="plain" platform="ios">${ROW('a')}</glass-list>`);
  const normal = await fills();
  // The row box hides the actions behind it, so it is opaque in every case (the hidden buttons never show through).
  expect(alpha(normal.row)).toBe(1);
  expect(alpha(normal.action)).toBe(1);
  expect(normal.rowBackdrop).toBe('none');

  // Step 2 (configure).
  await page.evaluate(() => window.glassSwipe.configure({ transparency: 'reduced' }));
  await settled();
  expect(await fills()).toEqual(normal);

  // Step 1 (the root attribute) wins over configure(): `auto` follows the media query, which is off. The box stays opaque.
  await page.evaluate(() => document.documentElement.setAttribute('transparency', 'auto'));
  await settled();
  expect(await fills()).toEqual(normal);
  await page.evaluate(() => document.documentElement.setAttribute('transparency', 'reduced'));
  await settled();
  expect(await fills()).toEqual(normal);

  // Step 4 (default).
  await page.evaluate(() => {
    document.documentElement.removeAttribute('transparency');
    window.glassSwipe.resetConfig();
  });
  await settled();
  expect(await fills()).toEqual(normal);
  // Open with Reduce Transparency: the box still covers nothing it should not, and the pointer swipe works.
  await page.evaluate(() => window.glassSwipe.configure({ transparency: 'reduced' }));
  await swipeLeft('#a');
  expect(await openOf('#a')).toBe('trailing');
  expect(alpha((await fills()).row)).toBe(1);
});

// --- Increase Contrast ---

/** The border of the fill of a glass action, and the border and weight of the native action. */
const edges = () =>
  page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions') as HTMLElement;
    const glass = swipe.querySelector('glass-button[slot="trailing"]') as HTMLElement;
    const native = swipe.querySelector('button') as HTMLElement | null;
    const nativeStyle = native ? getComputedStyle(native) : null;
    return {
      glassBorder: parseFloat(getComputedStyle(glass.shadowRoot!.querySelector('.fill')!).borderTopWidth),
      nativeBorder: nativeStyle ? parseFloat(nativeStyle.borderTopWidth) : null,
      nativeWeight: nativeStyle ? Number(nativeStyle.fontWeight) : null,
    };
  });

test('SA-IC a glass action gets the strong border with Increase Contrast, in every step of the setting', async () => {
  await page.emulateMedia({ contrast: 'no-preference' });
  await mount(`<glass-list aria-label="Inbox" variant="plain" platform="ios">${ROW('a')}</glass-list>`);
  const normal = await edges();
  expect(normal.glassBorder).toBe(0);

  // Step 3 (media query).
  await page.emulateMedia({ contrast: 'more' });
  await page.waitForFunction(() => document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));
  expect((await edges()).glassBorder).toBeGreaterThan(0);
  await page.emulateMedia({ contrast: 'no-preference' });
  await page.waitForFunction(() => !document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));
  expect((await edges()).glassBorder).toBe(0);

  // Step 2 (configure).
  await page.evaluate(() => window.glassSwipe.configure({ contrast: 'more' }));
  await page.waitForFunction(() => document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));
  expect((await edges()).glassBorder).toBeGreaterThan(0);

  // Step 1 (the root attribute) wins over configure(): `auto` follows the media query, which is off.
  await page.evaluate(() => document.documentElement.setAttribute('contrast', 'auto'));
  await page.waitForFunction(() => !document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));
  expect((await edges()).glassBorder).toBe(0);
  await page.evaluate(() => document.documentElement.setAttribute('contrast', 'more'));
  await page.waitForFunction(() => document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));

  // Step 4 (default).
  await page.evaluate(() => {
    document.documentElement.removeAttribute('contrast');
    window.glassSwipe.resetConfig();
  });
  await page.waitForFunction(() => !document.querySelector('glass-swipe-actions glass-button')!.matches(':state(more-contrast)'));
  expect((await edges()).glassBorder).toBe(0);
});

test('SA-IC a native action gets the same strong border and a bold label with Increase Contrast (media query)', async () => {
  await page.emulateMedia({ contrast: 'no-preference' });
  await mount(`<glass-list aria-label="Inbox" variant="plain" platform="ios">${ROW('a', '', true)}</glass-list>`);
  const normal = await edges();
  expect(normal.nativeBorder).toBe(0);
  await page.emulateMedia({ contrast: 'more' });
  await page.waitForFunction(() => matchMedia('(prefers-contrast: more)').matches);
  const more = await edges();
  expect(more.nativeBorder).toBeGreaterThan(0);
  expect(more.nativeWeight).toBeGreaterThan(normal.nativeWeight!);
});

// --- G3 settings at the four resolution steps ---

test('SA-G3 gestures resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  await mount(
    `<glass-list aria-label="One" variant="plain" platform="ios">${ROW('a')}${ROW('d', 'gestures="on"')}</glass-list>` +
      `<glass-config gestures="on"><glass-list aria-label="Two" variant="plain" platform="ios">${ROW('b')}${ROW('c', 'gestures="off"')}</glass-list></glass-config>`,
  );
  // Step 4, the default: gestures are on.
  await swipeLeft('#a');
  expect(await openOf('#a')).toBe('trailing');
  await closeAll();

  // Step 3, the global setting: off. The pointer does nothing and the wheel does not reveal. The keyboard still works.
  await page.evaluate(() => window.glassSwipe.configure({ gestures: false }));
  await swipeLeft('#a');
  expect(await offset('#a')).toBe(0);
  expect(await openOf('#a')).toBe('');
  expect(await wheelLeft('#a')).toBe(false);
  expect(await offset('#a')).toBe(0);
  expect(await openOf('#a')).toBe('');
  await page.locator('#a').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf('#a')).toBe('trailing');
  await closeAll();

  // Step 2, the area beats the global setting: on.
  await swipeLeft('#b');
  expect(await openOf('#b')).toBe('trailing');
  await closeAll();

  // Step 1, the component beats the area (off in an area that is on) and the global setting (on while it is off).
  await swipeLeft('#c');
  expect(await offset('#c')).toBe(0);
  expect(await openOf('#c')).toBe('');
  expect(await wheelLeft('#c')).toBe(false);
  expect(await openOf('#c')).toBe('');
  await page.locator('#c').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf('#c')).toBe('trailing');
  await closeAll();
  await swipeLeft('#d');
  expect(await openOf('#d')).toBe('trailing');
  await closeAll();

  // Back to the default: reset opens the first row again.
  await page.evaluate(() => window.glassSwipe.resetConfig());
  await swipeLeft('#a');
  expect(await openOf('#a')).toBe('trailing');
}, 30000);

test('SA-G3 platform resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  const read = (selector: string) =>
    page.evaluate((s) => {
      const swipe = document.querySelector(s) as HTMLElement;
      const width = parseFloat(getComputedStyle(swipe).getPropertyValue('--glass-size-swipe-action-min-width'));
      return { ios: swipe.matches(':state(platform-ios)'), macos: swipe.matches(':state(platform-macos)'), width };
    }, selector);
  await mount(
    `<glass-list aria-label="One" variant="plain">${ROW('a', 'id="free"')}</glass-list>` +
      `<glass-config platform="macos"><glass-list aria-label="Two" variant="plain">${ROW('b', 'id="area"')}${ROW('c', 'id="own" platform="ios"')}</glass-list></glass-config>`,
  );
  // Step 4, the default: macOS on a desktop (the action is narrower).
  const macos = await read('#free');
  expect(macos).toMatchObject({ macos: true, ios: false });
  expect(await read('#area')).toEqual(macos);
  // Step 1, the component: its own platform beats the area.
  const ios = await read('#own');
  expect(ios).toMatchObject({ ios: true, macos: false });
  expect(ios.width).toBeGreaterThan(macos.width);
  // Step 3, the global setting: the free one follows it, the area and the component still win.
  await page.evaluate(() => window.glassSwipe.configure({ platform: 'ios' }));
  await page.waitForFunction(() => document.querySelector('#free')!.matches(':state(platform-ios)'));
  await settled();
  expect(await read('#free')).toEqual(ios);
  expect(await read('#area')).toEqual(macos);
  // Step 2, the area: another platform in the area beats the global one.
  await page.evaluate(() => {
    document.querySelector('glass-config')!.setAttribute('platform', 'ios');
    window.glassSwipe.configure({ platform: 'macos' });
  });
  await page.waitForFunction(() => document.querySelector('#free')!.matches(':state(platform-macos)'));
  await settled();
  expect(await read('#area')).toEqual(ios);
});

test('SA-G3 motion resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  await mount(
    `<glass-list aria-label="One" variant="plain" platform="ios">${ROW('a', 'id="free"')}</glass-list>` +
      `<glass-config motion="full"><glass-list aria-label="Two" variant="plain" platform="ios">${ROW('b', 'id="area"')}${ROW('c', 'id="own" motion="none"')}</glass-list></glass-config>`,
  );
  // Step 4, the default: full motion.
  expect(await hasState('#free', 'motion-full')).toBe(true);
  // Step 3, the global setting: none for the free one; the area (full) still wins over it.
  await page.evaluate(() => window.glassSwipe.configure({ motion: 'none' }));
  await page.waitForFunction(() => document.querySelector('#free')!.matches(':state(motion-none)'));
  expect(await hasState('#area', 'motion-full')).toBe(true);
  // Step 1, the component beats the area.
  expect(await hasState('#own', 'motion-none')).toBe(true);
  // Step 2, the area: an area with `reduced` beats the global `none`.
  await page.evaluate(
    (html) => document.body.insertAdjacentHTML('beforeend', html),
    `<glass-config motion="reduced"><glass-list aria-label="Three" variant="plain" platform="ios">${ROW('r', 'id="reduced"')}</glass-list></glass-config>`,
  );
  await settled();
  expect(await hasState('#reduced', 'motion-reduced')).toBe(true);
  // `auto` follows Reduce Motion (the media query); the explicit area and component values stay.
  await page.evaluate(() => window.glassSwipe.resetConfig());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('#free')!.matches(':state(motion-reduced)'));
  expect(await hasState('#area', 'motion-full')).toBe(true);
  expect(await hasState('#own', 'motion-none')).toBe(true);
});

test('SA-G3 motion none on the component: opening the row jumps to the rest position', async () => {
  await mount(
    `<glass-list aria-label="One" variant="plain" platform="ios">${ROW('a')}${ROW('b', 'motion="none"')}</glass-list>`,
  );
  const jump = (selector: string) =>
    page.evaluate(async (s) => {
      const swipe = document.querySelector(`${s} glass-swipe-actions`) as SwipeEl;
      swipe.open = 'trailing';
      await swipe.updateComplete;
      const row = document.querySelector(s)!;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const box = row.shadowRoot!.querySelector('.row') as HTMLElement;
      const early = box.getBoundingClientRect().left - row.getBoundingClientRect().left;
      await swipe.show('trailing');
      const end = box.getBoundingClientRect().left - row.getBoundingClientRect().left;
      return { early, end };
    }, selector);
  const own = await jump('#b');
  // With `motion="none"` the row is already at rest one frame after the change.
  expect(Math.abs(own.early - own.end)).toBeLessThan(1);
  expect(own.end).toBeLessThan(-50);
});
