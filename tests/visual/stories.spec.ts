import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

interface IndexEntry {
  id: string;
  type: string;
}

const index = JSON.parse(readFileSync('storybook-static/index.json', 'utf8')) as {
  entries: Record<string, IndexEntry>;
};

const stories = Object.values(index.entries).filter((entry) => entry.type === 'story');

/** Reads the resolved settings list of the first `glass-story-test`, as name to value. */
async function readout(page: Page): Promise<Record<string, string>> {
  const element = page.locator('glass-story-test').first();
  await element.locator('dl').waitFor();
  return element.evaluate((host) => {
    const list = host.shadowRoot!.querySelector('dl')!;
    const names = [...list.querySelectorAll('dt')].map((dt) => dt.textContent ?? '');
    const values = [...list.querySelectorAll('dd')].map((dd) => dd.textContent ?? '');
    return Object.fromEntries(names.map((name, position) => [name, values[position] ?? '']));
  });
}

// No screenshots here: these check that the toolbar and the controls reach the element.
test('toolbar switches all globals live', async ({ page }) => {
  const globals = 'platform:ios;colorScheme:dark;renderer:svg;glassLevel:thin;accent:crimson;motion:reduced;textSizing:fixed';
  await page.goto(`/iframe.html?id=internal-story-test--default&viewMode=story&globals=${globals}`);
  expect(await readout(page)).toMatchObject({
    platform: 'ios (resolved ios)',
    colorScheme: 'dark',
    renderer: 'svg',
    glassLevel: 'thin',
    accent: 'crimson',
    motion: 'reduced',
    textSizing: 'fixed (--glass-text-unit: 1px)',
  });
});

test('a camelCase control reaches the real attribute', async ({ page }) => {
  await page.goto('/iframe.html?id=internal-story-test--default&viewMode=story');
  const element = page.locator('glass-story-test').first();
  await element.waitFor();
  // The same message the Controls panel sends when the `controlSize` control is edited.
  await page.evaluate(() => {
    const channel = (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__: { emit(event: string, data: unknown): void } })
      .__STORYBOOK_ADDONS_CHANNEL__;
    channel.emit('updateStoryArgs', { storyId: 'internal-story-test--default', updatedArgs: { controlSize: 'large' } });
  });
  await expect(element).toHaveAttribute('control-size', 'large');
  await expect.poll(async () => (await readout(page)).controlSize).toBe('large');
});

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
