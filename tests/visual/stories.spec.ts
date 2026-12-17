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
// the toolbar globals only. Renderer `css` is the default (P4); SVG snapshots run in Chromium only. WebGL snapshots
// run in Chromium only and only for the stories that declare a backdrop (`glass-backdrop`): without one a surface
// uses CSS, so the snapshot would repeat the CSS one.
// The popover and the popover tip (S09) draw their glass in their own shadow root, over a `glass-backdrop` of flat bands in
// each cell: their placements and renderers stories run with WebGL too. The snapshot waits until every one of their surfaces has its canvas.
const OVERLAY_STORIES = /^components-(popover|popover-tip|tooltip|inline-tip)--/;
// A popover or tip story picture is 4 to 6 times the size of a surface one (the arrow, the big shadow and the glass of every
// popover), so the svg and WebGL pictures are taken only of the two stories that draw the arrow on every side and with
// each renderer; every other popover story repeats what those show. The css pictures of all stories stay.
const POPOVER_STORIES = /^components-popover(-tip)?--/;
const POPOVER_WEBGL_STORIES = /^components-popover(-tip)?--(placements|renderers)$/;
const WEBGL_STORIES = /^components-(backdrop|scroll-view)--|^components-sheet--webgl-backdrop$|^components-popover(-tip)?--(placements|renderers)$/;
for (const renderer of ['css', 'svg', 'webgl'] as const) {
  for (const story of stories) {
    if (renderer === 'webgl' && !WEBGL_STORIES.test(story.id)) continue;
    if (renderer === 'svg' && POPOVER_STORIES.test(story.id) && !POPOVER_WEBGL_STORIES.test(story.id)) continue;
    for (const platform of PLATFORMS) {
      for (const scheme of SCHEMES) {
        test(`${story.id} ${platform} ${scheme} ${renderer}`, async ({ page, browserName }) => {
          test.skip(renderer !== 'css' && browserName !== 'chromium', `The ${renderer} renderer snapshots run in Chromium only`);
          await openStory(page, story.id, { platform, colorScheme: scheme, renderer });
          if (renderer === 'webgl') {
            // Wait until the surfaces draw with WebGL (their layer holds a canvas), then a few frames for the picture to settle.
            if (POPOVER_WEBGL_STORIES.test(story.id)) {
              // Every surface inside an open popover or tip that follows the toolbar (or asks for WebGL itself), all drawn by WebGL.
              await page.waitForFunction(() => {
                const surfaces = [...document.querySelectorAll('glass-popover, glass-popover-tip')]
                  .filter((popover) => popover.matches(':popover-open') && [null, 'webgl'].includes(popover.getAttribute('renderer')))
                  .map((popover) => popover.shadowRoot?.querySelector('glass-surface'));
                return surfaces.length > 0 && surfaces.every((surface) => surface?.shadowRoot?.querySelector('.layer canvas'));
              });
            } else {
              // The surfaces can sit inside other shadow roots (the sheet draws its own), so every root is searched.
              await page.waitForFunction(() => {
                const drawn = (root: Document | ShadowRoot): boolean =>
                  [...root.querySelectorAll('*')].some((element) => {
                    if (element.localName === 'glass-surface' && element.shadowRoot?.querySelector('.layer canvas')) return true;
                    return element.shadowRoot ? drawn(element.shadowRoot) : false;
                  });
                return drawn(document);
              });
            }
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          }
          if (renderer !== 'webgl' && /^components-popover(-tip)?--renderers$/.test(story.id)) {
            // The story has a cell that asks for WebGL itself: let it draw before the snapshot. An engine without WebGL keeps the CSS drawing.
            await page
              .waitForFunction(
                () =>
                  [...document.querySelectorAll('glass-popover[renderer="webgl"], glass-popover-tip[renderer="webgl"]')].every((popover) =>
                    popover.shadowRoot?.querySelector('glass-surface')?.shadowRoot?.querySelector('.layer canvas'),
                  ),
                undefined,
                { timeout: 5000 },
              )
              .catch(() => undefined);
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          }
          if (OVERLAY_STORIES.test(story.id)) {
            // A popover fades and scales in when it opens: take the picture once every animation, also in shadow roots, has ended.
            await page.waitForFunction(() => {
              const running = (animation: Animation) => animation.pending || animation.playState === 'running';
              const scan = (root: Document | ShadowRoot): boolean => {
                if (root.getAnimations().some(running)) return false;
                return [...root.querySelectorAll('*')].every((element) => !element.shadowRoot || scan(element.shadowRoot));
              };
              return scan(document);
            });
            // The arrow and the glass follow the box of the popover a frame behind (the surface is resized by an observer, and
            // the arrow is measured each frame): take the picture once the boxes and the drawn outline stopped changing.
            await page.evaluate(
              () =>
                new Promise<void>((resolve) => {
                  const read = () =>
                    [...document.querySelectorAll('glass-popover, glass-popover-tip')]
                      .map((popover) => {
                        const surface = popover.shadowRoot?.querySelector('glass-surface');
                        const layer = surface?.shadowRoot?.querySelector<HTMLElement>('.layer');
                        const box = (element?: Element | null) => JSON.stringify(element?.getBoundingClientRect());
                        return [box(popover), box(surface), layer?.getAttribute('style') ?? ''].join('|');
                      })
                      .join('\n');
                  let last = '';
                  let stable = 0;
                  const step = () => {
                    const now = read();
                    stable = now === last ? stable + 1 : 0;
                    last = now;
                    if (stable >= 10) resolve();
                    else requestAnimationFrame(step);
                  };
                  step();
                }),
            );
          }
          expect(await axeViolations(page), 'axe violations').toEqual([]);
          await expect(page).toHaveScreenshot(`${story.id}--${platform}-${scheme}-${renderer}.png`, { fullPage: true });
        });
      }
    }
  }
}
