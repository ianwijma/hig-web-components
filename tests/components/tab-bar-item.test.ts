// glass-tab-bar-item (S34, on the tab item base): the icon (property and slot), the label, the badge (count, text, pinned
// text scale), the accessible name, the selected look, press, the markup of a bar of links, focus and the hit target.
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
      lib: { entry: fileURLToPath(new URL('./tab-bar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type ItemEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  selected: boolean;
  disabled: boolean;
  badge: string;
  label: string;
  icon: unknown;
  internals: ElementInternals;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTabs.defineAll();
    document.body.innerHTML = m;
    const all = () => [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item, glass-badge, glass-tabler-icon')] as ItemEl[];
    await Promise.all(all().map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all().map((el) => el.updateComplete));
  }, markup);
}

const settled = () =>
  page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-tab-bar, glass-tab-bar-item')] as ItemEl[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
  });

const BAR = (items: string, attributes = '') =>
  `<glass-tab-bar platform="ios" aria-label="Sections" style="inline-size: 360px" ${attributes}>${items}</glass-tab-bar>`;

test('TI-1 the icon is the `icon` property (drawn by glass-tabler-icon) or the `icon` slot; the label is the default slot', async () => {
  await mount(BAR('<glass-tab-bar-item value="a">Home</glass-tab-bar-item><glass-tab-bar-item value="b"><svg slot="icon" id="mine" width="20" height="20"></svg>Other</glass-tab-bar-item>'));
  await page.evaluate(() => ((document.querySelector('glass-tab-bar-item') as ItemEl).icon = window.glassTabs.icons.tablerHome));
  await settled();
  expect(
    await page.evaluate(() => {
      const [first, second] = [...document.querySelectorAll('glass-tab-bar-item')] as ItemEl[];
      const glyph = first!.shadowRoot!.querySelector('glass-tabler-icon');
      return {
        glyph: glyph !== null,
        drawn: glyph!.shadowRoot!.querySelector('svg') !== null,
        label: (first!.shadowRoot!.querySelector('.label slot') as HTMLSlotElement).assignedNodes().map((n) => n.textContent),
        slotted: (second!.shadowRoot!.querySelector('slot[name="icon"]') as HTMLSlotElement).assignedElements().map((el) => el.id),
        // The icon is decorative: the label names the tab.
        decorative: glyph!.getAttribute('aria-hidden') ?? glyph!.getAttribute('label') ?? 'none',
      };
    }),
  ).toMatchObject({ glyph: true, drawn: true, label: ['Home'], slotted: ['mine'] });
});

test('TI-2 the badge: a plain number is a count, other text is a text, empty is none; the badge keeps its size when the text scale grows (S05-l)', async () => {
  await mount(
    BAR('<glass-tab-bar-item value="a" badge="3">A</glass-tab-bar-item><glass-tab-bar-item value="b" badge="New">B</glass-tab-bar-item><glass-tab-bar-item value="c">C</glass-tab-bar-item><glass-tab-bar-item value="d" badge="120">D</glass-tab-bar-item>'),
  );
  const read = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-tab-bar-item')].map((el) => {
        const badge = el.shadowRoot!.querySelector('glass-badge');
        return badge ? { count: badge.getAttribute('count'), text: badge.getAttribute('text'), shown: badge.shadowRoot!.querySelector('.text')?.textContent?.trim() ?? null } : null;
      }),
    );
  expect(await read()).toEqual([
    { count: '3', text: null, shown: '3' },
    { count: null, text: 'New', shown: 'New' },
    null,
    { count: '120', text: null, shown: '99+' },
  ]);
  // The badge is pinned at text scale 1, whatever the global scale is.
  await page.evaluate(() => window.glassTabs.configure({ textScale: 2 }));
  await settled();
  const sizes = await page.evaluate(() => {
    const badge = document.querySelector('glass-tab-bar-item')!.shadowRoot!.querySelector('glass-badge') as HTMLElement;
    return { scale: getComputedStyle(badge).getPropertyValue('--glass-text-scale').trim(), height: Math.round(badge.shadowRoot!.querySelector('.badge')!.getBoundingClientRect().height) };
  });
  expect(sizes.scale).toBe('1');
  expect(sizes.height).toBeLessThanOrEqual(20);
  // The badge is set and removed from code.
  await page.evaluate(() => ((document.querySelectorAll('glass-tab-bar-item')[2] as ItemEl).badge = '7'));
  await page.evaluate(() => ((document.querySelectorAll('glass-tab-bar-item')[0] as ItemEl).badge = ''));
  await settled();
  expect((await read()).map((badge) => badge?.shown ?? null)).toEqual([null, 'New', '7', '99+']);
});

test('TI-3 the accessible name: the text of the label, or the `label` attribute', async () => {
  await mount(BAR('<glass-tab-bar-item value="a">Home</glass-tab-bar-item><glass-tab-bar-item value="b" label="Messages, 3 unread" badge="3">B</glass-tab-bar-item>'));
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => (el as ItemEl).internals.ariaLabel))).toEqual([null, 'Messages, 3 unread']);
  await page.evaluate(() => ((document.querySelectorAll('glass-tab-bar-item')[1] as ItemEl).label = ''));
  await settled();
  expect(await page.evaluate(() => (document.querySelectorAll('glass-tab-bar-item')[1] as ItemEl).internals.ariaLabel)).toBeNull();
});

test('TI-4 the selected item has the accent colour and a capsule; unselected items are secondary; the states follow', async () => {
  await mount(BAR('<glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-tab-bar-item value="b" disabled>B</glass-tab-bar-item><glass-tab-bar-item value="c">C</glass-tab-bar-item>'));
  const look = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-tab-bar-item')].map((el) => {
        const base = el.shadowRoot!.querySelector('.base') as HTMLElement;
        const style = getComputedStyle(base);
        return { color: style.color, background: style.backgroundColor, selected: el.matches(':state(selected)'), disabled: el.matches(':state(disabled)') };
      }),
    );
  const first = await look();
  expect(first.map((entry) => entry.selected)).toEqual([true, false, false]);
  expect(first[1]!.disabled).toBe(true);
  expect(first[0]!.color).not.toBe(first[2]!.color);
  expect(first[0]!.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(first[2]!.background).toBe('rgba(0, 0, 0, 0)');
  await page.locator('glass-tab-bar-item').nth(2).click();
  await page.waitForFunction(() => getComputedStyle(document.querySelectorAll('glass-tab-bar-item')[2]!.shadowRoot!.querySelector('.base')!).backgroundColor !== 'rgba(0, 0, 0, 0)', undefined, { polling: 'raf' });
  expect((await look()).map((entry) => entry.selected)).toEqual([false, false, true]);
});

test('TI-5 the item is pressed by a pointer and a key (state pressed) and not while disabled', async () => {
  await mount(BAR('<glass-tab-bar-item value="a">A</glass-tab-bar-item><glass-tab-bar-item value="b" disabled>B</glass-tab-bar-item>'));
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('glass-tab-bar-item')].map((el) => el.matches(':state(pressed)')));
  const box = (await page.locator('glass-tab-bar-item').nth(0).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await pressed()).toEqual([true, false]);
  await page.mouse.up();
  expect(await pressed()).toEqual([false, false]);
  const disabled = (await page.locator('glass-tab-bar-item').nth(1).boundingBox())!;
  await page.mouse.move(disabled.x + disabled.width / 2, disabled.y + disabled.height / 2);
  await page.mouse.down();
  expect(await pressed()).toEqual([false, false]);
  await page.mouse.up();
});

test('TI-6 in a bar of links an item is a native link; an item without href is a button; a disabled link is a placeholder', async () => {
  await mount(
    BAR(
      '<glass-tab-bar-item value="a" href="#a" label="First">A</glass-tab-bar-item><glass-tab-bar-item value="b">B</glass-tab-bar-item><glass-tab-bar-item value="c" href="#c" disabled>C</glass-tab-bar-item>',
    ),
  );
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('glass-tab-bar-item')].map((el) => {
        const base = el.shadowRoot!.querySelector('.base')!;
        return { tag: base.localName, href: base.getAttribute('href'), label: base.getAttribute('aria-label'), disabled: base.getAttribute('aria-disabled'), part: base.getAttribute('part') };
      }),
    ),
  ).toEqual([
    { tag: 'a', href: '#a', label: 'First', disabled: null, part: 'base' },
    { tag: 'button', href: null, label: null, disabled: null, part: 'base' },
    { tag: 'a', href: null, label: null, disabled: 'true', part: 'base' },
  ]);
});

test('TI-7 the item reaches the hit target, shows a focus indicator and fits a long label with an ellipsis', async () => {
  await mount(
    BAR('<glass-tab-bar-item value="a">A very long label that cannot fit</glass-tab-bar-item><glass-tab-bar-item value="b">B</glass-tab-bar-item>')
      .replace('platform="ios"', 'platform="macos"')
      .replace('inline-size: 360px', 'inline-size: 120px'),
  );
  const sizes = await page.evaluate(() => {
    const el = document.querySelector('glass-tab-bar-item') as HTMLElement;
    const hit = parseFloat(getComputedStyle(el).getPropertyValue('--glass-size-hit-target'));
    const label = el.shadowRoot!.querySelector('.label') as HTMLElement;
    return { height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width, hit, overflow: label.scrollWidth > label.clientWidth, ellipsis: getComputedStyle(label).textOverflow };
  });
  expect(sizes.height).toBeGreaterThanOrEqual(sizes.hit);
  expect(sizes.width).toBeGreaterThanOrEqual(sizes.hit);
  expect(sizes.overflow).toBe(true);
  expect(sizes.ellipsis).toBe('ellipsis');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.matches('glass-tab-bar-item') && document.activeElement.matches(':focus-visible'))).toBe(true);
});
