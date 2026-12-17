import { expect, test, type Page } from '@playwright/test';
import { AXE_EXCEPTIONS, axeViolations } from './support/axe';
import { openStory } from './support/stories';

// glass-popover-tip and glass-inline-tip stories (S09): what the pictures must show, as measurements, in all three
// browsers. The pictures themselves are compared by stories.spec.ts, which picks every story up (baselines:
// `bun run test:visual:update`).

const base = { platform: 'macos', colorScheme: 'light' };

interface TipFacts {
  open: boolean;
  side: string | null;
  offset: number | null;
  level: string | null;
  renderer: string | null;
  presentation: string | null;
  box: { left: number; right: number; top: number; bottom: number };
  anchor: { left: number; right: number; top: number; bottom: number } | null;
  /** Which parts of the layout are drawn. */
  parts: { icon: boolean; title: boolean; separator: boolean; actions: boolean; close: boolean };
}

/** Waits until `open` tips are open and their arrow stopped changing for a few frames. */
async function ready(page: Page, open: number): Promise<void> {
  await page.waitForFunction((count) => document.querySelectorAll('glass-popover-tip:popover-open').length === count, open);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const read = () =>
          JSON.stringify(
            [...document.querySelectorAll('glass-popover-tip')].map(
              (tip) => (tip.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: unknown } | null)?.tail ?? null,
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

/** What each popover tip on the page looks like, in document order. */
function facts(page: Page): Promise<TipFacts[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('glass-popover-tip')].map((tip) => {
      const root = tip.shadowRoot!;
      const surface = root.querySelector('glass-surface') as (HTMLElement & { tail?: { side: string; offset: number } | null; glassLevel?: string | null }) | null;
      const anchor = tip.previousElementSibling as HTMLElement | null;
      const rect = (element: Element) => {
        const r = element.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const drawn = (selector: string) => getComputedStyle(root.querySelector(selector)!).display !== 'none';
      return {
        open: tip.matches(':popover-open'),
        side: surface?.tail?.side ?? null,
        offset: surface?.tail?.offset ?? null,
        level: surface?.glassLevel ?? null,
        renderer: tip.getAttribute('renderer'),
        presentation: tip.getAttribute('data-glass-presentation'),
        box: rect(tip),
        anchor: anchor ? rect(anchor) : null,
        parts: { icon: drawn('.icon'), title: !!tip.querySelector('[slot="title"]'), separator: drawn('.separator'), actions: drawn('.actions'), close: drawn('.dismiss') },
      };
    }),
  );
}

test('popover tip states: six tips are open, each part is drawn only when it has content', async ({ page }) => {
  await openStory(page, 'components-popover-tip--states', base);
  await ready(page, 6);
  const all = await facts(page);
  expect(all.map((entry) => entry.open)).toEqual(Array(6).fill(true));
  expect(all.map((entry) => entry.side)).toEqual(Array(6).fill('top'));
  // full, no icon, no actions, title only, long message, message only
  expect(all.map((entry) => entry.parts.icon)).toEqual([true, false, true, false, true, false]);
  expect(all.map((entry) => entry.parts.actions)).toEqual([true, true, false, false, true, false]);
  expect(all.map((entry) => entry.parts.separator)).toEqual(all.map((entry) => entry.parts.actions));
  expect(all.every((entry) => entry.parts.close)).toBe(true);
  // Every tip is a popover, never a sheet.
  expect(all.every((entry) => entry.presentation === 'popover')).toBe(true);
});

test('popover tip placements: the arrow is on the edge that faces the anchor', async ({ page }) => {
  await openStory(page, 'components-popover-tip--placements', base);
  await ready(page, 4);
  const all = await facts(page);
  // bottom, top, end, start
  expect(all.map((entry) => entry.side)).toEqual(['top', 'bottom', 'left', 'right']);
  expect(all[0]!.box.top).toBeGreaterThan(all[0]!.anchor!.bottom);
  expect(all[1]!.box.bottom).toBeLessThan(all[1]!.anchor!.top);
  expect(all[2]!.box.left).toBeGreaterThan(all[2]!.anchor!.right);
  expect(all[3]!.box.right).toBeLessThan(all[3]!.anchor!.left);
});

test('popover tip viewport edges: every tip is inside the window and its arrow is clear of the corners', async ({ page }) => {
  await openStory(page, 'components-popover-tip--viewport-edges', base);
  await ready(page, 4);
  const width = await page.evaluate(() => window.innerWidth);
  for (const entry of await facts(page)) {
    expect(entry.box.left).toBeGreaterThanOrEqual(0);
    expect(entry.box.right).toBeLessThanOrEqual(width);
    expect(entry.side).toBe('top');
    expect(entry.offset!).toBeGreaterThanOrEqual(39.5 - 1);
  }
});

test('popover tip compact: a tip in a narrow container stays a popover with its arrow', async ({ page }) => {
  await openStory(page, 'components-popover-tip--compact', base);
  await ready(page, 1);
  const [tip] = await facts(page);
  expect(tip).toMatchObject({ presentation: 'popover', side: 'top' });
});

test('popover tip rtl: start and end swap sides, the icon is at the right and the close button at the left', async ({ page }) => {
  await openStory(page, 'components-popover-tip--rtl', base);
  await ready(page, 4);
  const all = await facts(page);
  // bottom, start, end, top
  expect(all.map((entry) => entry.side)).toEqual(['top', 'left', 'right', 'bottom']);
  const order = await page.evaluate(() => {
    const root = document.querySelector('glass-popover-tip')!.shadowRoot!;
    const icon = root.querySelector('.icon')!.getBoundingClientRect();
    const close = root.querySelector('.dismiss')!.getBoundingClientRect();
    return { iconRight: icon.left > close.left };
  });
  expect(order.iconRight).toBe(true);
});

test('popover tip glass levels: one tip for each of the five levels', async ({ page }) => {
  await openStory(page, 'components-popover-tip--glass-levels', base);
  await ready(page, 5);
  expect((await facts(page)).map((entry) => entry.level)).toEqual(['frosted', 'thick', 'regular', 'thin', 'clear']);
});

test('popover tip renderers: css, svg and webgl each keep the arrow', async ({ page }) => {
  await openStory(page, 'components-popover-tip--renderers', base);
  await ready(page, 3);
  const all = await facts(page);
  expect(all.map((entry) => entry.renderer)).toEqual(['css', 'svg', 'webgl']);
  expect(all.map((entry) => entry.side)).toEqual(['top', 'top', 'top']);
});

test('popover tip default: closed at first, the button opens it, thick', async ({ page }) => {
  await openStory(page, 'components-popover-tip--default', base);
  expect((await facts(page))[0]).toMatchObject({ open: false, level: 'thick' });
  await page.click('glass-button');
  await ready(page, 1);
  expect((await facts(page))[0]).toMatchObject({ open: true, side: 'top' });
});

test('popover tip sizes: iOS is roomier than macOS (padding comes from the platform token)', async ({ page }) => {
  await openStory(page, 'components-popover-tip--sizes', base);
  await ready(page, 4);
  const padding = await page.evaluate(() =>
    [...document.querySelectorAll('glass-popover-tip')].map((tip) => parseFloat(getComputedStyle(tip.shadowRoot!.querySelector('.tip')!).paddingTop)),
  );
  // ios, macos, ios, macos
  expect(padding[0]).toBeGreaterThan(padding[1]!);
  expect(padding[2]).toBe(padding[0]);
  expect(padding[3]).toBe(padding[1]);
});

test('popover tip close button: hover and pressed are held', async ({ page }) => {
  await openStory(page, 'components-popover-tip--close-states', base);
  await ready(page, 3);
  // Cell 1 is hover, cell 2 pressed (document order).
  const states = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-popover-tip')].map((tip) => {
        const close = tip.shadowRoot!.querySelector('glass-button.dismiss')!;
        return { hover: close.matches(':state(hover)'), pressed: close.matches(':state(pressed)') };
      }),
    );
  await expect.poll(async () => (await states())[0]!.hover).toBe(true);
  await expect.poll(async () => (await states())[1]!.pressed).toBe(true);
});

test('popover tip close button: focus-visible is held', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium honours focus({ focusVisible: true })');
  await openStory(page, 'components-popover-tip--close-states', base);
  await ready(page, 3);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const close = document.querySelectorAll('glass-popover-tip')[2]!.shadowRoot!.querySelector('glass-button.dismiss')!;
        return close.shadowRoot!.querySelector('button')!.matches(':focus-visible');
      }),
    )
    .toBe(true);
});

for (const story of ['accessibility-reduce-transparency', 'accessibility-increase-contrast', 'accessibility-reduce-motion']) {
  test(`popover tip ${story}: the tips open and keep their arrow`, async ({ page }) => {
    await openStory(page, `components-popover-tip--${story}`, base);
    await ready(page, 2);
    expect((await facts(page)).map((entry) => entry.side)).toEqual(['top', 'bottom']);
  });
}

// Inline tip

interface InlineFacts {
  shown: boolean;
  background: string;
  surface: boolean;
  parts: { icon: boolean; separator: boolean; actions: boolean };
  border: number;
}

/** What each inline tip on the page looks like, in document order. */
async function inlineFacts(page: Page): Promise<InlineFacts[]> {
  // The slotchange that collapses an empty slot comes a frame after the render.
  await page.evaluate(
    async () => {
      await Promise.all([...document.querySelectorAll('glass-inline-tip')].map((tip) => (tip as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    },
  );
  return page.evaluate(() =>
    [...document.querySelectorAll('glass-inline-tip')].map((tip) => {
      const root = tip.shadowRoot!;
      const base = root.querySelector('.base') as HTMLElement;
      const drawn = (selector: string) => getComputedStyle(root.querySelector(selector)!).display !== 'none';
      return {
        shown: tip.getBoundingClientRect().height > 0,
        background: getComputedStyle(base).backgroundColor,
        surface: !!root.querySelector('glass-surface'),
        parts: { icon: drawn('.icon'), separator: drawn('.separator'), actions: drawn('.actions') },
        border: parseFloat(getComputedStyle(base).borderTopWidth),
      };
    }),
  );
}

test('inline tip states: ten tips, the dismissed one is not shown, the fill is opaque and not glass', async ({ page }) => {
  await openStory(page, 'components-inline-tip--states', base);
  const all = await inlineFacts(page);
  expect(all).toHaveLength(10);
  // full, no icon, no actions, title only, long message, message only, dismissed, close hover, pressed, focus
  expect(all.map((entry) => entry.shown)).toEqual([true, true, true, true, true, true, false, true, true, true]);
  expect(all.map((entry) => entry.parts.icon)).toEqual([true, false, true, false, true, false, true, true, true, true]);
  expect(all.map((entry) => entry.parts.actions)).toEqual([true, true, false, false, true, false, true, true, true, true]);
  for (const entry of all.filter((tip) => tip.shown)) {
    expect(entry.background).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(entry.surface).toBe(false);
  }
});

test('inline tip close button: hover and pressed are held', async ({ page }) => {
  await openStory(page, 'components-inline-tip--states', base);
  const states = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-inline-tip')].map((tip) => {
        const close = tip.shadowRoot!.querySelector('glass-button.dismiss')!;
        return { hover: close.matches(':state(hover)'), pressed: close.matches(':state(pressed)') };
      }),
    );
  await expect.poll(async () => (await states())[7]!.hover).toBe(true);
  await expect.poll(async () => (await states())[8]!.pressed).toBe(true);
});

test('inline tip close button: focus-visible is held', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium honours focus({ focusVisible: true })');
  await openStory(page, 'components-inline-tip--states', base);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const close = document.querySelectorAll('glass-inline-tip')[9]!.shadowRoot!.querySelector('glass-button.dismiss')!;
        return close.shadowRoot?.querySelector('button')?.matches(':focus-visible') ?? false;
      }),
    )
    .toBe(true);
});

test('inline tip default: the button shows a dismissed tip again', async ({ page }) => {
  await openStory(page, 'components-inline-tip--default', base);
  await inlineFacts(page);
  await page.evaluate(() => (document.querySelector('glass-inline-tip') as HTMLElement & { hide(): void }).hide());
  expect((await inlineFacts(page))[0]!.shown).toBe(false);
  await page.getByRole('button', { name: 'Show the tip again' }).click({ timeout: 5000 });
  expect((await inlineFacts(page))[0]!.shown).toBe(true);
});

test('inline tip increase contrast: the card has a border', async ({ page }) => {
  await openStory(page, 'components-inline-tip--accessibility-increase-contrast', base);
  const [entry] = await inlineFacts(page);
  expect(entry!.border).toBeGreaterThan(0);
  const color = await page.evaluate(() => getComputedStyle(document.querySelector('glass-inline-tip')!.shadowRoot!.querySelector('.base')!).borderTopColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
});

test('inline tip rtl: the icon is at the right and the close button at the left', async ({ page }) => {
  await openStory(page, 'components-inline-tip--rtl', base);
  await inlineFacts(page);
  const iconAfterClose = await page.evaluate(() => {
    const root = document.querySelector('glass-inline-tip')!.shadowRoot!;
    return root.querySelector('.icon')!.getBoundingClientRect().left > root.querySelector('.dismiss')!.getBoundingClientRect().left;
  });
  expect(iconAfterClose).toBe(true);
});

for (const scheme of ['light', 'dark']) {
  test(`inline tip states: axe is clean in the ${scheme} scheme`, async ({ page }) => {
    await openStory(page, 'components-inline-tip--states', { platform: 'macos', colorScheme: scheme });
    await inlineFacts(page);
    // The story labels are scaffolding of the story page (Firefox measures them against the light page in the dark scheme), not the tip.
    // One exception per rule: the contrast rule runs once, with both selectors left out.
    const exceptions = AXE_EXCEPTIONS.map((exception) =>
      scheme === 'dark' && exception.rule === 'color-contrast' ? { ...exception, selector: `${exception.selector}, .glass-story-label` } : exception,
    );
    expect(await axeViolations(page, exceptions)).toEqual([]);
  });
}
