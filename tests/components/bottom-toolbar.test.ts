// glass-bottom-toolbar (S32 C5-02): role and name, the iPhone and iPad sizes (84 and 58 high), the safe area below, no title,
// macOS sizes, the scroll state of the bottom edge, the roving keys and the overflow it shares with the toolbar base, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { buttons, toolbarHarness } from './toolbar-harness';

const { test, mount, settle, page, errors } = toolbarHarness();

const WIDE = 'style="inline-size: 80px"';

/** The padding, the height and the title of the bar, as the browser resolved them. */
const metrics = () =>
  page().evaluate(() => {
    const el = document.getElementById('bar')!;
    const style = getComputedStyle(el.shadowRoot!.querySelector('.base')!);
    return {
      height: el.getBoundingClientRect().height,
      padding: [style.paddingBlockStart, style.paddingInlineEnd, style.paddingBlockEnd, style.paddingInlineStart],
      titleDisplay: getComputedStyle(el.shadowRoot!.querySelector('.title')!).display,
    };
  });

const bar = (attrs = '', style = '', platform = 'ios') =>
  `<glass-bottom-toolbar id="bar" platform="${platform}" aria-label="Actions" style="${style}" ${attrs}><span slot="title">Hidden title</span>${buttons(3, () => WIDE)}</glass-bottom-toolbar>`;

test('role and name: a horizontal toolbar named by aria-label', async () => {
  await mount(bar());
  expect(
    await page().evaluate(() => {
      const el = document.getElementById('bar') as unknown as { internals: ElementInternals } & HTMLElement;
      return { role: el.internals.role, orientation: el.internals.ariaOrientation, attribute: el.getAttribute('role'), label: el.getAttribute('aria-label') };
    }),
  ).toEqual({ role: 'toolbar', orientation: 'horizontal', attribute: null, label: 'Actions' });
  expect(errors()).toEqual([]);
});

test('iPhone: padding 4/28/32/28 and 84 high; no title is shown, whatever is in the title slot', async () => {
  await page().setViewportSize({ width: 500, height: 700 });
  await mount(bar());
  const found = await metrics();
  expect(found.padding).toEqual(['4px', '28px', '32px', '28px']);
  expect(found.height).toBe(84);
  expect(found.titleDisplay).toBe('none');
});

test('iPad (a regular width): padding 4/10/10/10 and 58 high', async () => {
  await page().setViewportSize({ width: 900, height: 700 });
  await mount(bar());
  await page().waitForFunction(() => getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.base')!).paddingInlineStart === '10px');
  const found = await metrics();
  expect(found.padding).toEqual(['4px', '10px', '10px', '10px']);
  expect(found.height).toBe(58);
});

test('the space below is at least the bottom safe area (the home indicator)', async () => {
  await page().setViewportSize({ width: 500, height: 700 });
  await mount(`<div style="--glass-env-safe-area-inset-bottom: 40px">${bar()}</div>`);
  const found = await metrics();
  expect(found.padding[2]).toBe('40px');
  expect(found.height).toBe(4 + 48 + 40);
});

test('macOS keeps the shape with macOS sizes: padding 4/8/8/8 and a 36 high row, no title', async () => {
  await page().setViewportSize({ width: 500, height: 700 });
  await mount(bar('', '', 'macos'));
  await settle();
  const found = await metrics();
  expect(found.padding).toEqual(['4px', '8px', '8px', '8px']);
  expect(found.height).toBe(4 + 36 + 8);
  expect(found.titleDisplay).toBe('none');
});

test('the scroll state is about the bottom edge: content hidden below the scroller counts, content hidden above does not', async () => {
  await mount(`<div id="scroller" style="block-size: 200px; overflow: auto"><div style="block-size: 1000px">Tall</div></div>
    ${bar('scroll-target="scroller"')}`);
  const under = () => page().evaluate(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  // At the top there is content below the visible area: it is under the bottom bar.
  expect(await under()).toBe(true);
  await page().evaluate(() => document.getElementById('scroller')!.scrollTo(0, 5000));
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  await page().evaluate(() => document.getElementById('scroller')!.scrollTo(0, 100));
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
});

test('page scroller: content that grows after load updates the scrolled-under state without a scroll or a resize, and the observer stops with the bar', async () => {
  await mount(`<div id="content" style="block-size: 100px">Short page</div>${bar('', 'position: fixed; inset-block-end: 0')}`);
  const under = () => page().evaluate(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  expect(await under()).toBe(false);
  await page().evaluate(() => (document.getElementById('content')!.style.blockSize = '3000px'));
  await page().waitForFunction(() => (document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  await page().evaluate(() => (document.getElementById('content')!.style.blockSize = '100px'));
  await page().waitForFunction(() => !(document.getElementById('bar') as unknown as { internals: ElementInternals }).internals.states.has('scrolled-under'));
  // Removed from the page, the bar no longer follows the size of the page.
  const after = await page().evaluate(async () => {
    const detached = document.getElementById('bar') as unknown as HTMLElement & { internals: ElementInternals };
    detached.remove();
    document.getElementById('content')!.style.blockSize = '3000px';
    await new Promise((resolve) => setTimeout(resolve, 300));
    return detached.internals.states.has('scrolled-under');
  });
  expect(after).toBe(false);
  expect(errors()).toEqual([]);
});

test('roving focus and overflow work as in the toolbar: one Tab stop, arrow keys, and the hidden items are in the menu', async () => {
  await mount(`<button id="before">Before</button><glass-bottom-toolbar id="bar" platform="ios" aria-label="Actions" style="inline-size: 420px">${buttons(8, () => WIDE)}</glass-bottom-toolbar><button id="after">After</button>`);
  const flags = await page().evaluate(() => [...document.querySelectorAll('#bar > glass-button')].map((el) => el.hasAttribute('data-glass-overflowed')));
  const hidden = flags.filter(Boolean).length;
  expect(hidden).toBeGreaterThan(0);
  expect(flags).toEqual([...Array(8 - hidden).fill(false), ...Array(hidden).fill(true)]);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  await page().keyboard.press('End');
  expect(await page().evaluate(() => document.getElementById('bar')!.shadowRoot!.activeElement?.classList.contains('overflow'))).toBe(true);
  await page().keyboard.press('Tab');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('after');
  expect(errors()).toEqual([]);
});

test('axe: a named bottom bar has no violations', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1>${bar('', 'inline-size: 420px')}</main></div>`);
  expect(await axeViolations(page())).toEqual([]);
});
