// glass-window-toolbar (S32 C5-03): role and name, the three looks (unified, compact, expanded), the room for the window controls from
// the titlebar insets, the drag region (CSS and the Tauri attribute, `drag-region="none"`), the inactive window (the tertiary title,
// no tint) and the dim only under the global setting, the roving keys it shares with the toolbar base, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { buttons, toolbarHarness } from './toolbar-harness';

const { test, mount, settle, page, errors, warnings } = toolbarHarness();
const engineName = process.env.BROWSER ?? 'chromium';

const WIDE = 'style="inline-size: 80px"';

const bar = (attrs = '', style = 'inline-size: 600px') =>
  `<glass-window-toolbar id="bar" platform="macos" aria-label="Window" style="${style}" ${attrs}>
    <glass-button id="lead" slot="leading" variant="glass" ${WIDE}>Sidebar</glass-button>
    <span slot="title" id="title">Documents</span>
    ${buttons(2, () => WIDE)}
    <glass-button id="trail" slot="trailing" variant="glass" ${WIDE}>Share</glass-button>
  </glass-window-toolbar>`;

const height = () => page().evaluate(() => document.getElementById('bar')!.getBoundingClientRect().height);

const states = () =>
  page().evaluate(() => {
    const set = (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states;
    return { inactive: set.has('window-inactive'), dim: set.has('window-inactive-dim') };
  });

/** Pretends the window lost (or got back) its focus: the window state reads `document.hasFocus()` at the blur and focus events. */
const setWindowActive = (active: boolean) =>
  page().evaluate((on) => {
    document.hasFocus = () => on;
    window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
  }, active);

test('role and name: a horizontal toolbar named by aria-label', async () => {
  await mount(bar());
  expect(
    await page().evaluate(() => {
      const el = document.getElementById('bar') as unknown as { internals: ElementInternals } & HTMLElement;
      return { role: el.internals.role, orientation: el.internals.ariaOrientation, attribute: el.getAttribute('role'), label: el.getAttribute('aria-label') };
    }),
  ).toEqual({ role: 'toolbar', orientation: 'horizontal', attribute: null, label: 'Window' });
  expect(errors()).toEqual([]);
});

test('toolbar-style: unified is 52 high (the default), compact 38, expanded a 31 title row over a 44 toolbar row', async () => {
  await mount(bar());
  expect(await page().evaluate(() => document.getElementById('bar')!.getAttribute('toolbar-style'))).toBe('unified');
  expect(await height()).toBe(52);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('toolbar-style', 'compact'));
  await settle();
  expect(await height()).toBe(38);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('toolbar-style', 'expanded'));
  await settle();
  expect(await height()).toBe(31 + 44);
  // The title has its own row above the items.
  const rows = await page().evaluate(() => {
    const title = document.getElementById('title')!.getBoundingClientRect();
    const lead = document.getElementById('lead')!.getBoundingClientRect();
    return { titleBottom: title.bottom, leadTop: lead.top };
  });
  expect(rows.titleBottom).toBeLessThanOrEqual(rows.leadTop + 1);
  expect(errors()).toEqual([]);
});

test('an invalid toolbar-style warns and shows as unified', async () => {
  await mount(bar('toolbar-style="huge"'));
  expect(await height()).toBe(52);
  expect(warnings().some((text) => text.includes('toolbar-style'))).toBe(true);
});

test('the title is at the inline start after the leading items, in every look but expanded', async () => {
  await mount(bar());
  const order = () =>
    page().evaluate(() => {
      const [lead, title, first] = ['lead', 'title', 'b0'].map((id) => document.getElementById(id)!.getBoundingClientRect());
      return lead!.right <= title!.left + 1 && title!.right <= first!.left + 1;
    });
  expect(await order()).toBe(true);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'ios'));
  await settle();
  expect(await order()).toBe(true);
});

test('room for the window controls comes from the titlebar insets; without insets nothing is reserved', async () => {
  const padding = () =>
    page().evaluate(() => {
      const style = getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!);
      return { start: style.paddingInlineStart, end: style.paddingInlineEnd };
    });
  await mount(bar());
  expect(await padding()).toEqual({ start: '8px', end: '8px' });
  expect(await height()).toBe(52);
  await mount(`<div style="--glass-env-titlebar-area-x: 78px; --glass-env-titlebar-area-height: 60px">${bar()}</div>`);
  expect(await padding()).toEqual({ start: '78px', end: '8px' });
  // The bar is at least as high as the titlebar area, and its own height otherwise: no number of the bar is a titlebar height.
  expect(await height()).toBe(60);
  // The window controls stay at the left in right-to-left text: the room is reserved at the end.
  await mount(`<div dir="rtl" style="--glass-env-titlebar-area-x: 78px">${bar()}</div>`);
  expect(await padding()).toEqual({ start: '8px', end: '78px' });
});

test('drag region: the box of the bar is a drag region, slotted items and the overflow button are not, and the host has the Tauri attribute', async () => {
  await mount(bar());
  expect(await page().evaluate(() => document.getElementById('bar')!.hasAttribute('data-tauri-drag-region'))).toBe(true);
  if (engineName === 'chromium') {
    const regions = await page().evaluate(() => {
      const base = document.getElementById('bar')!.shadowRoot!.querySelector('.base')!;
      const overflow = document.getElementById('bar')!.shadowRoot!.querySelector('.overflow')!;
      const region = (el: Element) => getComputedStyle(el).getPropertyValue('app-region') || getComputedStyle(el).getPropertyValue('-webkit-app-region');
      return { base: region(base), overflow: region(overflow), items: ['lead', 'b0', 'b1', 'trail'].map((id) => region(document.getElementById(id)!)) };
    });
    expect(regions).toEqual({ base: 'drag', overflow: 'no-drag', items: ['no-drag', 'no-drag', 'no-drag', 'no-drag'] });
  }
  // A press on the empty area of the bar reaches the host as its own target (it drags the window); a press on an item stays the item's.
  await page().evaluate(() => {
    (window as unknown as { targets: string[] }).targets = [];
    document.addEventListener('click', (event) => (window as unknown as { targets: string[] }).targets.push((event.target as HTMLElement).id || (event.target as HTMLElement).localName), true);
  });
  const box = await page().evaluate(() => {
    // The items are centred in their cell: its inline start is empty.
    const rect = document.getElementById('bar')!.shadowRoot!.querySelector('.items')!.getBoundingClientRect();
    return { x: rect.left + 4, y: rect.top + rect.height / 2 };
  });
  await page().mouse.click(box.x, box.y);
  await page().click('#lead');
  expect(await page().evaluate(() => (window as unknown as { targets: string[] }).targets)).toEqual(['bar', 'lead']);
});

test('the title stays in the drag region: only the items and the overflow button opt out', async () => {
  await mount(bar());
  if (engineName !== 'chromium') return;
  const region = await page().evaluate(() => {
    const style = getComputedStyle(document.getElementById('title')!);
    return style.getPropertyValue('app-region') || style.getPropertyValue('-webkit-app-region');
  });
  // The title is no item: it is not set to no-drag, so the area under it drags the window (the box's `drag` applies).
  expect(region).not.toBe('no-drag');
});

test('items are 36 high (24 in the compact style); the title slot is not sized as an item', async () => {
  await mount(bar());
  const heights = () =>
    page().evaluate(() => ({
      lead: document.getElementById('lead')!.getBoundingClientRect().height,
      centre: document.getElementById('b0')!.getBoundingClientRect().height,
      trail: document.getElementById('trail')!.getBoundingClientRect().height,
      control: getComputedStyle(document.getElementById('title')!).getPropertyValue('--glass-size-control-height'),
    }));
  const unified = await heights();
  expect([unified.lead, unified.centre, unified.trail]).toEqual([36, 36, 36]);
  // The title keeps whatever the page gives it: the bar's item height is not set on it.
  expect(unified.control).not.toBe('36px');
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('toolbar-style', 'compact'));
  await settle();
  const compact = await heights();
  expect([compact.lead, compact.centre, compact.trail]).toEqual([24, 24, 24]);
  expect(errors()).toEqual([]);
});

test('buttons in a slotted toolbar group are 36 high too (24 in the compact style)', async () => {
  await mount(
    `<glass-window-toolbar id="bar" platform="macos" aria-label="Window" style="inline-size: 600px">
      <glass-toolbar-group id="group" label="Text style">
        <glass-button id="g0" variant="glass" ${WIDE}>Bold</glass-button>
        <glass-button id="g1" variant="glass" ${WIDE}>Italic</glass-button>
      </glass-toolbar-group>
    </glass-window-toolbar>`,
  );
  const heights = () => page().evaluate(() => ['g0', 'g1'].map((id) => document.getElementById(id)!.getBoundingClientRect().height));
  expect(await heights()).toEqual([36, 36]);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('toolbar-style', 'compact'));
  await settle();
  expect(await heights()).toEqual([24, 24]);
  expect(errors()).toEqual([]);
});

test('a press on the overflow button or its menu does not reach the host (no window drag); the empty bar area does', async () => {
  await mount(
    `<glass-window-toolbar id="bar" platform="macos" aria-label="Window" style="inline-size: 420px">
      <glass-button id="lead" slot="leading" variant="glass" ${WIDE}>Sidebar</glass-button>${buttons(8, () => WIDE)}
    </glass-window-toolbar>`,
  );
  await page().evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    document.addEventListener('mousedown', (event) => seen.push((event.target as HTMLElement).id || (event.target as HTMLElement).localName));
  });
  const seen = () => page().evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));
  const press = async (selector: string) => {
    const box = (await page().locator(selector).first().boundingBox())!;
    await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page().mouse.down();
    await page().mouse.up();
  };
  // The overflow button: nothing reaches the document, and its click still opens the menu.
  await press('#bar .overflow');
  expect(await seen()).toEqual([]);
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  // The menu: a press on an entry stays inside.
  const entry = (await page().locator('#bar glass-menu-item').first().boundingBox())!;
  await page().mouse.move(entry.x + 4, entry.y + entry.height / 2);
  await page().mouse.down();
  expect(await seen()).toEqual([]);
  await page().mouse.up();
  await settle();
  // A press on an item keeps its own target, and the empty area of the bar (retargeted to the host) is seen.
  await press('#lead');
  expect(await seen()).toEqual(['lead']);
  const empty = await page().evaluate(() => {
    const rect = document.getElementById('bar')!.getBoundingClientRect();
    return { x: rect.left + 2, y: rect.top + 2 };
  });
  await page().mouse.move(empty.x, empty.y);
  await page().mouse.down();
  await page().mouse.up();
  expect(await seen()).toEqual(['bar']);
  expect(errors()).toEqual([]);
});

test('drag region: a slotted title element has the Tauri attribute too; it loses it when it leaves the slot, with drag-region="none" and when the bar disconnects', async () => {
  const marked = () => page().evaluate(() => ['title', 'other'].map((id) => document.getElementById(id)?.hasAttribute('data-tauri-drag-region') ?? null));
  await mount(bar());
  // The item in the leading slot is not a title: its own press stays a button press.
  expect(await marked()).toEqual([true, null]);
  expect(await page().evaluate(() => document.getElementById('lead')!.hasAttribute('data-tauri-drag-region'))).toBe(false);
  // A title added later gets it; a title moved to another slot loses it.
  await page().evaluate(() => {
    const other = document.createElement('b');
    other.id = 'other';
    other.slot = 'title';
    document.getElementById('bar')!.append(other);
  });
  await settle();
  expect(await marked()).toEqual([true, true]);
  await page().evaluate(() => document.getElementById('other')!.removeAttribute('slot'));
  await settle();
  expect(await marked()).toEqual([true, false]);
  // `drag-region="none"` removes it and back to `auto` sets it again.
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('drag-region', 'none'));
  await settle();
  expect((await marked())[0]).toBe(false);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('drag-region', 'auto'));
  await settle();
  expect((await marked())[0]).toBe(true);
  // Disconnected, the title is left as it was before the bar (no attribute).
  expect(
    await page().evaluate(() => {
      const title = document.getElementById('title')!;
      document.getElementById('bar')!.remove();
      return title.hasAttribute('data-tauri-drag-region');
    }),
  ).toBe(false);
  expect(errors()).toEqual([]);
});

test('drag-region="none" turns the drag region off: no Tauri attribute, no app-region on the box; it can change at run time', async () => {
  await mount(bar('drag-region="none"'));
  expect(await page().evaluate(() => document.getElementById('bar')!.hasAttribute('data-tauri-drag-region'))).toBe(false);
  if (engineName === 'chromium') {
    expect(await page().evaluate(() => getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!).getPropertyValue('app-region'))).toBe('no-drag');
  }
  await page().evaluate(() => document.getElementById('bar')!.removeAttribute('drag-region'));
  await settle();
  expect(await page().evaluate(() => document.getElementById('bar')!.hasAttribute('data-tauri-drag-region'))).toBe(true);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('drag-region', 'none'));
  await settle();
  expect(await page().evaluate(() => document.getElementById('bar')!.hasAttribute('data-tauri-drag-region'))).toBe(false);
});

test('inactive window: the title takes the tertiary label colour and the items lose their tint; nothing is dimmed without the setting', async () => {
  await mount(bar());
  const look = () =>
    page().evaluate(() => {
      const bar = document.getElementById('bar')!;
      return {
        title: getComputedStyle(document.getElementById('title')!).color,
        accent: getComputedStyle(document.getElementById('lead')!).getPropertyValue('--glass-color-accent').trim(),
        opacity: getComputedStyle(bar.shadowRoot!.querySelector('.base')!).opacity,
      };
    });
  const active = await look();
  expect(await states()).toEqual({ inactive: false, dim: false });
  await setWindowActive(false);
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('window-inactive'));
  const inactive = await look();
  expect(await states()).toEqual({ inactive: true, dim: false });
  expect(inactive.title).not.toBe(active.title);
  expect(inactive.accent).not.toBe(active.accent);
  expect(inactive.opacity).toBe('1');
  // Back to active: the look returns.
  await setWindowActive(true);
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('window-inactive'));
  expect(await look()).toEqual(active);
});

test('windowInactiveDim: only with the global setting is the whole bar dimmed while the window is inactive', async () => {
  await mount(bar());
  const opacity = () => page().evaluate(() => getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!).opacity);
  await page().evaluate(() => window.glassToolbar.configure({ windowInactiveDim: true }));
  await setWindowActive(false);
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('window-inactive-dim'));
  expect(await states()).toEqual({ inactive: true, dim: true });
  expect(Number(await opacity())).toBeLessThan(1);
  await setWindowActive(true);
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('window-inactive-dim'));
  expect(await opacity()).toBe('1');
  expect(errors()).toEqual([]);
});

test('roving focus and overflow work as in the toolbar: leading, centre, the overflow button, trailing', async () => {
  await mount(bar('', 'inline-size: 330px'));
  const flags = await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button:not([slot])')].map((el) => el.hasAttribute('data-glass-overflowed')));
  expect(flags.some(Boolean)).toBe(true);
  const current = () =>
    page().evaluate(() => {
      const inside = document.getElementById('bar')!.shadowRoot!.activeElement;
      return inside?.classList.contains('overflow') ? 'overflow' : document.activeElement?.id;
    });
  await page().focus('#lead');
  const seen: (string | undefined | null)[] = ['lead'];
  for (let step = 0; step < 6 && seen.at(-1) !== 'trail'; step++) {
    await page().keyboard.press('ArrowRight');
    seen.push(await current());
  }
  // Leading first, then the centre items that are still shown, then the overflow button, then the trailing item.
  expect(seen[0]).toBe('lead');
  expect(seen.slice(-2)).toEqual(['overflow', 'trail']);
  expect(seen.slice(1, -2).every((id) => id?.startsWith('b'))).toBe(true);
});

test('axe: a named window toolbar has no violations', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1>${bar()}</main></div>`);
  expect(await axeViolations(page())).toEqual([]);
});
