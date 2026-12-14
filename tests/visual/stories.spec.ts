import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { PLATFORMS, SCHEMES, openStory, stories, storyUrl } from './support/stories';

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
test('toolbar switches all globals live', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Toolbar checks run in Chromium only');
  await page.goto(
    storyUrl('internal-story-test--default', {
      platform: 'ios',
      colorScheme: 'dark',
      renderer: 'svg',
      glassLevel: 'thin',
      accent: 'crimson',
      motion: 'reduced',
      textSizing: 'fixed',
    }),
  );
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

test('a camelCase control reaches the real attribute', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Toolbar checks run in Chromium only');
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

// The matrix: every story x platform x colour scheme, per renderer. The scheme and platform come from
// the toolbar globals only. Renderer `css` is the default (P4); SVG snapshots run in Chromium only.
for (const renderer of ['css', 'svg'] as const) {
  for (const story of stories) {
    for (const platform of PLATFORMS) {
      for (const scheme of SCHEMES) {
        test(`${story.id} ${platform} ${scheme} ${renderer}`, async ({ page, browserName }) => {
          test.skip(renderer === 'svg' && browserName !== 'chromium', 'SVG renderer snapshots run in Chromium only');
          await openStory(page, story.id, { platform, colorScheme: scheme, renderer });
          expect(await axeViolations(page), 'axe violations').toEqual([]);
          await expect(page).toHaveScreenshot(`${story.id}--${platform}-${scheme}-${renderer}.png`, { fullPage: true });
        });
      }
    }
  }
}
