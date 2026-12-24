// glass-menu (S10): statics, the menu role and its name, the items it owns, the surface (level, radius), the submenu setup,
// the checkmark column state, opening from a commandfor button, no sheet in a narrow window, and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { menuHarness, menuMarkup } from './menu-harness';

const harness = menuHarness();
const { test, mount } = harness;
const page = () => harness.page();

interface MenuLike extends HTMLElement {
  updateComplete: Promise<unknown>;
  presentation: string;
}

const ITEMS = `
  <glass-menu-section label="Edit">
    <glass-menu-item id="copy" shortcut="mod+c">Copy</glass-menu-item>
    <glass-menu-item id="paste">Paste</glass-menu-item>
  </glass-menu-section>
  <glass-menu-section>
    <glass-menu-item id="more">More<glass-menu id="sm" slot="submenu" label="More"><glass-menu-item id="inner">Inner</glass-menu-item></glass-menu></glass-menu-item>
    <glass-menu-item id="delete" destructive>Delete</glass-menu-item>
  </glass-menu-section>`;

test('statics: no arrow, never a sheet, auto popover, glass, level regular, items registered as dependencies', async () => {
  await mount('');
  const statics = await page().evaluate(() => {
    const { GlassMenu, GlassMenuItem, GlassMenuSection } = window.glassMenuComponent;
    const menu = GlassMenu as unknown as Record<string, unknown> & { dependencies: unknown[] };
    return {
      tagName: menu.tagName,
      arrow: menu.arrow,
      sheetInCompact: menu.sheetInCompact,
      popoverMode: menu.popoverMode,
      glass: menu.glass,
      level: menu.defaultGlassLevel,
      depends: [GlassMenuItem, GlassMenuSection].every((dependency) => menu.dependencies.includes(dependency)),
    };
  });
  expect(statics).toEqual({ tagName: 'glass-menu', arrow: false, sheetInCompact: false, popoverMode: 'auto', glass: true, level: 'regular', depends: true });
});

test('the host is a popover, the panel is a role=menu with its name and a vertical orientation, and the surface is a regular glass with the menu radius', async () => {
  await mount(menuMarkup(ITEMS));
  const result = await page().evaluate(() => {
    const menu = document.getElementById('m') as MenuLike;
    const box = menu.shadowRoot!.querySelector('[part=menu]')!;
    const surface = menu.shadowRoot!.querySelector('glass-surface') as HTMLElement & { glassLevel?: string; radius?: string };
    return {
      popover: menu.getAttribute('popover'),
      role: box.getAttribute('role'),
      label: box.getAttribute('aria-label'),
      orientation: box.getAttribute('aria-orientation'),
      level: surface.glassLevel,
      radius: surface.radius,
      arrow: menu.matches(':state(arrow)'),
    };
  });
  expect(result).toEqual({ popover: 'auto', role: 'menu', label: 'Actions', orientation: 'vertical', level: 'regular', radius: 'menu', arrow: false });
});

test('without a label the invoker names the menu, and a submenu is named by its parent item', async () => {
  await mount(menuMarkup(ITEMS.replace('label="More"', '')).replace('label="Actions"', ''));
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  const names = await page().evaluate(async () => {
    const menu = document.getElementById('m') as MenuLike;
    await menu.updateComplete;
    const box = menu.shadowRoot!.querySelector('[part=menu]') as HTMLElement;
    const labelledBy = box.ariaLabelledByElements?.map((element) => element.id) ?? [];
    return { labelledBy, label: box.getAttribute('aria-label') };
  });
  expect(names.label).toBeNull();
  expect(names.labelledBy).toEqual(['inv']);
  // The submenu is named by its parent item.
  await page().click('#more');
  await page().waitForFunction(() => document.getElementById('sm')!.matches(':popover-open'));
  const sub = await page().evaluate(async () => {
    const submenu = document.getElementById('sm') as MenuLike;
    await submenu.updateComplete;
    const box = submenu.shadowRoot!.querySelector('[part=menu]') as HTMLElement;
    return { labelledBy: box.ariaLabelledByElements?.map((element) => element.id) ?? [], label: box.getAttribute('aria-label') };
  });
  expect(sub).toEqual({ labelledBy: ['more'], label: null });
});

/** The ids that name the menu `m` now (after its next render). */
const namedBy = (): Promise<string[]> =>
  page().evaluate(async () => {
    const menu = document.getElementById('m') as MenuLike;
    await menu.updateComplete;
    return (menu.shadowRoot!.querySelector('[part=menu]') as HTMLElement).ariaLabelledByElements?.map((element) => element.id) ?? [];
  });

test('showPopover({ source }) names the menu by the source, also where ToggleEvent.source is missing (the layer keeps the call source)', async () => {
  await mount(menuMarkup(ITEMS).replace('label="Actions"', ''));
  // Hide the event's own `source`, as the oldest browsers of the floor do: only the option of the call is left.
  await page().evaluate(() => {
    Object.defineProperty(ToggleEvent.prototype, 'source', { configurable: true, get: () => null });
    (document.getElementById('m') as HTMLElement & { showPopover(options: { source: HTMLElement }): void }).showPopover({ source: document.getElementById('before')! });
  });
  expect(await namedBy()).toEqual(['before']);
});

test('a command that does not open the menu leaves no invoker: a later script call has none', async () => {
  await mount(menuMarkup(ITEMS).replace('label="Actions"', '') + '<button id="custom" commandfor="m" command="--x">x</button><button id="hide" commandfor="m" command="hide-popover">h</button>');
  await page().click('#custom');
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await namedBy()).toEqual([]);
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).hidePopover());
  await page().click('#hide');
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await namedBy()).toEqual([]);
});

test('static markup on the page before define: no item throws, the menu finds its items and its toggle state', async () => {
  const errors: string[] = [];
  page().on('pageerror', (error) => errors.push(error.message));
  await page().evaluate((html) => {
    document.title = 'Menu';
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;
  }, menuMarkup(`<glass-menu-item id="a">A</glass-menu-item><glass-menu-item id="b" type="checkbox" checked>B</glass-menu-item><glass-menu-item id="c">C</glass-menu-item>`));
  await page().evaluate(async () => {
    window.glassMenuComponent.defineAll();
    await Promise.all([...document.querySelectorAll('glass-menu, glass-menu-item')].map((element) => (element as MenuLike).updateComplete));
  });
  expect(errors).toEqual([]);
  const result = await page().evaluate(() => ({
    toggle: document.getElementById('m')!.matches(':state(has-toggle)'),
    // The roving tabindex: exactly one item is a Tab stop.
    stops: ['a', 'b', 'c'].filter((id) => document.getElementById(id)!.tabIndex === 0).length,
  }));
  expect(result).toEqual({ toggle: true, stops: 1 });
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  await page().waitForFunction(() => document.activeElement?.id === 'a');
});

test('a submenu without toggle items has no checkmark column, also inside a macOS menu that has one', async () => {
  await mount(
    menuMarkup(
      `<glass-menu-item id="t" type="checkbox" checked>Toggle</glass-menu-item>
       <glass-menu-item id="more">More<glass-menu id="sm" slot="submenu" label="More"><glass-menu-item id="inner">Inner</glass-menu-item></glass-menu></glass-menu-item>`,
      'macos',
    ),
  );
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  await page().click('#more');
  await page().waitForFunction(() => document.getElementById('sm')!.matches(':popover-open'));
  const column = await page().evaluate(() => {
    const display = (id: string) => getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector('.check')!).display;
    return { parent: display('t'), submenu: display('inner') };
  });
  expect(column).toEqual({ parent: 'flex', submenu: 'none' });
});

test('the items of the menu are the ones in it and in its sections, not the ones of a submenu', async () => {
  await mount(menuMarkup(ITEMS));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const tabs = await page().evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    // One Tab stop in the menu (roving tabindex); the submenu's item is not part of it.
    return ['copy', 'paste', 'more', 'delete', 'inner'].map((id) => document.getElementById(id)!.tabIndex);
  });
  expect(tabs.slice(0, 4).filter((index) => index === 0)).toHaveLength(1);
  expect(tabs.slice(0, 4).filter((index) => index === -1)).toHaveLength(3);
});

test('a submenu is a submenu: it has the submenu state, opens at the end side and ignores placement', async () => {
  await mount(menuMarkup(ITEMS));
  const result = await page().evaluate(() => {
    const sub = document.getElementById('sm') as HTMLElement & { placement: string };
    sub.placement = 'top';
    return { state: sub.matches(':state(submenu)'), root: document.getElementById('m')!.matches(':state(submenu)') };
  });
  expect(result).toEqual({ state: true, root: false });
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  await page().click('#more');
  await page().waitForFunction(() => document.getElementById('sm')!.matches(':popover-open'));
  expect(await page().evaluate(() => document.getElementById('sm')!.getAttribute('data-glass-placement'))).toBe('end');
});

test('the checkmark column state follows the toggle items of the menu', async () => {
  await mount(menuMarkup('<glass-menu-item id="a">A</glass-menu-item>'));
  const result = await page().evaluate(async () => {
    const menu = document.getElementById('m') as MenuLike;
    const before = menu.matches(':state(has-toggle)');
    const item = document.getElementById('a') as HTMLElement & { type: string; updateComplete: Promise<unknown> };
    item.type = 'checkbox';
    await item.updateComplete;
    const during = menu.matches(':state(has-toggle)');
    item.type = 'action';
    await item.updateComplete;
    return { before, during, after: menu.matches(':state(has-toggle)') };
  });
  expect(result).toEqual({ before: false, during: true, after: false });
});

test('platform set on the menu after render reaches its items, sections and submenus', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  const result = await page().evaluate(async () => {
    const menu = document.getElementById('m') as MenuLike;
    const ids = ['copy', 'sm', 'inner'];
    const states = () => [...ids, 'm'].map((id) => document.getElementById(id)!.matches(':state(platform-ios)'));
    const section = document.querySelector('glass-menu-section') as HTMLElement & { updateComplete: Promise<unknown> };
    const before = { elements: states(), section: section.matches(':state(platform-ios)') };
    menu.setAttribute('platform', 'ios');
    await menu.updateComplete;
    await Promise.all([...ids, 'm'].map((id) => (document.getElementById(id) as MenuLike).updateComplete));
    await section.updateComplete;
    return { before, after: { elements: states(), section: section.matches(':state(platform-ios)') } };
  });
  expect(result.before).toEqual({ elements: [false, false, false, false], section: false });
  expect(result.after).toEqual({ elements: [true, true, true, true], section: true });
});

test('a menu that gets slot="submenu" after it is in its item becomes that item\'s submenu, and stops when the slot is removed', async () => {
  await mount(menuMarkup('<glass-menu-item id="more">More<glass-menu id="sm" label="More"><glass-menu-item id="inner">Inner</glass-menu-item></glass-menu></glass-menu-item>'));
  const result = await page().evaluate(async () => {
    const wait = () => new Promise((resolve) => setTimeout(resolve, 50));
    const sub = document.getElementById('sm') as MenuLike;
    const item = document.getElementById('more') as MenuLike & { _submenu: HTMLElement | null; internals: ElementInternals };
    await wait();
    const before = { state: sub.matches(':state(submenu)'), haspopup: item.internals.ariaHasPopup };
    sub.setAttribute('slot', 'submenu');
    await wait();
    const during = { state: sub.matches(':state(submenu)'), haspopup: item.internals.ariaHasPopup };
    item.click();
    await wait();
    const open = sub.matches(':popover-open');
    const placement = sub.getAttribute('data-glass-placement');
    sub.hidePopover();
    sub.removeAttribute('slot');
    await wait();
    return { before, during, open, placement, after: sub.matches(':state(submenu)') };
  });
  expect(result.before).toEqual({ state: false, haspopup: null });
  expect(result.during).toEqual({ state: true, haspopup: 'menu' });
  expect(result.open).toBe(true);
  expect(result.placement).toBe('end');
  expect(result.after).toBe(false);
});

test('a narrow window does not make a menu a sheet', async () => {
  await mount(menuMarkup(ITEMS));
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  expect(await page().evaluate(() => (document.getElementById('m') as MenuLike).presentation)).toBe('popover');
}, { viewport: { width: 400, height: 700 } });

test('the menu is as wide as the iOS kit (238) on iOS and at least the macOS minimum on macOS', async () => {
  const width = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      // The layout width: the open motion scales the box while it runs.
      return (document.getElementById('m') as HTMLElement).offsetWidth;
    });
  await mount(menuMarkup(ITEMS, 'ios'));
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  expect(await width()).toBe(238);
  await mount(menuMarkup(ITEMS, 'macos'));
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  expect(await width()).toBeGreaterThanOrEqual(184);
});

test('hideDisabledItems and hideShortcuts: a subclass that sets them hides disabled items and shortcuts; the plain menu shows both (S19)', async () => {
  const items = `
    <glass-menu-item id="cut" disabled shortcut="mod+x">Cut</glass-menu-item>
    <glass-menu-item id="copy" shortcut="mod+c">Copy</glass-menu-item>
    <glass-menu-item id="paste" disabled>Paste</glass-menu-item>
    <glass-menu-item id="pin">Pin</glass-menu-item>`;
  await mount(`<glass-menu id="plain" popover>${items.replace(/id="/g, 'id="plain-')}</glass-menu><glass-context-menu id="hiding" popover>${items.replace(/id="/g, 'id="hid-')}</glass-context-menu>`);
  await page().evaluate(async () => {
    await Promise.all([...document.querySelectorAll('glass-context-menu, glass-menu-item')].map((element) => (element as MenuLike).updateComplete));
  });
  const read = (prefix: string) =>
    page().evaluate((p) => {
      const item = (id: string) => document.getElementById(`${p}-${id}`) as HTMLElement;
      return {
        cutShown: item('cut').checkVisibility(),
        pasteShown: item('paste').checkVisibility(),
        copyShortcut: item('copy').shadowRoot!.querySelector('.shortcut') !== null,
        cutState: (item('cut') as HTMLElement & { matches(s: string): boolean }).matches(':state(menu-hidden)'),
      };
    }, prefix);
  // Closed menus are not rendered: open both to see the items.
  await page().evaluate(() => {
    (document.getElementById('plain') as HTMLElement).showPopover();
  });
  await page().waitForFunction(() => document.getElementById('plain')!.matches(':popover-open'));
  expect(await read('plain')).toEqual({ cutShown: true, pasteShown: true, copyShortcut: true, cutState: false });
  await page().evaluate(() => {
    (document.getElementById('plain') as HTMLElement).hidePopover();
    (document.getElementById('hiding') as HTMLElement).showPopover();
  });
  await page().waitForFunction(() => document.getElementById('hiding')!.matches(':popover-open'));
  expect(await read('hid')).toEqual({ cutShown: false, pasteShown: false, copyShortcut: false, cutState: true });
  // The arrow keys visit only the two available items, and the roving focus starts on the first of them.
  await page().waitForFunction(() => document.activeElement?.id === 'hid-copy');
  await page().keyboard.press('ArrowDown');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('hid-pin');
  await page().keyboard.press('ArrowDown');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('hid-copy');
  // An item that becomes enabled shows up, and one that is disabled goes.
  await page().evaluate(() => {
    (document.getElementById('hid-paste') as HTMLElement & { disabled: boolean }).disabled = false;
    (document.getElementById('hid-pin') as HTMLElement & { disabled: boolean }).disabled = true;
  });
  await page().waitForFunction(() => document.getElementById('hid-paste')!.checkVisibility() && !document.getElementById('hid-pin')!.checkVisibility());
});

test('axe: an open menu with sections, toggles, a shortcut and a disabled item has no violations', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-section label="Edit">
        <glass-menu-item id="copy" shortcut="mod+c">Copy</glass-menu-item>
        <glass-menu-item type="checkbox" checked>Bold</glass-menu-item>
        <glass-menu-item disabled>Cut</glass-menu-item>
      </glass-menu-section>
      <glass-menu-section label="Sort">
        <glass-menu-item type="radio" checked>Name</glass-menu-item>
        <glass-menu-item type="radio">Date</glass-menu-item>
        <glass-menu-item destructive>Delete</glass-menu-item>
      </glass-menu-section>`),
  );
  await page().click('#inv');
  await page().waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
  await page().waitForFunction(() => document.getElementById('m')!.getAnimations().length === 0);
  // The page rules (a main landmark, a heading, regions) are about the test page, not about the menu. The grey secondary
  // label colour of a title and a shortcut is Apple's (like the list header in list.test.ts), and glass has no resolvable background.
  const result = await new AxeBuilder({ page: page() }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast']).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});
