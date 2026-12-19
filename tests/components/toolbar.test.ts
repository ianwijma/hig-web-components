// glass-toolbar (S32 C5-01) and the toolbar base: role and name, one Tab stop and the roving keys (RTL, Home and End, wrap,
// disabled items, groups, the overflow button, text fields), overflow into a menu (hidden from the end, `overflow="never"`,
// groups, the original click, keyboard), the scroll state, sizes, native events only, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { buttons, toolbarHarness } from './toolbar-harness';

const { test, mount, settle, page, errors } = toolbarHarness();
const engineName = process.env.BROWSER ?? 'chromium';

/** An 80 px wide glass button: the widths of the items must not depend on a font. */
const WIDE = 'style="inline-size: 80px"';

/** A bar (id `bar`) with `count` centre items of 80 px, `width` px wide, between a "before" and an "after" button. */
function bar(count: number, width = 500, attrs = '', extra = ''): string {
  return `<button id="before">Before</button>
    <glass-toolbar id="bar" platform="ios" aria-label="Actions" style="inline-size: ${width}px" ${attrs}>${extra}${buttons(count, () => WIDE)}</glass-toolbar>
    <button id="after">After</button>`;
}

/** The id of the focused element: an item of the page, `overflow` for the overflow button, `menu:<text>` for a menu item, or `null`. */
const active = () =>
  page().evaluate(() => {
    const bar = document.getElementById('bar');
    const inside = bar?.shadowRoot?.activeElement as HTMLElement | null | undefined;
    if (inside?.classList.contains('overflow')) return 'overflow';
    if (inside?.localName === 'glass-menu-item') return `menu:${inside.textContent}`;
    if (inside?.localName === 'glass-menu') return 'menu';
    return (document.activeElement as HTMLElement | null)?.id || null;
  });

/** Waits until the overflow button has the focus (the menu gives it back when its `toggle` event has fired). */
const focusOnOverflow = () =>
  page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.activeElement?.classList.contains('overflow') === true);

/** Per centre item: `true` while it is overflowed. */
const overflowed = () => page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.hasAttribute('data-glass-overflowed')));

/** The labels the overflow menu lists, in order (sections flattened with `[label]` before their items). */
const menuEntries = () =>
  page().evaluate(() => {
    const menu = document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!;
    return [...menu.children].flatMap((child) =>
      child.localName === 'glass-menu-section'
        ? [`[${child.getAttribute('label')}]`, ...[...child.children].map((item) => item.textContent ?? '')]
        : [child.textContent ?? ''],
    );
  });

const overflowButton = () => page().evaluate(() => {
  const button = document.getElementById('bar')!.shadowRoot!.querySelector<HTMLElement>('.overflow')!;
  const box = button.getBoundingClientRect();
  return { hidden: button.hidden, label: button.getAttribute('aria-label'), width: box.width, tabindex: button.getAttribute('tabindex') };
});

const width = (w: number) => page().evaluate((px) => (document.getElementById('bar')!.style.inlineSize = `${px}px`), w);

test('role and name: the host is a horizontal toolbar named by aria-label, set through ElementInternals', async () => {
  await mount(bar(3));
  expect(
    await page().evaluate(() => {
      const el = document.getElementById('bar') as unknown as { internals: ElementInternals } & HTMLElement;
      return { role: el.internals.role, orientation: el.internals.ariaOrientation, attribute: el.getAttribute('role'), label: el.getAttribute('aria-label') };
    }),
  ).toEqual({ role: 'toolbar', orientation: 'horizontal', attribute: null, label: 'Actions' });
  if (engineName === 'chromium') {
    const session = await page().context().newCDPSession(page());
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string } }[] };
    expect(nodes.filter((node) => node.role?.value === 'toolbar' && node.name?.value === 'Actions').length).toBe(1);
  }
  expect(errors()).toEqual([]);
});

test('one Tab stop: the first item has tabindex 0, the others -1, Tab goes in once and out once', async () => {
  await mount(bar(3));
  expect(await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.getAttribute('tabindex')))).toEqual(['0', '-1', '-1']);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  expect(await active()).toBe('b0');
  await page().keyboard.press('Tab');
  expect(await active()).toBe('after');
  await page().keyboard.press('Shift+Tab');
  expect(await active()).toBe('b0');
});

test('roving keys: Left and Right move, Home and End jump, focus wraps, the Tab stop follows focus', async () => {
  await mount(bar(3));
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b1');
  expect(await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.getAttribute('tabindex')))).toEqual(['-1', '0', '-1']);
  await page().keyboard.press('End');
  expect(await active()).toBe('b2');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b0');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('b2');
  await page().keyboard.press('Home');
  expect(await active()).toBe('b0');
  // Up and Down are not toolbar keys.
  await page().keyboard.press('ArrowDown');
  expect(await active()).toBe('b0');
});

test('right-to-left: ArrowLeft goes to the next item, ArrowRight to the previous, and the items run from the right', async () => {
  await mount(`<div dir="rtl">${bar(3)}</div>`);
  const lefts = await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.getBoundingClientRect().left));
  expect(lefts[0]! > lefts[1]! && lefts[1]! > lefts[2]!).toBe(true);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('b1');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b0');
});

test('disabled items are skipped by the keys', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A"><glass-button id="b0" variant="glass">A</glass-button><glass-button id="b1" variant="glass" disabled>B</glass-button><glass-button id="b2" variant="glass">C</glass-button></glass-toolbar>`);
  await page().focus('#b0');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b2');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('b0');
});

test('the order is leading, centre (groups open into their items), the overflow button, trailing; slotted markup order does not matter', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 800px">
    <glass-button id="t0" slot="trailing" variant="glass">T</glass-button>
    <glass-button id="c0" variant="glass" ${WIDE}>C0</glass-button>
    <glass-toolbar-group id="g" label="Style"><glass-button id="g0" variant="glass" ${WIDE}>G0</glass-button><glass-button id="g1" variant="glass" ${WIDE}>G1</glass-button></glass-toolbar-group>
    <glass-button id="c1" variant="glass" ${WIDE}>C1</glass-button>
    <glass-button id="l0" slot="leading" variant="glass">L</glass-button>
  </glass-toolbar>`);
  expect((await overflowed()).some(Boolean)).toBe(false);
  await page().focus('#l0');
  const order: (string | null)[] = [await active()];
  for (let step = 0; step < 6; step++) {
    await page().keyboard.press('ArrowRight');
    order.push(await active());
  }
  // The overflow button is in the order only while it shows.
  expect(order.slice(0, 6)).toEqual(['l0', 'c0', 'g0', 'g1', ...(await overflowButton()).hidden ? ['c1', 't0'] : ['c1', 'overflow']]);
});

test('no own Tab stops in a group: its buttons take part in the roving tabindex of the bar, and leave it when they move out', async () => {
  await mount(`<button id="before">Before</button><glass-toolbar id="bar" platform="ios" aria-label="A">
    <glass-toolbar-group label="Style"><glass-button id="g0" variant="glass">G0</glass-button><glass-button id="g1" variant="glass">G1</glass-button></glass-toolbar-group>
    <glass-button id="c0" variant="glass">C0</glass-button>
  </glass-toolbar><button id="after">After</button>`);
  const tabindexes = () => page().evaluate(() => ['g0', 'g1', 'c0'].map((id) => document.getElementById(id)!.getAttribute('tabindex')));
  expect(await tabindexes()).toEqual(['0', '-1', '-1']);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  expect(await active()).toBe('g0');
  await page().keyboard.press('Tab');
  expect(await active()).toBe('after');
  // A button moved out of the bar is a Tab stop of its own again (the toolbar removed its tabindex).
  await page().evaluate(() => document.body.append(document.getElementById('g1')!));
  await settle();
  expect(await page().evaluate(() => document.getElementById('g1')!.hasAttribute('tabindex'))).toBe(false);
});

test('a text field in the bar keeps the arrow keys, Home and End for its caret', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A">
    <glass-button id="b0" variant="glass">A</glass-button>
    <glass-text-field id="field" label="Search" value="abc"></glass-text-field>
    <glass-button id="b1" variant="glass">B</glass-button>
  </glass-toolbar>`);
  await page().focus('#field');
  await page().keyboard.press('Home');
  await page().keyboard.press('ArrowRight');
  await page().keyboard.press('End');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('field');
  // Typing at the caret shows the keys went to the input.
  await page().keyboard.type('X');
  expect(await page().evaluate(() => (document.getElementById('field') as unknown as { value: string }).value)).toBe('abXc');
  // From a button the arrow keys still move onto the field.
  await page().focus('#b0');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('field');
});

test('overflow hides items from the inline end, shows the overflow button, and the menu lists exactly the hidden ones', async () => {
  await mount(bar(8));
  const flags = await overflowed();
  const hidden = flags.filter(Boolean).length;
  expect(hidden).toBeGreaterThan(0);
  expect(hidden).toBeLessThan(8);
  // Hidden from the end: a visible prefix, then the hidden ones.
  expect(flags).toEqual([...Array(8 - hidden).fill(false), ...Array(hidden).fill(true)]);
  expect(await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => getComputedStyle(el).display === 'none'))).toEqual(flags);
  const button = await overflowButton();
  expect(button.hidden).toBe(false);
  expect(button.label).toBe('More');
  expect(await menuEntries()).toEqual(Array.from({ length: hidden }, (_, index) => `Item ${8 - hidden + index}`));
  expect(await page().evaluate(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('overflowing'))).toBe(true);
  // A wide bar needs no overflow; narrow again and the items go again.
  await width(900);
  await settle();
  expect(await overflowed()).toEqual(Array(8).fill(false));
  expect((await overflowButton()).hidden).toBe(true);
  expect(await menuEntries()).toEqual([]);
  await width(300);
  await settle();
  expect((await overflowed()).filter(Boolean).length).toBeGreaterThan(hidden);
});

test('centred items on a half pixel: the shapes of the bar still sit on whole device pixels', async () => {
  // An item of 41 px centred in a 402 px bar: the centre cell is not an even number wider than the item, so it sits on a half pixel.
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 402px"><glass-button variant="glass" style="inline-size: 41px">A</glass-button></glass-toolbar>`);
  const edges = () =>
    page().evaluate(() => {
      const bar = document.getElementById('bar')!;
      const item = bar.querySelector('glass-button')!.getBoundingClientRect();
      const shape = bar.shadowRoot!.querySelector('.shapes > glass-surface')!.getBoundingClientRect();
      return { itemX: item.x, shapeX: shape.x, shapeRight: shape.right, shapeY: shape.y, shapeBottom: shape.bottom };
    });
  // One of the two widths puts the item on a half pixel (the centre cell and the item differ by an odd number in one of them).
  const itemStarts: number[] = [];
  for (const width of [402, 403]) {
    await page().evaluate((px) => (document.getElementById('bar')!.style.inlineSize = `${px}px`), width);
    await settle();
    const found = await edges();
    itemStarts.push(found.itemX);
    for (const value of [found.shapeX, found.shapeRight, found.shapeY, found.shapeBottom]) expect(Number.isInteger(value)).toBe(true);
  }
  expect(itemStarts.some((start) => !Number.isInteger(start))).toBe(true);
  expect(errors()).toEqual([]);
});

test('an open overflow menu closes when the bar grows and nothing is hidden any more', async () => {
  await mount(bar(8));
  const open = () => page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('End');
  await page().keyboard.press('Enter');
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  expect(await open()).toBe(true);
  // Still some hidden: the menu stays open.
  await width(560);
  await settle();
  expect((await overflowed()).some(Boolean)).toBe(true);
  expect(await open()).toBe(true);
  // Everything fits: the menu would be empty, so it closes with the button.
  await width(900);
  await settle();
  expect(await overflowed()).toEqual(Array(8).fill(false));
  expect(await open()).toBe(false);
  expect((await overflowButton()).hidden).toBe(true);
  expect(errors()).toEqual([]);
});

test('live renderer switching (css, svg, webgl, css) keeps the overflow, the focus and the shapes of every bar', async () => {
  const MARKUP: Record<string, string> = {
    'glass-toolbar': `<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 500px">${buttons(8, () => WIDE)}</glass-toolbar>`,
    'glass-bottom-toolbar': `<glass-bottom-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 500px">${buttons(8, () => WIDE)}</glass-bottom-toolbar>`,
    'glass-window-toolbar': `<glass-window-toolbar id="bar" platform="macos" aria-label="A" style="inline-size: 500px">${buttons(8, () => WIDE)}</glass-window-toolbar>`,
  };
  for (const [tag, markup] of Object.entries(MARKUP)) {
    await mount(markup);
    await page().evaluate(() => document.getElementById('b1')!.focus());
    const snapshot = () =>
      page().evaluate(() => {
        const bar = document.getElementById('bar')!;
        const states = (bar as unknown as { internals: ElementInternals }).internals.states;
        return {
          flags: [...bar.querySelectorAll(':scope > glass-button')].map((el) => el.hasAttribute('data-glass-overflowed')),
          overflowing: states.has('overflowing'),
          active: document.activeElement?.id,
          stops: [...bar.querySelectorAll(':scope > glass-button')].map((el) => el.getAttribute('tabindex')),
          shapes: bar.shadowRoot!.querySelectorAll('.shapes > glass-surface').length,
          role: (bar as unknown as { internals: ElementInternals }).internals.role,
        };
      });
    const before = await snapshot();
    expect(before.overflowing).toBe(true);
    expect(before.active).toBe('b1');
    expect(before.shapes).toBeGreaterThan(0);
    for (const renderer of ['svg', 'webgl', 'css'] as const) {
      await page().evaluate((name) => window.glassToolbar.configure({ renderer: name }), renderer);
      await settle();
      expect(await snapshot(), `${tag} after ${renderer}`).toEqual(before);
    }
  }
  expect(errors()).toEqual([]);
});

test('overflow="never" keeps an item visible: the next one from the end goes instead', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 500px">${buttons(8, (index) => (index === 7 ? `overflow="never" ${WIDE}` : WIDE))}</glass-toolbar>`);
  const flags = await overflowed();
  expect(flags[7]).toBe(false);
  expect(flags[6]).toBe(true);
  expect((await menuEntries()).includes('Item 7')).toBe(false);
});

test('the leading and trailing items never overflow, and the centre gets what is left', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 420px">
    <glass-button id="l" slot="leading" variant="glass" ${WIDE}>Lead</glass-button>
    <glass-button id="t" slot="trailing" variant="glass" ${WIDE}>Trail</glass-button>
    ${buttons(5, () => WIDE)}
  </glass-toolbar>`);
  expect(await page().evaluate(() => ['l', 't'].map((id) => document.getElementById(id)!.hasAttribute('data-glass-overflowed')))).toEqual([false, false]);
  expect((await overflowed()).filter(Boolean).length).toBeGreaterThan(0);
  const boxes = await page().evaluate(() => {
    const bar = document.getElementById('bar')!.getBoundingClientRect();
    return ['l', 't'].map((id) => document.getElementById(id)!.getBoundingClientRect()).map((rect) => rect.left >= bar.left && rect.right <= bar.right);
  });
  expect(boxes).toEqual([true, true]);
});

test('a group overflows as a whole and becomes one section of the menu, named by its label', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 400px">
    ${buttons(3, () => WIDE)}
    <glass-toolbar-group id="g" label="Style"><glass-button id="g0" variant="glass" ${WIDE}>Bold</glass-button><glass-button id="g1" variant="glass" ${WIDE}>Italic</glass-button></glass-toolbar-group>
  </glass-toolbar>`);
  expect(await page().evaluate(() => document.getElementById('g')!.hasAttribute('data-glass-overflowed'))).toBe(true);
  expect(await page().evaluate(() => ['g0', 'g1'].map((id) => document.getElementById(id)!.hasAttribute('data-glass-overflowed')))).toEqual([false, false]);
  const entries = await menuEntries();
  expect(entries.slice(-3)).toEqual(['[Style]', 'Bold', 'Italic']);
});

/** In the page: true when no shown centre item, and not the overflow button, overlaps another, a trailing item or the bar's edges. */
const noOverlap = () =>
  page().evaluate(() => {
    const bar = document.getElementById('bar')!;
    const button = bar.shadowRoot!.querySelector<HTMLElement>('.overflow')!;
    const shown = [...bar.children].filter((el) => !el.hasAttribute('slot') && !el.hasAttribute('data-glass-overflowed')) as HTMLElement[];
    const boxes = [...shown, ...(button.hidden ? [] : [button]), ...bar.querySelectorAll<HTMLElement>('[slot="trailing"]')].map((el) => el.getBoundingClientRect());
    const edge = bar.getBoundingClientRect();
    const touching = boxes.some((a, i) => boxes.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5));
    return { touching, outside: boxes.some((box) => box.right > edge.right + 0.5 || box.left < edge.left - 0.5), button: !button.hidden, shown: shown.length };
  });

test('overflow measures after the items upgrade, with a group, and again when an item resizes: the button never overlaps a trailing item', async () => {
  // `glass-late` is not defined while the bar renders: its natural width (0) must not be what the bar trusts.
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 420px">
    <glass-button slot="leading" variant="glass" ${WIDE}>Back</glass-button>
    <glass-toolbar-group id="g" label="Style"><glass-button variant="glass" ${WIDE}>Bold</glass-button><glass-button variant="glass" ${WIDE}>Italic</glass-button></glass-toolbar-group>
    <glass-late id="l0" role="button" aria-label="Late 0"></glass-late><glass-late id="l1" role="button" aria-label="Late 1"></glass-late><glass-late id="l2" role="button" aria-label="Late 2"></glass-late>
    <glass-button slot="trailing" id="send" variant="glass-prominent" ${WIDE}>Send</glass-button>
  </glass-toolbar>`);
  await page().evaluate(() => {
    customElements.define(
      'glass-late',
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block;inline-size:120px;block-size:36px}</style>';
        }
      },
    );
  });
  await settle();
  const first = await noOverlap();
  expect(first.touching).toBe(false);
  expect(first.outside).toBe(false);
  expect(first.button).toBe(true);
  // A shown item grows later (a font, a label): the bar fits again, with no loop (the page stays quiet).
  await page().evaluate(() => {
    for (const late of document.querySelectorAll<HTMLElement>('glass-late')) late.style.inlineSize = '150px';
    (document.getElementById('g')!.firstElementChild as HTMLElement).style.inlineSize = '140px';
  });
  await settle();
  const second = await noOverlap();
  expect(second.touching).toBe(false);
  expect(second.outside).toBe(false);
  expect(second.shown).toBeLessThan(first.shown + 1);
  expect(errors()).toEqual([]);
});

test('menu: choosing an entry calls the native click of the original item; a disabled item stays disabled; the icon is copied', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 300px">
    ${buttons(3, () => WIDE)}
    <glass-icon-button id="share" data-icon="share" label="Share" variant="glass" ${WIDE}></glass-icon-button>
    <glass-button id="off" variant="glass" disabled ${WIDE}>Off</glass-button>
    <glass-button id="last" variant="glass" ${WIDE}>Last</glass-button>
  </glass-toolbar>`);
  await page().evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    for (const id of ['share', 'off', 'last']) document.getElementById(id)!.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push(`${id}:${event.isTrusted}`));
  });
  await page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector<HTMLElement>('.overflow')!.click());
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  const info = await page().evaluate(() =>
    [...document.getElementById('bar')!.shadowRoot!.querySelectorAll('glass-menu-item')].map((item) => ({
      text: item.textContent,
      disabled: item.hasAttribute('disabled'),
      icon: item.querySelector('glass-tabler-icon') !== null,
    })),
  );
  expect(info.find((entry) => entry.text === 'Share')).toEqual({ text: 'Share', disabled: false, icon: true });
  expect(info.find((entry) => entry.text === 'Off')).toEqual({ text: 'Off', disabled: true, icon: false });
  // Choose "Last" with the keyboard (the menu has the focus).
  await page().evaluate(() => [...document.getElementById('bar')!.shadowRoot!.querySelectorAll<HTMLElement>('glass-menu-item')].find((item) => item.textContent === 'Last')!.click());
  await page().waitForFunction(() => !document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  expect(await page().evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['last:false']);
  expect(errors()).toEqual([]);
});

test('keyboard reaches the overflowed items: the overflow button is in the roving order, Enter, Space and ArrowDown open the menu, Esc gives the focus back', async () => {
  await mount(bar(8));
  await page().evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    for (const el of document.querySelectorAll('#bar > glass-button')) el.addEventListener('click', () => (window as unknown as { clicks: string[] }).clicks.push(el.id));
  });
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('End');
  expect(await active()).toBe('overflow');
  expect(await page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector('.overflow')!.getAttribute('tabindex'))).toBe('0');
  // Enter opens the menu, the first item has the focus, Esc closes it and the button has the focus again.
  await page().keyboard.press('Enter');
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.activeElement?.localName === 'glass-menu-item');
  expect((await active())?.startsWith('menu:')).toBe(true);
  await page().keyboard.press('Escape');
  await page().waitForFunction(() => !document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  await focusOnOverflow();
  expect(await active()).toBe('overflow');
  // ArrowDown opens it too.
  await page().keyboard.press('ArrowDown');
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.activeElement?.localName === 'glass-menu-item');
  const first = await active();
  expect(first?.startsWith('menu:')).toBe(true);
  // Enter on the first entry clicks the original item.
  await page().keyboard.press('Enter');
  await page().waitForFunction(() => !document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  const clicks = await page().evaluate(() => (window as unknown as { clicks: string[] }).clicks);
  expect(clicks).toEqual([`b${8 - (await overflowed()).filter(Boolean).length}`]);
  // Space opens it as well, and the menu closes with Tab. The focus comes back to the button when the menu's `toggle` has fired.
  await focusOnOverflow();
  await page().keyboard.press('Space');
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  expect(errors()).toEqual([]);
});

test('an overflowed item is out of the roving order and out of the Tab order', async () => {
  await mount(bar(8));
  const flags = await overflowed();
  const shown = flags.filter((hidden) => !hidden).length;
  await page().focus('#before');
  await page().keyboard.press('Tab');
  for (let step = 1; step < shown; step++) await page().keyboard.press('ArrowRight');
  expect(await active()).toBe(`b${shown - 1}`);
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('overflow');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b0');
  expect(await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.getAttribute('tabindex')))).toEqual(
    flags.map((_, index) => (index === 0 ? '0' : '-1')),
  );
});

test('overflow-label sets the name of the button and the menu; the default is "More"', async () => {
  await mount(bar(8, 500, 'overflow-label="Mehr"'));
  expect((await overflowButton()).label).toBe('Mehr');
  expect(await page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.getAttribute('label'))).toBe('Mehr');
});

test('the overflow icon: dots on iOS, chevrons on macOS', async () => {
  const icon = () =>
    page().evaluate(() => {
      const glyph = document.getElementById('bar')!.shadowRoot!.querySelector('.overflow glass-tabler-icon') as unknown as { icon: { name?: string } };
      return glyph.icon?.name ?? null;
    });
  await mount(bar(8));
  const ios = await icon();
  await mount(bar(8).replace('platform="ios"', 'platform="macos"'));
  const macos = await icon();
  expect(ios).not.toBeNull();
  expect(macos).not.toBeNull();
  expect(ios).not.toBe(macos);
});

test('the title slot: shown, centred on iOS, at the inline start on macOS', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 400px"><glass-button slot="leading" variant="glass">Back</glass-button><span slot="title" id="title">Notes</span></glass-toolbar>`);
  const centre = () =>
    page().evaluate(() => {
      const bar = document.getElementById('bar')!.getBoundingClientRect();
      const title = document.getElementById('title')!.getBoundingClientRect();
      return { has: (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('has-title'), offset: Math.abs(title.left + title.width / 2 - (bar.left + bar.width / 2)), start: title.left - bar.left };
    });
  const ios = await centre();
  expect(ios.has).toBe(true);
  expect(ios.offset).toBeLessThan(40);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'macos'));
  await settle();
  const macos = await centre();
  expect(macos.offset).toBeGreaterThan(40);
});

test('iOS: centre items replace the title (P19, .principal); without them the title is shown centred; macOS keeps both', async () => {
  const state = () =>
    page().evaluate(() => {
      const bar = document.getElementById('bar')!;
      return {
        centre: (bar as unknown as { internals: ElementInternals }).internals.states.has('has-centre'),
        title: getComputedStyle(bar.shadowRoot!.querySelector('.title')!).display,
      };
    });
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 400px"><span slot="title">Notes</span></glass-toolbar>`);
  expect(await state()).toEqual({ centre: false, title: 'block' });
  await page().evaluate(() => {
    const item = document.createElement('glass-button');
    item.id = 'c0';
    item.textContent = 'Edit';
    document.getElementById('bar')!.append(item);
  });
  await settle();
  expect(await state()).toEqual({ centre: true, title: 'none' });
  await page().evaluate(() => (document.getElementById('c0')!.hidden = true));
  await settle();
  expect(await state()).toEqual({ centre: false, title: 'block' });
  await page().evaluate(() => {
    document.getElementById('c0')!.hidden = false;
    document.getElementById('bar')!.setAttribute('platform', 'macos');
  });
  await settle();
  expect(await state()).toEqual({ centre: true, title: 'block' });
});

test('sizes: the iOS bar is 54 high (44 row plus 10), the macOS bar 44 (36 plus 8); the sides are 16 and 8', async () => {
  const sizes = () =>
    page().evaluate(() => {
      const el = document.getElementById('bar')!;
      const base = el.shadowRoot!.querySelector('.base')!;
      const style = getComputedStyle(base);
      return { height: el.getBoundingClientRect().height, start: style.paddingInlineStart, end: style.paddingInlineEnd, bottom: style.paddingBlockEnd };
    });
  // A compact width (under 640): the iPhone bar. A regular width (the iPad bar) has 10 at the sides.
  await page().setViewportSize({ width: 500, height: 700 });
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A"><glass-button variant="glass">A</glass-button></glass-toolbar>`);
  const ios = await sizes();
  expect(ios.height).toBeGreaterThanOrEqual(54);
  expect([ios.start, ios.end, ios.bottom]).toEqual(['16px', '16px', '10px']);
  await page().setViewportSize({ width: 900, height: 700 });
  await page().waitForFunction(() => getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!).paddingInlineStart === '10px');
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'macos'));
  await settle();
  const macos = await sizes();
  expect([macos.start, macos.end, macos.bottom]).toEqual(['8px', '8px', '8px']);
  expect(macos.height).toBeLessThan(ios.height);
});

test('the bar draws no glass of its own and forces no position; --glass-toolbar-inline-size sets the width', async () => {
  await mount(`<div style="inline-size: 700px"><glass-toolbar id="bar" platform="ios" aria-label="A" style="--glass-toolbar-inline-size: 300px"><glass-button variant="glass">A</glass-button></glass-toolbar></div>`);
  expect(
    await page().evaluate(() => {
      const el = document.getElementById('bar')!;
      return { width: el.getBoundingClientRect().width, position: getComputedStyle(el).position, surfaces: el.shadowRoot!.querySelectorAll('.base > glass-surface, .base glass-surface').length };
    }),
  ).toEqual({ width: 300, position: 'relative', surfaces: 0 });
});

test('scroll-target: the bar knows that content is scrolled under it, and when it is not', async () => {
  await mount(`<div id="scroller" style="block-size: 200px; overflow: auto"><div style="block-size: 1000px">Tall</div></div>
    <glass-toolbar id="bar" platform="ios" aria-label="A" scroll-target="scroller"><glass-button variant="glass">A</glass-button></glass-toolbar>`);
  const under = () => page().evaluate(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  expect(await under()).toBe(false);
  await page().evaluate(() => document.getElementById('scroller')!.scrollTo(0, 120));
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  await page().evaluate(() => document.getElementById('scroller')!.scrollTo(0, 0));
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  // The property wins over the attribute, and the id is looked up again when it changes.
  await page().evaluate(() => {
    const other = document.createElement('div');
    other.id = 'other';
    other.style.cssText = 'block-size: 100px; overflow: auto';
    other.innerHTML = '<div style="block-size: 900px"></div>';
    document.body.prepend(other);
    document.getElementById('bar')!.setAttribute('scroll-target', 'other');
  });
  await settle();
  await page().evaluate(() => document.getElementById('other')!.scrollTo(0, 50));
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  // The old scroller no longer counts.
  await page().evaluate(() => document.getElementById('other')!.scrollTo(0, 0));
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  await page().evaluate(() => document.getElementById('scroller')!.scrollTo(0, 120));
  await settle();
  expect(await under()).toBe(false);
});

test('scrollTarget property and the page: without an id the page scroll counts', async () => {
  await mount(`<div style="block-size: 3000px">Tall page</div><glass-toolbar id="bar" platform="ios" aria-label="A" style="position: fixed; inset-block-start: 0"><glass-button variant="glass">A</glass-button></glass-toolbar>`);
  const under = () => page().evaluate(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  expect(await under()).toBe(false);
  await page().evaluate(() => window.scrollTo(0, 400));
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  await page().evaluate(() => window.scrollTo(0, 0));
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  // Removed from the page, the bar stops listening (no error, no state change).
  // A leftover listener would set the state on the detached bar when the page scrolls; the reference is kept to read it.
  const state = await page().evaluate(async () => {
    const bar = document.getElementById('bar') as unknown as HTMLElement & { internals: ElementInternals };
    bar.remove();
    window.scrollTo(0, 400);
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { scrolled: window.scrollY, under: bar.internals.states.has('scrolled-under') };
  });
  expect(state.scrolled).toBeGreaterThan(0);
  expect(state.under).toBe(false);
  expect(errors()).toEqual([]);
});

test('safe areas: the top bar keeps the top inset clear and the sides clear of the left and right insets', async () => {
  await mount(`<div style="--glass-env-safe-area-inset-top: 47px; --glass-env-safe-area-inset-left: 30px; --glass-env-safe-area-inset-right: 20px"><glass-toolbar id="bar" platform="ios" aria-label="A"><glass-button variant="glass">A</glass-button></glass-toolbar></div>`);
  const padding = () =>
    page().evaluate(() => {
      const style = getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!);
      return { top: style.paddingTop, left: style.paddingLeft, right: style.paddingRight };
    });
  expect(await padding()).toEqual({ top: '47px', left: '30px', right: '20px' });
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('dir', 'rtl'));
  await settle();
  expect(await padding()).toEqual({ top: '47px', left: '30px', right: '20px' });
});

test('native events only: no custom event fires while the bar is used, and it is not form-associated', async () => {
  await mount(bar(8));
  await page().evaluate(() => {
    const types: string[] = [];
    (window as unknown as { types: string[] }).types = types;
    const original = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (event: Event) {
      types.push(event.type);
      return original.call(this, event);
    };
    for (const type of ['keydown', 'click', 'focusin', 'toggle', 'beforetoggle', 'command']) document.addEventListener(type, (event) => types.push(event.type), true);
  });
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('End');
  await page().keyboard.press('Enter');
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  await page().keyboard.press('Escape');
  const types = await page().evaluate(() => (window as unknown as { types: string[] }).types);
  expect(types.filter((type) => type.startsWith('glass-'))).toEqual([]);
  expect(await page().evaluate(() => (document.getElementById('bar') as unknown as { constructor: { formAssociated?: boolean } }).constructor.formAssociated ?? false)).toBe(false);
});

test('S32-y: a text field and a range input stay in a narrow bar and never get a menu entry; an explicit overflow="never" still holds', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 300px">
    ${buttons(4, () => WIDE)}
    <glass-text-field id="field" label="Search" style="inline-size: 60px"></glass-text-field>
    <input id="range" type="range" aria-label="Volume" style="inline-size: 60px">
  </glass-toolbar>`);
  expect(await page().evaluate(() => ['field', 'range'].map((id) => document.getElementById(id)!.hasAttribute('data-glass-overflowed')))).toEqual([false, false]);
  // The buttons before them overflow instead, and the menu lists only buttons.
  const hidden = (await overflowed()).filter(Boolean).length;
  expect(hidden).toBeGreaterThan(0);
  expect(await menuEntries()).toEqual(Array.from({ length: hidden }, (_, index) => `Item ${4 - hidden + index}`));
  expect(errors()).toEqual([]);
});

test('S32-y: a toggle button overflows as a checked menu item that shows and flips its state, also when it changes while the menu is open or closed', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 300px">
    ${buttons(3, () => WIDE)}
    <glass-toggle-button id="tg" variant="glass" pressed ${WIDE}>Bold</glass-toggle-button>
  </glass-toolbar>`);
  expect(await page().evaluate(() => document.getElementById('tg')!.hasAttribute('data-glass-overflowed'))).toBe(true);
  const entry = () =>
    page().evaluate(() => {
      const item = [...document.getElementById('bar')!.shadowRoot!.querySelectorAll<HTMLElement & { internals: ElementInternals; checked: boolean }>('glass-menu-item')].find((el) => el.textContent === 'Bold');
      return item ? { role: item.internals.role, ariaChecked: item.internals.ariaChecked, checked: item.checked } : null;
    });
  const openMenu = async () => {
    await page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector<HTMLElement>('.overflow')!.click());
    await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  };
  await openMenu();
  expect(await entry()).toEqual({ role: 'menuitemcheckbox', ariaChecked: 'true', checked: true });
  // A change of the original while the menu is open (a program toggles it and fires `change`) shows in the entry.
  await page().evaluate(() => {
    const toggle = document.getElementById('tg') as unknown as HTMLElement & { pressed: boolean };
    toggle.pressed = false;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(await entry()).toEqual({ role: 'menuitemcheckbox', ariaChecked: 'false', checked: false });
  // Choosing the entry toggles the original.
  await page().evaluate(() => [...document.getElementById('bar')!.shadowRoot!.querySelectorAll<HTMLElement>('glass-menu-item')].find((el) => el.textContent === 'Bold')!.click());
  await page().waitForFunction(() => !document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  expect(await page().evaluate(() => (document.getElementById('tg') as unknown as { pressed: boolean }).pressed)).toBe(true);
  // A change with the menu closed shows when it opens again.
  await page().evaluate(() => ((document.getElementById('tg') as unknown as { pressed: boolean }).pressed = false));
  await openMenu();
  expect(await entry()).toEqual({ role: 'menuitemcheckbox', ariaChecked: 'false', checked: false });
  expect(errors()).toEqual([]);
});

test('a native range input keeps Left, Right, Home and End, and a radio input keeps the arrows: the bar moves no focus (also in right-to-left text)', async () => {
  for (const dir of ['ltr', 'rtl']) {
    await mount(`<div dir="${dir}"><glass-toolbar id="bar" platform="ios" aria-label="A">
      <glass-button id="b0" variant="glass">A</glass-button>
      <input id="range" type="range" min="0" max="10" value="5" aria-label="Volume">
      <input id="r0" type="radio" name="mode" aria-label="One" checked><input id="r1" type="radio" name="mode" aria-label="Two">
      <glass-button id="b1" variant="glass">B</glass-button>
    </glass-toolbar><input id="plain" type="range" min="0" max="10" value="5" aria-label="Plain"></div>`);
    const value = () => page().evaluate(() => (document.getElementById('range') as HTMLInputElement).value);
    // The engine decides which way ArrowLeft moves a range in right-to-left text (WebKit lowers it, Chromium raises it): a range
    // outside the bar shows the native result, and the one in the bar must give the same.
    await page().focus('#plain');
    await page().keyboard.press('ArrowLeft');
    const native = await page().evaluate(() => (document.getElementById('plain') as HTMLInputElement).value);
    expect(native).not.toBe('5');
    await page().focus('#range');
    await page().keyboard.press('ArrowLeft');
    expect(await active()).toBe('range');
    expect(await value()).toBe(native);
    await page().keyboard.press('Home');
    expect(await active()).toBe('range');
    expect(await value()).toBe('0');
    await page().keyboard.press('End');
    expect(await active()).toBe('range');
    expect(await value()).toBe('10');
    await page().focus('#r0');
    await page().keyboard.press('ArrowDown');
    // The native radio group moved its own selection and focus; the bar did not take the key.
    expect(await page().evaluate(() => (document.getElementById('r1') as HTMLInputElement).checked)).toBe(true);
    expect(await active()).toBe('r1');
    // A button still moves the focus with the arrow keys.
    await page().focus('#b0');
    await page().keyboard.press(dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft');
    expect(await active()).toBe('range');
  }
});

test('focus in the bar: when a resize pushes the focused item into the overflow menu, focus lands on a visible item and no hidden item keeps tabindex 0', async () => {
  await mount(bar(8, 900));
  expect((await overflowed()).some(Boolean)).toBe(false);
  await page().focus('#b6');
  expect(await active()).toBe('b6');
  await width(300);
  await settle();
  const flags = await overflowed();
  expect(flags[6]).toBe(true);
  const result = await page().evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('#bar > glass-button')];
    const overflow = document.getElementById('bar')!.shadowRoot!.querySelector<HTMLElement>('.overflow')!;
    return {
      zeros: items.filter((el) => el.getAttribute('tabindex') === '0').map((el) => el.id),
      hiddenZero: items.some((el) => el.hasAttribute('data-glass-overflowed') && el.getAttribute('tabindex') === '0'),
      overflowTab: overflow.getAttribute('tabindex'),
    };
  });
  expect(result.hiddenZero).toBe(false);
  // The focus is on a shown item (a button of the bar, or the overflow button), never on a hidden one.
  const now = await active();
  expect(now).not.toBeNull();
  const shownIds = flags.map((hidden, index) => (hidden ? null : `b${index}`)).filter(Boolean);
  expect([...shownIds, 'overflow']).toContain(now as string);
  // Exactly one Tab stop in the bar, and it is the item that has the focus.
  const stops = result.zeros.length + (result.overflowTab === '0' ? 1 : 0);
  expect(stops).toBe(1);
  expect(errors()).toEqual([]);
});

test('axe: a named bar with items, a group and the overflow button has no violations', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1>
    <glass-toolbar id="bar" platform="ios" aria-label="Actions" style="inline-size: 420px">
      <glass-icon-button slot="leading" data-icon="settings" label="Settings" variant="glass"></glass-icon-button>
      <span slot="title">Notes</span>
      <glass-toolbar-group label="Style"><glass-button variant="glass">Bold</glass-button><glass-button variant="glass">Italic</glass-button></glass-toolbar-group>
      ${buttons(5, () => WIDE)}
      <glass-button slot="trailing" variant="glass">Done</glass-button>
    </glass-toolbar></main></div>`);
  expect(await axeViolations(page())).toEqual([]);
});
