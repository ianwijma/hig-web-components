import { test, expect } from '@playwright/test';
import { focusIndicatorMissing, tabSequence } from './support/keyboard';
import { openStory, stories } from './support/stories';

// Per story: Tab leaves the story without a trap, Shift+Tab walks the same stops backwards, and every
// stop shows a focus indicator. A story with no focusable parts gives an empty sequence; that is fine,
// unless it is tagged `focusable`.
for (const story of stories) {
  test(`${story.id} keyboard`, async ({ page }) => {
    // A story tagged `keyboard-exempt` moves focus by itself on load (the scroll view `Focused` story), or opens a modal (G15b). The modal takes focus at once, so Tab and Shift+Tab
    // start from different places, and the browser decides where Tab goes (D: G15b-c). The `Modal` story and the
    // browser test cover the keyboard.
    test.skip(story.tags?.includes('keyboard-exempt') ?? false, 'The story opens a modal; Tab follows the browser (G15b-c)');
    await openStory(page, story.id, { platform: 'ios', colorScheme: 'light' });

    const withoutIndicator: string[] = [];
    const forward = await tabSequence(page, {
      onStop: async (current, description) => {
        if (await focusIndicatorMissing(current)) withoutIndicator.push(description);
      },
    });
    expect(withoutIndicator, 'stops without a focus indicator').toEqual([]);
    // A story tagged `focusable` declares a Tab stop; an empty sequence then means Tab never reached it.
    if (story.tags?.includes('focusable')) expect(forward, 'Tab stops of a story tagged focusable').not.toEqual([]);

    // Shift+Tab from the end of the page lands on the last stop; start again from the page start.
    await openStory(page, story.id, { platform: 'ios', colorScheme: 'light' });
    const backward = await tabSequence(page, { reverse: true });
    expect(backward, 'backward stops').toEqual([...forward].reverse());
  });
}
