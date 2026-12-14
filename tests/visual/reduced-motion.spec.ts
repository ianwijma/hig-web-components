import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { watchMovingAnimations, watchedMovingAnimations } from './support/motion';
import { openStory, stories } from './support/stories';

const base = { platform: 'ios', colorScheme: 'light' };

/**
 * Tabs through the story so focus transitions start, then stops at the end of the page. Moving
 * animations are sampled on every frame meanwhile, so one that already ended is still reported.
 */
async function tabThrough(page: Page): Promise<string[]> {
  await watchMovingAnimations(page);
  for (let press = 0; press < 20; press++) await page.keyboard.press('Tab');
  return watchedMovingAnimations(page);
}

// Control: the story test element does move under full motion (focus grows the chip), so the runs below
// pass on something real and not on a detector that sees nothing.
test('story test element moves under full motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openStory(page, 'internal-story-test--default', { ...base, motion: 'full' });
  expect(await tabThrough(page), 'moving animations').toContain('span: --glass-motion-scale');
});

// Reduce Motion (Q12): movement becomes a fade. Two ways to ask for it: the OS preference, and the
// toolbar `motion` global.
for (const story of stories) {
  test(`${story.id} reduced motion by OS preference`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStory(page, story.id, base);
    expect(await tabThrough(page), 'moving animations').toEqual([]);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });

  test(`${story.id} reduced motion by global`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openStory(page, story.id, { ...base, motion: 'reduced' });
    expect(await tabThrough(page), 'moving animations').toEqual([]);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });
}
