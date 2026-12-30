import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import { PLATFORMS, SCHEMES, openStory, stories, storyUrl } from './support/stories';
import { storyRules } from './support/story-rules';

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
// The rules per story (which pictures, what to wait for) are in `support/story-rules.ts`.
for (const renderer of ['css', 'svg', 'webgl'] as const) {
  for (const story of stories) {
    const rules = storyRules(story.id);
    if (renderer === 'svg' && !rules.svg) continue;
    for (const platform of PLATFORMS) {
      if (renderer === 'webgl' && !rules.webgl.includes(platform)) continue;
      for (const scheme of SCHEMES) {
        test(`${story.id} ${platform} ${scheme} ${renderer}`, async ({ page, browserName }) => {
          test.skip(renderer !== 'css' && browserName !== 'chromium', `The ${renderer} renderer snapshots run in Chromium only`);
          await openStory(page, story.id, { platform, colorScheme: scheme, renderer });
          if (renderer === 'webgl') {
            // Wait until the surfaces draw with WebGL (their layer holds a canvas), then a few frames for the picture to settle.
            if (rules.popoverSurfaces) {
              // Every surface inside an open popover or tip that follows the toolbar (or asks for WebGL itself), all drawn by WebGL.
              await page.waitForFunction(() => {
                const surfaces = [...document.querySelectorAll('glass-popover, glass-popover-tip, glass-menu, glass-context-menu, glass-edit-menu')]
                  .filter((popover) => popover.matches(':popover-open') && [null, 'webgl'].includes(popover.getAttribute('renderer')))
                  .map((popover) => popover.shadowRoot?.querySelector('glass-surface'));
                // The menu buttons draw glass too.
                const buttons = [...document.querySelectorAll('glass-pull-down-button, glass-pop-up-button')].map((button) =>
                  button.shadowRoot?.querySelector('glass-surface'),
                );
                return surfaces.length > 0 && [...surfaces, ...buttons].every((surface) => surface?.shadowRoot?.querySelector('.layer canvas'));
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
          if (rules.toolbar) {
            // A story taller than the window is cut off at the bottom, so a bar sees content scrolled under its edge. The full page
            // picture then makes the window as tall as the page, the content no longer is under the bar and the edge channel fades
            // out (a `scroll` motion) right while the picture is taken. So the window gets the height of the page first, and the
            // wait below covers that fade.
            const size = page.viewportSize();
            const height = await page.evaluate(() => document.documentElement.scrollHeight);
            if (size && height > size.height) await page.setViewportSize({ width: size.width, height });
            // The glass items of a bar merge and morph through the effect group and fade in: take the picture once every animation, also in
            // shadow roots, has ended and twenty frames have passed (the group redraws its merged shapes a frame later).
            await page.waitForFunction(() => {
              const running = (animation: Animation) => animation.pending || animation.playState === 'running';
              const scan = (root: Document | ShadowRoot): boolean => {
                if (root.getAnimations().some(running)) return false;
                return [...root.querySelectorAll('*')].every((element) => !element.shadowRoot || scan(element.shadowRoot));
              };
              return scan(document);
            });
            await page.evaluate(
              () =>
                new Promise<void>((resolve) => {
                  let frames = 0;
                  const step = (): void => (++frames >= 20 ? resolve() : void requestAnimationFrame(step));
                  requestAnimationFrame(step);
                }),
            );
          }
          if (rules.toolbarOpen) {
            // The overflow menus open once the bars have laid out their overflow: wait until every bar that overflows has its menu open.
            await page.waitForFunction(() => {
              const bars = [...document.querySelectorAll('glass-toolbar, glass-bottom-toolbar, glass-window-toolbar')];
              return bars.length > 0 && bars.every((bar) => bar.shadowRoot?.querySelector('.menu')?.matches(':popover-open'));
            });
          }
          if (rules.overlay) {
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
                    [...document.querySelectorAll('glass-popover, glass-popover-tip, glass-menu, glass-context-menu, glass-edit-menu')]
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
            // A full page picture of a story taller than the window makes Chromium lay the page out again for the capture, and an
            // idle page then flips the lower popovers above their anchors (a capture artefact: the layout the page reports stays
            // right). The arrow used to keep a frame loop running while a popover was open, which hid it; now it stops once nothing
            // moves, so the test keeps the frames going. Nothing is read or written: the loop only asks for the next frame.
            await page.evaluate(() => {
              const spin = (): void => void requestAnimationFrame(spin);
              spin();
            });
          }
          expect(await axeViolations(page), 'axe violations').toEqual([]);
          await expect(page).toHaveScreenshot(`${story.id}--${platform}-${scheme}-${renderer}.png`, { fullPage: true });
        });
      }
    }
  }
}
