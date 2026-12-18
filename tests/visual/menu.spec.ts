import { expect, test, type Page } from '@playwright/test';
import { openStory } from './support/stories';

// glass-menu stories (S10): what the pictures must show, as measurements, in all three browsers. The pictures themselves are
// compared by stories.spec.ts, which picks every story up (baselines: `bun run test:visual:update`).

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

/** Waits until `count` menus (top level and submenus) are open and every row has been laid out. */
async function ready(page: Page, count: number): Promise<void> {
  await page.waitForFunction((n) => document.querySelectorAll('glass-menu:popover-open').length === n, count);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const read = () => [...document.querySelectorAll('glass-menu:popover-open')].map((menu) => JSON.stringify(menu.getBoundingClientRect())).join('|');
        let last = '';
        let stable = 0;
        const step = () => {
          const now = read();
          stable = now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 8) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

/** The boxes of the open menus in a cell (the cell is the nth `glass-backdrop` of the page), top level first. */
function menuBoxes(page: Page, cell: number): Promise<Box[]> {
  return page.evaluate((index) => {
    const stage = document.querySelectorAll('glass-backdrop')[index]!;
    return [...stage.querySelectorAll('glass-menu:popover-open')].map((menu) => {
      const r = menu.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    });
  }, cell);
}

test('sizes: iOS menu is 238 wide, macOS is as wide as its items (at least 184); neither is a sheet', async ({ page }) => {
  await openStory(page, 'components-menu--sizes', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const [ios] = await menuBoxes(page, 0);
  const [macos] = await menuBoxes(page, 1);
  expect(ios!.width).toBeCloseTo(238, 0);
  expect(macos!.width).toBeGreaterThanOrEqual(184 - 0.5);
  expect(macos!.width).toBeLessThan(ios!.width);
});

test('glass levels: five menus, regular is the default', async ({ page }) => {
  await openStory(page, 'components-menu--glass-levels', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 5);
  const levels = await page.evaluate(() =>
    [...document.querySelectorAll('glass-menu')].map((menu) => (menu.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel?: string }).glassLevel ?? null),
  );
  expect(levels).toEqual(['frosted', 'thick', 'regular', 'thin', 'clear'].map((level) => level));
});

// One submenu is open per page: a submenu is an `auto` popover and opening one closes the others that are not its ancestors.
test('submenu: macOS cascades to the end side of the row', async ({ page }) => {
  await openStory(page, 'components-menu--submenu', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const macos = await menuBoxes(page, 0);
  // The submenu starts at the right edge of its parent (end side, a small overlap for the shadow gap is allowed).
  expect(macos[1]!.left).toBeGreaterThanOrEqual(macos[0]!.right - 12);
});

test('submenu: iOS lays it over the parent menu, its top edge at the row', async ({ page }) => {
  await openStory(page, 'components-menu--submenu-ios', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const ios = await menuBoxes(page, 0);
  // Over the parent: horizontally inside it, its top edge below the parent top (at the row).
  expect(ios[1]!.left).toBeGreaterThanOrEqual(ios[0]!.left - 1);
  expect(ios[1]!.left).toBeLessThan(ios[0]!.right);
  expect(ios[1]!.top).toBeGreaterThan(ios[0]!.top);
});

test('rtl: the submenu opens to the left of its parent on macOS', async ({ page }) => {
  await openStory(page, 'components-menu--rtl', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 3);
  const macos = await menuBoxes(page, 1);
  expect(macos[1]!.right).toBeLessThanOrEqual(macos[0]!.left + 12);
});

test('layouts: small and medium are rows on iOS and a list on macOS', async ({ page }) => {
  await openStory(page, 'components-menu--layouts', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('glass-backdrop')].map((stage) =>
      [...stage.querySelectorAll('glass-menu-section')].slice(0, 2).map((section) => {
        const tops = [...section.querySelectorAll('glass-menu-item')].map((item) => Math.round(item.getBoundingClientRect().top));
        return new Set(tops).size;
      }),
    ),
  );
  // iOS: all items of a small or medium section share one top (one row). macOS: every item has its own top.
  expect(rows[0]).toEqual([1, 1]);
  expect(rows[1]![0]).toBe(4);
  expect(rows[1]![1]).toBe(3);
});

test('toggles: a macOS menu keeps the checkmark column in unchecked rows, an iOS menu does not', async ({ page }) => {
  await openStory(page, 'components-menu--toggles', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const left = await page.evaluate(() =>
    [...document.querySelectorAll('glass-backdrop')].map((stage) => {
      const [checked, unchecked] = [...stage.querySelectorAll('glass-menu-item[type="checkbox"]')].slice(0, 2);
      const text = (item: Element) => {
        const label = item.shadowRoot!.querySelector('[part="label"]')!.getBoundingClientRect().left;
        return label - item.getBoundingClientRect().left;
      };
      return [text(checked!), text(unchecked!)];
    }),
  );
  // On macOS the label of an unchecked row sits at the same offset as the checked one.
  expect(Math.abs(left[1]![0]! - left[1]![1]!)).toBeLessThan(1);
  // On iOS the unchecked row has no checkmark column, so its label starts before the checked one's.
  expect(left[0]![1]!).toBeLessThanOrEqual(left[0]![0]!);
});

test('renderers: css and svg each draw the menu', async ({ page }) => {
  await openStory(page, 'components-menu--renderers', { platform: 'macos', colorScheme: 'light' });
  await ready(page, 2);
  const renderers = await page.evaluate(() => [...document.querySelectorAll('glass-menu')].map((menu) => menu.getAttribute('renderer')));
  expect(renderers).toEqual(['css', 'svg']);
});

test('default: the menu is closed, the button opens it with the regular level', async ({ page }) => {
  await openStory(page, 'components-menu--default', { platform: 'macos', colorScheme: 'light' });
  expect(await page.evaluate(() => document.querySelector('glass-menu')!.matches(':popover-open'))).toBe(false);
  await page.click('glass-button');
  await ready(page, 1);
  const level = await page.evaluate(() => (document.querySelector('glass-menu')!.shadowRoot!.querySelector('glass-surface') as unknown as { glassLevel?: string }).glassLevel);
  expect(level).toBe('regular');
});
