import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { movingAnimations } from './support/motion';
import { openStory, stories } from './support/stories';

const base = { platform: 'ios', colorScheme: 'light' };

/** Tabs through the story once so focus transitions start, then stops at the end of the page. */
async function tabThrough(page: Page): Promise<void> {
  for (let press = 0; press < 20; press++) await page.keyboard.press('Tab');
}

// Reduce Motion (Q12): movement becomes a fade. Two ways to ask for it: the OS preference, and the
// toolbar `motion` global.
for (const story of stories) {
  test(`${story.id} reduced motion by OS preference`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStory(page, story.id, base);
    await tabThrough(page);
    expect(await movingAnimations(page), 'moving animations').toEqual([]);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });

  test(`${story.id} reduced motion by global`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openStory(page, story.id, { ...base, motion: 'reduced' });
    await tabThrough(page);
    expect(await movingAnimations(page), 'moving animations').toEqual([]);
    expect(await axeViolations(page), 'axe violations').toEqual([]);
  });
}
