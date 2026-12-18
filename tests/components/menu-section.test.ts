// glass-menu-section (S10): the group role and name, the title, the separator between sections, the radio group, and the
// small and medium layouts (iOS only: macOS draws a list).
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { menuHarness, menuMarkup } from './menu-harness';

const harness = menuHarness();
const { test, mount } = harness;
const page = () => harness.page();

const THREE = `
  <glass-menu-section id="s1" label="First"><glass-menu-item id="a">A</glass-menu-item></glass-menu-section>
  <glass-menu-section id="s2" label="Second"><glass-menu-item id="b">B</glass-menu-item></glass-menu-section>
  <glass-menu-section id="s3"><glass-menu-item id="c">C</glass-menu-item></glass-menu-section>`;

test('the host is a group named by the label, and the title shows the label', async () => {
  await mount(menuMarkup(THREE));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const result = await page().evaluate(async () => {
    const section = document.getElementById('s1') as HTMLElement & { internals: ElementInternals; updateComplete: Promise<unknown> };
    await section.updateComplete;
    const title = section.shadowRoot!.querySelector('.title') as HTMLElement;
    const untitled = document.getElementById('s3') as HTMLElement & { internals: ElementInternals };
    return {
      role: section.internals.role,
      label: section.internals.ariaLabel,
      title: title.textContent?.trim(),
      titleShown: getComputedStyle(title).display !== 'none',
      untitledLabel: untitled.internals.ariaLabel,
      untitledShown: getComputedStyle(untitled.shadowRoot!.querySelector('.title')!).display !== 'none',
    };
  });
  expect(result).toEqual({ role: 'group', label: 'First', title: 'First', titleShown: true, untitledLabel: null, untitledShown: false });
});

test('a section with a title slot and no label is named by the title text', async () => {
  await mount(menuMarkup('<glass-menu-section id="s"><span slot="title">Sort <b>by</b></span><glass-menu-item>A</glass-menu-item></glass-menu-section>'));
  const result = await page().evaluate(async () => {
    const section = document.getElementById('s') as HTMLElement & { internals: ElementInternals; updateComplete: Promise<unknown>; label: string };
    await new Promise((resolve) => setTimeout(resolve, 50));
    await section.updateComplete;
    const named = section.internals.ariaLabel;
    // A `label` wins over the slot.
    section.label = 'Order';
    await section.updateComplete;
    return { named, withLabel: section.internals.ariaLabel };
  });
  expect(result).toEqual({ named: 'Sort by', withLabel: 'Order' });
});

test('a label removed (null) or set to null shows no title and names nothing, on the section and the menu', async () => {
  await mount(menuMarkup(THREE));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const result = await page().evaluate(async () => {
    const section = document.getElementById('s1') as HTMLElement & { internals: ElementInternals; updateComplete: Promise<unknown>; label: string | null };
    const menu = document.getElementById('m') as HTMLElement & { updateComplete: Promise<unknown>; label: string | null };
    section.label = null;
    menu.label = null;
    await Promise.all([section.updateComplete, menu.updateComplete]);
    const title = section.shadowRoot!.querySelector('.title') as HTMLElement;
    return {
      ariaLabel: section.internals.ariaLabel,
      titleShown: getComputedStyle(title).display !== 'none',
      titleText: title.textContent?.trim(),
      menuLabel: menu.shadowRoot!.querySelector('.menu')!.getAttribute('aria-label'),
    };
  });
  expect(result).toEqual({ ariaLabel: null, titleShown: false, titleText: '', menuLabel: null });
});

test('a line separates the sections: none before the first, one before each of the others', async () => {
  await mount(menuMarkup(THREE));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const shown = await page().evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return ['s1', 's2', 's3'].map((id) => getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector('.separator')!).display !== 'none');
  });
  expect(shown).toEqual([false, true, true]);
});

test('a line also separates a section from the loose items after it, and not from a section or the end of the menu', async () => {
  await mount(
    menuMarkup(`
      <glass-menu-item id="top">Top</glass-menu-item>
      <glass-menu-section id="s1"><glass-menu-item id="a">A</glass-menu-item></glass-menu-section>
      <glass-menu-item id="loose">Loose</glass-menu-item>
      <glass-menu-section id="s2"><glass-menu-item id="b">B</glass-menu-item></glass-menu-section>
      <glass-menu-section id="s3"><glass-menu-item id="c">C</glass-menu-item></glass-menu-section>`),
  );
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const shown = await page().evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    const display = (id: string, part: string) => getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector(part)!).display !== 'none';
    return {
      // Above: every section that is not the first child (one after a loose item has its own line above).
      above: ['s1', 's2', 's3'].map((id) => display(id, '.separator')),
      // Below: only the section that a loose item follows.
      below: ['s1', 's2', 's3'].map((id) => display(id, '.separator-after')),
    };
  });
  expect(shown).toEqual({ above: [true, true, true], below: [true, false, false] });
});

test('the separator is the kit height: 21 on iOS and 11 on macOS', async () => {
  const heights = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      // The layout height: the open motion scales the box while it runs.
      return (document.getElementById('s2')!.shadowRoot!.querySelector('.separator') as HTMLElement).offsetHeight;
    });
  await mount(menuMarkup(THREE, 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await heights()).toBe(21);
  await mount(menuMarkup(THREE, 'macos'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await heights()).toBe(11);
});

test('small and medium layouts: tiles in a row on iOS, a list on macOS', async () => {
  const markup = (layout: string) =>
    `<glass-menu-section id="g" layout="${layout}">
      <glass-menu-item id="a"><span slot="icon">1</span>One</glass-menu-item>
      <glass-menu-item id="b"><span slot="icon">2</span>Two</glass-menu-item>
      <glass-menu-item id="c"><span slot="icon">3</span>Three</glass-menu-item>
    </glass-menu-section>`;
  const read = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      // The open motion scales the menu while it runs (a slow machine is still in it after 100 ms): measure the final box.
      const menu = document.getElementById('m') as HTMLElement;
      while (menu.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running')) await new Promise((resolve) => setTimeout(resolve, 50));
      const [a, b, c] = ['a', 'b', 'c'].map((id) => document.getElementById(id)!.getBoundingClientRect());
      const section = document.getElementById('g') as HTMLElement;
      const label = document.getElementById('a')!.shadowRoot!.querySelector('.content') as HTMLElement;
      return {
        sameRow: Math.abs(a!.top - b!.top) < 0.5 && Math.abs(b!.top - c!.top) < 0.5,
        stacked: a!.top < b!.top && b!.top < c!.top,
        small: section.matches(':state(tile-small)'),
        medium: section.matches(':state(tile-medium)'),
        labelWidth: label.offsetWidth,
      };
    });
  await mount(menuMarkup(markup('medium'), 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await read()).toMatchObject({ sameRow: true, small: false, medium: true });
  await mount(menuMarkup(markup('small'), 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  // Icon only: the label is visually hidden (one pixel) and stays for assistive technology.
  expect(await read()).toMatchObject({ sameRow: true, small: true, medium: false, labelWidth: 1 });
  await mount(menuMarkup(markup('medium'), 'macos'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  expect(await read()).toMatchObject({ stacked: true, small: false, medium: false });
});

test('a checked checkbox or radio tile looks different from an unchecked one, in forced colours too', async () => {
  const markup = `<glass-menu-section id="g" layout="medium">
      <glass-menu-item id="on" type="checkbox" checked><span slot="icon">1</span>On</glass-menu-item>
      <glass-menu-item id="off" type="checkbox"><span slot="icon">2</span>Off</glass-menu-item>
    </glass-menu-section>`;
  const looks = () =>
    page().evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const row = (id: string) => getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector('.row')!);
      const on = row('on');
      const off = row('off');
      return { fill: [on.backgroundColor, off.backgroundColor], text: [on.color, off.color] };
    });
  await mount(menuMarkup(markup, 'ios'));
  await page().evaluate(() => (document.getElementById('m') as HTMLElement).showPopover());
  const normal = await looks();
  expect(normal.fill[0]).not.toBe(normal.fill[1]);
  expect(normal.text[0]).not.toBe(normal.text[1]);
  await page().emulateMedia({ forcedColors: 'active' });
  const forced = await looks();
  expect(forced.fill[0]).not.toBe(forced.fill[1]);
});

test('the items of a tile row are still menu items, in order, and a section without a valid layout is a list', async () => {
  await mount(
    menuMarkup(`<glass-menu-section id="g" layout="small">
      <glass-menu-item id="a">One</glass-menu-item><glass-menu-item id="b">Two</glass-menu-item>
    </glass-menu-section>
    <glass-menu-section id="h" layout="wide"><glass-menu-item id="c">Three</glass-menu-item></glass-menu-section>`),
  );
  const roles = await page().evaluate(async () => {
    const items = ['a', 'b', 'c'].map((id) => document.getElementById(id) as HTMLElement & { internals: ElementInternals; updateComplete: Promise<unknown> });
    await Promise.all(items.map((item) => item.updateComplete));
    const wide = document.getElementById('h') as HTMLElement;
    return { roles: items.map((item) => item.internals.role), wideIsList: !wide.matches(':state(tile-small)') && !wide.matches(':state(tile-medium)') };
  });
  expect(roles).toEqual({ roles: ['menuitem', 'menuitem', 'menuitem'], wideIsList: true });
});
