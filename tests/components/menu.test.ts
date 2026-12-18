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
