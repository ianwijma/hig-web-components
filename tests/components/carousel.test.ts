// glass-carousel (S15, C3-15): roles and slide labels, scroll snap, Tab and arrow keys without a pointer, the previous and next
// buttons (controls modes per platform, paging, ends, labels), the methods, right-to-left, the scroll events on the host,
// Reduce Motion, settings at their levels, attribute removal, removal mid-scroll, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let warnings: string[];
let errors: string[];
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./carousel-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  warnings = [];
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type CarouselEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  label: string | null;
  controls: string | null;
  snap: string | null;
  previousLabel: string | null;
  nextLabel: string | null;
  slideLabel: string | null;
  internals: ElementInternals;
  next(): void;
  previous(): void;
  scrollToItem(index: number): void;
};

/*
 * The geometry of every test: a 700 px wide carousel with slides of 200 px, a gap of 10 px and an inset of 20 px. Slide i starts
 * at 20 + 210 i, so scrollLeft 210 i puts it at the inset; three slides fit fully (20 + 3 * 200 + 2 * 10 = 640 <= 680), the
 * fourth does not. Eight slides make the track 1710 px wide: the largest scroll position is 1010.
 */
const SIZE = 'inline-size: 700px; --glass-carousel-item-size: 200px; --glass-carousel-gap: 10px; --glass-carousel-inset: 20px;';
const ITEM = 210;
const PAGE = 3 * ITEM;
const MAX = 1010;

/** Eight plain slides. */
const slides = (count = 8, content = (index: number) => `<div style="block-size: 80px">Slide ${index + 1}</div>`) =>
  Array.from({ length: count }, (_, index) => content(index)).join('');

/** Slides with a link each. */
const links = (index: number) => `<div style="block-size: 80px"><a href="#s${index}">Link ${index + 1}</a></div>`;

/** Sets the page markup (one carousel) and waits until it has rendered and measured. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassCarousel.defineCarousel();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    const all = [...document.querySelectorAll('glass-carousel')] as CarouselEl[];
    await Promise.all(all.map((el) => el.updateComplete));
    // The measure after the first render asks for one more render (the ends, the tab stop).
    await new Promise((resolve) => setTimeout(resolve, 50));
    await Promise.all(all.map((el) => el.updateComplete));
  }, markup);
}

/** A carousel with the standard geometry. `attributes` go on the element, `inner` is the slides. */
const carousel = (attributes = '', inner = slides()) =>
  `<glass-carousel label="Apps" ${attributes} style="${SIZE}">${inner}</glass-carousel>`;

const scrollLeft = () => page.evaluate(() => document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller')!.scrollLeft);

/** Runs `action` in the page and resolves when the carousel has fired `scrollend` (or after 2 s). */
function scrollAfter<T = undefined>(action: (el: CarouselEl, arg: T) => void, arg?: T) {
  return page.evaluate(
    ([source, argument]) =>
      new Promise<number>((resolve) => {
        const el = document.querySelector('glass-carousel') as CarouselEl;
        const scroller = el.shadowRoot!.querySelector('.scroller') as HTMLElement;
        const done = (): void => {
          clearTimeout(timer);
          el.removeEventListener('scrollend', done);
          resolve(scroller.scrollLeft);
        };
        const timer = setTimeout(done, 2000);
        el.addEventListener('scrollend', done);
        // eslint-disable-next-line no-new-func
        new Function('el', 'arg', `return (${source})(el, arg)`)(el, argument);
      }),
    [action.toString(), arg] as const,
  );
}

/** Waits until the scroll position has not changed for 150 ms (for scrolling the keyboard started). */
function scrollIdle() {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const scroller = document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement;
        let last = scroller.scrollLeft;
        let quiet = 0;
        const tick = (): void => {
          const now = scroller.scrollLeft;
          quiet = now === last ? quiet + 1 : 0;
          last = now;
          if (quiet >= 10) resolve(now);
          else setTimeout(tick, 15);
        };
        tick();
      }),
  );
}

const buttons = () =>
  page.evaluate(() =>
    [...document.querySelector('glass-carousel')!.shadowRoot!.querySelectorAll('button')].map((button) => ({
      part: button.getAttribute('part'),
      label: button.getAttribute('aria-label'),
      controls: button.getAttribute('aria-controls'),
      disabled: button.getAttribute('aria-disabled') === 'true',
      opacity: getComputedStyle(button).opacity,
    })),
  );

const state = (name: string) => page.evaluate((n) => document.querySelector('glass-carousel')!.matches(`:state(${n})`), name);

const setAttribute = (name: string, value: string | null) =>
  page.evaluate(
    async ([n, v]) => {
      const el = document.querySelector('glass-carousel') as CarouselEl;
      if (v === null) el.removeAttribute(n!);
      else el.setAttribute(n!, v);
      await el.updateComplete;
    },
    [name, value] as const,
  );

// --- roles, names and slides ---

test('the host is a region called carousel, named by label, with a group per slide', async () => {
  await mount(carousel());
  const info = await page.evaluate(() => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    const groups = [...el.shadowRoot!.querySelectorAll('.slide')];
    return {
      role: el.internals.role,
      roleDescription: el.internals.ariaRoleDescription,
      name: el.internals.ariaLabel,
      groups: groups.map((group) => ({
        role: group.getAttribute('role'),
        roleDescription: group.getAttribute('aria-roledescription'),
        label: group.getAttribute('aria-label'),
        part: group.getAttribute('part'),
        slotted: (group.querySelector('slot') as HTMLSlotElement).assignedElements().map((child) => child.textContent),
      })),
      scrollerPart: el.shadowRoot!.querySelector('glass-scroll-view')!.getAttribute('part'),
    };
  });
  expect(info.role).toBe('region');
  expect(info.roleDescription).toBe('carousel');
  expect(info.name).toBe('Apps');
  expect(info.groups).toHaveLength(8);
  expect(info.groups[0]).toEqual({ role: 'group', roleDescription: 'slide', label: '1 of 8', part: 'slide', slotted: ['Slide 1'] });
  expect(info.groups[7]!.label).toBe('8 of 8');
  expect(info.groups[7]!.slotted).toEqual(['Slide 8']);
  expect(info.scrollerPart).toBe('scroller');
  expect(await page.locator('glass-carousel').ariaSnapshot()).toContain('group "1 of 8"');
});

test('slide-label is a template; slides added and removed follow', async () => {
  await mount(carousel('slide-label="Card {index}/{count}"', slides(3)));
  const labels = () =>
    page.evaluate(async () => {
      const el = document.querySelector('glass-carousel') as CarouselEl;
      await el.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 0));
      await el.updateComplete;
      return [...el.shadowRoot!.querySelectorAll('.slide')].map((group) => [
        group.getAttribute('aria-label'),
        (group.querySelector('slot') as HTMLSlotElement).assignedElements().map((child) => child.textContent).join(),
      ]);
    });
  expect(await labels()).toEqual([
    ['Card 1/3', 'Slide 1'],
    ['Card 2/3', 'Slide 2'],
    ['Card 3/3', 'Slide 3'],
  ]);
  await page.evaluate(() => {
    const el = document.querySelector('glass-carousel')!;
    el.append(Object.assign(document.createElement('div'), { textContent: 'Slide 4' }));
    el.firstElementChild!.remove();
  });
  expect(await labels()).toEqual([
    ['Card 1/3', 'Slide 2'],
    ['Card 2/3', 'Slide 3'],
    ['Card 3/3', 'Slide 4'],
  ]);
});

test('the name: a development warning only when there is none', async () => {
  await mount('<glass-carousel style="inline-size: 300px"><div>One</div></glass-carousel>');
  await page.waitForTimeout(50);
  expect(warnings.filter((text) => text.includes('glass-carousel') && text.includes('no accessible name'))).toHaveLength(1);
  warnings.length = 0;
  await page.evaluate(() => (document.body.innerHTML = '<glass-carousel aria-label="Photos"><div>One</div></glass-carousel>'));
  await page.waitForTimeout(50);
  await page.evaluate(() => (document.body.innerHTML = '<glass-carousel label="Photos"><div>One</div></glass-carousel>'));
  await page.waitForTimeout(50);
  expect(warnings.filter((text) => text.includes('no accessible name'))).toEqual([]);
});

// --- snap ---

test('snap="start" (default) stops a slide at the inset', async () => {
  await mount(carousel());
  const end = await scrollAfter((el) => (el.shadowRoot!.querySelector('.scroller') as HTMLElement).scrollTo({ left: 300, behavior: 'instant' }));
  expect(end).toBe(ITEM);
});

test('snap="center" centres a slide; snap="none" stops where it is', async () => {
  await mount(carousel('snap="center"'));
  await scrollAfter((el) => (el.shadowRoot!.querySelector('.scroller') as HTMLElement).scrollTo({ left: 300, behavior: 'instant' }));
  const offset = await page.evaluate(() => {
    const el = document.querySelector('glass-carousel')!;
    const box = el.shadowRoot!.querySelector('.scroller')!.getBoundingClientRect();
    const centres = [...el.shadowRoot!.querySelectorAll('.slide')].map((slide) => {
      const rect = slide.getBoundingClientRect();
      return Math.abs(rect.left + rect.width / 2 - (box.left + box.width / 2));
    });
    return Math.min(...centres);
  });
  expect(offset).toBeLessThan(2);
  await setAttribute('snap', 'none');
  await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement).scrollTo({ left: 300, behavior: 'instant' }));
  await page.waitForTimeout(100);
  expect(await scrollLeft()).toBe(300);
});

// --- without a pointer ---

test('Tab through slide content scrolls the focused link into view', async () => {
  await mount(carousel('motion="none"', slides(8, links)));
  // Some engines also stop on the scrolling region itself: Tab until the fifth link has the focus (at most ten stops).
  for (let count = 0; count < 10; count += 1) {
    await page.keyboard.press('Tab');
    if ((await page.evaluate(() => document.activeElement?.textContent)) === 'Link 5') break;
  }
  const focused = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement;
    const box = document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller')!.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    return { text: active.textContent, inside: rect.left >= box.left && rect.right <= box.right };
  });
  expect(focused).toEqual({ text: 'Link 5', inside: true });
  expect(await scrollIdle()).toBeGreaterThan(0);
});

test('the scroller is a tab stop only when no slide has focusable content, and the arrow keys scroll it', async () => {
  await mount(carousel('motion="none" controls="none"'));
  const tabIndex = () => page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement).tabIndex);
  expect(await tabIndex()).toBe(0);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('glass-carousel')!.shadowRoot!.activeElement?.className)).toBe('scroller');
  await page.keyboard.press('ArrowRight');
  expect(await scrollIdle()).toBeGreaterThan(0);

  await mount(carousel('', slides(8, links)));
  expect(await tabIndex()).toBe(-1);
  // Nothing to scroll: not a tab stop either.
  await mount(`<glass-carousel label="Few" style="inline-size: 700px"><div style="inline-size: 100px">One</div></glass-carousel>`);
  expect(await tabIndex()).toBe(-1);
});

test('a slide that gains a link takes the tab stop off the scroller', async () => {
  await mount(carousel());
  await page.evaluate(() => document.querySelector('glass-carousel')!.firstElementChild!.append(Object.assign(document.createElement('a'), { href: '#x', textContent: 'Go' })));
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement).tabIndex)).toBe(-1);
});

// --- the buttons ---

test('controls: automatic shows the buttons on macOS only; always on both; none on neither', async () => {
  const count = async (platform: string, controls: string | null) => {
    await mount(carousel(`platform="${platform}" ${controls === null ? '' : `controls="${controls}"`}`));
    return (await buttons()).length;
  };
  expect(await count('macos', null)).toBe(2);
  expect(await count('macos', 'automatic')).toBe(2);
  expect(await count('ios', null)).toBe(0);
  expect(await count('ios', 'automatic')).toBe(0);
  expect(await count('ios', 'always')).toBe(2);
  expect(await count('macos', 'always')).toBe(2);
  expect(await count('macos', 'none')).toBe(0);
  expect(await count('ios', 'none')).toBe(0);
  // An unknown value is the default.
  expect(await count('macos', 'sometimes')).toBe(2);
});

test('the buttons: native, named, controlling the scroller, disabled at the ends', async () => {
  await mount(carousel('platform="macos" controls="always" motion="none"'));
  expect(await buttons()).toEqual([
    { part: 'previous', label: 'Previous', controls: 'scroller', disabled: true, opacity: '1' },
    { part: 'next', label: 'Next', controls: 'scroller', disabled: false, opacity: '1' },
  ]);
  expect(await page.evaluate(() => document.querySelector('glass-carousel')!.shadowRoot!.querySelector('#scroller')!.getAttribute('part'))).toBe('scroller');
  await scrollAfter((el) => el.scrollToItem(7));
  expect(await scrollLeft()).toBe(MAX);
  await page.waitForTimeout(50);
  expect((await buttons()).map((entry) => entry.disabled)).toEqual([false, true]);
  await scrollAfter((el) => el.scrollToItem(2));
  await page.waitForTimeout(50);
  expect((await buttons()).map((entry) => entry.disabled)).toEqual([false, false]);
});

test('the buttons take a press up to the hit target (44 on a touch screen, 28 with a mouse) around the round shape', async () => {
  await mount(carousel('platform="ios" controls="always" motion="none"'));
  const hit = await page.evaluate(() => {
    const root = document.querySelector('glass-carousel')!.shadowRoot!;
    const button = root.querySelector('[part="next"]') as HTMLElement;
    const box = button.getBoundingClientRect();
    const token = parseFloat(getComputedStyle(button).getPropertyValue('--glass-size-hit-target'));
    // The press area is the larger of the circle and the hit target (the border box minus the 1px border: 30 here).
    const after = parseFloat(getComputedStyle(button, '::after').width);
    // A point just outside the circle but inside the target takes the press when the target is larger than the circle.
    const reach = (token - box.height) / 2;
    const probe = reach > 1 ? root.elementFromPoint(box.left + box.width / 2, box.top - Math.min(reach - 1, 5)) : button;
    return { token, size: box.width, after, probe: probe === button };
  });
  expect(hit.token).toBeGreaterThan(0);
  expect(hit.after).toBeGreaterThanOrEqual(Math.min(hit.token, hit.size - 2));
  expect(hit.after).toBe(Math.max(hit.size - 2, hit.token));
  expect(hit.probe).toBe(true);
});

test('Shift+Tab walks the same stops as Tab through slides and buttons', async () => {
  await mount(`<button id="before">Before</button>${carousel('platform="macos" controls="always" motion="none"', slides(8, links))}<button id="after">After</button>`);
  const stop = () =>
    page.evaluate(() => {
      const host = document.querySelector('glass-carousel')!;
      const inner = host.shadowRoot!.activeElement;
      if (inner) return inner.getAttribute('aria-label') ?? inner.className;
      return document.activeElement?.id || document.activeElement?.textContent || '';
    });
  const walk = async (key: string): Promise<string[]> => {
    const stops: string[] = [];
    for (let count = 0; count < 30; count += 1) {
      await page.keyboard.press(key);
      await page.waitForTimeout(20);
      const current = await stop();
      stops.push(current);
      if (current === (key === 'Tab' ? 'after' : 'before')) break;
    }
    return stops;
  };
  const forward = await walk('Tab');
  expect(forward.at(-1)).toBe('after');
  expect(forward).toContain('Next');
  // The shelf is scrolled to its end: Next is aria-disabled, but still a stop, and Shift+Tab meets it first.
  const backward = await walk('Shift+Tab');
  expect(backward.at(-1)).toBe('before');
  expect(backward).toEqual(forward.slice(0, -1).reverse());
});

test('a button that is aria-disabled by reaching the end keeps the focus', async () => {
  await mount(carousel('platform="macos" controls="always" motion="none"'));
  await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('button.next') as HTMLElement).focus());
  await page.keyboard.press('Enter');
  await scrollIdle();
  await page.keyboard.press('Enter');
  await scrollIdle();
  await page.waitForTimeout(50);
  expect(await scrollLeft()).toBe(MAX);
  expect(await page.evaluate(() => document.querySelector('glass-carousel')!.shadowRoot!.activeElement?.className)).toBe('button next');
});

test('previous-label and next-label replace the English names, and removing them brings the defaults back', async () => {
  await mount(carousel('platform="macos" controls="always" previous-label="Zurück" next-label="Weiter"'));
  expect((await buttons()).map((entry) => entry.label)).toEqual(['Zurück', 'Weiter']);
  await setAttribute('previous-label', null);
  await setAttribute('next-label', '');
  expect((await buttons()).map((entry) => entry.label)).toEqual(['Previous', 'Next']);
});

test('the buttons page by the number of fully visible slides, back and forth', async () => {
  await mount(carousel('platform="macos" controls="always" motion="none"'));
  const press = (name: 'previous' | 'next') =>
    scrollAfter((el, which) => (el.shadowRoot!.querySelector(`.button.${which}`) as HTMLButtonElement).click(), name);
  expect(await press('next')).toBe(PAGE);
  expect(await press('previous')).toBe(0);
  expect(await press('next')).toBe(PAGE);
  expect(await press('next')).toBe(MAX);
  // From the end, a page back is three slides from the first fully visible one.
  const back = await press('previous');
  expect(back).toBeGreaterThan(0);
  expect(back).toBeLessThan(MAX);
});

test('next(), previous() and scrollToItem()', async () => {
  await mount(carousel('motion="none"'));
  expect(await scrollAfter((el) => el.next())).toBe(PAGE);
  expect(await scrollAfter((el) => el.previous())).toBe(0);
  expect(await scrollAfter((el) => el.scrollToItem(4))).toBe(4 * ITEM);
  expect(await scrollAfter((el) => el.scrollToItem(0))).toBe(0);
  expect(await scrollAfter((el) => el.scrollToItem(99))).toBe(MAX);
  expect(await scrollAfter((el) => el.scrollToItem(-5))).toBe(0);
  // Nothing to do, nothing thrown.
  await page.evaluate(() => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    el.scrollToItem(Number.NaN);
    el.previous();
  });
  expect(await scrollLeft()).toBe(0);
  expect(errors).toEqual([]);
});

test('a carousel without slides does nothing and throws nothing', async () => {
  await mount(carousel('platform="macos" controls="always"', ''));
  await page.evaluate(() => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    el.next();
    el.previous();
    el.scrollToItem(0);
  });
  expect((await buttons()).map((entry) => entry.disabled)).toEqual([true, true]);
  expect(errors).toEqual([]);
});

test('automatic buttons fade in on hover and when focus is inside, and out again', async () => {
  await mount(carousel('platform="macos"'));
  const opacities = () => page.evaluate(() => [...document.querySelector('glass-carousel')!.shadowRoot!.querySelectorAll('button')].map((b) => getComputedStyle(b).opacity));
  const waitFor = (value: string) =>
    page.waitForFunction(
      (v) => [...document.querySelector('glass-carousel')!.shadowRoot!.querySelectorAll('button')].every((b) => getComputedStyle(b).opacity === v),
      value,
    );
  expect(await opacities()).toEqual(['0', '0']);
  expect(await state('controls-visible')).toBe(false);
  await page.locator('glass-carousel').hover();
  await waitFor('1');
  expect(await state('controls-visible')).toBe(true);
  await page.mouse.move(0, 400);
  await waitFor('0');
  expect(await state('controls-visible')).toBe(false);
  // Keyboard focus inside shows them, also the one that was hidden.
  await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('button.next') as HTMLElement).focus());
  await waitFor('1');
  expect(await state('controls-visible')).toBe(true);
  await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.activeElement as HTMLElement).blur());
  await waitFor('0');
});

test('a hidden automatic button does not catch the pointer', async () => {
  await mount(carousel('platform="macos" motion="none"', slides(8, links)));
  const hit = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-carousel')!.shadowRoot!;
      const rect = root.querySelector('button.next')!.getBoundingClientRect();
      // What is at the middle of the next button, in the shadow tree.
      return root.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('button') != null;
    });
  expect(await hit()).toBe(false);
  await page.locator('glass-carousel').hover();
  await page.waitForTimeout(50);
  expect(await hit()).toBe(true);
});

test('the chevrons mirror in right-to-left text and next goes towards the inline end', async () => {
  await mount(carousel('dir="rtl" platform="macos" controls="always" motion="none"'));
  const flips = () =>
    page.evaluate(() =>
      [...document.querySelector('glass-carousel')!.shadowRoot!.querySelectorAll('glass-tabler-icon')].map(
        (icon) => getComputedStyle(icon.shadowRoot!.querySelector('.base')!).transform !== 'none',
      ),
    );
  expect(await flips()).toEqual([true, true]);
  const places = await page.evaluate(() => {
    const el = document.querySelector('glass-carousel')!;
    const box = el.getBoundingClientRect();
    const previous = el.shadowRoot!.querySelector('button.previous')!.getBoundingClientRect();
    const next = el.shadowRoot!.querySelector('button.next')!.getBoundingClientRect();
    return { previousIsRight: previous.left > box.left + box.width / 2, nextIsLeft: next.right < box.left + box.width / 2 };
  });
  expect(places).toEqual({ previousIsRight: true, nextIsLeft: true });
  // The first slide is at the right.
  const first = await page.evaluate(() => {
    const el = document.querySelector('glass-carousel')!;
    const box = el.shadowRoot!.querySelector('.scroller')!.getBoundingClientRect();
    return box.right - el.shadowRoot!.querySelector('.slide')!.getBoundingClientRect().right;
  });
  expect(first).toBe(20);
  expect((await buttons()).map((entry) => entry.disabled)).toEqual([true, false]);
  expect(Math.abs(await scrollAfter((el) => el.next()))).toBe(PAGE);
  expect(await scrollLeft()).toBe(-PAGE);
  expect(Math.abs(await scrollAfter((el) => el.previous()))).toBe(0);
  expect(Math.abs(await scrollAfter((el) => el.scrollToItem(2)))).toBe(2 * ITEM);
  expect(await scrollLeft()).toBe(-2 * ITEM);
  // The button does the same.
  expect(Math.abs(await scrollAfter((el) => (el.shadowRoot!.querySelector('button.next') as HTMLButtonElement).click()))).toBe(MAX);
});

test('left-to-right chevrons are not mirrored', async () => {
  await mount(carousel('platform="macos" controls="always"'));
  const flips = await page.evaluate(() =>
    [...document.querySelector('glass-carousel')!.shadowRoot!.querySelectorAll('glass-tabler-icon')].map(
      (icon) => getComputedStyle(icon.shadowRoot!.querySelector('.base')!).transform !== 'none',
    ),
  );
  expect(flips).toEqual([false, false]);
});

// --- events ---

test('scroll and scrollend fire on the host as new events that do not bubble', async () => {
  await mount(carousel('motion="none"'));
  const log = await page.evaluate(
    () =>
      new Promise<{ own: string[]; bubbled: string[]; captured: string[]; targets: boolean[]; flags: boolean[] }>((resolve) => {
        const el = document.querySelector('glass-carousel') as CarouselEl;
        const own: string[] = [];
        const bubbled: string[] = [];
        const captured: string[] = [];
        const targets: boolean[] = [];
        const flags: boolean[] = [];
        for (const type of ['scroll', 'scrollend']) {
          el.addEventListener(type, (event) => {
            own.push(type);
            targets.push(event.target === el);
            flags.push(event.bubbles || event.composed);
          });
          document.addEventListener(type, () => bubbled.push(type));
          document.addEventListener(type, () => captured.push(type), true);
        }
        el.addEventListener('scrollend', () => setTimeout(() => resolve({ own, bubbled, captured, targets, flags }), 30));
        el.next();
      }),
  );
  expect(log.own).toContain('scroll');
  expect(log.own).toContain('scrollend');
  expect(log.targets.every(Boolean)).toBe(true);
  expect(log.flags.every((flag) => flag === false)).toBe(true);
  expect(log.bubbled).toEqual([]);
  expect(log.captured).toContain('scroll');
});

// --- motion ---

/** The `behavior` the next page asks the scroller for. */
async function pagingBehavior(attributes: string) {
  await mount(carousel(`platform="macos" controls="always" ${attributes}`));
  return page.evaluate(() => {
    const scroller = document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement;
    let behavior: string | undefined;
    const original = scroller.scrollBy.bind(scroller);
    scroller.scrollBy = ((options: ScrollToOptions) => {
      behavior = options.behavior;
      original(options);
    }) as typeof scroller.scrollBy;
    (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('button.next') as HTMLButtonElement).click();
    return behavior;
  });
}

test('paging scrolls smoothly, and jumps under Reduce Motion and motion="none"', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await pagingBehavior('')).toBe('smooth');
  expect(await pagingBehavior('motion="full"')).toBe('smooth');
  expect(await pagingBehavior('motion="reduced"')).toBe('auto');
  expect(await pagingBehavior('motion="none"')).toBe('auto');
  expect(await pagingBehavior('motion-scroll="none"')).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await pagingBehavior('')).toBe('auto');
  expect(await pagingBehavior('motion="full"')).toBe('smooth');
});

test('the motion and platform settings are read at the four levels', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Global.
  await page.evaluate(() => window.glassCarousel.configure({ motion: 'none', platform: 'ios' }));
  await mount(carousel());
  expect(await buttons()).toEqual([]);
  expect(await state('platform-ios')).toBe(true);
  // The component's own attribute wins over the global setting.
  await setAttribute('platform', 'macos');
  expect((await buttons()).length).toBe(2);
  await setAttribute('controls', 'always');
  await page.evaluate(() => {
    const scroller = document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement;
    (window as unknown as { behavior: string | undefined }).behavior = undefined;
    const original = scroller.scrollBy.bind(scroller);
    scroller.scrollBy = ((options: ScrollToOptions) => {
      (window as unknown as { behavior: string | undefined }).behavior = options.behavior;
      original(options);
    }) as typeof scroller.scrollBy;
    (document.querySelector('glass-carousel') as CarouselEl).next();
  });
  expect(await page.evaluate(() => (window as unknown as { behavior: string }).behavior)).toBe('auto');
  await page.evaluate(() => window.glassCarousel.resetConfig());
});

test('scrolling="ios" reaches the inner scroll view', async () => {
  await mount(carousel('scrolling="ios"'));
  expect(await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement).style.overscrollBehavior)).toBe('none');
  await mount(carousel());
  expect(await page.evaluate(() => (document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.scroller') as HTMLElement).style.overscrollBehavior)).toBe('');
});

// --- attribute removal, null, removal mid-scroll ---

test('removing an attribute or setting a property to null brings the default back and throws nothing', async () => {
  await mount(carousel('platform="macos" controls="always" snap="center" previous-label="A" next-label="B" slide-label="S{index}"'));
  await page.evaluate(async () => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    for (const name of ['controls', 'snap', 'previous-label', 'next-label', 'slide-label', 'label']) el.removeAttribute(name);
    await el.updateComplete;
  });
  expect(await state('snap-center')).toBe(false);
  expect((await buttons()).map((entry) => entry.label)).toEqual(['Previous', 'Next']);
  expect(await page.evaluate(() => document.querySelector('glass-carousel')!.shadowRoot!.querySelector('.slide')!.getAttribute('aria-label'))).toBe('1 of 8');
  expect(await state('controls-automatic')).toBe(true);
  await page.evaluate(async () => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    el.controls = null;
    el.snap = null;
    el.label = null;
    el.previousLabel = null;
    el.nextLabel = null;
    el.slideLabel = null;
    await el.updateComplete;
    el.next();
  });
  expect((await buttons()).map((entry) => entry.label)).toEqual(['Previous', 'Next']);
  expect(errors).toEqual([]);
});

test('removal mid-scroll leaves no listener and no error behind', async () => {
  await page.evaluate(() => {
    // Counts the listeners that are added and not removed, per target, for the types the carousel uses.
    const live = new Map<EventTarget, Map<string, number>>();
    const types = new Set(['scroll', 'scrollend', 'click', 'focusin', 'focusout']);
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest: [unknown, unknown?]) {
      if (types.has(type)) {
        const entry = live.get(this) ?? new Map<string, number>();
        entry.set(type, (entry.get(type) ?? 0) + 1);
        live.set(this, entry);
      }
      return (add as (...args: unknown[]) => void).call(this, type, ...rest);
    } as typeof add;
    EventTarget.prototype.removeEventListener = function (this: EventTarget, type: string, ...rest: [unknown, unknown?]) {
      const entry = live.get(this);
      if (entry?.has(type)) entry.set(type, entry.get(type)! - 1);
      return (remove as (...args: unknown[]) => void).call(this, type, ...rest);
    } as typeof remove;
    (window as unknown as { live: typeof live }).live = live;
  });
  await mount(carousel('platform="macos" controls="always" motion="full"'));
  const result = await page.evaluate(
    () =>
      new Promise<{ left: string[]; seen: number }>((resolve) => {
        const el = document.querySelector('glass-carousel') as CarouselEl;
        const live = (window as unknown as { live: Map<EventTarget, Map<string, number>> }).live;
        const root = el.shadowRoot!;
        const mine = (target: EventTarget): boolean =>
          target === el || target === root || (target instanceof Node && root.contains(target) && (target as Element).localName === 'glass-scroll-view');
        let seen = 0;
        el.addEventListener('scroll', () => (seen += 1));
        el.next();
        // Part of the way through the smooth scroll.
        setTimeout(() => {
          el.remove();
          const before = seen;
          setTimeout(() => {
            const left: string[] = [];
            for (const [target, types] of live) {
              if (!mine(target)) continue;
              for (const [type, count] of types) if (count > 0 && type !== 'scroll') left.push(`${(target as Element).localName ?? 'root'}:${type}:${count}`);
            }
            resolve({ left, seen: seen - before });
          }, 300);
        }, 60);
      }),
  );
  // The carousel's own listeners are gone (the test's `scroll` listener is not counted). A removed carousel fires nothing more.
  expect(result.left).toEqual([]);
  expect(result.seen).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('a carousel that is moved keeps working', async () => {
  await mount(`${carousel('motion="none"')}<div id="other"></div>`);
  await page.evaluate(async () => {
    const el = document.querySelector('glass-carousel') as CarouselEl;
    document.querySelector('#other')!.append(el);
    await el.updateComplete;
  });
  expect(await scrollAfter((el) => el.next())).toBe(PAGE);
});

// --- axe ---

async function axe() {
  // The page rules of axe (title, language, a first heading) are not about the carousel.
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'Carousel';
    document.querySelector('main')!.prepend(Object.assign(document.createElement('h1'), { textContent: 'Carousel' }));
  });
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
}

test('axe: the carousel with buttons, with links, and in right-to-left text', async () => {
  await mount(`<main>${carousel('platform="macos" controls="always"', slides(8, links))}</main>`);
  expect(await axe()).toEqual([]);
  await mount(`<main>${carousel('platform="macos" controls="always" dir="rtl" lang="ar"')}</main>`);
  expect(await axe()).toEqual([]);
  await mount(`<main>${carousel('platform="ios"')}</main>`);
  expect(await axe()).toEqual([]);
});
