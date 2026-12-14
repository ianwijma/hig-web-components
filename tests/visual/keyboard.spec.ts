import { test, expect } from '@playwright/test';
import { focusIndicatorMissing, tabSequence } from './support/keyboard';
import { openStory, stories } from './support/stories';

// Per story: Tab leaves the story without a trap, Shift+Tab walks the same stops backwards, and every
// stop shows a focus indicator. A story with no focusable parts gives an empty sequence; that is fine.
for (const story of stories) {
  test(`${story.id} keyboard`, async ({ page }) => {
    await openStory(page, story.id, { platform: 'ios', colorScheme: 'light' });

    const withoutIndicator: string[] = [];
    const forward = await tabSequence(page, {
      onStop: async (current, description) => {
        if (await focusIndicatorMissing(current)) withoutIndicator.push(description);
      },
    });
    expect(withoutIndicator, 'stops without a focus indicator').toEqual([]);

    // Shift+Tab from the end of the page lands on the last stop; start again from the page start.
    await openStory(page, story.id, { platform: 'ios', colorScheme: 'light' });
    const backward = await tabSequence(page, { reverse: true });
    expect(backward, 'backward stops').toEqual([...forward].reverse());
  });
}
