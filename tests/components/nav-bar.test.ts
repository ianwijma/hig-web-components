// glass-nav-bar (S33 C5-05): the toolbar row and its name, the heading, the back button, the large title that collapses (sticky in
// the scroller, over a scroller, on macOS, with Reduce Motion), the shapes that move with the row, right-to-left text and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { navHarness } from './nav-harness';

const { test, mount, settle, page, errors, warnings } = navHarness();

const LINES = Array.from({ length: 40 }, (_, index) => `<p style="margin: 0; block-size: 40px">Line ${index}</p>`).join('');

/** A bar (id `bar`) at the top of a section (id `screen`) that scrolls. */
function screen(attrs: string, items = '', extra = ''): string {
  return `<section id="screen" aria-label="Screen" tabindex="0" style="overflow: auto; block-size: 400px; inline-size: 402px" ${extra}>
    <glass-nav-bar id="bar" platform="ios" ${attrs}>${items}</glass-nav-bar>${LINES}</section>`;
}

const TRAILING = '<glass-button slot="trailing" id="done" type="button" variant="glass">Done</glass-button>';

/** Scrolls and waits until the title in the bar is at rest. */
async function scrollTo(top: number, id = 'screen'): Promise<void> {
  await page().evaluate(([to, target]) => document.getElementById(target)!.scrollTo({ top: to, behavior: 'instant' }), [top, id] as const);
  await settle();
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.title')!.getAnimations().length === 0);
}

/** Where things are, relative to the top of the element that scrolls. */
const look = () =>
  page().evaluate(() => {
    const bar = document.getElementById('bar')!;
    const root = bar.shadowRoot!;
    const top = document.getElementById('screen')!.getBoundingClientRect().top;
    const title = root.querySelector<HTMLElement>('.title')!;
    const large = root.querySelector<HTMLElement>('.large');
    const y = (element: Element | null) => (element ? Math.round(element.getBoundingClientRect().top - top) : null);
    const line = document.querySelector('#screen p');
    return {
      collapsed: bar.matches(':state(collapsed)'),
      row: y(root.querySelector('.base')),
      large: y(large),
      content: y(line),
      titleOpacity: Number(getComputedStyle(title).opacity),
      largeOpacity: large ? Number(getComputedStyle(large).opacity) : null,
      headings: [title, large].filter((heading) => heading && heading.getAttribute('aria-hidden') !== 'true').map((heading) => heading!.className),
    };
  });

test('row: role toolbar in a header, named by the heading, or by aria-label on the host', async () => {
  await mount(screen('heading="Inbox"'));
  const read = () =>
    page().evaluate(() => {
      const base = document.getElementById('bar')!.shadowRoot!.querySelector('.base')!;
      return { role: base.getAttribute('role'), name: base.getAttribute('aria-label'), parent: base.closest('header') !== null };
    });
  expect(await read()).toEqual({ role: 'toolbar', name: 'Inbox', parent: true });
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('aria-label', 'Mail actions'));
  await settle();
  expect(await read()).toEqual({ role: 'toolbar', name: 'Mail actions', parent: true });
  expect(errors()).toEqual([]);
  expect(warnings()).toEqual([]);
});

test('title: without large-title it shows in the bar, as a heading of the given level, centred in the bar on iOS', async () => {
  await mount(screen('heading="Inbox" heading-level="2" back-button="visible"'));
  expect(await look()).toMatchObject({ collapsed: false, row: 0, large: null, content: 54, titleOpacity: 1, headings: ['title'] });
  const [level, off] = await page().evaluate(() => {
    const bar = document.getElementById('bar')!;
    const title = bar.shadowRoot!.querySelector('.title')!;
    const a = bar.getBoundingClientRect();
    const b = title.getBoundingClientRect();
    return [title.getAttribute('aria-level'), Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2)] as const;
  });
  expect(level).toBe('2');
  expect(off).toBeLessThan(1);
});

test('large title: at the top it is the heading, it scrolls away with the content while the row stays, and it comes back', async () => {
  await mount(screen('heading="Inbox" large-title', TRAILING));
  expect(await look()).toMatchObject({ collapsed: false, row: 0, large: 54, content: 105, titleOpacity: 0, largeOpacity: 1, headings: ['large'] });
  await scrollTo(20);
  const half = await look();
  expect(half).toMatchObject({ collapsed: false, row: 0, large: 34, content: 85, titleOpacity: 0, headings: ['large'] });
  expect(half.largeOpacity).toBeCloseTo(1 - 1.25 * (20 / 51), 2);
  await scrollTo(300);
  expect(await look()).toMatchObject({ collapsed: true, row: 0, titleOpacity: 1, largeOpacity: 0, headings: ['title'] });
  await scrollTo(0);
  expect(await look()).toMatchObject({ collapsed: false, row: 0, large: 54, content: 105, titleOpacity: 0, largeOpacity: 1, headings: ['large'] });
});

test('large title: the merged glass of the items stays on the items while the bar collapses', async () => {
  // Two items with no gap: they merge, so the bar draws one shape for them.
  await mount(
    screen(
      'heading="Inbox" large-title style="--glass-space-bar-gap: 0px; --glass-space-toolbar-effect-group: 16px"',
      `<glass-button slot="trailing" type="button" variant="glass">Edit</glass-button>${TRAILING}`,
    ),
  );
  await page().waitForFunction(() => [...document.getElementById('bar')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].some((surface) => surface.getBoundingClientRect().width > 0));
  const off = () =>
    page().evaluate(() => {
      const items = [...document.querySelectorAll('#bar > glass-button')].map((item) => item.getBoundingClientRect());
      const shape = [...document.getElementById('bar')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].map((surface) => surface.getBoundingClientRect()).find((box) => box.width > 0)!;
      const middle = (from: number, to: number) => (from + to) / 2;
      const top = Math.min(...items.map((item) => item.top));
      const bottom = Math.max(...items.map((item) => item.bottom));
      const left = Math.min(...items.map((item) => item.left));
      const right = Math.max(...items.map((item) => item.right));
      return Math.hypot(middle(shape.left, shape.right) - middle(left, right), middle(shape.top, shape.bottom) - middle(top, bottom));
    });
  expect(await off()).toBeLessThan(2);
  await scrollTo(200);
  expect(await off()).toBeLessThan(2);
});

test('large title over a scroller: scroll-target moves it, the state overlaid is set and the scroller gets the pointer', async () => {
  await mount(`<div id="screen" style="position: relative; inline-size: 402px">
    <glass-scroll-view id="view" aria-label="Lines" style="block-size: 400px"><div style="padding-block-start: 105px">${LINES}</div></glass-scroll-view>
    <glass-nav-bar id="bar" platform="ios" heading="Inbox" large-title scroll-target="view"></glass-nav-bar></div>`);
  expect(await page().evaluate(() => document.getElementById('bar')!.matches(':state(overlaid)'))).toBe(true);
  expect(await look()).toMatchObject({ row: 0, large: 54, content: 105, titleOpacity: 0, collapsed: false });
  expect(await page().evaluate(() => document.elementFromPoint(200, 70)?.closest('glass-nav-bar') === null)).toBe(true);
  await scrollTo(20, 'view');
  expect(await look()).toMatchObject({ row: 0, large: 34, content: 85 });
  await scrollTo(200, 'view');
  expect(await look()).toMatchObject({ row: 0, collapsed: true, titleOpacity: 1, largeOpacity: 0 });
});

test('large title with the page as the scroller', async () => {
  await mount(`<main id="screen"><glass-nav-bar id="bar" platform="ios" heading="Inbox" large-title></glass-nav-bar>${LINES}</main>`);
  await page().evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
  await settle();
  expect(
    await page().evaluate(() => {
      const bar = document.getElementById('bar')!;
      return [bar.matches(':state(collapsed)'), Math.round(bar.shadowRoot!.querySelector('.base')!.getBoundingClientRect().top)];
    }),
  ).toEqual([true, 0]);
});

test('macOS has no large title: the title sits in the bar, and a live platform change follows', async () => {
  await mount(screen('heading="Inbox" large-title'));
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'macos'));
  await settle();
  expect(await look()).toMatchObject({ collapsed: false, large: null, content: 44, titleOpacity: 1, headings: ['title'] });
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'ios'));
  await settle();
  expect(await look()).toMatchObject({ large: 54, titleOpacity: 0, headings: ['large'] });
});

test('a centre item takes the place of the title in the bar on iOS, so the large title stays the heading', async () => {
  await mount(screen('heading="Inbox" large-title', '<glass-button type="button" variant="glass">Edit</glass-button>'));
  await scrollTo(300);
  expect(await look()).toMatchObject({ collapsed: true, headings: ['title', 'large'] });
  expect(await page().evaluate(() => getComputedStyle(document.getElementById('bar')!.shadowRoot!.querySelector('.title')!).display)).toBe('none');
});

test('motion: the title fades; motion="none" shows it at once', async () => {
  await mount(screen('heading="Inbox" large-title motion="reduced"'));
  const animations = () =>
    page().evaluate(async () => {
      document.getElementById('screen')!.scrollTop = 200;
      const bar = document.getElementById('bar')!;
      while (!bar.matches(':state(collapsed)')) await new Promise(requestAnimationFrame);
      return bar.shadowRoot!.querySelector('.title')!.getAnimations().flatMap((animation) => Object.keys((animation.effect as KeyframeEffect).getKeyframes()[0]!)).filter((key) => ['opacity', 'translate', 'scale', 'transform'].includes(key));
    });
  expect(await animations()).toEqual(['opacity']);
  await mount(screen('heading="Inbox" large-title motion="none"'));
  expect(await animations()).toEqual([]);
});

test('back button: hidden by default, first Tab stop when visible, goes back in the browser history', async () => {
  await mount(screen('heading="Inbox"', TRAILING));
  const back = () => page().evaluate(() => document.getElementById('bar')!.shadowRoot!.querySelector('.back')?.shadowRoot!.querySelector('button')!.getAttribute('aria-label') ?? null);
  expect(await back()).toBeNull();
  await page().evaluate(() => {
    history.pushState(null, '', '/next');
    document.getElementById('bar')!.setAttribute('back-button', 'visible');
    document.getElementById('bar')!.setAttribute('back-label', 'Zurück');
  });
  await settle();
  expect(await back()).toBe('Zurück');
  // One Tab stop for the bar: the back button, then the arrow keys.
  await page().focus('#screen');
  await page().keyboard.press('Tab');
  const active = () =>
    page().evaluate(() => {
      const inside = document.getElementById('bar')!.shadowRoot!.activeElement;
      return inside ? inside.className : document.activeElement!.id;
    });
  expect(await active()).toBe('back');
  await page().keyboard.press('ArrowRight');
  expect(await active()).toBe('done');
  await page().keyboard.press('ArrowLeft');
  expect(await active()).toBe('back');
  await page().keyboard.press('Enter');
  await page().waitForURL('**/start');
  expect(errors()).toEqual([]);
});

test('back button: preventDefault on its click keeps the bar from going back', async () => {
  await mount(screen('heading="Inbox" back-button="visible"'));
  await page().evaluate(() => {
    history.pushState(null, '', '/next');
    document.getElementById('bar')!.addEventListener('click', (event) => event.preventDefault());
  });
  await page().locator('#bar .back').click();
  await page().waitForTimeout(200);
  expect(new URL(page().url()).pathname).toBe('/next');
});

test('right-to-left: the back button is at the right and its chevron is mirrored', async () => {
  await mount(screen('heading="Inbox" back-button="visible"', '', 'dir="rtl"'));
  expect(
    await page().evaluate(() => {
      const bar = document.getElementById('bar')!;
      const back = bar.shadowRoot!.querySelector('.back')!.getBoundingClientRect();
      const box = bar.getBoundingClientRect();
      return back.left > (box.left + box.right) / 2;
    }),
  ).toBe(true);
  // Mirrored: a negative horizontal scale on the glyph or a wrapper of it. In left-to-right text there is none.
  const mirrored = () =>
    page().evaluate(() => {
      const icon = document.getElementById('bar')!.shadowRoot!.querySelector('.back')!.shadowRoot!.querySelector('glass-tabler-icon')!;
      return [icon, ...icon.shadowRoot!.querySelectorAll('*')].some((el) => {
        const style = getComputedStyle(el);
        return new DOMMatrix(style.transform).a < 0 || style.scale.startsWith('-1');
      });
    });
  expect(await mirrored()).toBe(true);
  await page().evaluate(() => document.getElementById('screen')!.setAttribute('dir', 'ltr'));
  await settle();
  expect(await mirrored()).toBe(false);
});

test('settings: platform from the component, an area and the global config', async () => {
  await mount(`<glass-config platform="macos"><glass-nav-bar id="bar" heading="Inbox" large-title></glass-nav-bar></glass-config>`);
  const large = () => page().evaluate(() => document.getElementById('bar')!.matches(':state(large-title)'));
  expect(await large()).toBe(false);
  await page().evaluate(() => document.getElementById('bar')!.setAttribute('platform', 'ios'));
  await settle();
  expect(await large()).toBe(true);
  await mount(`<glass-nav-bar id="bar" heading="Inbox" large-title></glass-nav-bar>`);
  await page().evaluate(() => window.glassNavigation.configure({ platform: 'ios' }));
  await settle();
  expect(await large()).toBe(true);
  await page().evaluate(() => window.glassNavigation.configure({ platform: 'macos' }));
  await settle();
  expect(await large()).toBe(false);
});

test('a stack that is defined well after the bar: the bar follows the scroll of its screen, not of the page', async () => {
  await page().evaluate((lines) => {
    window.glassNavigation.defineBar();
    document.body.innerHTML = `<glass-nav-stack style="block-size: 400px"><section id="screen" data-screen="a" aria-label="A">
      <glass-nav-bar id="bar" platform="ios" heading="Inbox" large-title></glass-nav-bar>${lines}</section></glass-nav-stack>`;
  }, LINES);
  await settle();
  await page().evaluate(() => window.glassNavigation.defineStack());
  await settle();
  await scrollTo(200);
  expect(await look()).toMatchObject({ collapsed: true, row: 0, titleOpacity: 1 });
});

test('axe: no violations, expanded and collapsed', async () => {
  await mount(screen('heading="Inbox" large-title back-button="visible"', TRAILING));
  expect(await axeViolations(page())).toEqual([]);
  await scrollTo(300);
  expect(await axeViolations(page())).toEqual([]);
});
