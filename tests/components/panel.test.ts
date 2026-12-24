// glass-panel and glass-hud-panel (S22, C4-19, C4-20): the page stays usable, place, moving and resizing by pointer and keyboard, closing, focus,
// several panels, a modal next to a panel, the dark HUD look, the settings at the four steps of D: P1, motion, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import type { GlassPanel } from '../../packages/core/src/index';
import { DESKTOP, engineName, TABLET, useDialogs } from './anchored-dialog-harness';
import { forceCoarsePointer } from './coarse-pointer';

const h = useDialogs();

const TAGS = ['glass-panel', 'glass-hud-panel'] as const;
const CONTENT = '<p style="margin: 0">Size</p><input id="field" value="12"><button id="inner">Apply</button>';

function panel(attributes = '', content = CONTENT, tag: string = 'glass-panel', id = 'd'): string {
  return `<${tag} id="${id}" heading="Fonts" ${attributes}>${content}</${tag}>`;
}

const OPENER = '<button id="opener" type="button" commandfor="d" command="--show">Open</button>';

/** Opens the page on a desktop with the markup, and the panel. */
async function open(markup: string): Promise<void> {
  await h.openPage(DESKTOP);
  await h.mount(`${OPENER}${markup}`);
  await h.page.click('#opener');
  await h.rest();
}

const call = <T>(fn: (el: GlassPanel) => T): Promise<Awaited<T>> => h.page.evaluate(`(${fn.toString()})(document.getElementById('d'))`) as Promise<Awaited<T>>;
const box = (): Promise<{ left: number; right: number; top: number; bottom: number; width: number; height: number }> => h.box('dialog', true);
const place = async (): Promise<number[]> => {
  const { left, top, width, height } = await box();
  return [left, top, width, height].map(Math.round);
};

/** Drags with the mouse from a point by a distance. */
async function drag(from: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  await h.page.mouse.move(from.x, from.y);
  await h.page.mouse.down();
  await h.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await h.page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await h.page.mouse.up();
  await h.rest();
}

/** A point on the title bar, beside the title. */
const grip = async (): Promise<{ x: number; y: number }> => {
  const { right, top } = await box();
  return { x: right - 30, y: top + 14 };
};

const focusPart = (name: string): Promise<void> => h.page.evaluate((part) => document.getElementById('d')!.shadowRoot!.querySelector<HTMLElement>(`[part="${part}"]`)!.focus(), name);

// The page stays usable

for (const tag of TAGS) {
  test(`${tag} does not block the page: not modal, nothing inert, no scroll lock, clicks and typing reach the page`, async () => {
    await open(`<input id="page"><div style="height: 3000px"></div><div id="cover" style="position: fixed; inset: 0; z-index: 2147483647; pointer-events: none"></div>${panel('', CONTENT, tag)}`);
    const state = await call((el) => {
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      return {
        modal: dialog.matches(':modal'),
        ariaModal: dialog.getAttribute('aria-modal'),
        topLayer: dialog.matches(':popover-open'),
        inert: document.querySelectorAll('[inert]').length + el.shadowRoot!.querySelectorAll('[inert]').length,
        root: [document.documentElement.style.overflow, document.documentElement.style.overscrollBehavior, getComputedStyle(document.documentElement).overflowY],
        scrim: getComputedStyle(dialog, '::backdrop').opacity,
      };
    });
    expect(state).toEqual({ modal: false, ariaModal: null, topLayer: true, inert: 0, root: ['', '', 'visible'], scrim: '0' });
    const before = await place();
    await h.page.click('#page');
    await h.page.keyboard.type('hello');
    expect(await h.page.inputValue('#page')).toBe('hello');
    await h.page.mouse.move(200, 500);
    await h.page.mouse.wheel(0, 400);
    await h.page.waitForFunction(() => window.scrollY > 0);
    // It stands still in the window, and a click on the page did not close it.
    expect(await place()).toEqual(before);
    expect(await call((el) => el.open)).toBe(true);
  });
}

/** Where a panel without `x` and `y` opens in the 1000 by 800 window: the middle. */
const middle = async (): Promise<number[]> => {
  const [, , width, height] = await place();
  return [Math.round((1000 - width!) / 2), Math.round((800 - height!) / 2)];
};

test('it opens in the middle of the window, also in right-to-left text', async () => {
  await open(panel());
  expect((await place()).slice(0, 3)).toEqual([...(await middle()), 260]);
  await h.mount(`${OPENER}<div dir="rtl">${panel()}</div>`);
  await h.page.click('#opener');
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual(await middle());
});

test('content that grows after the open does not move the title bar; Enter on it puts the panel in the middle again', async () => {
  await open(panel('', '<div id="text" style="height: 60px">Text</div>'));
  const [, top, , height] = await place();
  await h.page.evaluate(() => (document.getElementById('text')!.style.height = '260px'));
  await h.rest();
  expect(await place()).toEqual([370, top!, 260, height! + 200]);
  await focusPart('mover');
  await h.page.keyboard.press('Enter');
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual(await middle());
});

test('opening scrolls neither the page nor the content to a low first control, and still gives it the focus', async () => {
  await h.openPage(DESKTOP);
  await h.mount(`<div style="height: 3000px"></div>${panel('height="200"', '<div style="height: 900px">Text</div><button id="low">Low</button>')}`);
  await call((el) => el.show());
  await h.rest();
  expect(await call((el) => [document.activeElement!.id, window.scrollY, el.shadowRoot!.querySelector('.content')!.scrollTop])).toEqual(['low', 0, 0]);
});

test('x, y, width and height place it, also while it is open; the content decides the height without one', async () => {
  await open(panel('x="100" y="50" width="300" height="240"'));
  expect(await place()).toEqual([100, 50, 300, 240]);
  await call((el) => {
    Object.assign(el, { x: 5000, y: -80, width: 10, height: null });
    return el.updateComplete;
  });
  await h.rest();
  const [left, top, width, height] = await place();
  // Inside the window, not smaller than the minimum.
  expect([left, top, width]).toEqual([860, 0, 140]);
  expect(height).toBeLessThan(240);
});

test('the panel moves in when the window gets smaller, and back when there is room again', async () => {
  await open(panel('x="700" y="400" width="250" height="300"'));
  await h.page.setViewportSize({ width: 500, height: 500 });
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().left === 250);
  expect(await place()).toEqual([250, 200, 250, 300]);
  await h.page.setViewportSize({ width: 200, height: 200 });
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().width === 200);
  expect(await place()).toEqual([0, 0, 200, 200]);
  await h.page.setViewportSize({ width: 1000, height: 800 });
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().left === 700);
  expect(await place()).toEqual([700, 400, 250, 300]);
});

test('safe areas stay free', async () => {
  await h.openPage(DESKTOP);
  await h.mount(`<div style="--glass-env-safe-area-inset-top: 40px; --glass-env-safe-area-inset-left: 30px">${OPENER}${panel('x="0" y="0"')}</div>`);
  await h.page.click('#opener');
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual([30, 40]);
});

// Moving

test('a drag on the title bar moves the panel with the pointer and keeps it in the window; the properties follow', async () => {
  await open(panel('x="720" y="20"'));
  await drag(await grip(), -200, 120);
  expect((await place()).slice(0, 2)).toEqual([520, 140]);
  expect(await call((el) => [el.x, el.y, el.getAttribute('x'), el.width, el.height])).toEqual([520, 140, '520', null, null]);
  await drag(await grip(), -900, -500);
  expect((await place()).slice(0, 2)).toEqual([0, 0]);
});

test('the title can be grabbed too, the content cannot', async () => {
  await open(panel('x="720" y="20"'));
  const { left, top, width } = await box();
  await drag({ x: left + width / 2, y: top + 14 }, -100, 0);
  expect((await place())[0]).toBe(620);
  const text = await h.box('#d p');
  await drag({ x: text.left + 5, y: text.top + 5 }, -100, 50);
  expect((await place())[0]).toBe(620);
});

test('the arrow keys on the title bar move it by 10 px, with Shift by 50 px; Enter puts it back', async () => {
  await open(panel('x="720" y="20"'));
  await focusPart('mover');
  for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowLeft', 'ArrowRight', 'ArrowUp']) await h.page.keyboard.press(key);
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual([660, 70]);
  await h.page.keyboard.press('Enter');
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual(await middle());
  expect(await call((el) => [el.x, el.y])).toEqual([null, null]);
});

test('two clicks on the title bar put it back, one does nothing, and neither do two drags', async () => {
  await open(panel('x="100" y="100"'));
  const point = await grip();
  await h.page.mouse.click(point.x, point.y);
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual([100, 100]);
  await h.page.waitForTimeout(600);
  await h.page.mouse.dblclick(point.x, point.y);
  await h.rest();
  expect((await place()).slice(0, 2)).toEqual(await middle());
  await drag(await grip(), -50, 0);
  await drag(await grip(), -50, 0);
  expect((await place())[0]).toBe(270);
});

// Resizing

test('every edge and corner resizes, and the opposite side stays where it is', async () => {
  await open(panel('x="300" y="200" width="300" height="300"'));
  const reset = (): Promise<unknown> =>
    call((el) => {
      Object.assign(el, { x: 300, y: 200, width: 300, height: 300 });
      return el.updateComplete;
    });
  // Where the pointer goes down, and the box after a drag of 40 to the right and 30 down.
  const cases: [string, number, number, number[]][] = [
    ['east', 600, 350, [300, 200, 340, 300]],
    ['west', 300, 350, [340, 200, 260, 300]],
    ['north', 450, 200, [300, 230, 300, 270]],
    ['south', 450, 500, [300, 200, 300, 330]],
    ['north west', 299, 199, [340, 230, 260, 270]],
    ['north east', 601, 199, [300, 230, 340, 270]],
    ['south west', 299, 501, [340, 200, 260, 330]],
    ['south east', 594, 494, [300, 200, 340, 330]],
  ];
  for (const [name, x, y, expected] of cases) {
    await reset();
    await drag({ x, y }, 40, 30);
    expect([name, ...(await place())]).toEqual([name, ...expected]);
  }
});

test('a resize stops at the limits and at the window', async () => {
  await open(panel('x="300" y="200" width="300" height="300" min-width="200" max-width="400" min-height="150" max-height="350"'));
  await drag({ x: 594, y: 494 }, 300, 300);
  expect(await place()).toEqual([300, 200, 400, 350]);
  await drag({ x: 694, y: 544 }, -390, -340);
  expect(await place()).toEqual([300, 200, 200, 150]);
  await call((el) => {
    Object.assign(el, { minWidth: null, maxWidth: null, maxHeight: null, x: 100, width: 300 });
    return el.updateComplete;
  });
  await h.rest();
  await drag({ x: 100, y: 280 }, -300, 0);
  expect((await place()).slice(0, 3)).toEqual([0, 200, 400]);
});

test('the arrow keys on the resize corner change the size; Space gives the default size back', async () => {
  await open(panel('x="300" y="200"', '<input style="width: 80px">'));
  const [, , , natural] = await place();
  await focusPart('resizer');
  await h.page.keyboard.press('Shift+ArrowRight');
  await h.page.keyboard.press('ArrowLeft');
  await h.rest();
  // Only the width changed: the height still follows the content.
  expect(await place()).toEqual([300, 200, 300, natural!]);
  expect(await call((el) => el.height)).toBe(null);
  await h.page.keyboard.press('Shift+ArrowDown');
  await h.page.keyboard.press('ArrowUp');
  await h.rest();
  expect(await place()).toEqual([300, 200, 300, natural! + 40]);
  await h.page.keyboard.press('Space');
  await h.rest();
  expect(await place()).toEqual([300, 200, 260, natural!]);
});

test('right-to-left: the resize corner is at the left and its keys move that corner', async () => {
  await h.openPage(DESKTOP);
  await h.mount(`<div dir="rtl">${OPENER}${panel('x="300" y="200" height="200"')}</div>`);
  await h.page.click('#opener');
  await h.rest();
  expect(Math.round((await h.box('.resizer', true)).left)).toBe(300);
  await focusPart('resizer');
  await h.page.keyboard.press('Shift+ArrowLeft');
  await h.rest();
  expect(await place()).toEqual([250, 200, 310, 200]);
  await drag({ x: 256, y: 394 }, 50, 20);
  expect(await place()).toEqual([300, 200, 260, 220]);
});

test('gestures="off" stops the pointer and not the keys; no-move and no-resize take the handles away', async () => {
  await open(panel('x="300" y="200" height="200" gestures="off"'));
  await drag(await grip(), 40, 40);
  await drag({ x: 554, y: 394 }, 40, 40);
  expect(await place()).toEqual([300, 200, 260, 200]);
  await focusPart('mover');
  await h.page.keyboard.press('ArrowRight');
  await h.rest();
  expect((await place())[0]).toBe(310);
  await call((el) => {
    Object.assign(el, { noMove: true, noResize: true });
    return el.updateComplete;
  });
  expect(await call((el) => el.shadowRoot!.querySelectorAll('.mover, .resizer, .edges').length)).toBe(0);
});

test('a finger moves and resizes it', async () => {
  if (engineName !== 'chromium') return;
  await h.openPage({ ...TABLET, isMobile: true });
  await h.mount(`${OPENER}${panel('x="300" y="200" height="300" width="300"')}`);
  await h.page.tap('#opener');
  await h.rest();
  const client = await h.page.context().newCDPSession(h.page);
  const swipe = async (x: number, y: number, dx: number, dy: number): Promise<void> => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 5, y: y + (dy * i) / 5 }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await h.rest();
  };
  await swipe(560, 220, 60, 50);
  expect(await place()).toEqual([360, 250, 300, 300]);
  // Outside the corner: the touch target grows out of the panel.
  await swipe(672, 562, 40, 30);
  expect(await place()).toEqual([360, 250, 340, 330]);
});

// Closing and focus

test('focus goes to the content when it opens and back to the opener when it closes', async () => {
  await open(panel());
  expect(await call((el) => document.activeElement!.id + (el.shadowRoot!.activeElement?.localName ?? ''))).toBe('field');
  await h.page.keyboard.press('Escape');
  await h.closed();
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('opener');
  expect(await h.log()).toEqual(['beforetoggle', 'toggle', 'cancel', 'beforetoggle', ...(await h.log()).slice(-2)]);
  expect((await h.log()).slice(-2).sort()).toEqual(['close:', 'toggle']);
});

test('without a control in the content the panel itself takes the focus; autofocus wins', async () => {
  await open(panel('', 'Only text'));
  expect(await call((el) => el.shadowRoot!.activeElement?.localName)).toBe('dialog');
  await open(panel('', '<button>One</button><button id="two" autofocus>Two</button>'));
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('two');
});

test('content that scrolls is a Tab stop when it has no control, so the keys can scroll it', async () => {
  const stop = (): Promise<string | null> => call((el) => el.shadowRoot!.querySelector('.content')!.getAttribute('tabindex'));
  await open(panel('height="150"', '<div id="text">Short</div>'));
  expect(await stop()).toBe(null);
  await h.page.evaluate(() => (document.getElementById('text')!.style.height = '900px'));
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('.content')!.getAttribute('tabindex') === '0');
  await focusPart('content');
  await h.page.keyboard.press('PageDown');
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('.content')!.scrollTop > 0);
  await open(panel('height="100"', '<button>A</button><div style="height: 900px"></div>'));
  expect(await stop()).toBe(null);
});

test('Esc on the page leaves it open; Esc inside and the close button ask the cancel guard', async () => {
  await open(`<input id="page">${panel()}`);
  await h.page.click('#page');
  await h.page.keyboard.press('Escape');
  expect(await call((el) => el.open)).toBe(true);
  await call((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await h.page.click('#d >> .close');
  expect(await call((el) => el.open)).toBe(true);
  await h.page.click('#d >> .close');
  await h.closed();
  expect((await h.log()).filter((name) => name === 'cancel')).toHaveLength(2);
});

test('closedby="none" has no close button and ignores Esc; the code can still close it', async () => {
  await open(panel('closedby="none"'));
  expect(await call((el) => el.shadowRoot!.querySelector('.close'))).toBe(null);
  await h.page.keyboard.press('Escape');
  expect(await call((el) => el.open)).toBe(true);
  expect(await call((el) => el.close('done'))).toBe(true);
  expect(await h.closed()).toBe('done');
});

test('the open attribute, a refused open, and open again after it closed', async () => {
  await h.openPage(DESKTOP);
  await h.mount(panel('open'));
  await h.rest();
  await call((el) => el.close());
  await call((el) => el.addEventListener('beforetoggle', (event) => event.preventDefault(), { once: true }));
  expect(await call((el) => el.show())).toBe(false);
  expect(await call((el) => el.shadowRoot!.querySelectorAll('[inert]').length)).toBe(0);
  expect(await call((el) => el.show())).toBe(true);
  await h.rest();
  expect(await call((el) => el.open)).toBe(true);
});

test('a panel removed during a drag leaves nothing behind and can be shown again', async () => {
  await open(panel('x="720" y="20"'));
  const point = await grip();
  await h.page.mouse.move(point.x, point.y);
  await h.page.mouse.down();
  await h.page.mouse.move(point.x - 40, point.y + 40, { steps: 3 });
  expect(await h.state('moving')).toBe(true);
  await h.page.evaluate(() => {
    const el = document.getElementById('d') as GlassPanel;
    (window as unknown as { __panel: GlassPanel }).__panel = el;
    el.remove();
  });
  await h.page.mouse.up();
  await h.page.evaluate(async () => {
    const el = (window as unknown as { __panel: GlassPanel }).__panel;
    document.body.append(el);
    await el.show();
  });
  await h.rest();
  expect(await h.state('moving')).toBe(false);
  expect((await place()).slice(0, 2)).toEqual([680, 60]);
});

// Several panels, and a modal next to a panel

/** The id of the panel that is drawn at a point. */
const at = (x: number, y: number): Promise<string> => h.page.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.closest('[id]')?.id ?? '', [x, y]);

const TWO = `${panel('x="100" y="100" width="300" height="300"', '<input id="a1"><div style="height: 900px">Text</div>')}${panel('x="200" y="150" width="300" height="300"', '<input id="b1"><input id="b2" style="display: block; margin-inline-start: 210px; width: 40px">', 'glass-hud-panel', 'e')}`;

async function openTwo(): Promise<void> {
  await open(TWO);
  await h.page.evaluate(async () => {
    const second = document.getElementById('e') as GlassPanel;
    // The `toggle` of an open comes a few frames after it.
    const toggled = new Promise((resolve) => second.addEventListener('toggle', resolve, { once: true }));
    await second.show();
    await toggled;
    const log: string[] = [];
    (window as unknown as { __focus: string[] }).__focus = log;
    for (const type of ['focusin', 'focusout', 'change', 'toggle', 'beforetoggle', 'close']) {
      document.addEventListener(type, (event) => log.push(`${type}:${(event.target as HTMLElement).id}`), true);
    }
  });
}
const focusLog = (): Promise<string[]> => h.page.evaluate(() => (window as unknown as { __focus: string[] }).__focus.splice(0));

test('a click brings a panel to the front: no event but those of the click, and its scroll position stays', async () => {
  await openTwo();
  expect(await at(300, 300)).toBe('e');
  await h.page.evaluate(() => (document.getElementById('d')!.shadowRoot!.querySelector('.content')!.scrollTop = 40));
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('b1');
  // On the title bar of the panel at the back.
  await h.page.mouse.click(350, 112);
  expect(await at(300, 300)).toBe('d');
  expect(await call((el) => el.shadowRoot!.querySelector('.content')!.scrollTop)).toBe(40);
  // Safari does not focus a button on a click, the dialog around it takes the focus: the same events on the host.
  expect(await focusLog()).toEqual(['focusout:b1', 'focusin:d']);
  // The other one again, on a field: it gets the focus once.
  await h.page.click('#b2');
  expect(await at(300, 300)).toBe('e');
  expect(await focusLog()).toEqual(['focusout:d', 'focusin:b2']);
  await h.page.keyboard.type('x');
  expect(await h.page.inputValue('#b2')).toBe('x');
});

test('focus and show() bring a panel to the front too', async () => {
  await openTwo();
  await h.page.evaluate(() => document.getElementById('a1')!.focus());
  expect(await at(300, 300)).toBe('d');
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('a1');
  await h.page.evaluate(() => (document.getElementById('e') as GlassPanel).show());
  expect(await at(300, 300)).toBe('e');
  // Esc closes the one with the focus, not the one in front.
  await h.page.keyboard.press('Escape');
  await h.closed();
  expect(await h.page.evaluate(() => (document.getElementById('e') as GlassPanel).open)).toBe(true);
});

test('a panel inside a panel stays above it and closes with it', async () => {
  await open(panel('x="100" y="100" width="400" height="300"', `<button id="a1">A</button>${panel('x="200" y="150" width="300" height="300"', '<button>B</button>', 'glass-panel', 'e')}`));
  await h.page.evaluate(() => (document.getElementById('e') as GlassPanel).show());
  await h.page.mouse.click(300, 112);
  expect(await at(300, 300)).toBe('e');
  await call((el) => el.close());
  expect(await h.page.evaluate(() => (document.getElementById('e') as GlassPanel).open)).toBe(false);
});

for (const [name, modal] of [
  ['an alert', '<glass-alert id="m" heading="Sure?"><glass-button button-role="cancel">No</glass-button></glass-alert>'],
  ['a sheet that can be undimmed', '<glass-sheet id="m" aria-label="Sheet" detents="medium large" undimmed-detent="medium" detent="large"><button>In</button></glass-sheet>'],
] as const) {
  test(`${name} over a panel blocks the panel and leaves it open; it closes alone`, async () => {
    await open(`${panel('x="20" y="20"')}${modal}`);
    await h.page.evaluate(() => (document.getElementById('m') as GlassPanel).show());
    // The panel cannot take the focus now.
    expect(
      await h.page.evaluate(() => {
        document.getElementById('field')!.focus();
        return document.activeElement!.id;
      }),
    ).not.toBe('field');
    expect(await call((el) => el.open)).toBe(true);
    await h.page.keyboard.press('Escape');
    await h.page.waitForFunction(() => !(document.getElementById('m') as GlassPanel).open && !document.getElementById('m')!.shadowRoot!.querySelector('dialog')!.open);
    expect(await call((el) => el.open)).toBe(true);
    await h.page.click('#field');
    expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('field');
  });
}

test('a panel that opens while an alert is open closes nothing, and Esc still answers the alert', async () => {
  await h.openPage(DESKTOP);
  await h.mount(`${panel('x="20" y="20"')}<glass-alert id="m" heading="Sure?"><glass-button button-role="cancel">No</glass-button></glass-alert>`);
  await h.page.evaluate(async () => {
    await (document.getElementById('m') as GlassPanel).show();
    await (document.getElementById('d') as GlassPanel).show();
  });
  expect(await h.page.evaluate(() => (document.getElementById('m') as GlassPanel).open)).toBe(true);
  await h.page.keyboard.press('Escape');
  await h.page.waitForFunction(() => !(document.getElementById('m') as GlassPanel).open);
  expect(await call((el) => el.open)).toBe(true);
});

// Look, settings and motion

test('the HUD panel is dark in both schemes, with its content; the panel follows the scheme', async () => {
  const look = (): Promise<unknown> =>
    call((el) => {
      const scheme = (element: Element): string => getComputedStyle(element).colorScheme;
      const surface = el.shadowRoot!.querySelector('.surface')!;
      const color = (element: Element): string => getComputedStyle(element).color;
      return [
        scheme(el.shadowRoot!.querySelector('.frame')!),
        scheme(document.getElementById('slider')!),
        color(el.shadowRoot!.querySelector('.heading')!),
        color(document.getElementById('text')!),
        getComputedStyle(surface).backgroundColor,
      ];
    });
  const slider = '<p id="text">Text</p><glass-slider id="slider" aria-label="Exposure"></glass-slider>';
  const [white, black] = ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'];
  for (const scheme of ['light', 'dark']) {
    await open(`<glass-config color-scheme="${scheme}">${panel('', slider, 'glass-hud-panel')}</glass-config>`);
    expect(((await look()) as string[]).slice(0, 4)).toEqual(['dark', 'dark', white, white]);
    // The glass of a slotted control reads the setting, not only the CSS.
    expect(await h.page.evaluate(() => document.getElementById('slider')!.assignedSlot!.closest('glass-config')!.getAttribute('color-scheme'))).toBe('dark');
    await open(`<glass-config color-scheme="${scheme}">${panel('', slider)}</glass-config>`);
    const text = scheme === 'light' ? black : white;
    expect(await look()).toEqual([scheme, scheme, text, text, scheme === 'light' ? white : 'rgb(30, 30, 30)']);
  }
});

test('the HUD panel draws in all three renderers, and a switch keeps the place, the size, the text and the focus', async () => {
  const gradient = '{"type":"linear","angle":135,"stops":[[0,"#14213d"],[1,"#143d2b"]]}';
  await open(`<glass-backdrop gradient='${gradient}'>${panel('x="100" y="100" width="300" height="200"', CONTENT, 'glass-hud-panel')}</glass-backdrop>`);
  await h.page.evaluate(() => window.glassDialogs.registerWebgl());
  await h.page.fill('#field', 'typed');
  const active = (): Promise<string> => call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string }).activeRenderer);
  const svg = engineName === 'chromium' ? 'svg' : 'css';
  // Firefox in the CI image has no WebGL (no GPU): there the panel must step down to css. Chromium always has it.
  const hasWebgl = await h.page.evaluate(() => document.createElement('canvas').getContext('webgl2') !== null);
  if (engineName === 'chromium') expect(hasWebgl).toBe(true);
  for (const [renderer, expected] of [['css', 'css'], ['svg', svg], ['webgl', hasWebgl ? 'webgl' : 'css'], ['css', 'css']] as const) {
    await h.page.evaluate((name) => document.getElementById('d')!.setAttribute('renderer', name), renderer);
    await h.rest();
    expect([renderer, await active()]).toEqual([renderer, expected]);
    expect(await place()).toEqual([100, 100, 300, 200]);
    expect(await h.page.evaluate(() => [document.activeElement!.id, (document.activeElement as HTMLInputElement).value])).toEqual(['field', 'typed']);
  }
});

const SETTINGS = [
  ['platform', 'platform', ['ios', 'ios'], ['macos', 'macos'], ['ios', 'ios'], 'macos'],
  ['motion', 'motion', ['none', 'none'], ['reduced', 'reduced'], ['none', 'none'], 'full'],
  ['glassLevel', 'glass-level', ['thin', 'thin'], ['thick', 'thick'], ['frosted', 'frosted'], 'regular'],
] as const;

for (const [setting, attribute, own, area, global, fallback] of SETTINGS) {
  test(`${setting} from the component, the area, configure() and the default`, async () => {
    const read = async (attributes = '', config = ''): Promise<string> => {
      await h.mount(`<glass-config ${config}>${OPENER}${panel(attributes, CONTENT, 'glass-hud-panel')}</glass-config>`);
      await h.page.click('#opener');
      await h.rest();
      return h.page.evaluate((name) => {
        const host = document.getElementById('d')!;
        const values = { platform: ['ios', 'macos'], motion: ['full', 'reduced', 'none'], 'glass-level': ['frosted', 'thick', 'regular', 'thin', 'clear'] }[name]!;
        const element = name === 'glass-level' ? host.shadowRoot!.querySelector('glass-surface')! : host;
        return values.find((value) => element.matches(`:state(${name}-${value})`)) ?? '';
      }, attribute);
    };
    await h.openPage(DESKTOP);
    expect(await read()).toBe(fallback);
    await h.page.evaluate(([name, value]) => window.glassDialogs.configure({ [name]: value }), [setting, global[0]] as const);
    expect(await read()).toBe(global[1]);
    expect(await read('', `${attribute}="${area[0]}"`)).toBe(area[1]);
    expect(await read(`${attribute}="${own[0]}"`, `${attribute}="${area[0]}"`)).toBe(own[1]);
  });
}

test('renderer from the component, the area, configure() and the default', async () => {
  // The svg renderer is Chromium only; the other engines step down to css at every level.
  const svg = engineName === 'chromium' ? 'svg' : 'css';
  const read = async (attributes = '', config = ''): Promise<string> => {
    await h.mount(`<glass-config ${config}>${OPENER}${panel(attributes, CONTENT, 'glass-hud-panel')}</glass-config>`);
    await h.page.click('#opener');
    await h.rest();
    return call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string }).activeRenderer);
  };
  await h.openPage(DESKTOP);
  expect(await read()).toBe('css');
  await h.page.evaluate(() => window.glassDialogs.configure({ renderer: 'svg' }));
  expect(await read()).toBe(svg);
  expect(await read('', 'renderer="css"')).toBe('css');
  expect(await read('renderer="svg"', 'renderer="css"')).toBe(svg);
});

test('gestures from the component, the area, configure() and the default', async () => {
  const moves = async (attributes = '', config = ''): Promise<boolean> => {
    await h.mount(`<glass-config ${config}>${OPENER}${panel(`x="100" y="100" ${attributes}`)}</glass-config>`);
    await h.page.click('#opener');
    await h.rest();
    await drag(await grip(), 50, 0);
    return (await place())[0] === 150;
  };
  await h.openPage(DESKTOP);
  expect(await moves()).toBe(true);
  await h.page.evaluate(() => window.glassDialogs.configure({ gestures: false }));
  expect(await moves()).toBe(false);
  expect(await moves('', 'gestures="on"')).toBe(true);
  expect(await moves('gestures="off"', 'gestures="on"')).toBe(false);
});

test('the accessibility tree: a dialog with its name, and named buttons in the order of the Tab key', async () => {
  await open(panel('', '<button>Apply</button>'));
  const tree = await h.page.locator('body').ariaSnapshot();
  expect(tree).toContain('dialog "Fonts"');
  const names = [...tree.matchAll(/button "([^"]+)"/g)].map((match) => match[1]);
  expect(names).toEqual(['Open', 'Move, use the arrow keys', 'Close', 'Apply']);
  expect(tree).toContain('separator "Resize, use the arrow keys"');
});

test('the resize corner has the size as its value; Home and End give the smallest and the largest', async () => {
  await open(panel('x="300" y="200" min-width="200" max-width="400" min-height="150" max-height="350"'));
  const value = (): Promise<(string | null)[]> => call((el) => ['valuemin', 'valuemax', 'valuenow', 'valuetext'].map((name) => el.shadowRoot!.querySelector('.resizer')!.getAttribute(`aria-${name}`)));
  expect((await value()).slice(0, 3)).toEqual(['200', '400', '260']);
  await focusPart('resizer');
  await h.page.keyboard.press('End');
  await h.rest();
  expect(await place()).toEqual([300, 200, 400, 350]);
  expect(await value()).toEqual(['200', '400', '400', '400 × 350']);
  await h.page.keyboard.press('Home');
  await h.rest();
  expect(await place()).toEqual([300, 200, 200, 150]);
  // Without a `max-width` the room up to the edge of the window is the maximum, and End reaches it. The left side in right-to-left text.
  for (const [dir, room] of [['ltr', '700'], ['rtl', '560']] as const) {
    await open(`<div dir="${dir}">${panel('x="300" y="200"')}</div>`);
    expect((await value())[1]).toBe(room);
    await focusPart('resizer');
    await h.page.keyboard.press('End');
    await h.rest();
    expect((await value()).slice(1, 3)).toEqual([room, room]);
  }
});

test('min-height counts for short content, and below the token a resize from the top keeps the bottom edge', async () => {
  await open(panel('x="100" y="100" min-height="300"', 'Short'));
  expect((await place())[3]).toBe(300);
  await open(panel('x="100" y="100" height="200" min-height="40"', 'Short'));
  await drag({ x: 200, y: 100 }, 0, 400);
  expect(await place()).toEqual([100, 260, 260, 40]);
});

test('Esc during a drag closes the panel and the pointer moves it no more', async () => {
  await open(panel('x="300" y="200"'));
  const point = await grip();
  await h.page.mouse.move(point.x, point.y);
  await h.page.mouse.down();
  await h.page.mouse.move(point.x + 20, point.y, { steps: 3 });
  await h.page.keyboard.press('Escape');
  await h.page.mouse.move(point.x + 100, point.y + 50, { steps: 3 });
  await h.closed();
  await h.page.mouse.move(point.x + 200, point.y + 90, { steps: 3 });
  await h.page.mouse.up();
  expect(await call((el) => [el.x, el.y])).toEqual([320, 200]);
});

test('a coarse pointer: the title bar and the touch target of the close button are 44 high, also with the macOS look', async () => {
  await h.openPage(TABLET);
  await h.mount(`${OPENER}${panel('platform="macos"')}`);
  await forceCoarsePointer(h.page, '#d');
  await h.page.click('#opener');
  await h.rest();
  expect((await h.box('.title-bar', true)).height).toBe(44);
  const hit = await call((el) => {
    const bar = el.shadowRoot!.querySelector('.title-bar')!.getBoundingClientRect();
    const at = (x: number, y: number): string => el.shadowRoot!.elementFromPoint(x, y)?.closest('button')?.className ?? '';
    return [at(bar.left + 22, bar.top + 1), at(bar.left + 22, bar.bottom - 1), at(bar.left + 1, bar.top + 22), at(bar.left + 43, bar.top + 22)];
  });
  expect(hit).toEqual(['close', 'close', 'close', 'close']);
});

test('forced colours: the text of both panels lies on Canvas, not on the glass', async () => {
  if (engineName !== 'chromium') return;
  for (const scheme of ['light', 'dark'] as const) {
    for (const tag of TAGS) {
      await open(panel('', CONTENT, tag));
      await h.page.emulateMedia({ forcedColors: 'active', colorScheme: scheme });
      const [background, color] = await call((el) => {
        const style = getComputedStyle(el.shadowRoot!.querySelector('.frame')!);
        return [style.backgroundColor, style.color];
      });
      expect([tag, scheme, background, color]).toEqual([tag, scheme, ...(scheme === 'light' ? ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'] : ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'])]);
    }
  }
});

test('a panel opened from a dimmed sheet that can be undimmed is out of reach, and a press on it does not close the sheet', async () => {
  await h.openPage(DESKTOP);
  await h.mount(`${panel('x="20" y="20"')}<glass-sheet id="m" aria-label="Sheet" detents="medium large" undimmed-detent="medium" detent="large"><button id="more">More</button></glass-sheet>`);
  await h.page.evaluate(() => {
    document.getElementById('more')!.addEventListener('click', () => void (document.getElementById('d') as GlassPanel).show());
    return (document.getElementById('m') as GlassPanel).show();
  });
  await h.page.waitForTimeout(800);
  await h.page.click('#more');
  await h.rest();
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('more');
  await h.page.mouse.click(100, 100);
  await h.page.waitForTimeout(300);
  expect(await h.page.evaluate(() => [(document.getElementById('m') as GlassPanel).open, document.activeElement!.id === 'field'])).toEqual([true, false]);
  // A press on the page still closes the sheet, and then the panel can be used.
  await h.page.mouse.click(980, 60);
  await h.page.waitForFunction(() => !document.getElementById('m')!.shadowRoot!.querySelector('dialog')!.open);
  await h.page.click('#field');
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('field');
});

test('motion: it grows in and fades; Reduce Motion fades only and a reset jumps; none does nothing', async () => {
  await h.openPage(DESKTOP);
  for (const [motion, moves, fades] of [['full', true, true], ['reduced', false, true], ['none', false, false]] as const) {
    await h.mount(panel(`x="100" y="100" motion="${motion}"`));
    const running = await call(async (el) => {
      await el.show();
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const names = dialog.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty);
      return names;
    });
    expect([motion, running.includes('scale'), running.includes('opacity')]).toEqual([motion, moves, fades]);
    await h.rest();
    const travelled = await call(async (el) => {
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      el.shadowRoot!.querySelector<HTMLElement>('.mover')!.click();
      await el.updateComplete;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return dialog.getBoundingClientRect().left;
    });
    if (moves) expect(travelled).toBeLessThan(370);
    else expect(Math.round(travelled)).toBe(370);
    await call((el) => el.close());
  }
});

test('hide-when-inactive: not shown while the window is inactive, open and with its focus when it comes back; without it the panel stays', async () => {
  const setActive = (active: boolean): Promise<void> =>
    h.page.evaluate((on) => {
      Object.defineProperty(document, 'hasFocus', { value: () => on, configurable: true });
      window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
    }, active);
  const opacity = (value: string): Promise<unknown> =>
    h.page.waitForFunction((wanted) => getComputedStyle(document.getElementById('d')!.shadowRoot!.querySelector('dialog')!).opacity === wanted, value);
  await open(panel('hide-when-inactive'));
  await setActive(false);
  await opacity('0');
  expect(await call((el) => [el.open, document.activeElement!.id])).toEqual([true, 'field']);
  await setActive(true);
  await opacity('1');
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('field');
  await open(panel());
  await setActive(false);
  await h.page.waitForTimeout(500);
  await opacity('1');
});

test('names: the heading or the slot names the dialog, a host label wins, the labels of the buttons can be replaced', async () => {
  await open(panel('close-label="Sluit" move-label="Verplaats" resize-label="Maat"'));
  const names = (): Promise<(string | null)[]> =>
    call((el) => {
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const label = (dialog as unknown as { ariaLabelledByElements: Element[] | null }).ariaLabelledByElements?.[0];
      const slotted = label?.querySelector('slot')?.assignedNodes().map((node) => node.textContent).join('');
      return [dialog.getAttribute('aria-label') ?? (slotted || label?.textContent?.trim() || null), ...[...el.shadowRoot!.querySelectorAll('button, [role="separator"]')].map((button) => button.getAttribute('aria-label'))];
    });
  expect(await names()).toEqual(['Fonts', 'Verplaats', 'Sluit', 'Maat']);
  await open('<glass-panel id="d"><b slot="heading">Colours</b>Text</glass-panel>');
  expect((await names())[0]).toBe('Colours');
  await open(panel('aria-label="Type"'));
  expect((await names())[0]).toBe('Type');
  expect(h.warnings.filter((warning) => !/Lit is in dev mode/.test(warning))).toEqual([]);
  await open('<glass-panel id="d">Text</glass-panel>');
  expect(h.warnings.some((warning) => /no accessible name/.test(warning))).toBe(true);
});

for (const tag of TAGS) {
  test(`${tag} has no axe violations on both platforms, also in forced colours`, async () => {
    for (const platform of ['ios', 'macos']) {
      await open(`<main><h1>Page</h1>${panel(`platform="${platform}"`, '<p>Size</p><button>Apply</button>', tag)}</main>`);
      if (platform === 'macos' && engineName === 'chromium') await h.page.emulateMedia({ forcedColors: 'active' });
      await h.page.evaluate(() => {
        document.title = 'Panel';
        document.documentElement.lang = 'en';
      });
      const { violations } = await new AxeBuilder({ page: h.page }).analyze();
      expect(violations.map((violation) => [violation.id, violation.nodes.map((node) => node.html)])).toEqual([]);
    }
  });
}
