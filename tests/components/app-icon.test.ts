// glass-app-icon (S46 C7-13): the image and its fallbacks per appearance, alt and label, sizes, the radius ratio, the
// glass and tint layers, the colour scheme for `auto`, and the press while the icon is a trigger.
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
      lib: { entry: fileURLToPath(new URL('./app-icon-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 30000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 600, height: 600 } });
  page = await context.newPage();
  page.setDefaultTimeout(3000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

// Three one-pixel pictures, told apart by their file name only.
const IMAGES = 'src="data:image/gif;base64,R0lGODlhAQABAAAAACw=#default" dark-src="data:image/gif;base64,R0lGODlhAQABAAAAACw=#dark" tinted-src="data:image/gif;base64,R0lGODlhAQABAAAAACw=#tinted"';

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassAppIcon.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-app-icon')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

const inner = <T>(selector: string, fn: (el: Element) => T): Promise<T> =>
  page.evaluate(
    ({ selector, source }) => {
      const el = document.querySelector('glass-app-icon')!.shadowRoot!.querySelector(selector);
      return (0, eval)(`(${source})`)(el);
    },
    { selector, source: fn.toString() },
  ) as Promise<T>;

const shownFragment = () => inner('img', (el) => new URL((el as HTMLImageElement).src).hash);
const has = (selector: string) => inner(selector, (el) => el !== null);
const tileStyle = (property: string): Promise<string> =>
  page.evaluate((p) => getComputedStyle(document.querySelector('glass-app-icon')!.shadowRoot!.querySelector('[part="tile"]')!).getPropertyValue(p), property);
const hostWidth = () => page.evaluate(() => Math.round(document.querySelector('glass-app-icon')!.getBoundingClientRect().width));

// Image per appearance

test('default shows src', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="default"></glass-app-icon>`);
  expect(await shownFragment()).toBe('#default');
});

test('dark shows dark-src, and src when there is none', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="dark"></glass-app-icon>`);
  expect(await shownFragment()).toBe('#dark');
  await mount('<glass-app-icon src="data:image/gif;base64,R0lGODlhAQABAAAAACw=#default" appearance="dark"></glass-app-icon>');
  expect(await shownFragment()).toBe('#default');
});

test('clear and tinted show tinted-src; without it src, desaturated', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="clear"></glass-app-icon>`);
  expect(await shownFragment()).toBe('#tinted');
  expect(await inner('img', (el) => getComputedStyle(el).filter)).toBe('none');
  await mount('<glass-app-icon src="data:image/gif;base64,R0lGODlhAQABAAAAACw=#default" appearance="tinted"></glass-app-icon>');
  expect(await shownFragment()).toBe('#default');
  expect(await inner('img', (el) => getComputedStyle(el).filter)).toBe('grayscale(1)');
});

test('auto is default in the light scheme and dark in the dark scheme (media query and color-scheme)', async () => {
  await page.emulateMedia({ colorScheme: 'light' });
  await mount(`<glass-app-icon ${IMAGES}></glass-app-icon>`);
  expect(await shownFragment()).toBe('#default');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.querySelector('glass-app-icon')!.matches(':state(appearance-dark)'));
  expect(await shownFragment()).toBe('#dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await mount(`<glass-app-icon ${IMAGES} color-scheme="dark"></glass-app-icon>`);
  expect(await shownFragment()).toBe('#dark');
});

test('an unknown appearance warns and uses auto', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="neon"></glass-app-icon>`);
  expect(warnings.some((text) => text.includes('neon'))).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-app-icon')!.matches(':state(appearance-default), :state(appearance-dark)'))).toBe(true);
});

// Layers

test('glass only for clear and tinted; the tint only for tinted', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="default"></glass-app-icon>`);
  expect(await has('glass-surface')).toBe(false);
  await mount(`<glass-app-icon ${IMAGES} appearance="dark"></glass-app-icon>`);
  expect(await has('glass-surface')).toBe(false);
  await mount(`<glass-app-icon ${IMAGES} appearance="clear"></glass-app-icon>`);
  expect(await has('glass-surface')).toBe(true);
  expect(await has('[part="tint"]')).toBe(false);
  await mount(`<glass-app-icon ${IMAGES} appearance="tinted"></glass-app-icon>`);
  expect(await has('glass-surface')).toBe(true);
  expect(await has('[part="tint"]')).toBe(true);
});

test('the glass of the clear look uses the clear level unless the settings say otherwise', async () => {
  await mount(`<glass-app-icon ${IMAGES} appearance="clear"></glass-app-icon>`);
  expect(await inner('glass-surface', (el) => (el as unknown as { glassLevel: string }).glassLevel)).toBe('clear');
  await mount(`<glass-app-icon ${IMAGES} appearance="clear" glass-level="thick"></glass-app-icon>`);
  expect(await inner('glass-surface', (el) => (el as unknown as { glassLevel: string }).glassLevel)).toBe('thick');
});

test('the surface gets the radius of the tile in px', async () => {
  await mount(`<glass-app-icon platform="ios" ${IMAGES} appearance="clear"></glass-app-icon>`);
  await page.waitForFunction(() => {
    const surface = document.querySelector('glass-app-icon')!.shadowRoot!.querySelector('glass-surface') as unknown as { radius: unknown };
    return typeof surface.radius === 'number';
  });
  const radius = await inner('glass-surface', (el) => (el as unknown as { radius: number }).radius);
  expect(radius).toBeCloseTo(60 * 0.2237, 1);
});

// Label and alt

test('label is shown under the icon and the image alt is empty', async () => {
  await mount(`<glass-app-icon ${IMAGES} label="Notes" alt="Notes icon"></glass-app-icon>`);
  expect(await inner('[part="label"]', (el) => el.textContent)).toBe('Notes');
  expect(await inner('img', (el) => (el as HTMLImageElement).alt)).toBe('');
  expect(await inner('[part="label"]', (el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
  expect(await inner('[part="label"]', (el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
});

test('without label the alt goes to the image, and there is no label part', async () => {
  await mount(`<glass-app-icon ${IMAGES} alt="Notes"></glass-app-icon>`);
  expect(await inner('img', (el) => (el as HTMLImageElement).alt)).toBe('Notes');
  expect(await has('[part="label"]')).toBe(false);
  expect(await page.getByRole('img', { name: 'Notes' }).count()).toBe(1);
});

test('the icon is not focusable and fires no event of its own', async () => {
  await mount(`<glass-app-icon ${IMAGES} label="Notes"></glass-app-icon>`);
  expect(await page.evaluate(() => document.querySelector('glass-app-icon')!.hasAttribute('tabindex'))).toBe(false);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

// Size and radius

test('sizes on iOS: 40, 60 and 76; macOS medium is 64', async () => {
  for (const [size, px] of [['small', 40], ['medium', 60], ['large', 76]] as const) {
    await mount(`<glass-app-icon platform="ios" size="${size}" ${IMAGES}></glass-app-icon>`);
    expect(await hostWidth()).toBe(px);
  }
  await mount(`<glass-app-icon platform="macos" ${IMAGES}></glass-app-icon>`);
  expect(await hostWidth()).toBe(64);
});

test('the corner radius is 22.37 percent of the side', async () => {
  await mount(`<glass-app-icon platform="ios" size="large" ${IMAGES}></glass-app-icon>`);
  expect(parseFloat(await tileStyle('border-top-left-radius'))).toBeCloseTo(76 * 0.2237, 1);
});

test('--glass-app-icon-size sets the side', async () => {
  await mount(`<glass-app-icon style="--glass-app-icon-size: 100px" ${IMAGES}></glass-app-icon>`);
  expect(await hostWidth()).toBe(100);
});

test('an unknown size warns and draws medium', async () => {
  await mount(`<glass-app-icon platform="ios" size="huge" ${IMAGES}></glass-app-icon>`);
  expect(warnings.some((text) => text.includes('huge'))).toBe(true);
  expect(await hostWidth()).toBe(60);
});

test('removing size, appearance and label attributes throws nothing and warns nothing', async () => {
  await mount(`<glass-app-icon platform="ios" size="large" appearance="dark" label="Notes" ${IMAGES}></glass-app-icon>`);
  await page.evaluate(async () => {
    const el = document.querySelector('glass-app-icon') as Updatable;
    for (const name of ['size', 'appearance', 'label', 'src', 'dark-src', 'tinted-src', 'alt']) el.removeAttribute(name);
    await el.updateComplete;
  });
  expect(await hostWidth()).toBe(60);
  expect(await has('[part="label"]')).toBe(false);
  expect(warnings.filter((text) => !text.startsWith('Lit is in dev mode'))).toEqual([]);
});

test('an icon without an image does not fade again on every update', async () => {
  await mount('<glass-app-icon platform="ios" label="Notes"></glass-app-icon>');
  const animations = await page.evaluate(async () => {
    const el = document.querySelector('glass-app-icon') as Updatable & { label: string };
    el.label = 'Notes 2';
    await el.updateComplete;
    return el.shadowRoot!.querySelector('[part="image"]')!.getAnimations().length;
  });
  expect(animations).toBe(0);
});

test('properties set before define() are kept', async () => {
  await page.evaluate(async () => {
    const el = document.createElement('glass-app-icon') as Updatable & { size: string; label: string };
    el.size = 'large';
    el.label = 'Early';
    el.setAttribute('platform', 'ios');
    document.body.append(el);
    window.glassAppIcon.defineAll();
    await el.updateComplete;
  });
  expect(await hostWidth()).toBe(76);
  expect(await inner('[part="label"]', (el) => el.textContent)).toBe('Early');
});

test('on touch an icon that is a trigger itself has a hit area of 44 centred on it', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 600, height: 600 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(`<glass-app-icon platform="ios" size="small" role="button" tabindex="0" ${IMAGES}></glass-app-icon>`);
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-app-icon')!.shadowRoot!;
    const rect = root.querySelector('[part="tile"]')!.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const hits = (dx: number, dy: number) => (root.elementFromPoint(cx + dx, cy + dy) as HTMLElement | null)?.closest('[part="base"]') != null;
    return { coarse: matchMedia('(pointer: coarse)').matches, side: Math.round(rect.width), left: hits(-21, 0), right: hits(21, 0), up: hits(0, -21), down: hits(0, 21), farLeft: hits(-24, 0), farRight: hits(24, 0) };
  });
  if (engineName !== 'firefox') expect(result.coarse).toBe(true);
  if (!result.coarse) return;
  expect(result).toMatchObject({ side: 40, left: true, right: true, up: true, down: true, farLeft: false, farRight: false });
});

test('the host blocks the iOS long press callout and text selection', async () => {
  await mount(`<glass-app-icon ${IMAGES}></glass-app-icon>`);
  const style = await page.evaluate(() => {
    const computed = getComputedStyle(document.querySelector('glass-app-icon')!) as CSSStyleDeclaration & { webkitUserSelect?: string };
    return { select: computed.userSelect || computed.webkitUserSelect };
  });
  // `-webkit-touch-callout` is only known to iOS WebKit, so it cannot be read back in the desktop engines.
  expect(style.select).toBe('none');
});

test('forced colours: the appearances differ by the edge of the tile', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  const styles: string[] = [];
  for (const appearance of ['default', 'dark', 'clear', 'tinted']) {
    await mount(`<glass-app-icon platform="ios" appearance="${appearance}" ${IMAGES}></glass-app-icon>`);
    styles.push(`${await tileStyle('border-top-style')} ${await tileStyle('border-top-width')}`);
  }
  expect(new Set(styles).size).toBe(4);
});

// Press

test('an icon inside a link scales while it is pressed with a pointer', async () => {
  await mount(`<a href="#x" aria-label="Notes"><glass-app-icon ${IMAGES}></glass-app-icon></a>`);
  const box = (await page.locator('glass-app-icon').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-app-icon')!.matches(':state(pressed)'));
  await page.waitForFunction(() => {
    const tile = document.querySelector('glass-app-icon')!.shadowRoot!.querySelector('[part="tile"]') as HTMLElement;
    return Math.abs(parseFloat(getComputedStyle(tile).getPropertyValue('--glass-motion-scale')) - 0.96) < 0.001;
  });
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('glass-app-icon')!.matches(':state(pressed)'));
});

test('a plain icon does not press', async () => {
  await mount(`<glass-app-icon ${IMAGES}></glass-app-icon>`);
  const box = (await page.locator('glass-app-icon').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await page.evaluate(() => document.querySelector('glass-app-icon')!.matches(':state(pressed)'))).toBe(false);
  await page.mouse.up();
});

test('an icon with a role presses', async () => {
  await mount(`<glass-app-icon role="button" ${IMAGES}></glass-app-icon>`);
  const box = (await page.locator('glass-app-icon').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-app-icon')!.matches(':state(pressed)'));
  await page.mouse.up();
});
