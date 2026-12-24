// glass-swipe-actions (S14): the drag follows the pointer 1:1, snaps open or closed by position and velocity, the full swipe clicks
// the outermost action, rubber band, right-to-left, the keyboard alternative, closed actions in the accessibility tree but out of the
// Tab order, focus when a side closes, the tab stop and the shortcut hints that follow the row, the painted colour of a closed row,
// one open row per list, the gestures setting, Reduce Motion, disabled rows and axe.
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
    // `+ 0` turns -0 (a rounded tiny negative offset) into 0: `toBe(0)` tells them apart.
    return Math.round((box.getBoundingClientRect().left - row.getBoundingClientRect().left) * 10) / 10 + 0;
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

/**
 * The colour a row paints behind its content: the first background that is not transparent, from the box of the row up through
 * the flat tree (the box of a section, then the list). A row with actions paints its own; a plain row shows what is behind it.
 */
function painted(id: string) {
  return page.evaluate((rowId) => {
    const transparent = (value: string) => value === 'rgba(0, 0, 0, 0)' || value === 'transparent' || /\/\s*0\)$/.test(value);
    let node: Element | null = document.getElementById(rowId)!.shadowRoot!.querySelector('.row');
    while (node) {
      const value = getComputedStyle(node).backgroundColor;
      if (!transparent(value)) return value;
      const root: Node = node.getRootNode();
      node = node.assignedSlot ?? node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }
    return 'none';
  }, id);
}

/** The own box colour of a row (not what is behind it). */
function boxColour(id: string) {
  return page.evaluate((rowId) => getComputedStyle(document.getElementById(rowId)!.shadowRoot!.querySelector('.row')!).backgroundColor, id);
}

/** A plain row and a row with actions, directly in the list and in a section, for one list style and platform. */
function paintMarkup(variant: string, platform: string): string {
  const rows = (prefix: string) => `<glass-list-row id="${prefix}-plain">Plain</glass-list-row><glass-list-row id="${prefix}-swipe">Message${ACTIONS}</glass-list-row>`;
  return `<glass-list aria-label="Inbox" variant="${variant}" platform="${platform}">${rows('direct')}<glass-list-section><span slot="header">Section</span>${rows('section')}</glass-list-section></glass-list>`;
}

for (const scheme of ['light', 'dark'] as const) {
  for (const platform of ['ios', 'macos'] as const) {
    for (const variant of ['plain', 'grouped', 'inset-grouped', 'automatic']) {
      test(`a closed row with actions paints the same colour as a plain row: ${variant} on ${platform}, ${scheme}`, async () => {
        await page.emulateMedia({ colorScheme: scheme });
        await mount(paintMarkup(variant, platform));
        await page.evaluate(() => {
          document.documentElement.style.colorScheme = 'light dark';
        });
        const directPlain = await painted('direct-plain');
        expect(directPlain).not.toBe('none');
        expect(await painted('direct-swipe')).toBe(directPlain);
        expect(await painted('section-swipe')).toBe(await painted('section-plain'));
        // The row with actions paints its own opaque box, in the colour that the plain row shows from behind.
        expect(await boxColour('direct-swipe')).toBe(directPlain);
        expect(await boxColour('section-swipe')).toBe(await painted('section-plain'));
        expect(await boxColour('direct-plain')).toBe('rgba(0, 0, 0, 0)');
      });
    }
  }
}

test('the grouped box and the list differ, so the colour test can tell a row in a section from one in the list', async () => {
  await page.emulateMedia({ colorScheme: 'light' });
  await mount(paintMarkup('inset-grouped', 'ios'));
  await page.evaluate(() => {
    document.documentElement.style.colorScheme = 'light dark';
  });
  expect(await painted('direct-swipe')).not.toBe(await painted('section-swipe'));
});

test('closed actions stay in the accessibility tree of a plain list but out of the Tab order; the sides are named groups', async () => {
  await mount(markup() + '<button id="out">Outside</button>');
  const sides = await page.evaluate(() =>
    [...document.querySelector('glass-swipe-actions')!.shadowRoot!.querySelectorAll('.side')].map((side) => ({ inert: side.hasAttribute('inert'), role: side.getAttribute('role'), name: side.getAttribute('aria-label') })),
  );
  expect(sides).toEqual([
    { inert: false, role: 'group', name: 'Message actions' },
    { inert: false, role: 'group', name: 'Message actions' },
  ]);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-swipe-actions > glass-button')].map((button) => button.getAttribute('tabindex')))).toEqual(['-1', '-1', '-1']);
  // Tab from the row skips the closed actions.
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('out');
  if (engineName === 'chromium') {
    const session = await context.newCDPSession(page);
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[] };
    const buttons = nodes.filter((node) => !node.ignored && node.role?.value === 'button').map((node) => node.name?.value);
    expect(buttons).toEqual(expect.arrayContaining(['Unread', 'Delete', 'Flag']));
  }
});

test('focus on a closed action (a screen reader moves it there) reveals its side; the opened side is in the Tab order again', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await page.evaluate(() => (document.querySelector('glass-swipe-actions [slot=trailing]') as HTMLElement).focus());
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === 'trailing');
  await settle();
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-swipe-actions > glass-button')].map((button) => button.getAttribute('tabindex')))).toEqual(['-1', null, null]);
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Delete');
});

test('a tabindex the app set on an action is not touched', async () => {
  await mount(markup({ actions: ACTIONS.replace('<glass-button slot="leading"', '<glass-button tabindex="3" slot="leading"') }));
  expect(await page.evaluate(() => document.querySelector('glass-swipe-actions > glass-button')!.getAttribute('tabindex'))).toBe('3');
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
  expect(await page.evaluate(() => document.querySelector('glass-swipe-actions > glass-button')!.getAttribute('tabindex'))).toBe('3');
});

test('in a selectable list the row is an option: closed sides are inert and the option name has no action text', async () => {
  await mount(markup({ list: 'selection="single"' }));
  const closed = await page.evaluate(() => [...document.querySelector('glass-swipe-actions')!.shadowRoot!.querySelectorAll('.side')].map((side) => ({ inert: side.hasAttribute('inert'), role: side.getAttribute('role') })));
  expect(closed).toEqual([
    { inert: true, role: null },
    { inert: true, role: null },
  ]);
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

// --- The row is defined after the swipe actions ---

test('a row that is defined after the swipe actions can still be dragged', async () => {
  await page.evaluate(async () => {
    window.glassSwipe.defineSwipe();
    window.clicks = [];
    document.body.innerHTML = '<glass-list id="list" aria-label="Inbox" variant="plain" platform="ios">' + '<glass-list-row id="r0" tabindex="-1">Message 0<glass-swipe-actions slot="swipe-actions"><glass-button slot="trailing" type="button">Delete</glass-button></glass-swipe-actions></glass-list-row></glass-list>';
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Now the list and the row are defined: the swipe actions were connected before.
    window.glassSwipe.defineRows();
    const all = [...document.querySelectorAll('glass-list, glass-list-row, glass-swipe-actions, glass-button')] as SwipeEl[];
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  // The drag follows the pointer 1:1: the tracker found the row although it was defined later.
  await press(-60);
  expect(await offset()).toBe(-60);
  await page.mouse.up();
  await settle();
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
  const { trailing } = await widths();
  await drag(-(trailing * 0.8));
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
});

// --- Focus when a side closes ---

/** Opens the trailing side of the first row with the keyboard, so that the focus is in the outermost action. */
async function focusInAction(): Promise<void> {
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Delete');
}

const rowHasFocus = () => page.evaluate(() => document.activeElement?.id);

for (const selectable of [false, true]) {
  const list = selectable ? 'selection="single"' : '';
  const kind = selectable ? 'option' : 'plain row';

  test(`focus in an action goes to the row when a scroll closes it (${kind})`, async () => {
    await mount(markup({ list, count: 2 }) + '<div style="block-size: 2000px"></div>');
    await focusInAction();
    await page.evaluate(() => window.scrollTo(0, 200));
    await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
    expect(await rowHasFocus()).toBe('r0');
  });

  test(`focus in an action goes to the row when close() is called (${kind})`, async () => {
    await mount(markup({ list, count: 2 }));
    await focusInAction();
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
    expect(await openOf()).toBe('');
    expect(await rowHasFocus()).toBe('r0');
  });

  test(`focus in an action goes to the row when another row opens (${kind})`, async () => {
    await mount(markup({ list, count: 2 }));
    await focusInAction();
    await page.evaluate(() => (document.querySelectorAll('glass-swipe-actions')[1] as SwipeEl).show('leading'));
    await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
    expect(await openOf(1)).toBe('leading');
    expect(await rowHasFocus()).toBe('r0');
  });

  test(`focus in an action goes to the row when the open side switches (${kind})`, async () => {
    await mount(markup({ list }));
    await focusInAction();
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
    expect(await rowHasFocus()).toBe('r0');
  });
}

test('focus that moved out of the row is left alone when the row closes', async () => {
  await mount(markup() + '<button id="out">Outside</button>');
  await focusInAction();
  await page.focus('#out');
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
  expect(await rowHasFocus()).toBe('out');
});

// --- Hints for assistive technology ---

const shortcuts = (id = 'r0') => page.evaluate((rowId) => document.getElementById(rowId)!.getAttribute('aria-keyshortcuts'), id);

test('aria-keyshortcuts on the focused row names the keys that open a side that exists', async () => {
  await mount(markup());
  expect(await shortcuts()).toBe('ArrowLeft ArrowRight');
  expect(await shortcuts('plain')).toBeNull();
  await mount(markup({ actions: ACTIONS.replace('<glass-button slot="leading" type="button">Unread</glass-button>', '') }));
  // Only the trailing side exists: the key of a swipe to the left.
  expect(await shortcuts()).toBe('ArrowLeft');
  await mount(markup({ actions: ACTIONS.replace(/<glass-button slot="trailing"[^>]*>[^<]*<\/glass-button>/g, '') }));
  expect(await shortcuts()).toBe('ArrowRight');
});

test('aria-keyshortcuts is mirrored in right-to-left text, and the key it names does open that side', async () => {
  await mount(markup({ list: 'dir="rtl"', actions: ACTIONS.replace(/<glass-button slot="trailing"[^>]*>[^<]*<\/glass-button>/g, '') }));
  expect(await shortcuts()).toBe('ArrowLeft');
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('leading');
});

test('aria-keyshortcuts follows the row: gone when it is disabled, an app value stays, and an action row carries it on its button', async () => {
  await mount(markup());
  await page.evaluate(() => (document.getElementById('r0') as HTMLElement & { disabled: boolean }).setAttribute('disabled', ''));
  await page.waitForFunction(() => !document.getElementById('r0')!.hasAttribute('aria-keyshortcuts'));
  await page.evaluate(() => document.getElementById('r0')!.removeAttribute('disabled'));
  await page.waitForFunction(() => document.getElementById('r0')!.getAttribute('aria-keyshortcuts') === 'ArrowLeft ArrowRight');

  await mount(markup({ row: 'aria-keyshortcuts="Alt+K"' }));
  expect(await shortcuts()).toBe('Alt+K');

  await mount(markup({ row: 'accessory="disclosure"' }));
  expect(await shortcuts()).toBeNull();
  expect(await page.evaluate(() => document.getElementById('r0')!.shadowRoot!.querySelector('.action')!.getAttribute('aria-keyshortcuts'))).toBe('ArrowLeft ArrowRight');
  // The action row is a Tab stop already: the swipe actions give it no tabindex.
  expect(await page.evaluate(() => document.getElementById('r0')!.hasAttribute('tabindex'))).toBe(false);
  // The button of the action row is the focus target, and the arrows open the actions from it.
  await page.evaluate(() => (document.getElementById('r0')!.shadowRoot!.querySelector('.action') as HTMLElement).focus());
  await page.keyboard.press('ArrowLeft');
  expect(await openOf()).toBe('trailing');
});

test('removing the actions takes the tabindex and the shortcuts away again', async () => {
  await mount(markup());
  await page.evaluate(() => document.querySelector('glass-swipe-actions')!.remove());
  await page.waitForFunction(() => !document.getElementById('r0')!.hasAttribute('tabindex') && !document.getElementById('r0')!.hasAttribute('aria-keyshortcuts'));
});

// --- The tab stop follows the row ---

const tabindexOf = (id = 'r0') => page.evaluate((rowId) => document.getElementById(rowId)!.getAttribute('tabindex'), id);

test('the tab stop we added goes when the row becomes disabled, and comes back when it is enabled', async () => {
  await mount(markup());
  expect(await tabindexOf()).toBe('0');
  await page.evaluate(() => document.getElementById('r0')!.setAttribute('disabled', ''));
  await page.waitForFunction(() => !document.getElementById('r0')!.hasAttribute('tabindex'));
  await page.evaluate(() => document.getElementById('r0')!.removeAttribute('disabled'));
  await page.waitForFunction(() => document.getElementById('r0')!.getAttribute('tabindex') === '0');
});

test('the tab stop we added goes when a disclosure is added (the row is an action with its own Tab stop), and comes back', async () => {
  await mount(markup());
  await page.evaluate(() => document.getElementById('r0')!.setAttribute('accessory', 'disclosure'));
  await page.waitForFunction(() => !document.getElementById('r0')!.hasAttribute('tabindex'));
  expect(await page.evaluate(() => !!document.getElementById('r0')!.shadowRoot!.querySelector('button.action'))).toBe(true);
  await page.evaluate(() => document.getElementById('r0')!.removeAttribute('accessory'));
  await page.waitForFunction(() => document.getElementById('r0')!.getAttribute('tabindex') === '0');
});

test('a tabindex of the app is never removed', async () => {
  await mount(markup({ row: 'tabindex="-1"' }));
  expect(await tabindexOf()).toBe('-1');
  await page.evaluate(() => document.getElementById('r0')!.setAttribute('disabled', ''));
  await page.evaluate(() => document.getElementById('r0')!.removeAttribute('disabled'));
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(await tabindexOf()).toBe('-1');
  await page.evaluate(() => document.querySelector('glass-swipe-actions')!.remove());
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(await tabindexOf()).toBe('-1');
});

test('the list becomes selectable: the list owns the tab stops, one of them; plain again, the row has its tab stop back', async () => {
  await mount(markup({ count: 2 }));
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((row) => row.getAttribute('tabindex')))).toEqual(['0', '0', null]);
  await page.evaluate(() => document.getElementById('list')!.setAttribute('selection', 'single'));
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 80)));
  const roving = await page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((row) => row.getAttribute('tabindex')));
  expect(roving.filter((value) => value === '0')).toHaveLength(1);
  expect(roving.every((value) => value !== null)).toBe(true);
  // The list keeps its roving focus, and the arrows still open the actions of the row that has focus.
  await page.locator('#r1').focus();
  await page.keyboard.press('ArrowUp');
  expect(await rowHasFocus()).toBe('r0');
  await page.keyboard.press('ArrowLeft');
  expect(await openOf(0)).toBe('trailing');
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('list')!.setAttribute('selection', 'none'));
  await page.waitForFunction(() => document.getElementById('r0')!.getAttribute('tabindex') === '0' && document.getElementById('r1')!.getAttribute('tabindex') === '0', undefined, { timeout: 2000 });
  expect(await tabindexOf('plain')).toBeNull();
});

test('only a list row takes swipe actions: another row built on the base renders no swipe-actions slot and the element warns', async () => {
  await mount('<glass-sidebar><glass-sidebar-item id="s0">Inbox<glass-swipe-actions slot="swipe-actions"><glass-button slot="trailing">Delete</glass-button></glass-swipe-actions></glass-sidebar-item></glass-sidebar>');
  await page.evaluate(() => window.glassSwipe.defineSidebar());
  await page.evaluate(async () => {
    const all = [...document.querySelectorAll('glass-sidebar, glass-sidebar-item, glass-swipe-actions')] as SwipeEl[];
    await Promise.all(all.map((el) => el.updateComplete));
  });
  expect(await page.evaluate(() => document.getElementById('s0')!.shadowRoot!.querySelector('slot[name="swipe-actions"]'))).toBeNull();
  expect(await page.evaluate(() => document.getElementById('s0')!.matches(':state(swipe-actions)'))).toBe(false);
  expect(warnings.filter((text) => text.includes('swipe-actions slot'))).toHaveLength(1);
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

test('with the spring the release animates to the rest position: it is in between on the way, and ends there', async () => {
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
  // Frames that are neither where the finger let go nor at rest (the spring may pass the rest and come back) prove the row was
  // animated, not jumped.
  const between = values.filter((value) => Math.abs(value + trailing * 0.6) > 8 && Math.abs(value + trailing) > 8);
  expect(between.length).toBeGreaterThan(3);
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

/** A leading image, a subtitle and a trailing text around the actions: everything an option is named by. */
const RICH_ROW = `<img slot="leading" alt="Ann" width="24" height="24" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="><span slot="subtitle">Lunch</span><span slot="trailing">3 unread</span>${ACTIONS}`;

test('axe: a selectable list is clean closed; open, only the buttons inside an option are reported', async () => {
  await axePage(markup({ list: 'selection="single" dir="rtl"', count: 2, actions: RICH_ROW }), 'light');
  expect(await axe()).toEqual([]);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
  await settle();
  // An option holds no controls (APG), and the revealed actions are controls inside the open row: axe `nested-interactive` (S14).
  expect(await axe()).toEqual(['nested-interactive: #r0']);
}, 60_000);

test('an option of a selectable list: the closed actions are not in the accessibility tree and the name of the option does not hold their text', async () => {
  if (engineName !== 'chromium') return;
  await mount(markup({ list: 'selection="single"' }));
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[] };
  const names = nodes.filter((node) => !node.ignored).map((node) => node.name?.value ?? '');
  expect(names.some((name) => /Delete|Flag|Unread/.test(name))).toBe(false);
  expect(nodes.filter((node) => !node.ignored && node.role?.value === 'option').map((node) => node.name?.value)).toContain('Message 0');
});

/** The names of the rows (not the plain one) with a role, from the accessibility tree of Chromium. */
async function rowNames(role: 'listitem' | 'option'): Promise<string[]> {
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[] };
  await session.detach();
  return nodes.filter((node) => !node.ignored && node.role?.value === role).map((node) => node.name?.value ?? '').filter((name) => name !== 'Plain');
}

const afterRender = () => page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

/** A row with a title, a subtitle and a trailing value before its actions. */
const FULL_ROW = `<span slot="subtitle">Lunch</span><span slot="trailing">09:41</span>${ACTIONS}`;

test('a static row that the actions made focusable is named by its content, and has the shortcuts', async () => {
  if (engineName !== 'chromium') return;
  await mount(markup({ actions: FULL_ROW }));
  // The second row is the plain one: a `listitem` without actions has no name.
  expect(await rowNames('listitem')).toEqual(['Message 0 Lunch 09:41', '']);
  expect(await shortcuts()).toBe('ArrowLeft ArrowRight');
  // The name follows the text.
  await page.evaluate(() => {
    const row = document.getElementById('r0')!;
    row.firstChild!.textContent = 'Renamed';
    row.querySelector('[slot="subtitle"]')!.textContent = 'Dinner';
  });
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Renamed Dinner 09:41', '']);
  // An `aria-label` of the app wins.
  await page.evaluate(() => document.getElementById('r0')!.setAttribute('aria-label', 'Mail from Ann'));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Mail from Ann', '']);
  // Without the actions the row has no Tab stop and no name of ours.
  await page.evaluate(() => {
    document.getElementById('r0')!.removeAttribute('aria-label');
    document.querySelector('glass-swipe-actions')!.remove();
  });
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['', '']);
});

test('an option with swipe actions keeps the natural name from its content, closed and open', async () => {
  if (engineName !== 'chromium') return;
  await mount(markup({ list: 'selection="single"', actions: RICH_ROW }));
  expect(await rowNames('option')).toEqual(['Ann Message 0 Lunch 3 unread']);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  // Open, the revealed group is content of the option too (S14-m): Chromium takes its label, which comes first in the row.
  expect(await rowNames('option')).toEqual(['Message actions Ann Message 0 Lunch 3 unread']);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
  await settle();
  expect(await rowNames('option')).toEqual(['Ann Message 0 Lunch 3 unread']);
});

test('the name of a focusable static row follows the name, label and count of the elements in it', async () => {
  if (engineName !== 'chromium') return;
  await page.evaluate(() => window.glassSwipe.defineNamed());
  const content = `<glass-avatar slot="leading" name="Ann Lee"></glass-avatar><glass-tabler-icon slot="trailing" label="Flagged"></glass-tabler-icon><span slot="trailing"><glass-badge count="3"></glass-badge></span>${ACTIONS}`;
  await mount(markup({ actions: content }));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Ann Lee Message 0 Flagged 3', '']);
  await page.evaluate(() => document.querySelector('#r0 glass-avatar')!.setAttribute('name', 'Bob Ray'));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Bob Ray Message 0 Flagged 3', '']);
  await page.evaluate(() => document.querySelector('#r0 glass-tabler-icon')!.setAttribute('label', 'Pinned'));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Bob Ray Message 0 Pinned 3', '']);
  // A property, not the attribute: neither of the three reflects.
  await page.evaluate(() => ((document.querySelector('#r0 glass-badge') as HTMLElement & { count: number }).count = 120));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Bob Ray Message 0 Pinned 99+', '']);
  // Slotted content that changes is picked up too, and an `aria-label` of the app still wins.
  await page.evaluate(() => document.querySelector('#r0 glass-tabler-icon')!.remove());
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Bob Ray Message 0 99+', '']);
  await page.evaluate(() => document.getElementById('r0')!.setAttribute('aria-label', 'Mail from Ann'));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Mail from Ann', '']);
});

test('a badge that shows nothing adds nothing to the name of a focusable static row, not even its label', async () => {
  if (engineName !== 'chromium') return;
  await page.evaluate(() => window.glassSwipe.defineNamed());
  await mount(markup({ actions: `<span slot="trailing"><glass-badge count="0" label="0 unread"></glass-badge></span>${ACTIONS}` }));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Message 0', '']);
  const count = (value: number) => page.evaluate((next) => ((document.querySelector('#r0 glass-badge') as HTMLElement & { count: number }).count = next), value);
  await count(3);
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Message 0 0 unread', '']);
  await count(0);
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Message 0', '']);
});

test('an icon without a label stays out of the name of a focusable static row', async () => {
  if (engineName !== 'chromium') return;
  await page.evaluate(() => window.glassSwipe.defineNamed());
  await mount(markup({ actions: `<glass-tabler-icon slot="trailing"></glass-tabler-icon>${ACTIONS}` }));
  await afterRender();
  expect(await rowNames('listitem')).toEqual(['Message 0', '']);
});

test('without a row the element warns once and does nothing', async () => {
  await mount('<glass-swipe-actions><glass-button slot="trailing">Delete</glass-button></glass-swipe-actions>');
  expect(warnings.filter((text) => text.includes('swipe-actions slot'))).toHaveLength(1);
});

// --- Events: glass-swipe-action and glass-swipe-toggle. ---

/** Logs both events of the swipe actions (and the clicks) into `window.log`, in order. */
async function logEvents() {
  await page.evaluate(() => {
    const log: string[] = ((window as unknown as { log: string[] }).log = []);
    const swipe = document.querySelector('glass-swipe-actions')!;
    swipe.addEventListener('click', () => log.push('click'), true);
    swipe.addEventListener('glass-swipe-action', (event) => {
      const { action, edge, fullSwipe } = (event as CustomEvent).detail;
      log.push(`action:${action.textContent}:${edge}:${fullSwipe}`);
    });
    swipe.addEventListener('glass-swipe-toggle', (event) => log.push(`toggle:${(event as CustomEvent).detail.previous || '-'}>${(event as CustomEvent).detail.open || '-'}`));
  });
}
const readLog = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

test('glass-swipe-action fires after the click of a tapped action, with the edge and fullSwipe false', async () => {
  await mount(markup());
  await logEvents();
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  await page.locator('glass-button', { hasText: 'Flag' }).click();
  await settle();
  expect(await readLog()).toEqual(['toggle:->trailing', 'click', 'action:Flag:trailing:false', 'toggle:trailing>-']);
});

test('glass-swipe-action fires once for a keyboard activation', async () => {
  await mount(markup());
  await logEvents();
  await page.locator('glass-list-row').first().focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await settle();
  expect((await readLog()).filter((entry) => entry.startsWith('action:'))).toEqual(['action:Delete:trailing:false']);
});

test('glass-swipe-action after a full swipe: the native click first, fullSwipe true', async () => {
  await mount(markup());
  await logEvents();
  const { row } = await widths();
  await drag(-(row * 0.8));
  await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
  const log = await readLog();
  expect(log.indexOf('click')).toBeGreaterThanOrEqual(0);
  expect(log.filter((entry) => entry.startsWith('action:'))).toEqual(['action:Delete:trailing:true']);
  expect(log.indexOf('click')).toBeLessThan(log.indexOf('action:Delete:trailing:true'));
});

test('glass-swipe-toggle fires once per change of open, also for show() and close(), never during a drag', async () => {
  await mount(markup());
  await logEvents();
  const { trailing } = await widths();
  await press(-(trailing * 0.8));
  expect(await readLog()).toEqual([]);
  await page.mouse.up();
  await settle();
  expect(await readLog()).toEqual(['toggle:->trailing']);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  expect(await readLog()).toEqual(['toggle:->trailing']);
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('leading'));
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
  expect(await readLog()).toEqual(['toggle:->trailing', 'toggle:trailing>leading', 'toggle:leading>-']);
});

test('glass-swipe-toggle does not fire for the first render of an open attribute', async () => {
  await page.evaluate(() => {
    (window as unknown as { early: string[] }).early = [];
    document.addEventListener('glass-swipe-toggle', () => (window as unknown as { early: string[] }).early.push('toggle'));
  });
  await mount(markup({ swipe: 'open="trailing"' }));
  expect(await page.evaluate(() => (window as unknown as { early: string[] }).early)).toEqual([]);
});

// --- The trackpad: wheel events with deltaX. ---

/** Dispatches a stream of wheel events on a row, 8 ms apart. Returns whether each one was `defaultPrevented`. */
async function wheel(events: Array<{ dx?: number; dy?: number; mode?: number; ctrl?: boolean; wait?: number; row?: number; on?: string }>, options: { index?: number; end?: boolean } = {}) {
  const { index = 0, end = true } = options;
  const prevented = await page.evaluate(
    async ({ events, index }) => {
      const out: boolean[] = [];
      for (const e of events) {
        // `row`: the row the cursor is over for this event; `on`: a selector inside it, the element the wheel goes over.
        const row = document.querySelectorAll('glass-list-row')[e.row ?? index] as HTMLElement;
        const target = e.on ? row.querySelector(e.on)! : row;
        const event = new WheelEvent('wheel', { deltaX: e.dx ?? 0, deltaY: e.dy ?? 0, deltaMode: e.mode ?? 0, ctrlKey: e.ctrl ?? false, bubbles: true, cancelable: true, composed: true });
        target.dispatchEvent(event);
        out.push(event.defaultPrevented);
        await new Promise((resolve) => setTimeout(resolve, e.wait ?? 8));
      }
      return out;
    },
    { events, index },
  );
  // The stream ends after a pause, then the row settles.
  if (end) {
    await page.waitForTimeout(220);
    await settle(index);
  }
  return prevented;
}

/**
 * A swipe of `total` px as many small deltas (positive `total` is a swipe to the left: deltaX positive). It ends with a few
 * near-zero deltas, like a finger that stopped before it lifted, so the release has no velocity (the window is 100 ms).
 */
const stream = (total: number, steps = 12) => [...Array.from({ length: steps }, () => ({ dx: total / steps })), ...Array.from({ length: 5 }, () => ({ dx: Math.sign(total) * 0.01, wait: 35 }))];

test('wheel: a horizontal stream to the left opens the trailing side, 1:1 while it runs', async () => {
  await mount(markup());
  const { trailing } = await widths();
  const prevented = await wheel(stream(trailing * 0.5), { end: false });
  // The first events only count (10 px of slop before the stream is a swipe); from then on every one is ours.
  expect(prevented.slice(2).every(Boolean)).toBe(true);
  expect(Math.abs((await offset()) + trailing * 0.5)).toBeLessThan(1);
  await page.waitForTimeout(220);
  await settle();
  expect(['', 'trailing']).toContain(await openOf());
  await mount(markup());
  await wheel(stream(trailing * 0.9));
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
});

test('wheel: a short fast flick opens the row (the velocity of the last deltas)', async () => {
  await mount(markup());
  await wheel([{ dx: 8 }, { dx: 8 }, { dx: 8 }, { dx: 8 }]);
  expect(await openOf()).toBe('trailing');
});

test('wheel: a stream to the right opens the leading side, and a stream back closes it', async () => {
  await mount(markup());
  const { leading } = await widths();
  await wheel(stream(-(leading * 0.9)));
  expect(await openOf()).toBe('leading');
  expect(Math.abs((await offset()) - leading)).toBeLessThan(1.5);
  const prevented = await wheel(stream(leading * 0.9));
  expect(prevented.slice(2).every(Boolean)).toBe(true);
  expect(await openOf()).toBe('');
  expect(Math.abs(await offset())).toBeLessThan(0.5);
});

test('wheel: a long stream past the threshold only reveals: the travel stops at the open width and nothing is clicked', async () => {
  await mount(markup());
  const { row, trailing } = await widths();
  await wheel(stream(row * 0.8, 16), { end: false });
  // The row never goes past the open width by more than a small rubber band, and never arms the full swipe.
  expect(Math.abs(await offset())).toBeLessThanOrEqual(trailing + 24);
  expect(await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).matches(':state(full-swipe)'))).toBe(false);
  await page.waitForTimeout(220);
  await settle();
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
  expect(await openOf()).toBe('trailing');
  expect(Math.abs((await offset()) + trailing)).toBeLessThan(1.5);
});

test('wheel: glass-swipe-toggle fires once per change, never while the stream runs', async () => {
  await mount(markup());
  const { trailing, leading } = await widths();
  await page.evaluate(() => {
    window.toggles = [];
    document.addEventListener('glass-swipe-toggle', (event) => window.toggles.push((event as CustomEvent<{ open: string }>).detail.open));
  });
  await wheel(stream(trailing * 0.9), { end: false });
  expect(await page.evaluate(() => window.toggles)).toEqual([]);
  await page.waitForTimeout(220);
  await settle();
  expect(await page.evaluate(() => window.toggles)).toEqual(['trailing']);
  // A stream that closes it fires once more; a stream that ends where it began fires nothing.
  await wheel(stream(-(trailing * 0.9)));
  expect(await page.evaluate(() => window.toggles)).toEqual(['trailing', '']);
  await wheel(stream(-(leading * 0.9)));
  expect(await page.evaluate(() => window.toggles)).toEqual(['trailing', '', 'leading']);
  await wheel(stream(leading * 0.9));
  expect(await page.evaluate(() => window.toggles)).toEqual(['trailing', '', 'leading', '']);
}, 20000);

test('wheel: a vertical stream is left alone (not prevented, row stays)', async () => {
  await mount(markup());
  const prevented = await wheel(Array.from({ length: 6 }, () => ({ dy: 30 })));
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
  const mixed = await wheel(Array.from({ length: 6 }, () => ({ dx: 3, dy: 30 })));
  expect(mixed.some(Boolean)).toBe(false);
});

test('wheel: a side without actions (nothing open) and a row without swipe actions are not prevented', async () => {
  await mount(markup({ actions: '<glass-swipe-actions slot="swipe-actions"><glass-button slot="trailing" type="button">Delete</glass-button></glass-swipe-actions>' }));
  const none = await wheel(stream(-80));
  expect(none.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
  const plain = await wheel(stream(80), { index: 1 });
  expect(plain.some(Boolean)).toBe(false);
});

test('wheel: ctrl + wheel (pinch) is ignored', async () => {
  await mount(markup());
  const prevented = await wheel(stream(100).map((e) => ({ ...e, ctrl: true })));
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
});

test('wheel: lines and pages are converted to px', async () => {
  await mount(markup());
  const { trailing, row } = await widths();
  // A line is 16 px: 3 lines to the left is 48 px.
  await wheel([{ dx: 1, mode: 1 }, { dx: 1, mode: 1 }, { dx: 1, mode: 1 }], { end: false });
  expect(Math.abs((await offset()) + 48)).toBeLessThan(1);
  await page.waitForTimeout(220);
  await settle();
  await mount(markup());
  // A page is the width of the row.
  await wheel([{ dx: (trailing * 0.5) / row, mode: 2 }], { end: false });
  expect(Math.abs((await offset()) + trailing * 0.5)).toBeLessThan(2);
});

test('wheel right-to-left: the sides are mirrored', async () => {
  await mount(markup({ list: 'dir="rtl"' }));
  const { leading, trailing } = await widths();
  // A stream to the left (positive deltaX) reveals the leading side in right-to-left text.
  await wheel(stream(leading * 0.9));
  expect(await openOf()).toBe('leading');
  await wheel(stream(-(leading * 0.9)));
  expect(await openOf()).toBe('');
  await wheel(stream(-(trailing * 0.9)));
  expect(await openOf()).toBe('trailing');
});

test('wheel with Reduce Motion: the row follows 1:1 and rests without a bounce', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ motion: 'reduced' }));
  await mount(markup());
  const { trailing } = await widths();
  await wheel(stream(trailing * 0.8), { end: false });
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
  const values = await samples;
  expect(Math.min(...values)).toBeGreaterThanOrEqual(-trailing - 0.6);
  expect(Math.abs(values.at(-1)! + trailing)).toBeLessThan(1);
});

test('wheel with gestures off: nothing is prevented and the row stays', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ gestures: false }));
  await mount(markup());
  const prevented = await wheel(stream(150));
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
});

test('wheel on a disabled row is ignored', async () => {
  await mount(markup({ row: 'disabled' }));
  const prevented = await wheel(stream(150));
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
});

// --- The trackpad: momentum, the axis, fields and scrollers, the leftovers of a swipe. ---

/** The deltas of a flick on macOS: the fingers ramp up, then lift, and the wheel goes on with deltas that shrink (momentum), 8 ms apart. */
const MOMENTUM = [25, 45, 60, ...Array.from({ length: 120 }, (_, k) => 60 * 0.97 ** (k + 1))].map((dx) => ({ dx }));

/** Every shape of wheel stream, in the direction of a swipe to the left (positive deltaX); a negative factor mirrors it. */
const SHAPES: Record<string, Array<{ dx: number; mode?: number }>> = {
  constant: Array.from({ length: 60 }, () => ({ dx: 20 })),
  'decaying 0.97 (macOS momentum)': MOMENTUM,
  'merged big deltas': [{ dx: 250 }, { dx: 400 }, { dx: 400 }],
  'lines (mouse wheel)': Array.from({ length: 6 }, () => ({ dx: 3, mode: 1 })),
  'pages (mouse wheel)': [{ dx: 1, mode: 2 }, { dx: 1, mode: 2 }],
  'tiny 40 px notches x10': Array.from({ length: 10 }, () => ({ dx: 40 })),
};

for (const [name, events] of Object.entries(SHAPES)) {
  for (const [side, factor, dir] of [['trailing', 1, ''], ['leading', -1, ''], ['rtl trailing', -1, 'dir="rtl"'], ['rtl leading', 1, 'dir="rtl"']] as const) {
    test(`wheel ${name} (${side}) never fires a click or glass-swipe-action, and the row only opens or closes`, async () => {
      await mount(markup({ list: `style="width:350px" ${dir}` }));
      await track();
      const { trailing, leading } = await widths();
      await wheel(events.map((e) => ({ ...e, dx: e.dx * factor })));
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.log)).toEqual([]);
      expect(await page.evaluate(() => window.clicks)).toEqual([]);
      const position = await offset();
      // It rests closed or open: never past the open width of a side (right-to-left swaps the physical sides).
      const [right, left] = dir ? [trailing, leading] : [leading, trailing];
      expect(position).toBeLessThanOrEqual(right + 1.5);
      expect(position).toBeGreaterThanOrEqual(-left - 1.5);
      expect(['', 'leading', 'trailing']).toContain(await openOf());
    });
  }
}

test('wheel: the leftovers after a release are swallowed until quiet, then the next stream is ours', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await wheel(stream(trailing * 0.9), { end: false });
  await page.waitForTimeout(150);
  // The stream ended and the row settled; momentum events right after it are still the tail of that swipe.
  const tail = await wheel(Array.from({ length: 4 }, () => ({ dx: 3 })), { end: false });
  expect(tail.every(Boolean)).toBe(true);
  await page.waitForTimeout(220);
  await settle();
  expect(await openOf()).toBe('trailing');
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
});

test('wheel: one drifting event does not turn a vertical stream into a swipe, across two rows, and none is prevented', async () => {
  await mount(markup({ count: 2 }));
  const events = [
    { dy: 30, row: 0 },
    { dy: 30, row: 0 },
    { dx: 40, dy: 5, row: 1 },
    { dx: 40, row: 1 },
    { dx: 40, row: 0 },
    { dy: 30, row: 1 },
  ];
  const prevented = await wheel(events);
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset(0)).toBe(0);
  expect(await offset(1)).toBe(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-swipe-actions')].map((swipe) => (swipe as SwipeEl).open))).toEqual(['', '']);
  // After a pause (the stream is over) a horizontal stream is claimed again.
  const { trailing } = await widths();
  await wheel(stream(trailing * 0.9), { index: 1 });
  expect(await openOf(1)).toBe('trailing');
});

test('wheel: a horizontal stream that crosses to another row stays with the first row and is not scrolled', async () => {
  await mount(markup({ count: 2 }));
  const { trailing } = await widths();
  const events = stream(trailing * 0.9).map((e, i) => ({ ...e, row: i < 6 ? 0 : 1 }));
  const prevented = await wheel(events);
  expect(prevented.slice(2).every(Boolean)).toBe(true);
  // The second row never takes the stream the first one holds.
  expect(await openOf(1)).toBe('');
  expect(await offset(1)).toBe(0);
});

const SCROLLER = '<div id="scroller" style="display:block;overflow-x:auto;width:100px"><div style="width:400px;height:10px"></div></div>';

test('wheel over a horizontal scroller in the row that can still move that way is not a swipe', async () => {
  await mount(markup({ actions: SCROLLER + ACTIONS }));
  const prevented = await wheel(stream(60).map((e) => ({ ...e, on: '#scroller' })));
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
});

test('wheel over a horizontal scroller that is at its end in that direction is a swipe', async () => {
  await mount(markup({ actions: SCROLLER + ACTIONS }));
  const { trailing } = await widths();
  await page.evaluate(() => {
    const scroller = document.getElementById('scroller')!;
    scroller.scrollLeft = scroller.scrollWidth;
  });
  const prevented = await wheel(stream(trailing * 0.9).map((e) => ({ ...e, on: '#scroller' })));
  expect(prevented.slice(2).every(Boolean)).toBe(true);
  expect(await openOf()).toBe('trailing');
});

test('wheel over a text field in the row is not a swipe', async () => {
  // The field is in the trailing slot of the row (in the row, in front of the actions), not inside the actions behind it.
  await mount(markup({ row: '', actions: ACTIONS }));
  await page.evaluate(() => {
    const row = document.getElementById('r0')!;
    const field = document.createElement('input');
    field.id = 'field';
    field.type = 'text';
    field.value = 'some long text';
    field.slot = 'trailing';
    field.style.width = '80px';
    row.append(field);
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  // While the stream runs the row stays where it is and no event is taken (before any release could snap it back).
  const prevented = await wheel(
    stream(60).map((e) => ({ ...e, on: '#field' })),
    { end: false },
  );
  expect(prevented.some(Boolean)).toBe(false);
  expect(await offset()).toBe(0);
  await page.waitForTimeout(220);
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
});

// --- A row that becomes disabled, `open` set by the app during a full swipe, and the attributes that are removed. ---

const setDisabled = (value: boolean) => page.evaluate((v) => document.getElementById('r0')!.toggleAttribute('disabled', v), value);

test('a row that is disabled in the middle of a drag goes back to rest and clicks nothing', async () => {
  await mount(markup());
  const { row } = await widths();
  await press(-(row * 0.8));
  expect(await offset()).toBeLessThan(-row * 0.7);
  await setDisabled(true);
  await page.mouse.up();
  await page.waitForTimeout(100);
  await settle();
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
});

test('a row that is disabled in the middle of a wheel stream goes back to rest', async () => {
  await mount(markup());
  const { trailing } = await widths();
  await wheel(stream(trailing * 0.5), { end: false });
  expect(await offset()).toBeLessThan(-10);
  await setDisabled(true);
  await page.waitForTimeout(250);
  await settle();
  expect(await offset()).toBe(0);
  expect(await openOf()).toBe('');
});

test('an open row that becomes disabled closes, and its actions cannot be clicked', async () => {
  await mount(markup());
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  expect(await openOf()).toBe('trailing');
  await setDisabled(true);
  await page.waitForTimeout(100);
  await settle();
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
});

test('a row that is disabled while a full swipe commits clicks nothing and settles closed', async () => {
  await mount(markup());
  await logEvents();
  // The commit sets `open` at once and clicks one task later: the observer runs in between.
  await page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions')!;
    new MutationObserver((_, observer) => {
      if (swipe.getAttribute('open') !== 'trailing') return;
      observer.disconnect();
      (window as unknown as { log: string[] }).log.push('disabled');
      document.getElementById('r0')!.setAttribute('disabled', '');
    }).observe(swipe, { attributes: true, attributeFilter: ['open'] });
  });
  const { row } = await widths();
  await drag(-(row * 0.8));
  await page.waitForTimeout(200);
  await settle();
  const log = await readLog();
  expect(log).toContain('disabled');
  expect(log.filter((entry) => entry === 'click' || entry.startsWith('action:'))).toEqual([]);
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
});

test('Escape inside an open row still closes it', async () => {
  await mount(markup());
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  await page.locator('glass-button', { hasText: 'Delete' }).focus();
  await page.keyboard.press('Escape');
  await settle();
  expect(await openOf()).toBe('');
});

test('a full swipe whose handler sets open="" settles back to rest, it does not stay slid out', async () => {
  await mount(markup());
  await page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions') as SwipeEl;
    document.querySelector('glass-button[button-role="destructive"]')!.addEventListener('click', () => {
      swipe.open = '';
    });
  });
  const { row } = await widths();
  await drag(-(row * 0.8));
  await page.waitForFunction(() => window.clicks.length > 0);
  await page.waitForTimeout(150);
  await settle();
  expect(await openOf()).toBe('');
  expect(await offset()).toBe(0);
});

test('removing full-swipe gives both again, removing label gives Actions', async () => {
  await mount(markup({ swipe: 'full-swipe="none" label="Mail"' }));
  const state = () =>
    page.evaluate(() => {
      const swipe = document.querySelector('glass-swipe-actions') as SwipeEl & { label: string };
      return { full: swipe.fullSwipe, label: swipe.label };
    });
  expect(await state()).toEqual({ full: 'none', label: 'Mail' });
  await page.evaluate(() => {
    const swipe = document.querySelector('glass-swipe-actions')!;
    swipe.removeAttribute('full-swipe');
    swipe.removeAttribute('label');
  });
  expect(await state()).toEqual({ full: 'both', label: 'Actions' });
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  const names = await page.evaluate(() => [...(document.querySelector('glass-swipe-actions') as SwipeEl).shadowRoot!.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label')));
  expect(names.every((n) => n === 'Actions')).toBe(true);
  // Full swipe works again.
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).close());
  await settle();
  const { row } = await widths();
  await drag(-(row * 0.8));
  await page.waitForFunction(() => window.clicks.length > 0);
  expect(await page.evaluate(() => window.clicks)).toEqual(['Delete']);
});

test('wheel: a stream on an open row closes it and clicks nothing; a pointer full swipe still works', async () => {
  await mount(markup());
  const { trailing, row } = await widths();
  await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
  await settle();
  await wheel(stream(-(trailing * 0.9)));
  expect(await openOf()).toBe('');
  expect(await page.evaluate(() => window.clicks)).toEqual([]);
  await drag(-(row * 0.8));
  await page.waitForFunction(() => window.clicks.length > 0);
  expect(await page.evaluate(() => window.clicks)).toEqual(['Delete']);
});

// --- One glass-swipe-action per chosen action, after its click, in every motion mode. ---

declare global {
  interface Window {
    log: string[];
    toggles: string[];
  }
}

/** Records the click of every action and every `glass-swipe-action`, in order. */
async function track() {
  await page.evaluate(() => {
    window.log = [];
    for (const button of document.querySelectorAll('glass-swipe-actions > glass-button')) button.addEventListener('click', () => window.log.push(`click:${button.textContent}`));
    document.addEventListener('glass-swipe-action', (event) => {
      const { action, fullSwipe } = (event as CustomEvent<{ action: HTMLElement; fullSwipe: boolean }>).detail;
      window.log.push(`action:${action.textContent}:${fullSwipe}`);
    });
  });
}

for (const mode of ['default', 'reduced', 'none'] as const) {
  const set = async () => {
    if (mode !== 'default') await page.evaluate((value) => window.glassSwipe.configure({ motion: value }), mode);
  };
  const logged = async () => {
    // Let everything that is going to happen happen: a second event would come after the row closed.
    await page.waitForFunction(() => (document.querySelector('glass-swipe-actions') as SwipeEl).open === '');
    await page.waitForTimeout(300);
    return page.evaluate(() => window.log);
  };

  test(`one action event per chosen action, after its click: pointer full swipe (motion ${mode})`, async () => {
    await set();
    await mount(markup());
    await track();
    const { row } = await widths();
    await drag(-(row * 0.8));
    expect(await logged()).toEqual(['click:Delete', 'action:Delete:true']);
  });

  test(`a long wheel stream fires no click and no action event (motion ${mode})`, async () => {
    await set();
    await mount(markup());
    await track();
    const { row } = await widths();
    await wheel(stream(row * 0.8, 16));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.log)).toEqual([]);
    expect(await openOf()).toBe('trailing');
  });

  test(`one action event per chosen action, after its click: tap on an action (motion ${mode})`, async () => {
    await set();
    await mount(markup());
    await track();
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
    await page.locator('glass-swipe-actions > glass-button[slot=trailing]').first().click();
    expect(await logged()).toEqual(['click:Delete', 'action:Delete:false']);
  });

  test(`one action event per chosen action, after its click: keyboard (motion ${mode})`, async () => {
    await set();
    await mount(markup());
    await track();
    await page.evaluate(() => (document.querySelector('glass-swipe-actions') as SwipeEl).show('trailing'));
    await page.evaluate(() => (document.querySelector('glass-swipe-actions [slot=trailing]') as HTMLElement).focus());
    await page.keyboard.press('Enter');
    expect(await logged()).toEqual(['click:Delete', 'action:Delete:false']);
  });
}

test('Reduce Motion: the row jumps to its rest position and the actions it reveals fade in (no travel)', async () => {
  await page.evaluate(() => window.glassSwipe.configure({ motion: 'reduced' }));
  await mount(markup());
  const { trailing } = await widths();
  await press(-(trailing * 0.8));
  const held = await offset();
  const samples = page.evaluate(async () => {
    const row = document.querySelector('glass-list-row') as HTMLElement;
    const swipe = document.querySelector('glass-swipe-actions') as HTMLElement;
    const out: Array<{ left: number; opacity: number }> = [];
    for (let frame = 0; frame < 40; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      out.push({ left: (row.shadowRoot!.querySelector('.row') as HTMLElement).getBoundingClientRect().left - row.getBoundingClientRect().left, opacity: Number(getComputedStyle(swipe).opacity) });
    }
    return out;
  });
  await page.mouse.up();
  const values = await samples;
  // Every frame is where the finger was or at rest: nothing in between.
  for (const { left } of values) expect(Math.abs(left - held) < 1 || Math.abs(left + trailing) < 1).toBe(true);
  expect(Math.abs(values.at(-1)!.left + trailing)).toBeLessThan(1);
  // The revealed actions fade in: less than opaque right after the jump, opaque at the end.
  expect(Math.min(...values.map((v) => v.opacity))).toBeLessThan(0.9);
  expect(values.at(-1)!.opacity).toBe(1);
});
