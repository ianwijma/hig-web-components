import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

interface IndexEntry {
  id: string;
  type: string;
}

const index = JSON.parse(readFileSync('storybook-static/index.json', 'utf8')) as {
  entries: Record<string, IndexEntry>;
};

const stories = Object.values(index.entries).filter((entry) => entry.type === 'story');

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });

    for (const story of stories) {
      test(story.id, async ({ page }) => {
        await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
        await page.waitForLoadState('networkidle');

        const { violations } = await new AxeBuilder({ page }).include('#storybook-root').analyze();
        const report = violations.flatMap((violation) =>
          violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
        );
        expect(report, 'axe violations').toEqual([]);

        await expect(page).toHaveScreenshot(`${story.id}-${scheme}.png`);
      });
    }
  });
}
