// glass-shortcut-tile (S46 C7-09): the inner button, native click, no form submit by default, colour, glass, sizes,
// label clamp, press, keyboard and the disabled state.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./shortcut-tile-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassShortcutTile.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-shortcut-tile')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

const inner = <T>(selector: string, fn: (el: Element) => T): Promise<T> =>
  page.evaluate(
    ({ selector, source }) => {
      const el = document.querySelector('glass-shortcut-tile')!.shadowRoot!.querySelector(selector);
      return (0, eval)(`(${source})`)(el);
    },
    { selector, source: fn.toString() },
  ) as Promise<T>;

const hostSize = () =>
  page.evaluate(() => {
    const box = document.querySelector('glass-shortcut-tile')!.getBoundingClientRect();
    return [Math.round(box.width), Math.round(box.height)];
  });

const TILE = '<glass-shortcut-tile platform="ios" color="rgb(10, 200, 30)"><svg slot="icon" width="24" height="24"></svg>Start a run</glass-shortcut-tile>';

test('wraps a native button named by its label, and fires a native click', async () => {
  await mount(TILE);
  expect(await inner('button[part="base"]', (el) => el.localName)).toBe('button');
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.addEventListener('click', () => void (window as unknown as { clicks: number }).clicks++);
  });
  await page.getByRole('button', { name: 'Start a run' }).click();
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
});

test('Enter and Space activate it from the keyboard', async () => {
  await mount(TILE);
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.addEventListener('click', () => void (window as unknown as { clicks: number }).clicks++);
  });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('glass-shortcut-tile');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(2);
});

test('no form association: it does not submit a form by default and adds no entry', async () => {
  await mount(`<form id="f"><input name="a" value="1">${TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile name="tile" value="x"')}</form>`);
  await page.evaluate(() => {
    (window as unknown as { submits: number }).submits = 0;
    document.getElementById('f')!.addEventListener('submit', (event) => {
      event.preventDefault();
      (window as unknown as { submits: number }).submits++;
    });
  });
  expect(await page.evaluate(() => document.querySelector('glass-shortcut-tile')!.getAttribute('type') ?? (document.querySelector('glass-shortcut-tile') as unknown as { type: string }).type)).toBe('button');
  await page.getByRole('button', { name: 'Start a run' }).click();
  expect(await page.evaluate(() => (window as unknown as { submits: number }).submits)).toBe(0);
  expect(await page.evaluate(() => [...new FormData(document.getElementById('f') as HTMLFormElement).keys()])).toEqual(['a']);
});

test('type="submit" still submits', async () => {
  await mount(`<form id="f">${TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile type="submit"')}</form>`);
  await page.evaluate(() => {
    (window as unknown as { submits: number }).submits = 0;
    document.getElementById('f')!.addEventListener('submit', (event) => {
      event.preventDefault();
      (window as unknown as { submits: number }).submits++;
    });
  });
  await page.getByRole('button', { name: 'Start a run' }).click();
  expect(await page.evaluate(() => (window as unknown as { submits: number }).submits)).toBe(1);
});

test('the colour fills the tile; without it the accent colour does', async () => {
  await mount(TILE);
  expect(await inner('.fill', (el) => getComputedStyle(el).backgroundColor)).toBe('rgb(10, 200, 30)');
  await mount('<glass-shortcut-tile platform="ios">Run</glass-shortcut-tile>');
  const accent = await inner('.fill', (el) => getComputedStyle(el).backgroundColor);
  expect(accent).not.toBe('rgba(0, 0, 0, 0)');
  expect(accent).not.toBe('rgb(10, 200, 30)');
});

test('the icon and the label are white', async () => {
  await mount(TILE);
  expect(await inner('button[part="base"]', (el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
});

test('the icon sits at the top-start and the label at the bottom-start corner', async () => {
  await mount(TILE);
  const [icon, label, tile] = await page.evaluate(() => {
    const host = document.querySelector('glass-shortcut-tile')!;
    const rect = (el: Element) => el.getBoundingClientRect();
    const root = host.shadowRoot!;
    const a = rect(root.querySelector('[part="icon"]')!);
    const b = rect(root.querySelector('[part="label"]')!);
    const c = rect(host);
    return [a, b, c].map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
  });
  expect(icon!.top - tile!.top).toBeLessThan(tile!.bottom - icon!.bottom);
  expect(tile!.bottom - label!.bottom).toBeLessThan(label!.top - tile!.top);
  expect(icon!.left - tile!.left).toBeLessThan(tile!.right - icon!.right);
  expect(label!.left - tile!.left).toBeLessThan(tile!.right - label!.right);
});

test('in right-to-left text the icon sits at the right', async () => {
  await mount(`<div dir="rtl">${TILE}</div>`);
  const [icon, tile] = await page.evaluate(() => {
    const host = document.querySelector('glass-shortcut-tile')!;
    return [host.shadowRoot!.querySelector('[part="icon"]')!, host].map((el) => el.getBoundingClientRect().right);
  });
  expect(tile! - icon!).toBeLessThan(20);
});

test('sizes: 160x100 on iOS and 150x88 on macOS; the custom properties win', async () => {
  await mount(TILE);
  expect(await hostSize()).toEqual([160, 100]);
  await mount(TILE.replace('platform="ios"', 'platform="macos"'));
  expect(await hostSize()).toEqual([150, 88]);
  await mount(TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile style="--glass-shortcut-tile-width: 200px; --glass-shortcut-tile-height: 100px"'));
  expect(await hostSize()).toEqual([200, 100]);
});

test('radius and padding come from the tokens', async () => {
  await mount(TILE);
  expect(await inner('button[part="base"]', (el) => getComputedStyle(el).borderTopLeftRadius)).toBe('16px');
  expect(await inner('button[part="base"]', (el) => getComputedStyle(el).paddingTop)).toBe('12px');
  await mount(TILE.replace('platform="ios"', 'platform="macos"'));
  expect(await inner('button[part="base"]', (el) => getComputedStyle(el).borderTopLeftRadius)).toBe('12px');
  expect(await inner('button[part="base"]', (el) => getComputedStyle(el).paddingTop)).toBe('10px');
});

test('a long label is clamped to two lines', async () => {
  await mount(
    '<glass-shortcut-tile platform="ios">A label that is far too long to fit on two lines of this small tile and keeps going on and on</glass-shortcut-tile>',
  );
  expect(await inner('[part="label"]', (el) => getComputedStyle(el).webkitLineClamp || getComputedStyle(el).getPropertyValue('line-clamp'))).toBe('2');
  const [height, line] = await inner('[part="label"]', (el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).lineHeight)]);
  expect(height).toBeLessThanOrEqual(line! * 2 + 1);
});

test('glass draws a glass surface and no surface without it', async () => {
  await mount(TILE);
  expect(await inner('glass-surface', (el) => el !== null)).toBe(false);
  await mount(TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile glass'));
  expect(await inner('glass-surface', (el) => el !== null)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-shortcut-tile')!.matches(':state(glass)'))).toBe(true);
  // The tint is the colour at partial opacity, so the glass shows through.
  expect(await inner('.fill', (el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgba\(|color\(/);
});

test('it presses with a pointer: the base scales to 0.96', async () => {
  await mount(TILE);
  const box = (await page.locator('glass-shortcut-tile').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-shortcut-tile')!.matches(':state(pressed)'));
  await page.waitForFunction(() => {
    const base = document.querySelector('glass-shortcut-tile')!.shadowRoot!.querySelector('[part="base"]') as HTMLElement;
    return Math.abs(parseFloat(getComputedStyle(base).getPropertyValue('--glass-motion-scale')) - 0.96) < 0.001;
  });
  await page.mouse.up();
});

test('text scale: a bigger label makes the tile taller and the label is not cut', async () => {
  await mount(TILE);
  const before = await hostSize();
  await page.evaluate(() => window.glassShortcutTile.configure({ textScale: 2.4 }));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  await mount('<glass-shortcut-tile platform="ios" color="rgb(10, 200, 30)"><svg slot="icon" width="24" height="24"></svg>Start a run Start a run</glass-shortcut-tile>');
  const [, height] = await hostSize();
  expect(height!).toBeGreaterThan(before[1]!);
  const cut = await inner('button[part="base"]', (el) => {
    const label = el.querySelector('[part="label"]')!.getBoundingClientRect();
    const base = el.getBoundingClientRect();
    return label.bottom > base.bottom + 0.5;
  });
  expect(cut).toBe(false);
});

test('on touch a tile smaller than the hit target keeps a hit area of 44 centred on it', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 600, height: 600 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-shortcut-tile platform="ios" style="--glass-shortcut-tile-width: 30px; --glass-shortcut-tile-height: 30px; margin: 40px">x</glass-shortcut-tile>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-shortcut-tile')!.shadowRoot!;
    const rect = root.querySelector('[part="base"]')!.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const hits = (dx: number, dy: number) => (root.elementFromPoint(cx + dx, cy + dy) as HTMLElement | null)?.closest('[part="base"]') !== null;
    return { coarse: matchMedia('(pointer: coarse)').matches, left: hits(-21, 0), right: hits(21, 0), up: hits(0, -21), down: hits(0, 21), farLeft: hits(-23, 0), farDown: hits(0, 23) };
  });
  if (engineName !== 'firefox') expect(result.coarse).toBe(true);
  if (!result.coarse) return;
  expect(result).toMatchObject({ left: true, right: true, up: true, down: true, farLeft: false, farDown: false });
});

test('forced colours: disabled, glass and pressed look different from the plain tile', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  const look = () =>
    inner('button[part="base"]', (el) => {
      const style = getComputedStyle(el);
      return `${style.borderTopStyle} ${style.borderTopColor} ${style.color} ${style.opacity} ${getComputedStyle(el.querySelector('.fill')!).backgroundColor}`;
    });
  await mount(TILE);
  const plain = await look();
  await mount(TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile disabled'));
  const disabled = await look();
  await mount(TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile glass'));
  const glass = await look();
  await mount(TILE);
  const box = (await page.locator('glass-shortcut-tile').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-shortcut-tile')!.matches(':state(pressed)'));
  const pressed = await look();
  await page.mouse.up();
  expect(new Set([plain, disabled, glass, pressed]).size).toBe(4);
});

test('removing the color attribute and a property set before define() work', async () => {
  await page.evaluate(async () => {
    const el = document.createElement('glass-shortcut-tile') as Updatable & { color: string; glass: boolean };
    el.color = 'rgb(1, 2, 3)';
    el.glass = true;
    el.setAttribute('platform', 'ios');
    document.body.append(el);
    window.glassShortcutTile.defineAll();
    await el.updateComplete;
  });
  expect(await inner('.fill', (el) => getComputedStyle(el).getPropertyValue('--_tile-color').trim())).toBe('rgb(1, 2, 3)');
  expect(await inner('glass-surface', (el) => el !== null)).toBe(true);
  await page.evaluate(async () => {
    const el = document.querySelector('glass-shortcut-tile') as Updatable;
    el.removeAttribute('color');
    el.removeAttribute('glass');
    await el.updateComplete;
  });
  expect(await inner('glass-surface', (el) => el !== null)).toBe(false);
});

test('disabled: the inner button is disabled and a click does nothing', async () => {
  await mount(TILE.replace('<glass-shortcut-tile', '<glass-shortcut-tile disabled'));
  expect(await inner('button[part="base"]', (el) => (el as HTMLButtonElement).disabled)).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.addEventListener('click', () => void (window as unknown as { clicks: number }).clicks++);
  });
  await page.locator('glass-shortcut-tile').click({ force: true });
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(0);
});

// The axe exception of S46-r covers only the accent and the story colours, not every tile colour.
const contrastOf = async (color: string, exceptions?: Parameters<typeof axeViolations>[1]): Promise<string[]> => {
  await mount(`<div id="storybook-root"><glass-shortcut-tile platform="ios" ${color ? `color="${color}"` : ''}><svg slot="icon" width="24" height="24"></svg>Start a run</glass-shortcut-tile></div>`);
  return (await axeViolations(page, exceptions)).filter((found) => found.startsWith('color-contrast'));
};

test('axe exception (S46-r): the accent and the story colours are accepted, with the exception removed they are flagged', async () => {
  for (const color of ['', '#34c759', '#ff9500', '#5856d6']) {
    expect(await contrastOf(color)).toEqual([]);
  }
  expect((await contrastOf('#34c759', [])).length).toBeGreaterThan(0);
}, 30_000);

test('axe exception (S46-r): a white label on a yellow tile fails', async () => {
  expect((await contrastOf('yellow')).length).toBeGreaterThan(0);
}, 30_000);
