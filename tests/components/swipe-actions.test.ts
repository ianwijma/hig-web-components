// glass-swipe-actions (S14): the drag follows the pointer 1:1, snaps open or closed by position and velocity, the full swipe clicks
// the outermost action, rubber band, right-to-left, the keyboard alternative, inert closed actions, one open row per list, the
// gestures setting, Reduce Motion, disabled rows and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { AXE_EXCEPTIONS, axeViolations, type AxeException } from '../visual/support/axe';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let warnings: string[];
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
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type SwipeEl = HTMLElement & { updateComplete: Promise<unknown>; open: string; fullSwipe: string; show(edge: string): Promise<void>; close(): Promise<void> };

declare global {
  interface Window {
    clicks: string[];
  }
}

const ACTIONS =
  '<glass-swipe-actions slot="swipe-actions" label="Message actions">' +
  '<glass-button slot="leading" type="button">Unread</glass-button>' +
  '<glass-button slot="trailing" type="button" button-role="destructive">Delete</glass-button>' +
  '<glass-button slot="trailing" type="button">Flag</glass-button>' +
  '</glass-swipe-actions>';

/** A list with `count` rows with actions, then one plain row. Row attributes and swipe attributes go in the arguments. */
function markup(options: { list?: string; row?: string; swipe?: string; count?: number; actions?: string } = {}): string {
  const { list = '', row = '', swipe = '', count = 1, actions = ACTIONS } = options;
  const rows = Array.from({ length: count }, (_, index) => `<glass-list-row id="r${index}" ${row}>Message ${index}${actions.replace('<glass-swipe-actions', `<glass-swipe-actions ${swipe}`)}</glass-list-row>`).join('');
  return `<glass-list id="list" aria-label="Inbox" variant="plain" platform="ios" ${list}>${rows}<glass-list-row id="plain">Plain</glass-list-row></glass-list>`;
}

/** Defines the tags, sets the markup and waits until every element has rendered. */
async function mount(html: string) {
  await page.evaluate(async (m) => {
    window.glassSwipe.defineAll();
    window.clicks = [];
    document.body.innerHTML = m;
    for (const button of document.querySelectorAll('glass-button')) {
      button.addEventListener('click', () => window.clicks.push(button.textContent ?? ''));
    }
    await ready();
    async function ready() {
      const all = [...document.querySelectorAll('glass-list, glass-list-row, glass-swipe-actions, glass-button')] as SwipeEl[];
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.all(all.map((el) => el.updateComplete));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  }, html);
}

/** The offset of the row box from the host, in px on the screen (positive is to the right). */
function offset(index = 0) {
  return page.evaluate((i) => {
    const row = document.querySelectorAll('glass-list-row')[i] as HTMLElement;
    const box = row.shadowRoot!.querySelector('.row') as HTMLElement;
    return Math.round((box.getBoundingClientRect().left - row.getBoundingClientRect().left) * 10) / 10;
  }, index);
}

/** Waits until the offset of the row has not changed for a few frames. */
function settle(index = 0) {
  return page.evaluate(async (i) => {
    const row = document.querySelectorAll('glass-list-row')[i] as HTMLElement;
    const read = () => (row.shadowRoot!.querySelector('.row') as HTMLElement).getBoundingClientRect().left;
    let last = read();
    let same = 0;
    for (let frame = 0; frame < 240 && same < 8; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const now = read();
      same = Math.abs(now - last) < 0.01 ? same + 1 : 0;
      last = now;
    }
  }, index);
}

/** The `open` attribute of the swipe actions of a row. */
function openOf(index = 0) {
  return page.evaluate((i) => (document.querySelectorAll('glass-swipe-actions')[i] as SwipeEl).open, index);
}

function widths() {
  return page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions') as SwipeEl;
    const side = (name: string) => swipe.shadowRoot!.querySelector(`.${name}`)!.getBoundingClientRect().width;
    return { leading: Math.round(side('leading')), trailing: Math.round(side('trailing')), row: Math.round(document.querySelector('glass-list-row')!.getBoundingClientRect().width) };
  });
}

/** Presses on the row, moves by `dx` in `steps` steps, waits `pause` ms and returns with the button still down. */
async function press(dx: number, options: { steps?: number; pause?: number; index?: number } = {}) {
  const { steps = 12, pause = 150, index = 0 } = options;
  const box = (await page.locator('glass-list-row').nth(index).boundingBox())!;
  // Start at the edge the drag moves away from, so the pointer stays inside the window (Firefox sends no moves outside it).
  const x = dx < 0 ? box.x + box.width - 4 : box.x + 4;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps });
  if (pause > 0) await page.waitForTimeout(pause);
}

async function drag(dx: number, options: { steps?: number; pause?: number; index?: number } = {}) {
  await press(dx, options);
  await page.mouse.up();
  await settle(options.index ?? 0);
}

test('the row follows the pointer 1:1, and a side without actions is not reached', async () => {
  await mount(markup());
  await press(-60);
  expect(await offset()).toBe(-60);
  await page.mouse.up();
  await settle();
  await mount(markup());
  await press(40);
  expect(await offset()).toBe(40);
  await page.mouse.up();
});

test('the offset stays 1:1 up to the width of the actions', async () => {
  await mount(markup());
  const { trailing } = await widths();
  expect(trailing).toBeGreaterThan(100);
  await press(-(trailing - 2));
  expect(await offset()).toBe(-(trailing - 2));
  await page.mouse.up();
});

test('released past half the width the row opens, released short it closes', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await drag(-(trailing * 0.8));
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
  await drag(trailing * 0.8);
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
  await drag(-(trailing * 0.25));
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
});

test('a short fast flick opens the row, a fast flick back closes it', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await press(-24, { steps: 3, pause: 0 });
  await page.mouse.up();
  await settle();
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
  await press(24, { steps: 3, pause: 0 });
  await page.mouse.up();
  await settle();
  expect(await openOf()).toBe('');
});

test('the leading side opens by swiping right in left-to-right text', async () => {
  await mount(markup());
  const { leading } = await widths();
  await drag(leading * 0.9);
  expect(await openOf()).toBe('leading');
  expect(Math.abs((await offset()) - leading)).toBeLessThan(1.5);
});

test('right-to-left: the sides are mirrored, swiping left reveals the leading actions', async () => {
  await mount(markup({ list: 'dir="rtl"' }));
  const { leading, trailing } = await widths();
  await drag(-(leading * 0.9));
  expect(await openOf()).toBe('leading');
  expect(Math.abs((await offset()) + leading)).toBeLessThan(1.5);
  const where = await page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions')!;
    const row = document.querySelector('glass-list-row')!.getBoundingClientRect();
    const side = (name: string) => swipe.shadowRoot!.querySelector(`.${name}`)!.getBoundingClientRect();
    return { leadingRight: Math.round(side('leading').right - row.right), trailingLeft: Math.round(side('trailing').left - row.left) };
  });
  expect(where).toEqual({ leadingRight: expect.closeTo(0, 0), trailingLeft: expect.closeTo(0, 0) });
  await drag(leading * 0.9);
  expect(await openOf()).toBe('');
  await drag(trailing * 0.9);
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) - trailing)).toBeLessThan(1.5);
});

test('a full swipe clicks the outermost action once, and the row closes again when it is still there', async () => {
  await mount(markup());
  const { row } = await widths();
  await drag(-(row * 0.8));
  expect(await page.evaluate(() => window.clicks)).toEqual(['Delete']);
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
  await settle();
  expect(await offset()).toBe(0);
});

test('a full swipe in a leading direction clicks the outermost leading action', async () => {
  await mount(markup());
  const { row } = await widths();
  await drag(row * 0.8);
  expect(await page.evaluate(() => window.clicks)).toEqual(['Unread']);
});

test('the full swipe state is on past the threshold and the outermost action fills the width', async () => {
  await mount(markup());
  const { row } = await widths();
  await press(-(row * 0.8));
  const state = await page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions') as SwipeEl;
    const delete_ = swipe.querySelector('[slot=trailing]')!.getBoundingClientRect();
    const box = (document.querySelector('glass-list-row') as HTMLElement).getBoundingClientRect();
    return { armed: swipe.matches(':state(full-swipe)'), width: Math.round(delete_.width), row: Math.round(box.width) };
  });
  expect(state.armed).toBe(true);
  expect(state.width).toBeGreaterThan(state.row * 0.7);
  await page.mouse.move(20, 20);
  await page.mouse.up();
});

test('a full swipe lets the app remove the row in the click handler', async () => {
  await mount(markup({ count: 2 }));
  await page.evaluate(() => {
    document.querySelector('glass-swipe-actions [slot=trailing]')!.addEventListener('click', () => document.getElementById('r0')!.remove());
  });
  const { row } = await widths();
  await drag(-(row * 0.8));
  await page.waitForTimeout(200);
  expect(await page.locator('glass-list-row').count()).toBe(2);
  expect(await page.evaluate(() => window.clicks)).toEqual(['Delete']);
});

test('full-swipe="none": the row stretches with resistance past the actions and opens', async () => {
  await mount(markup({ swipe: 'full-swipe="none"' }));
  const { trailing, row } = await widths();
  await press(-(row * 0.8));
  const stretched = Math.abs(await offset());
  expect(stretched).toBeGreaterThan(trailing);
  expect(stretched).toBeLessThan(row * 0.8);
  await page.mouse.up();
  await settle();
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
});

test('a side without actions stretches a little and comes back', async () => {
  await mount(markup({ actions: ACTIONS.replace('<glass-button slot="leading" type="button">Unread</glass-button>', '') }));
  await press(120);
  const stretched = await offset();
  expect(stretched).toBeGreaterThan(5);
  expect(stretched).toBeLessThan(120);
  await page.mouse.up();
  await settle();
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
});

test('the row has an opaque background while it has actions, so they do not show through', async () => {
  await mount(markup());
  const color = await page.evaluate(() => getComputedStyle(document.querySelector('glass-list-row')!.shadowRoot!.querySelector('.row')!).backgroundColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
  const plain = await page.evaluate(() => getComputedStyle(document.getElementById('plain')!.shadowRoot!.querySelector('.row')!).backgroundColor);
  expect(plain).toBe('rgba(0, 0, 0, 0)');
});

test('closed actions are inert, the open side is not, and a revealed side is a named group', async () => {
  await mount(markup());
  const closed = await page.evaluate(() => [...document.querySelector('glass-swipe-actions')!.shadowRoot!.querySelectorAll('.side')].map((side) => side.hasAttribute('inert')));
  expect(closed).toEqual([true, true]);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  const open = await page.evaluate(() =>
    [...document.querySelector('glass-swipe-actions')!.shadowRoot!.querySelectorAll('.side')].map((side) => ({ inert: side.hasAttribute('inert'), role: side.getAttribute('role'), name: side.getAttribute('aria-label') })),
  );
  expect(open).toEqual([
    { inert: true, role: null, name: null },
    { inert: false, role: 'group', name: 'Message actions' },
  ]);
});

test('show() and close() resolve when the row has settled and reflect open', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
  expect(await page.evaluate(() => document.querySelector('glass-swipe-actions')!.getAttribute('open'))).toBe('trailing');
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
  expect(await offset()).toBe(0);
  expect(await page.evaluate(() => document.querySelector('glass-swipe-actions')!.hasAttribute('open'))).toBe(false);
});

test('open set in the markup shows the actions at once', async () => {
  await mount(markup({ swipe: 'open="leading"' }));
  const { leading } = await widths();
  expect(Math.abs((await offset()) - leading)).toBeLessThan(1.5);
});

test('activating an action fires its native click, then closes the row', async () => {
  await mount(markup());
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await page.locator('glass-button', { hasText: 'Flag' }).click();
  expect(await page.evaluate(() => window.clicks)).toEqual(['Flag']);
  await settle();
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
});

test('opening one row closes the others of the list', async () => {
  await mount(markup({ count: 2 }));
  await page.evaluate(async () => {
    const [first, second] = document.querySelectorAll('glass-swipe-actions') as unknown as SwipeEl[];
    await first!.show('trailing');
    await second!.show('leading');
  });
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
  expect(await openOf(0)).toBe('');
  expect(await openOf(1)).toBe('leading');
  await settle(0);
  expect(await offset(0)).toBe(0);
});

test('a press outside the open row closes it', async () => {
  await mount(markup({ count: 2 }));
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await page.mouse.click(10, 650);
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
});

test('a scroll of the page closes the open row', async () => {
  await mount(markup() + '<div style="block-size: 2000px"></div>');
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await page.evaluate(() => window.scrollTo(0, 200));
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
});

test('a tap on the content of the open row closes it and does not activate the row', async () => {
  await mount(markup());
  await page.evaluate(() => {
    window.clicks = [];
    document.getElementById('r0')!.addEventListener('click', () => window.clicks.push('row'));
    (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing');
  });
  await settle();
  const box = (await page.locator('glass-list-row').first().boundingBox())!;
  // The row is moved left by the width of the actions: its content is at the right of the box.
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
});

test('a disabled row has no swipe', async () => {
  await mount(markup({ row: 'disabled' }));
  await drag(-100);
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
});

test('gestures off: the pointer does nothing, the keyboard still opens the row', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ gestures: false }));
  await mount(markup());
  await drag(-120);
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('trailing');
});

test('a press on a field inside the row does not swipe', async () => {
  await mount(
    markup({ actions: '<input slot="trailing" aria-label="Note" style="inline-size: 120px">' + ACTIONS }),
  );
  const field = (await page.locator('input').boundingBox())!;
  await page.mouse.move(field.x + 10, field.y + 5);
  await page.mouse.down();
  await page.mouse.move(field.x - 100, field.y + 5, { steps: 8 });
  await page.mouse.up();
  expect(await offset()).toBe(0);
});

// --- Keyboard ---

test('keyboard: ArrowLeft reveals the trailing actions and focuses the outermost, Escape closes and returns focus', async () => {
  await mount(markup());
  expect(await page.evaluate(() => document.querySelector('glass-list-row')!.getAttribute('tabindex'))).toBe('0');
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('trailing');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Delete');
  await page.keyboard.press('Escape');
  expect(await openOf()).toBe('');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('r0');
  await page.keyboard.press('ArrowRight');
  expect(await openOf()).toBe('leading');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Unread');
});

test('keyboard: the opposite key closes the row, and the row still moves with the animation', async () => {
  await mount(markup());
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Delete');
  await page.evaluate(() => (document.getElementById('r0') as HTMLElement).focus());
  await page.keyboard.press('ArrowRight');
  expect(await openOf()).toBe('');
  await settle();
  expect(await offset()).toBe(0);
});

test('keyboard right-to-left: ArrowLeft reveals the leading actions', async () => {
  await mount(markup({ list: 'dir="rtl"' }));
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('leading');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Unread');
});

test('keyboard: Tab and the arrows move between the actions, Enter activates, and focus leaving the row closes it', async () => {
  await mount(markup() + '<button id="out">Outside</button>');
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Delete');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Flag');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Delete');
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Flag');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.clicks)).toEqual(['Flag']);
  expect(await openOf()).toBe('');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('r0');
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Delete');
  await page.focus('#out');
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
});

test('keyboard: a field in the row keeps the arrow keys', async () => {
  await mount(markup({ actions: '<input slot="trailing" aria-label="Note">' + ACTIONS }));
  await page.locator('input').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('');
});

test('keyboard: a list with selection keeps its own roving focus, and its rows reveal the actions', async () => {
  await mount(markup({ list: 'selection="single"', count: 2 }));
  const tabindex = await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((row) => row.getAttribute('tabindex')));
  expect(tabindex.filter((value) => value === '0')).toHaveLength(1);
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('r1');
  await page.keyboard.press('ArrowLeft');
  expect(await openOf(1)).toBe('trailing');
});

// --- Motion ---

test('Reduce Motion: the drag still follows the pointer and the release settles without a bounce', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ motion: 'reduced' }));
  await mount(markup());
  const { trailing } = await widths();
  await press(-(trailing * 0.8));
  expect(Math.abs((await offset()) + trailing * 0.8)).toBeLessThan(1);
  const samples = page.evaluate(async () => {
    const row = document.querySelector('glass-list-row') as HTMLElement;
    const read = () => (row.shadowRoot!.querySelector('.row') as HTMLElement).getBoundingClientRect().left - row.getBoundingClientRect().left;
    const out: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      out.push(read());
    }
    return out;
  });
  await page.mouse.up();
  const values = await samples;
  // Never past the rest position (no overshoot), and it ends there.
  expect(Math.min(...values)).toBeGreaterThanOrEqual(-trailing - 0.6);
  expect(Math.abs(values.at(-1)! + trailing)).toBeLessThan(1);
});

test('motion none: the release jumps to the rest position', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ motion: 'none' }));
  await mount(markup());
  const { trailing } = await widths();
  await drag(-(trailing * 0.8));
  // The row box is not on a whole pixel in every engine (Firefox: -128.6 for 129).
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1);
});

test('with the spring the release can pass the rest position and come back (a fast flick)', async () => {
  await mount(markup());
  const { trailing } = await widths();
  const samples = page.evaluate(async () => {
    const row = document.querySelector('glass-list-row') as HTMLElement;
    const read = () => (row.shadowRoot!.querySelector('.row') as HTMLElement).getBoundingClientRect().left - row.getBoundingClientRect().left;
    const out: number[] = [];
    for (let frame = 0; frame < 90; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      out.push(read());
    }
    return out;
  });
  await press(-(trailing * 0.6), { steps: 4, pause: 0 });
  await page.mouse.up();
  const values = await samples;
  expect(Math.abs(values.at(-1)! + trailing)).toBeLessThan(1);
});

// --- Accessibility ---

// The actions are filled with the accent or red solid colour and a white label, like a `bordered-prominent` button: about 3.5:1
// (S06-a). That is the existing exception for filled buttons, for the swipe actions, which are filled without the `variant` attribute.
const FILLED_ACTIONS: AxeException = { rule: 'color-contrast', selector: 'glass-swipe-actions > glass-button' };
const axe = () => axeViolations(page, [...AXE_EXCEPTIONS, FILLED_ACTIONS]);

const PAGE = (body: string) => `<div id="storybook-root"><main><h1>Inbox</h1>${body}</main></div>`;

async function axePage(body: string, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await mount(PAGE(body));
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'swipe actions';
    document.documentElement.style.colorScheme = 'light dark';
    // Firefox does not paint the dark canvas of a page by itself here, so axe would read dark text on white.
    document.body.style.background = 'Canvas';
    document.body.style.color = 'CanvasText';
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: no violations, closed and open (${scheme})`, async () => {
    await axePage(markup(), scheme);
    expect(await axe()).toEqual([]);
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
    await settle();
    expect(await axe()).toEqual([]);
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
    await settle();
    expect(await axe()).toEqual([]);
  }, 60_000);
}

test('axe: a selectable list is clean closed; open, only the buttons inside an option are reported', async () => {
  await axePage(markup({ list: 'selection="single" dir="rtl"', count: 2 }), 'light');
  expect(await axe()).toEqual([]);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
  await settle();
  // An option holds no controls (APG), and the revealed actions are controls inside the open row: axe `nested-interactive` (S14).
  expect(await axe()).toEqual(['nested-interactive: #r0']);
}, 60_000);

test('the closed actions are not in the accessibility tree, and the name of a row does not hold their text', async () => {
  if (engineName !== 'chromium') return;
  await mount(markup({ list: 'selection="single"' }));
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[] };
  const names = nodes.filter((node) => !node.ignored).map((node) => node.name?.value ?? '');
  expect(names.some((name) => /Delete|Flag|Unread/.test(name))).toBe(false);
  expect(nodes.filter((node) => !node.ignored && node.role?.value === 'option').map((node) => node.name?.value)).toContain('Message 0');
});

test('without a row the element warns once and does nothing', async () => {
  await mount('<glass-swipe-actions><glass-button slot="trailing">Delete</glass-button></glass-swipe-actions>');
  expect(warnings.filter((text) => text.includes('swipe-actions slot'))).toHaveLength(1);
});
