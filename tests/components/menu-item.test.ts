// glass-menu-item (S10): roles and aria state from ElementInternals, toggle and radio activation (the state changes before
// the app's click listener), disabled, commandfor and command, submenu aria and the checkmark column.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { menuHarness, menuMarkup } from './menu-harness';

const harness = menuHarness();
const { test, mount } = harness;
const page = () => harness.page();

interface InternalsItem extends HTMLElement {
  internals: ElementInternals;
  checked: boolean;
  disabled: boolean;
  type: string;
  updateComplete: Promise<unknown>;
}

/** The role and aria state of every item, by id, from ElementInternals. */
function ariaOf(ids: string[]): Promise<Record<string, Record<string, string | null>>> {
  return page().evaluate(async (list) => {
    const result: Record<string, Record<string, string | null>> = {};
    for (const id of list) {
      const item = document.getElementById(id) as InternalsItem;
      await item.updateComplete;
      const { role, ariaChecked, ariaDisabled, ariaHasPopup, ariaExpanded } = item.internals;
      result[id] = { role, ariaChecked, ariaDisabled, ariaHasPopup, ariaExpanded };
    }
    return result;
  }, ids);
}

test('importing the classes defines nothing, and defining the menu registers its items first', async () => {
  const before = await page().evaluate(() => ['glass-menu', 'glass-menu-item', 'glass-menu-section'].map((tag) => !!customElements.get(tag)));
  expect(before).toEqual([false, false, false]);
  await mount('');
  const after = await page().evaluate(() => ['glass-menu', 'glass-menu-item', 'glass-menu-section', 'glass-kbd'].map((tag) => !!customElements.get(tag)));
  expect(after).toEqual([true, true, true, true]);
});

test('roles follow the type, and aria-checked, aria-disabled and aria-haspopup follow the state', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="a">Action</glass-menu-item>
      <glass-menu-item id="c" type="checkbox" checked>Check</glass-menu-item>
      <glass-menu-item id="u" type="checkbox">Unchecked</glass-menu-item>
      <glass-menu-item id="r" type="radio" checked>Radio</glass-menu-item>
      <glass-menu-item id="d" disabled>Disabled</glass-menu-item>
      <glass-menu-item id="s">More<glass-menu slot="submenu" label="More"><glass-menu-item id="sub">Inner</glass-menu-item></glass-menu></glass-menu-item>`),
  );
  const aria = await ariaOf(['a', 'c', 'u', 'r', 'd', 's']);
  expect(aria.a).toEqual({ role: 'menuitem', ariaChecked: null, ariaDisabled: null, ariaHasPopup: null, ariaExpanded: null });
  expect(aria.c).toMatchObject({ role: 'menuitemcheckbox', ariaChecked: 'true' });
  expect(aria.u).toMatchObject({ role: 'menuitemcheckbox', ariaChecked: 'false' });
  expect(aria.r).toMatchObject({ role: 'menuitemradio', ariaChecked: 'true' });
  expect(aria.d).toMatchObject({ role: 'menuitem', ariaDisabled: 'true' });
  expect(aria.s).toMatchObject({ role: 'menuitem', ariaHasPopup: 'menu', ariaExpanded: 'false' });
});

test('checked is reflected, and a change of type or checked updates the role and aria-checked', async () => {
  await mount(menuMarkup('<glass-menu-item id="a">Action</glass-menu-item>'));
  const result = await page().evaluate(async () => {
    const item = document.getElementById('a') as InternalsItem;
    item.type = 'checkbox';
    item.checked = true;
    await item.updateComplete;
    const first = { role: item.internals.role, checked: item.internals.ariaChecked, attribute: item.hasAttribute('checked') };
    item.checked = false;
    await item.updateComplete;
    return { first, second: { checked: item.internals.ariaChecked, attribute: item.hasAttribute('checked') } };
  });
  expect(result.first).toEqual({ role: 'menuitemcheckbox', checked: 'true', attribute: true });
  expect(result.second).toEqual({ checked: 'false', attribute: false });
});

test('a click on a checkbox item toggles it before the click listeners of the app run', async () => {
  await mount(menuMarkup('<glass-menu-item id="c" type="checkbox">Check</glass-menu-item>'));
  const seen = await page().evaluate(() => {
    const item = document.getElementById('c') as InternalsItem;
    const log: boolean[] = [];
    item.addEventListener('click', () => log.push(item.checked));
    // A listener on an ancestor reads the state too.
    document.getElementById('m')!.addEventListener('click', () => log.push(item.checked));
    item.click();
    item.click();
    return log;
  });
  expect(seen).toEqual([true, true, false, false]);
});

test('radio items: choosing one unchecks the others of its section, and the other sections are left alone', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-section label="Sort">
        <glass-menu-item id="r1" type="radio" checked>Name</glass-menu-item>
        <glass-menu-item id="r2" type="radio">Date</glass-menu-item>
      </glass-menu-section>
      <glass-menu-section label="Order">
        <glass-menu-item id="o1" type="radio" checked>Up</glass-menu-item>
        <glass-menu-item id="o2" type="radio">Down</glass-menu-item>
      </glass-menu-section>`),
  );
  const state = await page().evaluate(async () => {
    const read = () => ['r1', 'r2', 'o1', 'o2'].map((id) => (document.getElementById(id) as InternalsItem).checked);
    const log: boolean[] = [];
    const r2 = document.getElementById('r2') as InternalsItem;
    r2.addEventListener('click', () => log.push((document.getElementById('r1') as InternalsItem).checked, r2.checked));
    r2.click();
    const after = read();
    // Choosing the checked one again keeps it checked.
    r2.click();
    return { log, after, again: read() };
  });
  expect(state.log).toEqual([false, true, false, true]);
  expect(state.after).toEqual([false, true, true, false]);
  expect(state.again).toEqual([false, true, true, false]);
});

test('radio items outside a section are one group of the menu, and a submenu is a group of its own', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="a" type="radio" checked>A</glass-menu-item>
      <glass-menu-item id="b" type="radio">B</glass-menu-item>
      <glass-menu-item id="s">More
        <glass-menu slot="submenu"><glass-menu-item id="x" type="radio" checked>X</glass-menu-item><glass-menu-item id="y" type="radio">Y</glass-menu-item></glass-menu>
      </glass-menu-item>`),
  );
  const state = await page().evaluate(() => {
    const read = () => ['a', 'b', 'x', 'y'].map((id) => (document.getElementById(id) as InternalsItem).checked);
    document.getElementById('b')!.click();
    const afterB = read();
    document.getElementById('y')!.click();
    return { afterB, afterY: read() };
  });
  expect(state.afterB).toEqual([false, true, true, false]);
  expect(state.afterY).toEqual([false, true, false, true]);
});

test('a disabled item does nothing: no toggle, no click for the app, no command', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="d" type="checkbox" disabled commandfor="t" command="--ping">Disabled</glass-menu-item>
      <div id="t"></div>`),
  );
  const result = await page().evaluate(async () => {
    const item = document.getElementById('d') as InternalsItem;
    const log: string[] = [];
    item.addEventListener('click', () => log.push('click'));
    document.getElementById('m')!.addEventListener('click', () => log.push('menu click'));
    document.getElementById('t')!.addEventListener('command', () => log.push('command'));
    item.click();
    // The keyboard activation is a no-op too.
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
    await item.updateComplete;
    return { log, checked: item.checked };
  });
  expect(result).toEqual({ log: [], checked: false });
});

test('commandfor and command: the activation sends the native command event to the target, with the item as source', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="i" commandfor="t" command="--ping">Ping</glass-menu-item>
      <glass-menu-item id="o" commandfor="pop" command="show-popover">Open</glass-menu-item>
      <div id="t"></div>`) + '<div id="pop" popover>Hello</div>',
  );
  const result = await page().evaluate(async () => {
    const log: Array<{ command: string; source: string | undefined }> = [];
    const clicks: string[] = [];
    document.getElementById('t')!.addEventListener('command', (event) => {
      const { command, source } = event as Event & { command: string; source: Element | null };
      log.push({ command, source: source?.id });
    });
    document.getElementById('i')!.addEventListener('click', () => clicks.push('click'));
    document.getElementById('i')!.click();
    // The hidden button that invokes does not send a second click to the app.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return { log, clicks };
  });
  expect(result.log).toEqual([{ command: '--ping', source: 'i' }]);
  expect(result.clicks).toEqual(['click']);
  // A native command works: the item opens a popover.
  await page().evaluate(() => document.getElementById('o')!.click());
  expect(await page().evaluate(() => document.getElementById('pop')!.matches(':popover-open'))).toBe(true);
});

test('a submenu item has aria-haspopup and aria-expanded, a chevron, and a click opens its submenu without closing the menu', async () => {
  await mount(
    menuMarkup(`<glass-menu-item id="s">More<glass-menu id="sm" slot="submenu"><glass-menu-item id="sub">Inner</glass-menu-item></glass-menu></glass-menu-item>`),
  );
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  await page().click('#s');
  await page().waitForFunction(() => document.getElementById('sm')!.matches(':popover-open'));
  const result = await page().evaluate(async () => {
    const item = document.getElementById('s') as InternalsItem;
    await new Promise((resolve) => setTimeout(resolve, 50));
    await item.updateComplete;
    return {
      expanded: item.internals.ariaExpanded,
      chevron: !!item.shadowRoot!.querySelector('.chevron'),
      menuOpen: document.getElementById('m')!.matches(':popover-open'),
    };
  });
  expect(result).toEqual({ expanded: 'true', chevron: true, menuOpen: true });
});

test('the press fill follows the pointer down on the item itself, not on an item of its submenu, and ends on release', async () => {
  await mount(
    menuMarkup(`<glass-menu-item id="s">More<glass-menu id="sm" slot="submenu"><glass-menu-item id="sub">Inner</glass-menu-item></glass-menu></glass-menu-item>`),
  );
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const pressed = () => page().evaluate(() => ['s', 'sub'].map((id) => document.getElementById(id)!.matches(':state(pressed)')));
  const parentBox = (await page().locator('#s').boundingBox())!;
  await page().mouse.move(parentBox.x + 10, parentBox.y + 10);
  await page().mouse.down();
  expect(await pressed()).toEqual([true, false]);
  await page().mouse.up();
  expect(await pressed()).toEqual([false, false]);
  await page().waitForFunction(() => document.getElementById('sm')!.matches(':popover-open'));
  const innerBox = (await page().locator('#sub').boundingBox())!;
  await page().mouse.move(innerBox.x + 10, innerBox.y + 10);
  await page().mouse.down();
  expect(await pressed()).toEqual([false, true]);
  // Released outside the item: the press ends.
  await page().mouse.move(5, 5);
  await page().mouse.up();
  expect(await pressed()).toEqual([false, false]);
});

test('the checkmark column: macOS keeps it in every row of a menu with a toggle item, iOS shows it on checked rows only', async () => {
  const markup = `
    <glass-menu-item id="a">Action</glass-menu-item>
    <glass-menu-item id="c" type="checkbox" checked>Checked</glass-menu-item>
    <glass-menu-item id="u" type="checkbox">Unchecked</glass-menu-item>`;
  const widths = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return ['a', 'c', 'u'].map((id) => {
        const check = document.getElementById(id)!.shadowRoot!.querySelector('.check') as HTMLElement;
        return Math.round(check.getBoundingClientRect().width);
      });
    });
  await mount(menuMarkup(markup, 'macos'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const macos = await widths();
  expect(macos.every((width) => width > 0)).toBe(true);
  await mount(menuMarkup(markup, 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const ios = await widths();
  expect(ios[0]).toBe(0);
  expect(ios[1]).toBeGreaterThan(0);
  expect(ios[2]).toBe(0);
});

test('the shortcut is shown with glass-kbd and the icon slot is leading on macOS, trailing on iOS', async () => {
  const markup = `<glass-menu-item id="i" shortcut="mod+c"><span slot="icon" id="ic">*</span>Copy</glass-menu-item>`;
  const order = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const item = document.getElementById('i')!;
      const kbd = item.shadowRoot!.querySelector('glass-kbd');
      const icon = document.getElementById('ic')!.getBoundingClientRect();
      const label = item.shadowRoot!.querySelector('.label')!.getBoundingClientRect();
      return { keys: kbd?.getAttribute('keys'), iconBeforeLabel: icon.left < label.left };
    });
  await mount(menuMarkup(markup, 'macos'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await order()).toEqual({ keys: 'mod+c', iconBeforeLabel: true });
  await mount(menuMarkup(markup, 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await order()).toEqual({ keys: 'mod+c', iconBeforeLabel: false });
});
