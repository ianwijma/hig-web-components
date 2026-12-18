// glass-button-group (S06 C1-04): role and name, the layout (row, column, RTL, no gap), merged glass of the members, the shape
// that follows a press, Increase Contrast, Tab order, non-glass members.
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
let errors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./button-group-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // Software GL like the effect group test; the rasterization flag keeps a loaded machine from stalling.
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  page = await context.newPage();
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

/** Defines the elements, mounts the markup, waits for the first render and for the group to settle. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassButtonGroup.defineAll();
    document.body.innerHTML = m;
    window.glassButtonGroup.giveIcons();
    const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
    await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
  }, markup);
  await settle();
}

/** Waits until no frame is asked for during 3 frames in a row. */
const settle = () =>
  page.evaluate(async () => {
    let quiet = 0;
    for (let frame = 0; frame < 400 && quiet < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      quiet = window.glassButtonGroup.pendingFrameClients() === 0 ? quiet + 1 : 0;
    }
  });

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf', timeout: 30_000 });

/** A group (id `g`) of `count` glass buttons (ids `b0`, `b1`, ...). */
function group(count: number, attributes = '', variant = 'glass'): string {
  const buttons = Array.from({ length: count }, (_, index) => `<glass-button id="b${index}" type="button" variant="${variant}">B${index}</glass-button>`).join('');
  return `<glass-button-group id="g" ${attributes}>${buttons}</glass-button-group>`;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The merged shape surfaces of the group (in its shadow root), as boxes. */
const shapes = (): Promise<Rect[]> =>
  page.evaluate(() =>
    [...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );

/** The box of an element of the page. */
const box = (selector: string): Promise<Rect> =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, selector);

// Role, name, layout

test('role group from the element internals, named by aria-label or aria-labelledby', async () => {
  await mount(`<span id="n">Clipboard</span>${group(2, 'aria-label="Text style"')}<glass-button-group id="h" aria-labelledby="n"><glass-button>X</glass-button></glass-button-group>`);
  // The role is not an attribute: it comes from the internals (Playwright's role locators only read attributes, so the browser's tree is read in Chromium).
  expect(await page.evaluate(() => document.getElementById('g')!.getAttribute('role'))).toBeNull();
  expect(await page.evaluate(() => ['g', 'h'].map((id) => (document.getElementById(id) as unknown as { internals: ElementInternals }).internals.role))).toEqual(['group', 'group']);
  if (engineName === 'chromium') {
    const session = await context.newCDPSession(page);
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string } }[] };
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Text style').length).toBe(1);
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Clipboard').length).toBe(1);
  }
  expect(await page.getByRole('button').count()).toBe(3);
  expect(errors).toEqual([]);
});

test('axe is clean for a named group of glass buttons', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1>${group(3, 'aria-label="Clipboard"')}</main></div>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'button group test';
  });
  expect(await axeViolations(page)).toEqual([]);
}, 60_000);

test('layout: an inline row with no gap, the token is 0px, the default orientation is horizontal', async () => {
  await mount(`<p>Text ${group(3)} more</p>`);
  const info = await page.evaluate(() => {
    const g = document.getElementById('g')!;
    const style = getComputedStyle(g);
    return { display: style.display, direction: style.flexDirection, gap: style.columnGap, token: style.getPropertyValue('--glass-space-button-group').trim(), orientation: (g as unknown as { orientation: string }).orientation };
  });
  expect(info).toEqual({ display: 'inline-flex', direction: 'row', gap: '0px', token: '0px', orientation: 'horizontal' });
  const [a, b, c] = [await box('#b0'), await box('#b1'), await box('#b2')];
  expect(Math.abs(a.x + a.w - b.x)).toBeLessThan(1);
  expect(Math.abs(b.x + b.w - c.x)).toBeLessThan(1);
  expect(Math.abs(a.y - c.y)).toBeLessThan(1);
});

test('the gap token is 0px on iOS and on macOS', async () => {
  await mount(`${group(2, 'platform="ios"')}`);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('g')!).columnGap)).toBe('0px');
  await page.evaluate(() => document.getElementById('g')!.setAttribute('platform', 'macos'));
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('g')!).columnGap)).toBe('0px');
});

test('orientation vertical lays the buttons in a column, and the invalid value is a row', async () => {
  await mount(group(3, 'orientation="vertical"'));
  const [a, b, c] = [await box('#b0'), await box('#b1'), await box('#b2')];
  expect(Math.abs(a.y + a.h - b.y)).toBeLessThan(1);
  expect(Math.abs(b.y + b.h - c.y)).toBeLessThan(1);
  expect(Math.abs(a.x - c.x)).toBeLessThan(1);
  expect(await page.evaluate(() => document.getElementById('g')!.matches(':state(vertical)'))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('g')!).flexDirection)).toBe('column');
  await page.evaluate(() => document.getElementById('g')!.setAttribute('orientation', 'diagonal'));
  await settle();
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('g')!).flexDirection)).toBe('row');
});

test('RTL: the first button is at the right end and the shape follows', async () => {
  await mount(group(3, 'dir="rtl"'));
  const [a, b, c] = [await box('#b0'), await box('#b1'), await box('#b2')];
  expect(a.x).toBeGreaterThan(b.x);
  expect(b.x).toBeGreaterThan(c.x);
  const [shape] = await shapes();
  expect(Math.abs(shape!.x - c.x)).toBeLessThan(1);
  expect(Math.abs(shape!.x + shape!.w - (a.x + a.w))).toBeLessThan(1);
});

// Merging

test('glass members merge into one cluster: one shape as wide as the group, members draw no glass of their own', async () => {
  await mount(group(3, 'aria-label="Clipboard"'));
  const list = await shapes();
  expect(list).toHaveLength(1);
  const g = await box('#g');
  expect(Math.abs(list[0]!.x - g.x)).toBeLessThan(1);
  expect(Math.abs(list[0]!.w - g.w)).toBeLessThan(1.5);
  const members = await page.evaluate(() =>
    [...document.querySelectorAll('glass-button')].map((b) => b.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelector('.layer')!.classList.contains('member')),
  );
  expect(members).toEqual([true, true, true]);
});

test('glass members and icon buttons merge into the same shape; a glass-prominent member is its own shape (the look is part of the merge key, S32-w)', async () => {
  await mount(
    `<glass-button-group id="g" aria-label="Mixed">
      <glass-button id="b0" type="button" variant="glass">A</glass-button>
      <glass-icon-button id="b2" type="button" variant="glass" label="C"></glass-icon-button>
    </glass-button-group>
    <glass-button-group id="h" aria-label="Filled">
      <glass-button id="b3" type="button" variant="glass">A</glass-button>
      <glass-button id="b4" type="button" variant="glass-prominent">B</glass-button>
    </glass-button-group>`,
  );
  expect(await shapes()).toHaveLength(1);
  expect(await page.evaluate(() => document.getElementById('h')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length)).toBe(2);
});

test('members with a look that is not glass do not merge: no shape, each keeps its own fill, they sit side by side', async () => {
  await mount(group(3, 'aria-label="Plain"', 'bordered'));
  expect(await shapes()).toHaveLength(0);
  const [a, b] = [await box('#b0'), await box('#b1')];
  expect(Math.abs(a.x + a.w - b.x)).toBeLessThan(1);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('b0')!.shadowRoot!.querySelector('.fill')!).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('pressing a member changes the merged shape: it follows the press scale and returns on release', async () => {
  await mount(group(3, 'aria-label="Clipboard"'));
  const rest = (await shapes())[0]!;
  // The last button: its press scale moves the end of the shape (a middle button leaves the outer box as it is).
  const b = await box('#b2');
  await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
  await page.mouse.down();
  // The press scale runs on a spring: wait until the shape is narrower than at rest (the pressed button is 4% smaller).
  await page.waitForFunction(
    (restWidth) => document.getElementById('g')!.shadowRoot!.querySelector('.shapes > glass-surface')!.getBoundingClientRect().width < restWidth - 0.3,
    rest.w,
    { polling: 'raf', timeout: 30_000 },
  );
  const pressed = (await shapes())[0]!;
  await page.mouse.up();
  await settle();
  const after = (await shapes())[0]!;
  expect(pressed.w).toBeLessThan(rest.w - 0.3);
  expect(Math.abs(after.h - rest.h)).toBeLessThan(0.5);
  expect(Math.abs(after.w - rest.w)).toBeLessThan(0.5);
}, 30_000);

// Keyboard

test('Tab moves through every button in turn, with no roving focus; arrow keys do not move focus', async () => {
  await mount(`<button id="before" type="button">Before</button>${group(3, 'aria-label="Clipboard"')}<button id="after" type="button">After</button>`);
  await page.locator('#before').focus();
  const order: string[] = [];
  for (let index = 0; index < 4; index++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement?.id ?? ''));
  }
  expect(order).toEqual(['b0', 'b1', 'b2', 'after']);
  await page.locator('#b1').focus();
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('b1');
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('b0');
});

test('every member keeps its own click, disabled state and tab stop', async () => {
  await mount(
    `<glass-button-group id="g" aria-label="Clipboard">
      <glass-button id="b0" type="button" variant="glass">A</glass-button>
      <glass-button id="b1" type="button" variant="glass" disabled>B</glass-button>
      <glass-button id="b2" type="button" variant="glass">C</glass-button>
    </glass-button-group>`,
  );
  await page.evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    document.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push((event.target as HTMLElement).id));
  });
  for (const id of ['#b0', '#b1', '#b2']) {
    const b = await box(id);
    await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2);
  }
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['b0', 'b2']);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).not.toBe('b1');
});

// Increase Contrast

test('Increase Contrast: one outline around the merged shape, none on the members', async () => {
  await mount(group(3, 'aria-label="Clipboard"'));
  await page.evaluate(() => window.glassButtonGroup.configure({ contrast: 'more' }));
  await until(() => document.getElementById('g')!.matches(':state(more-contrast)') || document.querySelector('glass-button')!.matches(':state(more-contrast)'));
  await settle();
  const info = await page.evaluate(() => {
    const surfaces = [...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')];
    const layerOf = (surface: Element) => surface.shadowRoot!.querySelector('.layer')!;
    const memberRims = [...document.querySelectorAll('glass-button')].map((b) => {
      const rim = b.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelector('.rim');
      return rim ? getComputedStyle(rim).display : 'none';
    });
    const memberBorders = [...document.querySelectorAll('glass-button')].map((b) => getComputedStyle(b.shadowRoot!.querySelector('.fill')!).borderTopColor);
    return { shapes: surfaces.length, contrast: layerOf(surfaces[0]!).classList.contains('more-contrast'), memberRims, memberBorders };
  });
  expect(info).toEqual({
    shapes: 1,
    contrast: true,
    memberRims: ['none', 'none', 'none'],
    memberBorders: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'],
  });
});

test('Increase Contrast: buttons that do not merge keep their own border', async () => {
  await mount(group(2, 'aria-label="Plain"', 'bordered'));
  await page.evaluate(() => window.glassButtonGroup.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-button')!.matches(':state(more-contrast)'));
  const widths = await page.evaluate(() => [...document.querySelectorAll('glass-button')].map((b) => getComputedStyle(b.shadowRoot!.querySelector('.fill')!).borderTopColor));
  expect(widths.every((color) => color !== 'rgba(0, 0, 0, 0)')).toBe(true);
});

test('the group has no events of its own and wraps an effect group: it is one, so a late-added button joins the shape', async () => {
  await mount(group(2, 'aria-label="Clipboard"'));
  expect(await page.evaluate(() => document.getElementById('g')!.localName)).toBe('glass-button-group');
  await page.evaluate(() => {
    const button = document.createElement('glass-button');
    button.id = 'b9';
    button.setAttribute('variant', 'glass');
    button.textContent = 'Late';
    document.getElementById('g')!.append(button);
  });
  await page.evaluate(async () => {
    await (document.getElementById('b9') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  await settle();
  const list = await shapes();
  expect(list).toHaveLength(1);
  const last = await box('#b9');
  expect(Math.abs(list[0]!.x + list[0]!.w - (last.x + last.w))).toBeLessThan(1.5);
});
