import { expect, test, type Page } from '@playwright/test';
import { openStory } from './support/stories';

// glass-popover stories (S09): what the pictures must show, as measurements, in all three browsers. The pictures
// themselves are compared by stories.spec.ts, which picks every story up (baselines: `bun run test:visual:update`).

const base = { platform: 'macos', colorScheme: 'light' };

interface PopoverFacts {
  open: boolean;
  side: string | null;
  offset: number | null;
  level: string | null;
  renderer: string | null;
  /** Box of the popover and of its anchor (the button before it). */
  box: { left: number; right: number; top: number; bottom: number };
  anchor: { left: number; right: number; top: number; bottom: number } | null;
}

/** Waits until every popover that should be open is open and its arrow stopped changing for a few frames. */
async function ready(page: Page, open: number): Promise<void> {
  await page.waitForFunction((count) => document.querySelectorAll('glass-popover:popover-open').length === count, open);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const read = () =>
          JSON.stringify(
            [...document.querySelectorAll('glass-popover')].map(
              (popover) => (popover.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: unknown } | null)?.tail ?? null,
            ),
          );
        let last = '';
        let stable = 0;
        const step = () => {
          const now = read();
          stable = now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 6) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

/** What each popover on the page looks like, in document order. */
function facts(page: Page): Promise<PopoverFacts[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('glass-popover')].map((popover) => {
      const surface = popover.shadowRoot!.querySelector('glass-surface') as (HTMLElement & { tail?: { side: string; offset: number } | null; glassLevel?: string | null }) | null;
      const anchor = popover.previousElementSibling as HTMLElement | null;
      const rect = (element: Element) => {
        const r = element.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      return {
        open: popover.matches(':popover-open'),
        side: surface?.tail?.side ?? null,
        offset: surface?.tail?.offset ?? null,
        level: surface?.glassLevel ?? null,
        renderer: popover.getAttribute('renderer'),
        box: rect(popover),
        anchor: anchor ? rect(anchor) : null,
      };
    }),
  );
}

test('states: five popovers are open, the closed one is not', async ({ page }) => {
  await openStory(page, 'components-popover--states', base);
  await ready(page, 5);
  const all = await facts(page);
  expect(all.map((entry) => entry.open)).toEqual([false, true, true, true, true, true]);
  // Every open one has its arrow on the edge facing the anchor.
  expect(all.slice(1).map((entry) => entry.side)).toEqual(['top', 'top', 'top', 'top', 'top']);
});

test('placements: the arrow is on the edge that faces the anchor', async ({ page }) => {
  await openStory(page, 'components-popover--placements', base);
  await ready(page, 4);
  const all = await facts(page);
  // bottom, top, end, start
  expect(all.map((entry) => entry.side)).toEqual(['top', 'bottom', 'left', 'right']);
  expect(all[0]!.box.top).toBeGreaterThan(all[0]!.anchor!.bottom);
  expect(all[1]!.box.bottom).toBeLessThan(all[1]!.anchor!.top);
  expect(all[2]!.box.left).toBeGreaterThan(all[2]!.anchor!.right);
  expect(all[3]!.box.right).toBeLessThan(all[3]!.anchor!.left);
});

test('rtl: start and end swap sides, the arrow side stays physical', async ({ page }) => {
  await openStory(page, 'components-popover--rtl', base);
  await ready(page, 4);
  const all = await facts(page);
  // bottom, start, end, top: in right-to-left text start is the right side of the anchor.
  expect(all.map((entry) => entry.side)).toEqual(['top', 'left', 'right', 'bottom']);
  expect(all[1]!.box.left).toBeGreaterThan(all[1]!.anchor!.right);
  expect(all[2]!.box.right).toBeLessThan(all[2]!.anchor!.left);
});

test('flipped: a popover without room goes to the other side and the arrow flips with it', async ({ page }) => {
  await openStory(page, 'components-popover--flipped', base);
  await ready(page, 2);
  const [bottomAsked, topAsked] = await facts(page);
  expect(bottomAsked!.box.bottom).toBeLessThanOrEqual(bottomAsked!.anchor!.top);
  expect(bottomAsked!.side).toBe('bottom');
  expect(topAsked!.box.top).toBeGreaterThanOrEqual(topAsked!.anchor!.bottom);
  expect(topAsked!.side).toBe('top');
});

test('viewport edges: every popover is inside the window and its arrow is clear of the corners', async ({ page }) => {
  await openStory(page, 'components-popover--viewport-edges', base);
  await ready(page, 4);
  const width = await page.evaluate(() => window.innerWidth);
  for (const entry of await facts(page)) {
    expect(entry.box.left).toBeGreaterThanOrEqual(0);
    expect(entry.box.right).toBeLessThanOrEqual(width);
    expect(entry.side).toBe('top');
    // radius 20 plus half of the macOS arrow width 39
    expect(entry.offset!).toBeGreaterThanOrEqual(39.5 - 1);
  }
});

test('glass levels: five popovers, thick is the default', async ({ page }) => {
  await openStory(page, 'components-popover--glass-levels', base);
  await ready(page, 5);
  expect((await facts(page)).map((entry) => entry.level)).toEqual(['frosted', 'thick', 'regular', 'thin', 'clear']);
});

test('default: the popover is thick and closed, the button opens it', async ({ page }) => {
  await openStory(page, 'components-popover--default', base);
  expect((await facts(page))[0]).toMatchObject({ open: false, level: 'thick' });
  await page.click('glass-button');
  await ready(page, 1);
  expect((await facts(page))[0]).toMatchObject({ open: true, side: 'top' });
});

test('renderers: css, svg and webgl each keep the arrow', async ({ page }) => {
  await openStory(page, 'components-popover--renderers', base);
  await ready(page, 3);
  const all = await facts(page);
  expect(all.map((entry) => entry.renderer)).toEqual(['css', 'svg', 'webgl']);
  expect(all.map((entry) => entry.side)).toEqual(['top', 'top', 'top']);
});

for (const [story, grabber, close] of [
  ['sheet-default', true, false],
  ['sheet-grabber', true, false],
  ['sheet-close', false, true],
  ['sheet-both', true, true],
] as const) {
  test(`${story}: the sheet shows ${grabber ? 'the grabber' : 'no grabber'} and ${close ? 'the close button' : 'no close button'}`, async ({ page }) => {
    await openStory(page, `components-popover--${story}`, base);
    await ready(page, 1);
    const shown = await page.evaluate(() => {
      const root = document.querySelector('glass-popover')!.shadowRoot!;
      const visible = (selector: string) => (root.querySelector(selector)?.getBoundingClientRect().width ?? 0) > 0;
      return { grabber: visible('.grabber'), close: visible('.close'), presentation: document.querySelector('glass-popover')!.getAttribute('data-glass-presentation') };
    });
    expect(shown).toEqual({ grabber, close, presentation: 'sheet' });
  });
}

test('sheet close button: hover and pressed are held', async ({ page }) => {
  await openStory(page, 'components-popover--sheet-close-hover', base);
  await ready(page, 1);
  await expect
    .poll(() => page.evaluate(() => document.querySelector('glass-popover')!.shadowRoot!.querySelector('glass-button.close')!.matches(':state(hover)')))
    .toBe(true);
  await openStory(page, 'components-popover--sheet-close-pressed', base);
  await ready(page, 1);
  await expect
    .poll(() => page.evaluate(() => document.querySelector('glass-popover')!.shadowRoot!.querySelector('glass-button.close')!.matches(':state(pressed)')))
    .toBe(true);
});

test('sheet close button: focus-visible is held', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium honours focus({ focusVisible: true })');
  await openStory(page, 'components-popover--sheet-close-focus', base);
  await ready(page, 1);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const close = document.querySelector('glass-popover')!.shadowRoot!.querySelector('glass-button.close')!;
        return close.shadowRoot!.querySelector('button')!.matches(':focus-visible');
      }),
    )
    .toBe(true);
});

for (const story of ['accessibility-reduce-transparency', 'accessibility-increase-contrast', 'accessibility-reduce-motion']) {
  test(`${story}: the popovers open and keep their arrow`, async ({ page }) => {
    await openStory(page, `components-popover--${story}`, base);
    await ready(page, 2);
    expect((await facts(page)).map((entry) => entry.side)).toEqual(['top', 'bottom']);
  });
}
