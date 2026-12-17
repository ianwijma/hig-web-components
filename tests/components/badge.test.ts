// glass-badge (S05, decisions S05-c..i): content rules, sizes, overhang, colours, accessibility, announcements, motion, touch pass-through.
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
let warnings: string[];

/** In this bundle the badge gets `announce()` from a spy that records the calls (the live region alone cannot tell one call from two). */
const SPY = fileURLToPath(new URL('./badge-announce-spy.ts', import.meta.url));

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      babelDecorators(),
      {
        name: 'badge-announce-spy',
        enforce: 'pre',
        resolveId(source: string, importer?: string) {
          if (importer?.endsWith('/components/badge/badge.ts') && source === '../../a11y/announce') return SPY;
          return null;
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./badge-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

async function open(options: Parameters<Browser['newContext']>[0] = {}) {
  context = await browser.newContext(options);
  page = await context.newPage();
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  await open();
});

afterEach(async () => {
  await context.close();
});

type BadgeElement = HTMLElement & { updateComplete: Promise<unknown>; count?: number; text: string; label: string; max: number };

/** Defines the badge (and button) and puts the markup in a padded box, so an overhang is not cut by the page edge. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassBadge.defineAll();
    document.body.innerHTML = `<div id="storybook-root" style="padding:60px">${m}</div>`;
    await Promise.all([...document.querySelectorAll('glass-badge')].map((e) => (e as BadgeElement).updateComplete));
  }, markup);
}

/** The animation frame loop of the page, for "nothing happens" and "it settles" checks. No timers. */
const frames = (count = 3) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );

/** What the first badge shows: its text (`null` for a dot), whether the capsule is there, the custom states. */
function shown(selector = 'glass-badge') {
  return page.evaluate((s) => {
    const element = document.querySelector(s) as BadgeElement;
    const badge = element.shadowRoot!.querySelector('.badge');
    const text = element.shadowRoot!.querySelector('.text');
    const has = (state: string) => element.matches(`:state(${state})`);
    return {
      capsule: badge !== null,
      text: text ? text.textContent : null,
      dot: has('dot'),
      empty: has('empty'),
      anchored: has('anchored'),
    };
  }, selector);
}

/** Border box of the capsule and of the first element child of the badge (what it sits on), in page coordinates. */
function rects(selector = 'glass-badge') {
  return page.evaluate((s) => {
    const element = document.querySelector(s) as HTMLElement;
    const read = (node: Element | null) => {
      const box = (node ?? element).getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
    };
    return { badge: read(element.shadowRoot!.querySelector('.badge')), under: read(element.firstElementChild) };
  }, selector);
}

/** Sets properties on the first badge, then samples the capsule on every frame. The first sample is taken right after the update. */
function observe(props: Record<string, unknown>, count = 45, selector = 'glass-badge') {
  return page.evaluate(
    async ({ p, n, s }) => {
      const element = document.querySelector(s) as BadgeElement;
      Object.assign(element, p);
      await element.updateComplete;
      const out: ({ scale: number; opacity: number; text: string | null; animations: number } | null)[] = [];
      for (let i = 0; i < n; i++) {
        const badge = element.shadowRoot!.querySelector('.badge') as HTMLElement | null;
        out.push(
          badge
            ? {
                scale: parseFloat(getComputedStyle(badge).getPropertyValue('--glass-motion-scale') || '1'),
                opacity: parseFloat(getComputedStyle(badge).opacity),
                text: badge.querySelector('.text')?.textContent ?? null,
                animations: badge.getAnimations().length,
              }
            : null,
        );
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return out;
    },
    { p: props, n: count, s: selector },
  );
}

/** Waits until the capsule is at rest at scale 1 and opacity 1 (or gone, for `false`). */
async function settled(visible: boolean, selector = 'glass-badge') {
  await page.waitForFunction(
    ({ v, s }) => {
      const badge = (document.querySelector(s) as HTMLElement).shadowRoot!.querySelector('.badge') as HTMLElement | null;
      if (!v) return badge === null;
      if (!badge) return false;
      const style = getComputedStyle(badge);
      return parseFloat(style.getPropertyValue('--glass-motion-scale') || '1') === 1 && parseFloat(style.opacity) === 1;
    },
    { v: visible, s: selector },
  );
}

const glassWarnings = () => warnings.filter((text) => text.startsWith('[glass]'));
const announced = () => page.evaluate(() => (window as unknown as { announced?: { message: string; politeness: string }[] }).announced ?? []);

// ---------------------------------------------------------------------------------------------------------------- content (S05-g, S05-i)

test('a number shows as it is, a long one shows the limit with a plus, the limit can change (S05-g)', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  expect(await shown()).toMatchObject({ capsule: true, text: '3', dot: false, empty: false });
  await page.evaluate(() => ((document.querySelector('glass-badge') as BadgeElement).count = 99));
  await frames(2);
  expect((await shown()).text).toBe('99');
  await page.evaluate(() => ((document.querySelector('glass-badge') as BadgeElement).count = 100));
  await frames(2);
  expect((await shown()).text).toBe('99+');
  await mount('<glass-badge count="12" max="9"></glass-badge>');
  expect((await shown()).text).toBe('9+');
  await mount('<glass-badge count="1500" max="9999"></glass-badge>');
  expect((await shown()).text).toBe(await page.evaluate(() => `${new Intl.NumberFormat(document.documentElement.lang || undefined).format(1500)}`));
});

test('a text shows instead of the number (S05-i)', async () => {
  await mount('<glass-badge text="New" count="5"></glass-badge>');
  expect(await shown()).toMatchObject({ capsule: true, text: 'New', dot: false });
});

test('nothing set is a dot: a capsule with no text', async () => {
  await mount('<glass-badge aria-hidden="true"></glass-badge>');
  expect(await shown()).toMatchObject({ capsule: true, text: null, dot: true, empty: false });
});

test('a count of 0 or less shows nothing (S05-g), NaN counts as not set', async () => {
  await mount('<glass-badge count="0"></glass-badge>');
  expect(await shown()).toMatchObject({ capsule: false, text: null, dot: false, empty: true });
  await mount('<glass-badge count="-4"></glass-badge>');
  expect((await shown()).empty).toBe(true);
  await mount('<glass-badge count="abc" aria-hidden="true"></glass-badge>');
  expect(await shown()).toMatchObject({ capsule: true, dot: true });
});

test('removing the count attribute goes back to the dot, setting the property to undefined too', async () => {
  await mount('<glass-badge count="3" aria-hidden="true"></glass-badge>');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.removeAttribute('count');
    await element.updateComplete;
  });
  expect(await shown()).toMatchObject({ capsule: true, dot: true });
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 7;
    await element.updateComplete;
    element.count = undefined;
    await element.updateComplete;
  });
  expect(await shown()).toMatchObject({ capsule: true, dot: true });
});

test('digits follow the locale: the lang of the badge and the locale setting', async () => {
  await mount('<glass-badge count="12" lang="fa"></glass-badge><glass-badge count="12" id="second"></glass-badge>');
  const persian = await page.evaluate(() => new Intl.NumberFormat('fa').format(12));
  expect(persian).not.toBe('12');
  expect((await shown()).text).toBe(persian);
  expect((await shown('#second')).text).toBe('12');
  await page.evaluate(async () => {
    window.glassBadge.configure({ locale: 'fa' });
    await (document.querySelector('#second') as BadgeElement).updateComplete;
  });
  expect((await shown('#second')).text).toBe(persian);
});

test('anchored follows the default slot: elements or text, not white space', async () => {
  await mount('<glass-badge count="3" id="a"> </glass-badge><glass-badge count="3" id="b"><span>x</span></glass-badge><glass-badge count="3" id="c">Inbox</glass-badge>');
  await frames(2);
  expect([(await shown('#a')).anchored, (await shown('#b')).anchored, (await shown('#c')).anchored]).toEqual([false, true, true]);
  await page.evaluate(() => document.querySelector('#b span')!.remove());
  await frames(2);
  expect((await shown('#b')).anchored).toBe(false);
});

test('the parts are exposed: badge and text (no text for a dot)', async () => {
  await mount('<glass-badge count="3"></glass-badge><glass-badge id="dot" aria-hidden="true"></glass-badge>');
  const parts = await page.evaluate(() => {
    const count = (s: string, part: string) => document.querySelector(s)!.shadowRoot!.querySelectorAll(`[part="${part}"]`).length;
    return [count('glass-badge', 'badge'), count('glass-badge', 'text'), count('#dot', 'badge'), count('#dot', 'text')];
  });
  expect(parts).toEqual([1, 1, 1, 0]);
});

// ---------------------------------------------------------------------------------------------------------------- sizes (S05-c)

test('capsule heights: iOS 16 / 20 / 24, macOS 14 / 16 / 20, default medium, one digit is a circle', async () => {
  const cases = [
    ['ios', 'small', 16],
    ['ios', 'medium', 20],
    ['ios', 'large', 24],
    ['macos', 'small', 14],
    ['macos', 'medium', 16],
    ['macos', 'large', 20],
  ] as const;
  await mount(cases.map(([platform, size]) => `<glass-badge count="7" platform="${platform}" size="${size}"></glass-badge>`).join(''));
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('glass-badge')].map((badge) => {
      const box = badge.shadowRoot!.querySelector('.badge')!.getBoundingClientRect();
      return [box.height, box.width];
    }),
  );
  expect(boxes).toEqual(cases.map(([, , height]) => [height, height]));
  await mount('<glass-badge count="7" platform="ios"></glass-badge>');
  expect((await rects()).badge.height).toBe(20);
  expect(await page.evaluate(() => document.querySelector('glass-badge')!.getAttribute('size'))).toBe('medium');
});

test('more digits widen the capsule, never below its height; the dot is half the height', async () => {
  await mount('<glass-badge count="7" platform="ios" size="large" id="one"></glass-badge><glass-badge count="88" platform="ios" size="large" id="two"></glass-badge><glass-badge platform="ios" size="large" id="dot" aria-hidden="true"></glass-badge>');
  const one = (await rects('#one')).badge;
  const two = (await rects('#two')).badge;
  const dot = (await rects('#dot')).badge;
  expect(two.width).toBeGreaterThan(one.width);
  expect(two.height).toBe(24);
  expect([dot.width, dot.height]).toEqual([12, 12]);
});

// ---------------------------------------------------------------------------------------------------------------- placement (S05-d)

const ICON = '<span style="display:block;inline-size:40px;block-size:40px;background:#ccc"></span>';

test('standalone, the capsule sits inline in the row', async () => {
  await mount(`<p style="margin:0">Mail <glass-badge count="3" platform="ios"></glass-badge></p>`);
  const state = await page.evaluate(() => {
    const badge = document.querySelector('glass-badge')!;
    return { position: getComputedStyle(badge.shadowRoot!.querySelector('.badge')!).position, host: getComputedStyle(badge).display };
  });
  expect(state).toEqual({ position: 'static', host: 'inline-flex' });
});

test('on an icon the capsule overhangs the top end corner by half its height, LTR', async () => {
  await mount(`<glass-badge count="3" platform="ios" size="large">${ICON}</glass-badge>`);
  await frames(2);
  const { badge, under } = await rects();
  expect(badge.top).toBeCloseTo(under.top - 12, 1);
  expect(badge.right).toBeCloseTo(under.right + 12, 1);
});

test('on an icon the capsule overhangs the top end corner, mirrored in right-to-left text', async () => {
  await mount(`<div dir="rtl"><glass-badge count="3" platform="ios" size="large">${ICON}</glass-badge></div>`);
  await frames(2);
  const { badge, under } = await rects();
  expect(badge.top).toBeCloseTo(under.top - 12, 1);
  expect(badge.left).toBeCloseTo(under.left - 12, 1);
});

test('a longer number grows inward, the end edge stays put, in both directions', async () => {
  for (const dir of ['ltr', 'rtl'] as const) {
    await mount(`<div dir="${dir}"><glass-badge count="3" platform="ios" size="large" id="one">${ICON}</glass-badge><glass-badge count="888" platform="ios" size="large" id="three">${ICON}</glass-badge></div>`);
    await frames(2);
    const one = (await rects('#one')).badge;
    const three = (await rects('#three')).badge;
    expect(three.width).toBeGreaterThan(one.width);
    if (dir === 'ltr') {
      // The end edge is the right edge of the icon plus half the height; the start edge moved left, over the icon.
      expect(three.right - (await rects('#three')).under.right).toBeCloseTo(12, 1);
      expect(three.left).toBeLessThan(one.left - (await rects('#one')).under.left + (await rects('#three')).under.left);
    } else {
      expect((await rects('#three')).under.left - three.left).toBeCloseTo(12, 1);
      expect(three.right).toBeGreaterThan(one.right - (await rects('#one')).under.right + (await rects('#three')).under.right);
    }
  }
});

test('the dot overhangs by half the dot height', async () => {
  await mount(`<glass-badge platform="ios" size="large" aria-hidden="true">${ICON}</glass-badge>`);
  await frames(2);
  const { badge, under } = await rects();
  expect(badge.width).toBe(12);
  expect(badge.top).toBeCloseTo(under.top - 6, 1);
  expect(badge.right).toBeCloseTo(under.right + 6, 1);
});

// ---------------------------------------------------------------------------------------------------------------- colours (S05-e, S05-f)

const colours = (selector = 'glass-badge') =>
  page.evaluate((s) => {
    const style = getComputedStyle(document.querySelector(s)!.shadowRoot!.querySelector('.badge')!);
    return { background: style.backgroundColor, color: style.color, border: style.borderTopWidth, borderColor: style.borderTopColor };
  }, selector);

test('red: Apple red with white text, no border', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  expect(await colours()).toMatchObject({ background: 'rgb(255, 56, 60)', color: 'rgb(255, 255, 255)', border: '0px' });
});

test('plain: no fill and the secondary label colour; a plain dot is grey', async () => {
  await mount('<glass-badge count="3" variant="plain"></glass-badge><glass-badge variant="plain" id="dot" aria-hidden="true"></glass-badge>');
  const text = await colours();
  expect(text.background).toBe('rgba(0, 0, 0, 0)');
  // The secondary label colour has an alpha (0.6).
  expect(text.color).toMatch(/^rgba\(.*0\.6\)$/);
  const dot = await colours('#dot');
  expect(dot.background).toMatch(/^rgba\(.*0\.6\)$/);
});

test('Increase Contrast: plain uses the primary label colour, red is the darker red', async () => {
  await mount('<glass-badge count="3" variant="plain"></glass-badge><glass-badge count="3" id="red"></glass-badge>');
  await page.evaluate(async () => {
    window.glassBadge.configure({ contrast: 'more' });
    await (document.querySelector('glass-badge') as BadgeElement).updateComplete;
  });
  const plain = await colours();
  expect(plain.color).toMatch(/^rgb\(/);
  expect(await page.evaluate(() => document.querySelector('glass-badge')!.matches(':state(more-contrast)'))).toBe(true);
  await page.evaluate(() => window.glassBadge.resetConfig());
  try {
    await page.emulateMedia({ contrast: 'more' });
  } catch {
    return; // This engine cannot emulate prefers-contrast: the colour of the red badge is checked in the visual suite.
  }
  if (!(await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches))) return;
  expect((await colours('#red')).background).toBe('rgb(233, 21, 45)');
});

test('forced colours: the capsule is Canvas with CanvasText text and border, the dot CanvasText, plain has no border', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(
    '<glass-badge count="3"></glass-badge><glass-badge id="dot" aria-hidden="true"></glass-badge><glass-badge id="plain" variant="plain" count="3"></glass-badge><span id="probe" style="color: CanvasText; background: Canvas; border: 1px solid CanvasText">x</span>',
  );
  const probe = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('#probe')!);
    return { canvas: style.backgroundColor, text: style.color };
  });
  const capsule = await colours();
  expect([capsule.background, capsule.color, capsule.borderColor]).toEqual([probe.canvas, probe.text, probe.text]);
  expect(parseFloat(capsule.border)).toBeGreaterThan(0);
  expect((await colours('#dot')).background).toBe(probe.text);
  const plain = await colours('#plain');
  expect([plain.color, plain.border]).toEqual([probe.text, '0px']);
  expect(plain.background).toBe('rgba(0, 0, 0, 0)');
});

// ---------------------------------------------------------------------------------------------------------------- accessibility (S05-h)

const BUTTON = (badge: string) => `<button>${badge}</button>`;

test('with a label the label replaces the visible text: a parent button is named with it', async () => {
  await mount(BUTTON('<glass-badge count="3" label="3 unread messages"><span>Inbox</span></glass-badge>'));
  await page.getByRole('button', { name: 'Inbox 3 unread messages', exact: true }).waitFor({ timeout: 2000 });
  const hidden = await page.evaluate(() => document.querySelector('glass-badge')!.shadowRoot!.querySelector('.text')!.getAttribute('aria-hidden'));
  expect(hidden).toBe('true');
});

test('without a label the visible text is read as it is', async () => {
  await mount(BUTTON('<glass-badge count="3"><span>Inbox</span></glass-badge>'));
  await page.getByRole('button', { name: /^Inbox\s*3$/ }).waitFor({ timeout: 2000 });
  expect(await page.evaluate(() => document.querySelector('glass-badge')!.shadowRoot!.querySelector('.text')!.hasAttribute('aria-hidden'))).toBe(false);
});

test('a dot with a label is read through the label', async () => {
  await mount(BUTTON('<glass-badge label="New activity"><span>Inbox</span></glass-badge>'));
  await page.getByRole('button', { name: 'Inbox New activity', exact: true }).waitFor({ timeout: 2000 });
});

test('an empty badge says nothing, also while it shrinks out; the slot content stays', async () => {
  await mount(BUTTON('<glass-badge count="3" label="3 unread messages"><span>Inbox</span></glass-badge>'));
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 0;
    await element.updateComplete;
  });
  // The exit is running: the old capsule is there but hidden from assistive technology.
  expect(await page.evaluate(() => document.querySelector('glass-badge')!.shadowRoot!.querySelector('.badge')?.getAttribute('aria-hidden') ?? 'gone')).toMatch(/^(true|gone)$/);
  await settled(false);
  await page.getByRole('button', { name: 'Inbox', exact: true }).waitFor({ timeout: 2000 });
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
});

test('a dot without a label and without aria-hidden warns once in a development build', async () => {
  await mount('<glass-badge></glass-badge>');
  expect(glassWarnings().filter((text) => text.includes('<glass-badge> shows a dot without a label'))).toHaveLength(1);
});

test('no warning with a label, with aria-hidden="true", or for a number or a text', async () => {
  await mount(
    '<glass-badge label="New"></glass-badge><glass-badge aria-hidden="true"></glass-badge><glass-badge count="3"></glass-badge><glass-badge text="New"></glass-badge><glass-badge count="0"></glass-badge>',
  );
  expect(glassWarnings()).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------- announcements (S05-h)

test('no announcement on the first render, nor without a label', async () => {
  await mount('<glass-badge count="3" label="3 unread messages"></glass-badge><glass-badge id="plain" count="3"></glass-badge>');
  await page.evaluate(async () => {
    const plain = document.querySelector('#plain') as BadgeElement;
    plain.count = 4;
    await plain.updateComplete;
    plain.count = 0;
    await plain.updateComplete;
  });
  await frames(3);
  expect(await announced()).toEqual([]);
});

test('a change of the number announces the label once, politely, in the live region', async () => {
  await mount('<glass-badge count="3" label="3 unread messages"></glass-badge>');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 4;
    element.label = '4 unread messages';
    await element.updateComplete;
  });
  expect(await announced()).toEqual([{ message: '4 unread messages', politeness: 'polite' }]);
  // The live region gets the text (a new region waits a moment before its first message).
  await page.waitForFunction(() => document.querySelector('[data-glass-announcer="polite"]')?.textContent === '4 unread messages');
});

test('count and label changed in one task: exactly one announcement; the same value again: none', async () => {
  await mount('<glass-badge count="3" label="3 unread messages"></glass-badge>');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 5;
    element.count = 6;
    element.label = '6 unread messages';
    await element.updateComplete;
    element.count = 6;
    element.label = '6 unread messages';
    await element.updateComplete;
    // An update that changes neither the label nor what shows (the limit is far above 6).
    element.max = 50;
    await element.updateComplete;
  });
  expect((await announced()).map((call) => call.message)).toEqual(['6 unread messages']);
});

test('a change of the label alone, of the text, dot to number and to empty announces each once', async () => {
  await mount('<glass-badge text="New" label="New items"></glass-badge>');
  const step = (change: Record<string, unknown>) =>
    page.evaluate(async (c) => {
      const element = document.querySelector('glass-badge') as BadgeElement;
      Object.assign(element, c);
      await element.updateComplete;
    }, change);
  await step({ label: 'Fresh items' });
  await step({ text: 'Hot' });
  await step({ text: '', count: undefined });
  await step({ count: 2 });
  await step({ count: 0 });
  expect((await announced()).map((call) => call.message)).toEqual(['Fresh items', 'Fresh items', 'Fresh items', 'Fresh items', 'Fresh items']);
});

// ---------------------------------------------------------------------------------------------------------------- motion (Q10, Q11, Q12)

test('nothing animates on the first render, also with the properties set before the upgrade', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  let samples = await observe({}, 6);
  expect(samples.every((s) => s !== null && s.scale === 1 && s.opacity === 1 && s.animations === 0)).toBe(true);
  // A badge that is in the page before it is defined, with its properties set from script.
  await page.evaluate(async () => {
    document.body.innerHTML = '<div id="storybook-root" style="padding:60px"><glass-badge id="late"></glass-badge></div>';
    const element = document.querySelector('#late') as BadgeElement;
    element.count = 5;
    element.label = '5 new';
    window.glassBadge.defineBadge();
    await customElements.whenDefined('glass-badge');
  });
  samples = await observe({}, 6, '#late');
  expect(samples.every((s) => s !== null && s.text === '5' && s.scale === 1 && s.opacity === 1 && s.animations === 0)).toBe(true);
  expect(await announced()).toEqual([]);
  // The same with the attributes in the markup.
  await mount('<glass-badge count="7" label="7 new" id="markup"></glass-badge>');
  samples = await observe({}, 6, '#markup');
  expect(samples.every((s) => s !== null && s.text === '7' && s.scale === 1 && s.opacity === 1)).toBe(true);
});

test('a change of the content pops: the badge starts smaller and settles at scale 1', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  const samples = await observe({ count: 4 }, 90);
  expect(samples[0]!.text).toBe('4');
  expect(samples[0]!.scale).toBeLessThan(1);
  expect(samples[0]!.scale).toBeGreaterThanOrEqual(0.7);
  expect(samples[0]!.opacity).toBe(1);
  await settled(true);
});

test('a dot that gets a number and a text that changes pop too', async () => {
  await mount('<glass-badge aria-hidden="true"></glass-badge>');
  expect((await observe({ count: 4 }, 2))[0]!.scale).toBeLessThan(1);
  await settled(true);
  expect((await observe({ text: 'New' }, 2))[0]!.scale).toBeLessThan(1);
  await settled(true);
});

test('the same content again does not pop', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  const samples = await observe({ count: 3, text: '' }, 8);
  expect(samples.every((s) => s !== null && s.scale === 1)).toBe(true);
});

test('a badge that gets content grows in from nothing: 0 to a number', async () => {
  await mount('<glass-badge count="0"></glass-badge>');
  const samples = await observe({ count: 3 }, 90);
  expect(samples[0]).toMatchObject({ scale: 0, opacity: 0, text: '3' });
  await settled(true);
});

test('a badge that loses its content shrinks out, keeps its text while it does, then goes (empty)', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  const samples = await observe({ count: 0 }, 90);
  expect(samples[0]).toMatchObject({ text: '3' });
  expect(samples.some((s) => s !== null && s.scale < 1 && s.text === '3')).toBe(true);
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
});

for (const [name, setup] of [
  ['motion="reduced"', 'motion="reduced"'],
  ['the OS Reduce Motion', ''],
] as const) {
  test(`Reduce Motion (${name}): the pop is a fade, no scale; appear and disappear are fades`, async () => {
    if (!setup) await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(`<glass-badge count="3" ${setup}></glass-badge>`);
    const pop = await observe({ count: 4 }, 60);
    expect(pop.every((s) => s !== null && s.scale === 1)).toBe(true);
    expect(pop[0]!.opacity).toBeLessThan(1);
    expect(pop[0]!.opacity).toBeGreaterThanOrEqual(0.3);
    await settled(true);
    const out = await observe({ count: 0 }, 60);
    expect(out.every((s) => s === null || s.scale === 1)).toBe(true);
    expect(out.some((s) => s !== null && s.opacity < 1)).toBe(true);
    await settled(false);
    const appear = await observe({ count: 2 }, 60);
    expect(appear.every((s) => s !== null && s.scale === 1)).toBe(true);
    expect(appear[0]!.opacity).toBe(0);
    await settled(true);
  });
}

test('motion="none": no animation at all, content changes at once', async () => {
  await mount('<glass-badge count="3" motion="none"></glass-badge>');
  const pop = await observe({ count: 4 }, 10);
  expect(pop.every((s) => s !== null && s.scale === 1 && s.opacity === 1 && s.animations === 0)).toBe(true);
  expect(pop[0]!.text).toBe('4');
  await observe({ count: 0 }, 3);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
  const appear = await observe({ count: 2 }, 6);
  expect(appear.every((s) => s !== null && s.scale === 1 && s.opacity === 1)).toBe(true);
});

test('fast changes in one task end in the state of the last value', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  await observe({ count: 0 }, 1);
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 4;
    element.count = 0;
    element.count = 5;
    await element.updateComplete;
  });
  await settled(true);
  expect((await shown()).text).toBe('5');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 1;
    element.count = 0;
    await element.updateComplete;
  });
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
});

test('fast changes across frames, in the middle of an animation: 3, 0, 3, 0, 5 and 5, 0, 2, 0 end right', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  const run = async (values: number[]) => {
    for (const value of values) {
      await page.evaluate(async (v) => {
        const element = document.querySelector('glass-badge') as BadgeElement;
        element.count = v;
        await element.updateComplete;
      }, value);
      await frames(2);
    }
  };
  await run([0, 3, 0, 5]);
  await settled(true);
  expect((await shown()).text).toBe('5');
  await run([0, 2, 0]);
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
  await run([4, 0, 6]);
  await settled(true);
  expect((await shown()).text).toBe('6');
});

test('a reappearing badge in the middle of its exit grows back from where it is, the text is the new one', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  const out = await observe({ count: 0 }, 5);
  expect(out[out.length - 1]!.scale).toBeLessThan(1);
  const back = await observe({ count: 8 }, 90);
  expect(back[0]!.text).toBe('8');
  // From where it was: not reset to 0, not to 1.
  expect(back[0]!.scale).toBeGreaterThan(0);
  expect(back[0]!.scale).toBeLessThan(1);
  await settled(true);
});

// ---------------------------------------------------------------------------------------------------------------- pass-through (touch and mouse)

const OVER_BUTTON =
  '<glass-badge count="3" platform="ios" size="large" motion="none"><button id="b" style="display:block;inline-size:44px;block-size:44px;padding:0;border:0;font:inherit">x</button></glass-badge>';

/** The point in the capsule that is also over the button: the middle of the overlap of the two boxes. */
async function overlapPoint() {
  const { badge, under } = await rects();
  const left = Math.max(badge.left, under.left);
  const right = Math.min(badge.right, under.right);
  const top = Math.max(badge.top, under.top);
  const bottom = Math.min(badge.bottom, under.bottom);
  expect(right).toBeGreaterThan(left);
  expect(bottom).toBeGreaterThan(top);
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

async function countClicks() {
  await page.evaluate(() => {
    const w = window as unknown as { clicks: number };
    w.clicks = 0;
    document.querySelector('#b')!.addEventListener('click', () => w.clicks++);
  });
}
const clicks = () => page.evaluate(() => (window as unknown as { clicks: number }).clicks);

test('a mouse click on the capsule where it overhangs a button reaches the button', async () => {
  await mount(OVER_BUTTON);
  await countClicks();
  const { x, y } = await overlapPoint();
  await page.mouse.click(x, y);
  expect(await clicks()).toBe(1);
});

test('a real touch tap on the capsule where it overhangs a button reaches the button', async () => {
  await context.close();
  await open({ hasTouch: true, isMobile: engineName !== 'firefox' });
  await mount(OVER_BUTTON);
  await countClicks();
  const { x, y } = await overlapPoint();
  await page.touchscreen.tap(x, y);
  expect(await clicks()).toBe(1);
});

// ---------------------------------------------------------------------------------------------------------------- axe

test('axe is clean (the red badge has the documented colour contrast exception)', async () => {
  await mount(
    '<main><h1>Test page</h1><button>Mail<glass-badge count="3" label="3 unread messages"></glass-badge></button><p>Dot <glass-badge aria-hidden="true"></glass-badge> <glass-badge text="New" label="New"></glass-badge> <glass-badge count="9"></glass-badge></p></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'badge test';
  });
  expect(await axeViolations(page)).toEqual([]);
}, 30_000);

const PLAIN_ROW = '<main><h1>Test page</h1><p>Row <glass-badge variant="plain" count="12" label="12 items"></glass-badge></p></main>';

async function pageReady(contrast?: 'more') {
  await page.evaluate(async (c) => {
    document.documentElement.lang = 'en';
    document.title = 'badge test';
    if (c) window.glassBadge.configure({ contrast: c });
    await Promise.all([...document.querySelectorAll('glass-badge')].map((e) => (e as BadgeElement).updateComplete));
  }, contrast);
}

test('axe is clean for a plain badge under Increase Contrast (the primary label colour)', async () => {
  await mount(PLAIN_ROW);
  await pageReady('more');
  expect(await axeViolations(page)).toEqual([]);
}, 30_000);

test('the plain badge text has its own narrow axe exception (S05-j): clean without Increase Contrast, flagged without the exception', async () => {
  await mount(PLAIN_ROW);
  await pageReady();
  expect(await axeViolations(page)).toEqual([]);
  expect((await axeViolations(page, [])).some((found) => found.startsWith('color-contrast'))).toBe(true);
}, 30_000);

test('the plain exception does not hide slotted content, nor Increase Contrast', async () => {
  await mount('<main><h1>Test page</h1><glass-badge variant="plain" count="1"><span style="color:#bbb">pale text</span></glass-badge></main>');
  await pageReady();
  expect((await axeViolations(page)).some((found) => found.startsWith('color-contrast'))).toBe(true);
  // Under Increase Contrast the badge text is not excepted: a pale label colour is found.
  await mount('<main><h1>Test page</h1><glass-badge variant="plain" count="12" style="--glass-color-label: #ccc"></glass-badge></main>');
  await pageReady('more');
  expect((await axeViolations(page)).some((found) => found.startsWith('color-contrast'))).toBe(true);
}, 30_000);

test('the red exception does not hide slotted content: pale text in a red badge is reported', async () => {
  await mount('<main><h1>Test page</h1><glass-badge count="1"><span style="color:#bbb">pale text</span></glass-badge></main>');
  await pageReady();
  expect((await axeViolations(page)).some((found) => found.startsWith('color-contrast'))).toBe(true);
}, 30_000);

test('max Infinity (property or attribute) means no limit; a fractional max is rounded down', async () => {
  await mount('<glass-badge count="1000000" max="Infinity"></glass-badge><glass-badge count="10" max="9.5" id="b"></glass-badge><glass-badge count="5" id="c"></glass-badge>');
  expect((await shown()).text).toBe('1,000,000');
  expect((await shown('#b')).text).toBe('9+');
  await page.evaluate(async () => {
    const element = document.querySelector('#c') as BadgeElement;
    element.count = 123456;
    element.max = Infinity;
    await element.updateComplete;
  });
  expect((await shown('#c')).text).toBe('123,456');
  await page.evaluate(async () => {
    const element = document.querySelector('#c') as BadgeElement;
    element.max = 99.9;
    await element.updateComplete;
  });
  expect((await shown('#c')).text).toBe('99+');
  await page.evaluate(async () => {
    const element = document.querySelector('#c') as BadgeElement;
    element.max = 1.5;
    await element.updateComplete;
  });
  expect((await shown('#c')).text).toBe('1+');
});

// ---------------------------------------------------------------------------------------------------------------- hidden badges

const HIDING: Record<string, string> = {
  'hidden ancestor': "wrap.hidden = true",
  'display: none ancestor': "wrap.style.display = 'none'",
  'visibility: hidden': "wrap.style.visibility = 'hidden'",
  'aria-hidden on the host': "badge.setAttribute('aria-hidden', 'true')",
  'aria-hidden on an ancestor': "wrap.setAttribute('aria-hidden', 'true')",
  'aria-hidden on a shadow host above': "wrap.getRootNode().host.setAttribute('aria-hidden', 'true')",
  'inert ancestor': 'wrap.inert = true',
  'hidden on the host': 'badge.hidden = true',
};
const SHOWING: Record<string, string> = {
  'hidden ancestor': 'wrap.hidden = false',
  'display: none ancestor': "wrap.style.display = ''",
  'visibility: hidden': "wrap.style.visibility = ''",
  'aria-hidden on the host': "badge.removeAttribute('aria-hidden')",
  'aria-hidden on an ancestor': "wrap.removeAttribute('aria-hidden')",
  'aria-hidden on a shadow host above': "wrap.getRootNode().host.removeAttribute('aria-hidden')",
  'inert ancestor': 'wrap.inert = false',
  'hidden on the host': 'badge.hidden = false',
};

for (const name of Object.keys(HIDING)) {
  test(`a hidden badge does not announce (${name}); shown again it does not announce the old change, only a new one`, async () => {
    await mount('<div id="shadow-host"></div>');
    await page.evaluate(async ([hide]) => {
      const host = document.getElementById('shadow-host')!;
      const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = '<div id="wrap"><glass-badge count="1" label="1 unread"></glass-badge></div>';
      const wrap = root.getElementById('wrap') as HTMLElement;
      const badge = wrap.firstElementChild as BadgeElement;
      await badge.updateComplete;
      new Function('wrap', 'badge', hide!)(wrap, badge);
    }, [HIDING[name]]);
    const change = (count: number) =>
      page.evaluate(async (n) => {
        const badge = document.getElementById('shadow-host')!.shadowRoot!.querySelector('glass-badge') as BadgeElement;
        badge.count = n;
        badge.label = `${n} unread`;
        await badge.updateComplete;
      }, count);
    await change(2);
    await frames(2);
    expect(await announced()).toEqual([]);
    await page.evaluate(
      ([show]) => {
        const wrap = document.getElementById('shadow-host')!.shadowRoot!.getElementById('wrap') as HTMLElement;
        new Function('wrap', 'badge', show!)(wrap, wrap.firstElementChild);
      },
      [SHOWING[name]],
    );
    await frames(2);
    expect(await announced()).toEqual([]);
    await change(3);
    await frames(2);
    expect((await announced()).map((call) => call.message)).toEqual(['3 unread']);
  });
}

// ---------------------------------------------------------------------------------------------------------------- text scale (Q15)

/** The measured parts of a badge: capsule size, text size, side padding and, with something under it, the overhang. */
function scaleMetrics(selector: string) {
  return page.evaluate((s) => {
    const element = document.querySelector(s) as HTMLElement;
    const badge = element.shadowRoot!.querySelector('.badge') as HTMLElement;
    const style = getComputedStyle(badge);
    const box = badge.getBoundingClientRect();
    const under = element.firstElementChild?.getBoundingClientRect();
    return {
      width: box.width,
      height: box.height,
      fontSize: parseFloat(style.fontSize),
      padding: parseFloat(style.paddingLeft),
      overhangTop: under ? under.top - box.top : 0,
      overhangEnd: under ? box.right - under.right : 0,
    };
  }, selector);
}

const SCALE_ROW =
  '<glass-badge id="n" count="12"></glass-badge><glass-badge id="one" count="5"></glass-badge><glass-badge id="dot" label="New"></glass-badge>' +
  '<glass-badge id="over" count="3"><button style="width:80px;height:40px">Mail</button></glass-badge>';

test('the text scale scales the whole badge: height, width, text, padding, dot and the overhang; scale 1 is unchanged', async () => {
  await mount(SCALE_ROW);
  const before = { n: await scaleMetrics('#n'), one: await scaleMetrics('#one'), dot: await scaleMetrics('#dot'), over: await scaleMetrics('#over') };
  expect(before.n.height).toBeGreaterThan(0);
  await page.evaluate(() => window.glassBadge.configure({ textScale: 2 }));
  const after = { n: await scaleMetrics('#n'), one: await scaleMetrics('#one'), dot: await scaleMetrics('#dot'), over: await scaleMetrics('#over') };
  for (const key of ['height', 'width', 'fontSize', 'padding'] as const) expect(after.n[key]).toBeCloseTo(before.n[key] * 2, 1);
  expect(after.one.width).toBeCloseTo(before.one.width * 2, 1);
  expect(after.dot.width).toBeCloseTo(before.dot.width * 2, 1);
  expect(after.dot.height).toBeCloseTo(before.dot.height * 2, 1);
  expect(after.over.overhangTop).toBeCloseTo(before.over.overhangTop * 2, 1);
  expect(after.over.overhangEnd).toBeCloseTo(before.over.overhangEnd * 2, 1);
  expect(after.over.height).toBeCloseTo(before.over.height * 2, 1);
  // Back to 1: the same pixels as before.
  await page.evaluate(() => window.glassBadge.configure({ textScale: 1 }));
  expect(await scaleMetrics('#n')).toEqual(before.n);
  expect(await scaleMetrics('#over')).toEqual(before.over);
});

test('a text scale on the badge, an ancestor or a glass-config pins it with --glass-text-scale: 1; the text-scale attribute does not', async () => {
  await mount(
    '<glass-badge id="free" count="12"></glass-badge><glass-badge id="own" count="12" style="--glass-text-scale: 1"></glass-badge>' +
      '<div style="--glass-text-scale: 1"><glass-badge id="area" count="12"></glass-badge></div>' +
      '<glass-config style="--glass-text-scale: 1"><glass-badge id="config" count="12"></glass-badge></glass-config>' +
      '<glass-badge id="attr" count="12" text-scale="1"></glass-badge>',
  );
  const one = await scaleMetrics('#free');
  await page.evaluate(() => window.glassBadge.configure({ textScale: 2 }));
  expect((await scaleMetrics('#free')).height).toBeCloseTo(one.height * 2, 1);
  expect((await scaleMetrics('#attr')).height).toBeCloseTo(one.height * 2, 1);
  for (const id of ['#own', '#area', '#config']) {
    const pinned = await scaleMetrics(id);
    // The text width can differ by a hair between two layouts of the same text.
    expect(pinned.width).toBeCloseTo(one.width, 1);
    expect({ ...pinned, width: 0 }).toEqual({ ...one, width: 0 });
  }
});

// ---------------------------------------------------------------------------------------------------------------- review fixes

test('a number reads left to right in right-to-left text: the limit is 99+; a short text isolates its own direction', async () => {
  await mount('<div dir="rtl"><glass-badge count="120"></glass-badge><glass-badge text="New" id="t"></glass-badge></div>');
  const order = await page.evaluate(() => {
    const text = document.querySelector('glass-badge')!.shadowRoot!.querySelector('.text')!;
    const node = [...text.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent!.length === 3)!;
    const left = (i: number) => {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      return range.getBoundingClientRect().left;
    };
    return { string: text.textContent, plusAfterDigits: left(2) > left(1) && left(1) > left(0) };
  });
  expect([order.string, order.plusAfterDigits]).toEqual(['99+', true]);
  // The number is its own left-to-right isolate (the engines already order "99+" right here, but not in every context);
  // the short text takes the direction of its own letters.
  const bidi = await page.evaluate(() => {
    const style = (selector: string) => {
      const css = getComputedStyle(document.querySelector(selector)!.shadowRoot!.querySelector('.text')!);
      return [css.direction, css.unicodeBidi];
    };
    return { number: style('glass-badge'), text: style('#t') };
  });
  expect(bidi.number).toEqual(['ltr', 'isolate']);
  expect(bidi.text[1]).toBe('plaintext');
});

test('forced colours: the slotted content keeps forced-color-adjust auto, only the capsule opts out', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-badge count="3"><span id="under">icon</span></glass-badge>');
  const adjust = await page.evaluate(() => ({
    under: getComputedStyle(document.querySelector('#under')!).forcedColorAdjust,
    capsule: getComputedStyle(document.querySelector('glass-badge')!.shadowRoot!.querySelector('.badge')!).forcedColorAdjust,
  }));
  if (adjust.under === undefined) return; // WebKit does not expose forced-color-adjust in the computed style.
  expect(adjust).toEqual({ under: 'auto', capsule: 'none' });
});

test('motion turned to none in the middle of the exit still ends empty: no invisible box, state empty', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 0;
    await element.updateComplete;
    element.setAttribute('motion', 'none');
  });
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
  expect((await rects()).badge.width).toBe(0);
});

test('a disconnect in the middle of the exit, then a reconnect: empty, no box', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = 0;
    await element.updateComplete;
    element.remove();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    document.querySelector('#storybook-root')!.append(element);
    await element.updateComplete;
  });
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
});

test('a property that is not a number behaves like the attribute: a dot, never "NaN"; Infinity is above the limit', async () => {
  await mount('<glass-badge count="3" aria-hidden="true"></glass-badge>');
  for (const value of [NaN, 'abc', '', null]) {
    await page.evaluate(async (v) => {
      const element = document.querySelector('glass-badge') as BadgeElement;
      (element as unknown as { count: unknown }).count = 3;
      await element.updateComplete;
      (element as unknown as { count: unknown }).count = v;
      await element.updateComplete;
    }, value);
    expect(await shown()).toMatchObject({ capsule: true, text: null, dot: true });
  }
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = Infinity;
    await element.updateComplete;
  });
  expect((await shown()).text).toBe('99+');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    element.count = -Infinity;
    await element.updateComplete;
  });
  await settled(false);
  expect(await shown()).toMatchObject({ capsule: false, empty: true });
});

test('an invalid max (empty, NaN, below 1, not a number) falls back to 99, as property and as attribute', async () => {
  await mount('<glass-badge count="120" max=""></glass-badge><glass-badge count="120" max="0" id="b"></glass-badge><glass-badge count="120" max="abc" id="c"></glass-badge><glass-badge count="120" id="d"></glass-badge>');
  expect([(await shown()).text, (await shown('#b')).text, (await shown('#c')).text]).toEqual(['99+', '99+', '99+']);
  for (const value of [NaN, '', 0, -3, 'abc']) {
    await page.evaluate(async (v) => {
      const element = document.querySelector('#d') as BadgeElement;
      (element as unknown as { max: unknown }).max = v;
      await element.updateComplete;
    }, value);
    expect((await shown('#d')).text).toBe('99+');
  }
  await page.evaluate(async () => {
    const element = document.querySelector('#d') as BadgeElement;
    element.max = 1;
    await element.updateComplete;
  });
  expect((await shown('#d')).text).toBe('1+');
});

test('a content change in the middle of the grow-in goes on from the current scale: no jump up to the pop start', async () => {
  await mount('<glass-badge count="0"></glass-badge>');
  const scales = await page.evaluate(async () => {
    const element = document.querySelector('glass-badge') as BadgeElement;
    const scale = () => parseFloat(getComputedStyle(element.shadowRoot!.querySelector('.badge')!).getPropertyValue('--glass-motion-scale') || '1');
    element.count = 3;
    await element.updateComplete;
    const before = scale();
    element.count = 4;
    await element.updateComplete;
    const after = scale();
    const out: number[] = [];
    for (let i = 0; i < 8; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      out.push(scale());
    }
    return { before, after, out };
  });
  expect(scales.before).toBeLessThan(0.1);
  // Not reset to the pop start (0.8): it is where the grow-in was.
  expect(scales.after).toBeLessThan(0.15);
  // And no frame drops below the one before by more than a spring wobble.
  let previous = scales.after;
  for (const value of scales.out) {
    expect(value).toBeGreaterThan(previous - 0.1);
    previous = value;
  }
  await settled(true);
});

test('the explicit dir setting decides the corner, whatever the page direction is', async () => {
  await mount(`<glass-badge count="3" platform="ios" size="large">${ICON}</glass-badge>`);
  await page.evaluate(async () => {
    window.glassBadge.configure({ dir: 'rtl' });
    await (document.querySelector('glass-badge') as BadgeElement).updateComplete;
  });
  let { badge, under } = await rects();
  expect(badge.left).toBeCloseTo(under.left - 12, 1);
  expect(await page.evaluate(() => document.querySelector('glass-badge')!.matches(':state(dir-rtl)'))).toBe(true);
  // The dir setting ltr on a right-to-left page.
  await page.evaluate(() => window.glassBadge.resetConfig());
  await mount(`<div dir="rtl"><glass-badge count="3" platform="ios" size="large">${ICON}</glass-badge></div>`);
  await page.evaluate(async () => {
    window.glassBadge.configure({ dir: 'ltr' });
    await (document.querySelector('glass-badge') as BadgeElement).updateComplete;
  });
  ({ badge, under } = await rects());
  expect(badge.right).toBeCloseTo(under.right + 12, 1);
  // The dir attribute (a setting too) on the badge.
  await page.evaluate(() => window.glassBadge.resetConfig());
  await mount(`<div dir="rtl"><glass-badge dir="ltr" count="3" platform="ios" size="large">${ICON}</glass-badge></div>`);
  ({ badge, under } = await rects());
  expect(badge.right).toBeCloseTo(under.right + 12, 1);
});

test('a dot that appears later (the count is removed) warns once per badge', async () => {
  await mount('<glass-badge count="3"></glass-badge>');
  expect(glassWarnings()).toEqual([]);
  const toggle = async (count: number | undefined) => {
    await page.evaluate(async (c) => {
      const element = document.querySelector('glass-badge') as BadgeElement;
      element.count = c;
      await element.updateComplete;
    }, count);
  };
  await toggle(undefined);
  await toggle(5);
  await toggle(undefined);
  expect(glassWarnings().filter((text) => text.includes('shows a dot without a label'))).toHaveLength(1);
});

test('the text sits in the middle of the capsule (ink within half a pixel), every size and platform', async () => {
  const cases = ['ios', 'macos'].flatMap((platform) => ['small', 'medium', 'large'].map((size) => [platform, size] as const));
  await mount(cases.map(([platform, size]) => `<glass-badge count="8" platform="${platform}" size="${size}"></glass-badge>`).join(''));
  const offsets = await page.evaluate(() =>
    [...document.querySelectorAll('glass-badge')].map((element) => {
      const badge = element.shadowRoot!.querySelector('.badge') as HTMLElement;
      const text = element.shadowRoot!.querySelector('.text') as HTMLElement;
      // The baseline: the bottom of a zero-size inline box.
      const probe = document.createElement('span');
      probe.style.cssText = 'display:inline-block;inline-size:0;block-size:0';
      text.append(probe);
      const baseline = probe.getBoundingClientRect().bottom;
      probe.remove();
      const style = getComputedStyle(text);
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const m = context.measureText('8');
      const box = badge.getBoundingClientRect();
      const inkCentre = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      return inkCentre - (box.top + box.height / 2);
    }),
  );
  console.log('INK OFFSETS', cases.map(([p, s], i) => `${p}-${s}: ${offsets[i]!.toFixed(2)}`).join(', '));
  for (const offset of offsets) expect(Math.abs(offset)).toBeLessThanOrEqual(0.5);
});
