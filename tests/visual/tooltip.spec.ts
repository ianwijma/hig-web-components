import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { animationsSettled } from './support/motion';
import { openStory } from './support/stories';

// glass-tooltip stories (S09, C4-09): the open tooltips are measured, not compared with a baseline. The full-page
// snapshots of every story (platform, scheme, renderer) come from stories.spec.ts.

const base = { platform: 'ios', colorScheme: 'light' } as const;

/** Opens a tooltip story and waits until every tooltip of it is open (the story opens them a frame after render). */
async function open(page: Page, id: string, globals: Record<string, string> = base, count = 1) {
  await openStory(page, id, globals);
  await page.waitForFunction((n) => document.querySelectorAll('glass-tooltip:popover-open').length >= n, count, { polling: 'raf' });
  // The fade-in has run its course.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
}

/** Position and look of each open tooltip with the anchor it belongs to. */
const measure = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('glass-tooltip')]
      .filter((tip) => tip.matches(':popover-open'))
      .map((tip) => {
        const anchor = document.getElementById(tip.getAttribute('for')!)!;
        const t = tip.getBoundingClientRect();
        const a = anchor.getBoundingClientRect();
        const style = getComputedStyle(tip);
        return {
          placement: tip.getAttribute('placement') ?? 'bottom',
          t: { top: t.top, bottom: t.bottom, left: t.left, right: t.right, width: t.width, height: t.height },
          a: { top: a.top, bottom: a.bottom, left: a.left, right: a.right },
          color: style.color,
          background: style.backgroundColor,
          filter: style.backdropFilter,
          borderStyle: style.borderTopStyle,
          borderWidth: parseFloat(style.borderTopWidth),
          lines: Math.round(t.height / parseFloat(style.lineHeight)),
        };
      }),
  );

/** Relative luminance of an `rgb()` or `rgba()` string, 0 (black) to 1 (white). */
function luminance(color: string): number {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
  return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
}

test('States: every tooltip is open next to its anchor, the long one wraps, axe is clean', async ({ page }, testInfo) => {
  await open(page, 'components-tooltip--states', base, 5);
  const tips = await measure(page);
  expect(tips.length).toBeGreaterThanOrEqual(5);
  const long = tips.find((tip) => tip.lines > 1);
  expect(long, 'a tooltip that wraps').toBeDefined();
  // The placeholder maximum width is 280px, plus the border.
  expect(long!.t.width).toBeLessThanOrEqual(282);
  for (const tip of tips) {
    expect(tip.t.height).toBeGreaterThanOrEqual(18);
    if (tip.placement === 'bottom') expect(tip.t.top).toBeGreaterThanOrEqual(tip.a.bottom);
    if (tip.placement === 'top') expect(tip.t.bottom).toBeLessThanOrEqual(tip.a.top);
    if (tip.placement === 'end') expect(tip.t.left).toBeGreaterThanOrEqual(tip.a.right);
  }
  await animationsSettled(page);
  expect(await axeViolations(page), 'axe violations').toEqual([]);
  await testInfo.attach('states', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});

test('Sizes: the tooltip looks the same on iOS and macOS', async ({ page }) => {
  await open(page, 'components-tooltip--sizes', base, 5);
  const tips = await measure(page);
  // The first two are iOS, the next two macOS, with the same texts: the same boxes.
  expect(tips[0]!.t.height).toBeCloseTo(tips[2]!.t.height, 0);
  expect(tips[1]!.t.height).toBeCloseTo(tips[3]!.t.height, 0);
});

test('Dark: light text on a dark bubble', async ({ page }, testInfo) => {
  await open(page, 'components-tooltip--dark', { platform: 'ios', colorScheme: 'dark' }, 2);
  const [tip] = await measure(page);
  expect(luminance(tip!.color)).toBeGreaterThan(0.6);
  expect(luminance(tip!.background)).toBeLessThan(0.4);
  await testInfo.attach('dark', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});

test('RTL: start and end swap sides', async ({ page }) => {
  await open(page, 'components-tooltip--rtl', base, 3);
  const tips = await measure(page);
  const start = tips.find((tip) => tip.placement === 'start')!;
  const end = tips.find((tip) => tip.placement === 'end')!;
  expect(start.t.left).toBeGreaterThanOrEqual(start.a.right);
  expect(end.t.right).toBeLessThanOrEqual(end.a.left);
});

test('Reduce Transparency: opaque, no blur', async ({ page }) => {
  await open(page, 'components-tooltip--accessibility-reduce-transparency');
  const [tip] = await measure(page);
  expect(tip!.filter).toBe('none');
  expect(tip!.background).not.toMatch(/rgba\(.*,\s*0?\.\d+\)|\/\s*0?\.\d+\)/);
});

test('Increase Contrast: a strong border', async ({ page }) => {
  await open(page, 'components-tooltip--accessibility-increase-contrast');
  const [tip] = await measure(page);
  expect(tip!.borderWidth).toBeGreaterThanOrEqual(2);
});

test('forced colours: Canvas, CanvasText and a border', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await open(page, 'components-tooltip--accessibility-forced-colors');
  const [tip] = await measure(page);
  expect(tip!.borderStyle).toBe('solid');
  expect(tip!.borderWidth).toBeGreaterThanOrEqual(1);
  expect(tip!.filter).toBe('none');
});

test('Reduce Motion: it only fades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page, 'components-tooltip--default', base);
  const transition = await page.evaluate(() => getComputedStyle(document.querySelector('glass-tooltip')!).transitionProperty);
  expect(transition).toContain('opacity');
  expect(transition).not.toContain('translate');
});

test('Default: hover shows the tooltip after the delay, Esc hides it, axe is clean', async ({ page }) => {
  await openStory(page, 'components-tooltip--default', base);
  await page.locator('glass-button').hover();
  await page.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
  await animationsSettled(page); // axe measures the contrast of a tooltip that is half faded in against the page
  expect(await axeViolations(page), 'axe violations').toEqual([]);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
});

test('OnGlassButton: the tooltip describes the inner button', async ({ page }) => {
  await open(page, 'components-tooltip--on-glass-button');
  const described = await page.evaluate(() => {
    const inner = document.querySelector('glass-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement & { ariaDescribedByElements: Element[] | null };
    return inner.ariaDescribedByElements?.map((element) => element.localName) ?? [];
  });
  expect(described).toEqual(['glass-tooltip']);
});
