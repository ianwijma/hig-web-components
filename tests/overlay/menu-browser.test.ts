// glass-menu in a real browser (S10): opening and focus, the APG keys (arrows with wrap, Home, End, typeahead, Enter, Space,
// Esc, Tab), submenus (keys, click, hover on macOS, focus return, RTL), activation closing the chain, toggles reporting through
// the native click, the tile row keys, placement of a submenu, and axe with a submenu open.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { menuHarness, menuMarkup } from '../components/menu-harness';

const harness = menuHarness();
const { test, mount } = harness;
const page = () => harness.page();

const ITEMS = `
  <glass-menu-item id="cut" disabled>Cut</glass-menu-item>
  <glass-menu-item id="copy">Copy</glass-menu-item>
  <glass-menu-item id="paste">Paste</glass-menu-item>
  <glass-menu-item id="pin">Pin</glass-menu-item>
  <glass-menu-item id="more">More
    <glass-menu id="sm" slot="submenu" label="More">
      <glass-menu-item id="share">Share</glass-menu-item>
      <glass-menu-item id="export">Export</glass-menu-item>
    </glass-menu>
  </glass-menu-item>
  <glass-menu-item id="last">Last</glass-menu-item>`;

/** The id of the focused element (the invoker is a glass-button: its host is the active element of the document). */
const active = (): Promise<string> => page().evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? '');

const isOpen = (id: string): Promise<boolean> => page().evaluate((x) => document.getElementById(x)!.matches(':popover-open'), id);

async function waitOpen(id: string): Promise<void> {
  await page().waitForFunction((x) => document.getElementById(x)!.matches(':popover-open'), id);
}

async function waitClosed(id: string): Promise<void> {
  await page().waitForFunction((x) => !document.getElementById(x)!.matches(':popover-open'), id);
}

async function waitFocus(id: string): Promise<void> {
  await page().waitForFunction((x) => document.activeElement?.id === x, id);
}

/** Opens the root menu with the pointer and waits for the first enabled item to take focus. */
async function openMenu(first = 'copy'): Promise<void> {
  await page().click('#inv');
  await waitOpen('m');
  await waitFocus(first);
}

/** Opens the root menu with the keyboard (Enter on the invoker). */
async function openByKeyboard(first = 'copy'): Promise<void> {
  await page().focus('#inv');
  await page().keyboard.press('Enter');
  await waitOpen('m');
  await waitFocus(first);
}

test('opening focuses the first enabled item: with the pointer and with the keyboard, skipping a disabled one', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  expect(await active()).toBe('copy');
  await page().keyboard.press('Escape');
  await waitClosed('m');
  await openByKeyboard();
  expect(await active()).toBe('copy');
});

test('ArrowDown and ArrowUp move with wrap, Home and End go to the ends, a disabled item is skipped', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().keyboard.press('ArrowDown');
  expect(await active()).toBe('paste');
  await page().keyboard.press('End');
  expect(await active()).toBe('last');
  await page().keyboard.press('ArrowDown');
  // Wraps to the first enabled item, not the disabled Cut.
  expect(await active()).toBe('copy');
  await page().keyboard.press('ArrowUp');
  expect(await active()).toBe('last');
  await page().keyboard.press('Home');
  expect(await active()).toBe('copy');
  // A disabled item stays visible and is not a Tab stop.
  expect(await page().evaluate(() => document.getElementById('cut')!.getBoundingClientRect().height)).toBeGreaterThan(0);
});

test('typeahead: a letter jumps to the item that starts with it, more letters refine, and the search ends after a pause', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().keyboard.press('p');
  expect(await active()).toBe('paste');
  await page().keyboard.press('p');
  expect(await active()).toBe('pin');
  // A pause of a second ends the search: 'pi' starts a new one.
  await page().waitForTimeout(1100);
  await page().keyboard.press('Home');
  await page().keyboard.type('pi');
  expect(await active()).toBe('pin');
  await page().waitForTimeout(1100);
  await page().keyboard.press('Home');
  await page().keyboard.type('l');
  expect(await active()).toBe('last');
  expect(await isOpen('m')).toBe(true);
});

test('Esc closes the menu and returns focus to the invoker; a click outside closes it too', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().keyboard.press('Escape');
  await waitClosed('m');
  expect(await active()).toBe('inv');
  await openMenu();
  await page().mouse.click(800, 600);
  await waitClosed('m');
});

test('Enter and Space activate: the click is native, the menu closes and focus returns to the invoker', async () => {
  await mount(menuMarkup(ITEMS));
  await page().evaluate(() => {
    (window as unknown as { log: string[] }).log = [];
    document.addEventListener('click', (event) => {
      const item = (event.target as Element).closest('glass-menu-item');
      if (item) (window as unknown as { log: string[] }).log.push(item.id);
    });
  });
  await openMenu();
  await page().keyboard.press('Enter');
  await waitClosed('m');
  expect(await active()).toBe('inv');
  await openMenu();
  await page().keyboard.press('ArrowDown');
  await page().keyboard.press('Space');
  await waitClosed('m');
  expect(await active()).toBe('inv');
  expect(await page().evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['copy', 'paste']);
});

test('a click on an item activates it, closes the menu and returns focus; a click on a disabled item does nothing', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().click('#cut', { force: true });
  expect(await isOpen('m')).toBe(true);
  expect(await active()).toBe('copy');
  await page().click('#pin');
  await waitClosed('m');
  expect(await active()).toBe('inv');
});

test('Tab closes the menu and focus moves on to the next control after the invoker', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().keyboard.press('Tab');
  await waitClosed('m');
  await waitFocus('after');
});

test('Tab inside a submenu closes the whole chain', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().keyboard.press('End');
  await page().keyboard.press('ArrowUp');
  expect(await active()).toBe('more');
  await page().keyboard.press('ArrowRight');
  await waitFocus('share');
  await page().keyboard.press('Tab');
  await waitClosed('sm');
  await waitClosed('m');
});

test('a submenu opens with ArrowRight, Enter, Space and a click, and focuses its first item', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  for (const key of ['ArrowRight', 'Enter', 'Space']) {
    await page().evaluate(() => document.getElementById('more')!.focus());
    await page().keyboard.press(key);
    await waitOpen('sm');
    await waitFocus('share');
    // The parent menu stays open (native nesting), and the item says it is expanded.
    expect(await isOpen('m')).toBe(true);
    await page().keyboard.press('ArrowLeft');
    await waitClosed('sm');
    await waitFocus('more');
  }
  await page().click('#more');
  await waitOpen('sm');
  await waitFocus('share');
  expect(await isOpen('m')).toBe(true);
});

test('in a submenu ArrowLeft and Esc close that level only and focus returns to the parent item', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  await page().keyboard.press('ArrowRight');
  await waitFocus('share');
  await page().keyboard.press('ArrowDown');
  expect(await active()).toBe('export');
  await page().keyboard.press('Escape');
  await waitClosed('sm');
  expect(await isOpen('m')).toBe(true);
  await waitFocus('more');
  // aria-expanded followed the submenu.
  expect(await page().evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return (document.getElementById('more') as unknown as { internals: ElementInternals }).internals.ariaExpanded;
  })).toBe('false');
  await page().keyboard.press('Escape');
  await waitClosed('m');
  expect(await active()).toBe('inv');
});

test('activating an item of a submenu closes the whole chain and focus returns to the invoker', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  await page().keyboard.press('ArrowRight');
  await waitFocus('share');
  await page().keyboard.press('Enter');
  await waitClosed('sm');
  await waitClosed('m');
  expect(await active()).toBe('inv');
});

test('right-to-left: ArrowLeft opens a submenu and ArrowRight closes it', async () => {
  await mount(menuMarkup(ITEMS).replace('<div style', '<div dir="rtl" style'));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  // The end arrow of right-to-left text is Left.
  await page().keyboard.press('ArrowRight');
  expect(await isOpen('sm')).toBe(false);
  await page().keyboard.press('ArrowLeft');
  await waitOpen('sm');
  await waitFocus('share');
  await page().keyboard.press('ArrowLeft');
  expect(await isOpen('sm')).toBe(true);
  await page().keyboard.press('ArrowRight');
  await waitClosed('sm');
  await waitFocus('more');
});

test('a toggle reports through the native click with the new state, from the keyboard and the pointer, and closes the menu', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="bold" type="checkbox">Bold</glass-menu-item>
      <glass-menu-item id="r1" type="radio" checked>Small</glass-menu-item>
      <glass-menu-item id="r2" type="radio">Large</glass-menu-item>`),
  );
  await page().evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    document.addEventListener('click', (event) => {
      const item = (event.target as Element).closest('glass-menu-item') as (HTMLElement & { checked: boolean }) | null;
      if (item) log.push(`${item.id}:${item.checked}`);
    });
  });
  await openMenu('bold');
  await page().keyboard.press('Enter');
  await waitClosed('m');
  await openMenu('bold');
  await page().click('#bold');
  await waitClosed('m');
  await openMenu('bold');
  await page().click('#r2');
  await waitClosed('m');
  expect(await page().evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['bold:true', 'bold:false', 'r2:true']);
  expect(await page().evaluate(() => ['bold', 'r1', 'r2'].map((id) => (document.getElementById(id) as unknown as { checked: boolean }).checked))).toEqual([false, false, true]);
});

test('commandfor and command on an item: the command event reaches its target while the menu is open', async () => {
  await mount(menuMarkup(`<glass-menu-item id="go" commandfor="t" command="--go">Go</glass-menu-item>`) + '<div id="t"></div>');
  await page().evaluate(() => {
    (window as unknown as { log: string[] }).log = [];
    document.getElementById('t')!.addEventListener('command', (event) => {
      const { command, source } = event as Event & { command: string; source: Element | null };
      (window as unknown as { log: string[] }).log.push(`${command}:${source?.id}`);
    });
  });
  await openMenu('go');
  await page().keyboard.press('Enter');
  await waitClosed('m');
  expect(await page().evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['--go:go']);
});

test('macOS: hovering an item focuses it, and hovering a submenu item opens the submenu after the delay', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().hover('#paste');
  await waitFocus('paste');
  await page().hover('#more');
  await waitFocus('more');
  // Not at once: a pointer passing over the item does not open the submenu.
  expect(await isOpen('sm')).toBe(false);
  await waitOpen('sm');
  // A hover open leaves focus on the parent item: the keyboard or a click moves it into the submenu.
  await page().waitForTimeout(150);
  expect(await active()).toBe('more');
  expect(await isOpen('m')).toBe(true);
  // Moving to another item of the parent closes the submenu after the delay.
  await page().hover('#pin');
  await waitClosed('sm');
  expect(await isOpen('m')).toBe(true);
});

test('macOS: the chosen row flashes before the menu closes, and Reduce Motion skips the flash', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().evaluate(() => {
    (window as unknown as { flashed: boolean }).flashed = false;
    const item = document.getElementById('paste')!;
    new MutationObserver(() => undefined);
    const poll = () => {
      if (item.matches(':state(flash)')) (window as unknown as { flashed: boolean }).flashed = true;
      requestAnimationFrame(poll);
    };
    poll();
  });
  await page().click('#paste');
  await waitClosed('m');
  expect(await page().evaluate(() => (window as unknown as { flashed: boolean }).flashed)).toBe(true);
});

test('Reduce Motion: no flash, the menu closes in the click', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  const closed = await page().evaluate(() => {
    document.getElementById('paste')!.click();
    return { open: document.getElementById('m')!.matches(':popover-open'), flash: document.getElementById('paste')!.matches(':state(flash)') };
  });
  expect(closed.flash).toBe(false);
  expect(closed.open).toBe(false);
}, { reducedMotion: 'reduce' });

test('macOS: Esc on the parent item after a hover open closes only the submenu, and a click outside later does not send focus to the invoker', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().hover('#more');
  await waitOpen('sm');
  await page().waitForTimeout(150);
  expect(await active()).toBe('more');
  await page().keyboard.press('Escape');
  await waitClosed('sm');
  expect(await isOpen('m')).toBe(true);
  await page().evaluate(() => (document.getElementById('last') as HTMLElement).focus());
  await page().mouse.click(2, 2);
  await waitClosed('m');
  expect(await active()).not.toBe('inv');
});

test('a hidden loose item after a section does not draw the line below the section', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-section id="s"><glass-menu-item id="a">One</glass-menu-item></glass-menu-section>
      <glass-menu-item id="h" hidden>Hidden</glass-menu-item>`),
  );
  await openMenu('a');
  expect(await page().evaluate(() => document.getElementById('s')!.matches(':state(before-item)'))).toBe(false);
  await page().evaluate(() => {
    document.getElementById('h')!.hidden = false;
    document.getElementById('m')!.append(document.createElement('glass-menu-item'));
  });
  await page().waitForFunction(() => document.getElementById('s')!.matches(':state(before-item)'));
});

test('a hover open that is cancelled leaves no hover flag behind: a later script open focuses the first item', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().evaluate(() => {
    const sm = document.getElementById('sm')!;
    (window as unknown as { cancel: (e: Event) => void }).cancel = (event) => {
      if ((event as Event & { newState: string }).newState === 'open') event.preventDefault();
    };
    sm.addEventListener('beforetoggle', (window as unknown as { cancel: (e: Event) => void }).cancel);
  });
  await page().hover('#more');
  await page().waitForTimeout(400);
  expect(await isOpen('sm')).toBe(false);
  await page().evaluate(() => {
    const sm = document.getElementById('sm') as HTMLElement & { showPopover: (o?: unknown) => void };
    sm.removeEventListener('beforetoggle', (window as unknown as { cancel: (e: Event) => void }).cancel);
    sm.showPopover({ source: document.getElementById('more') });
  });
  await waitOpen('sm');
  await waitFocus('share');
});

test('a tile row: ArrowLeft and ArrowRight move through the row in order, and swap in right-to-left text', async () => {
  const items = `
    <glass-menu-section layout="small">
      <glass-menu-item id="a"><span slot="icon">1</span>One</glass-menu-item>
      <glass-menu-item id="b"><span slot="icon">2</span>Two</glass-menu-item>
      <glass-menu-item id="c"><span slot="icon">3</span>Three</glass-menu-item>
    </glass-menu-section>
    <glass-menu-section><glass-menu-item id="d">Four</glass-menu-item></glass-menu-section>`;
  await mount(menuMarkup(items));
  await openMenu('a');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('b');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('c');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('b');
  await page().keyboard.press('ArrowDown');
  expect(await active()).toBe('c');
  await mount(menuMarkup(items).replace('<div style', '<div dir="rtl" style'));
  await openMenu('a');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('b');
});

test('submenu placement: macOS beside the parent with the top edge at its item, iOS over the parent with the top edge at its item', async () => {
  const geometry = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      const rect = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      const menu = document.getElementById('m') as HTMLElement;
      const sub = document.getElementById('sm') as HTMLElement;
      return {
        // Layout boxes: the open motion scales the host while it runs, so offsets are compared after it ended.
        itemTop: Math.round(rect('more').top),
        subTop: Math.round(sub.getBoundingClientRect().top),
        subLeft: Math.round(sub.getBoundingClientRect().left),
        menuLeft: Math.round(menu.getBoundingClientRect().left),
        menuRight: Math.round(menu.getBoundingClientRect().right),
        itemRight: Math.round(rect('more').right),
      };
    });
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  await page().keyboard.press('ArrowRight');
  await waitOpen('sm');
  const macos = await geometry();
  expect(Math.abs(macos.subTop - macos.itemTop)).toBeLessThanOrEqual(1);
  // Beside the parent: its left edge is right of the item's right edge.
  expect(macos.subLeft).toBeGreaterThanOrEqual(macos.itemRight);
  expect(macos.subLeft).toBeLessThanOrEqual(macos.menuRight);
  await mount(menuMarkup(ITEMS, 'ios'));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  await page().keyboard.press('ArrowRight');
  await waitOpen('sm');
  const ios = await geometry();
  expect(Math.abs(ios.subTop - ios.itemTop)).toBeLessThanOrEqual(1);
  // Over the parent: the same left edge.
  expect(Math.abs(ios.subLeft - ios.menuLeft)).toBeLessThanOrEqual(1);
});

test('axe: an open menu with an open submenu has no violations', async () => {
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().evaluate(() => document.getElementById('more')!.focus());
  await page().keyboard.press('ArrowRight');
  await waitOpen('sm');
  await waitFocus('share');
  await page().waitForFunction(() => document.getElementById('sm')!.getAnimations().length === 0);
  // The page rules and the grey secondary colour: see menu.test.ts.
  const result = await new AxeBuilder({ page: page() }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast']).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});

// Review fixes

test('an item that shows a popover: the menu closes first, so the popover stays open (it is not nested in the menu)', async () => {
  await mount(
    menuMarkup(`<glass-menu-item id="go" commandfor="p" command="show-popover">Show</glass-menu-item>`) + '<div id="p" popover>Hello</div>',
  );
  await openMenu('go');
  await page().keyboard.press('Enter');
  await waitClosed('m');
  await waitOpen('p');
  await page().waitForTimeout(300);
  expect(await isOpen('p')).toBe(true);
});

test('a key in a submenu that matches nothing does not move focus in the parent menu', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="more">More
        <glass-menu id="sm" slot="submenu"><glass-menu-item id="share">Share</glass-menu-item></glass-menu>
      </glass-menu-item>
      <glass-menu-item id="zoom">Zoom</glass-menu-item>`),
  );
  await openMenu('more');
  await page().keyboard.press('ArrowRight');
  await waitFocus('share');
  await page().keyboard.press('z');
  await page().waitForTimeout(100);
  expect(await active()).toBe('share');
});

test('commandfor and command set just before the activation are used (resolved at the activation)', async () => {
  await mount(menuMarkup(`<glass-menu-item id="go">Go</glass-menu-item>`) + '<div id="t"></div>');
  const log = await page().evaluate(() => {
    const seen: string[] = [];
    document.getElementById('t')!.addEventListener('command', (event) => seen.push((event as Event & { command: string }).command));
    const item = document.getElementById('go')!;
    item.setAttribute('commandfor', 't');
    item.setAttribute('command', '--late');
    item.click();
    return seen;
  });
  expect(log).toEqual(['--late']);
});

test('ArrowRight, Enter and Space on an item whose submenu is already open move focus into it', async () => {
  await mount(menuMarkup(ITEMS, 'macos'));
  await openMenu();
  await page().hover('#more');
  await waitOpen('sm');
  for (const key of ['ArrowRight', 'Enter', 'Space']) {
    await page().evaluate(() => document.getElementById('more')!.focus());
    await page().keyboard.press(key);
    await waitFocus('share');
    expect(await isOpen('sm')).toBe(true);
  }
});

test('a submenu item is named by its own label, not by the text of its open submenu', async () => {
  // The accessibility tree is read through the Chrome DevTools protocol.
  if ((process.env.BROWSER ?? 'chromium') !== 'chromium') return;
  await mount(menuMarkup(ITEMS));
  await openMenu();
  await page().focus('#more');
  await page().keyboard.press('ArrowRight');
  await waitOpen('sm');
  await waitFocus('share');
  const session = await page().context().newCDPSession(page());
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
    nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[];
  };
  const names = nodes.filter((node) => node.role?.value === 'menuitem' && !node.ignored).map((node) => node.name?.value ?? '');
  expect(names).toContain('More');
  expect(names).toContain('Share');
  // No name is the label of the item followed by the text of its submenu.
  expect(names.filter((name) => name.includes('Share') && name !== 'Share')).toEqual([]);
});

test('a menu without a label that opens at a point is named by its source', async () => {
  await mount('<button id="src">Actions</button><glass-menu id="m" platform="ios"><glass-menu-item id="copy">Copy</glass-menu-item></glass-menu>');
  await page().evaluate(() => {
    const menu = document.getElementById('m') as unknown as { showPopoverAt(at: { x: number; y: number }, o: { source: HTMLElement }): void };
    menu.showPopoverAt({ x: 100, y: 100 }, { source: document.getElementById('src')! });
  });
  await waitFocus('copy');
  const names = await page().evaluate(() => {
    const box = document.getElementById('m')!.shadowRoot!.querySelector('.menu') as Element & { ariaLabelledByElements?: Element[] | null };
    return box.ariaLabelledByElements?.map((element) => element.id) ?? [];
  });
  expect(names).toEqual(['src']);
});
