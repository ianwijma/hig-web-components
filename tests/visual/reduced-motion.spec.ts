import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { animationsSettled, nextFrame, peekWatchedMovingAnimations, watchMovingAnimations, watchedMovingAnimations } from './support/motion';
import { openStory, stories } from './support/stories';

const base = { platform: 'ios', colorScheme: 'light' };

/**
 * Tabs through the story so focus transitions start, then stops at the end of the page. Moving
 * animations are sampled on every frame meanwhile, so one that already ended is still reported.
 */
async function tabThrough(page: Page): Promise<string[]> {
  await watchMovingAnimations(page); // installed (the first sample ran) before the first focus
  for (let press = 0; press < 20; press++) {
    await page.keyboard.press('Tab');
    await nextFrame(page); // the watcher has sampled the transition this focus started
  }
  return watchedMovingAnimations(page);
}

// Control: the story test element does move under full motion (focus grows the chip), so the runs below
// pass on something real and not on a detector that sees nothing.
test('story test element moves under full motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openStory(page, 'internal-story-test--default', { ...base, motion: 'full' });
  await watchMovingAnimations(page); // installed before the focus that starts the animation
  await page.locator('glass-story-test .chip').focus();
  // Wait on the animation itself (the watcher keeps sampling), not on a number of key presses.
  await expect
    .poll(() => peekWatchedMovingAnimations(page), { message: 'moving animations', timeout: 10_000 })
    .toContain('span: --glass-motion-scale');
  await watchedMovingAnimations(page); // stop the watcher
});

// Reduce Motion (Q12): movement becomes a fade. Two ways to ask for it: the OS preference, and the
// toolbar `motion` global.
for (const story of stories) {
  test(`${story.id} reduced motion by OS preference`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStory(page, story.id, base);
    expect(await tabThrough(page), 'moving animations').toEqual([]);
    await animationsSettled(page);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });

  test(`${story.id} reduced motion by global`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openStory(page, story.id, { ...base, motion: 'reduced' });
    expect(await tabThrough(page), 'moving animations').toEqual([]);
    await animationsSettled(page);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });
}
