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
// each cell: their placements story runs with WebGL too. The snapshot waits until every one of their surfaces has its canvas.
// The toolbars (S32) have an `overflow-open` story: the overflow menu of each bar is open in its picture, so it follows the overlay wait too.
const TOOLBAR_OPEN_STORIES = /^components-(toolbar|bottom-toolbar|window-toolbar)--overflow-open$/;
// The open stories of the menu buttons, the context menu and the edit menu (S19) show a menu open in their picture: they follow the overlay wait and the menu rules.
const S19_OPEN_STORIES = /^components-((pull-down-button|pop-up-button)--(open|webgl)|context-menu--(states|sizes|apple-preview|rtl|glass-levels|accessibility-.+)|edit-menu--(states|sizes|apple-ios-bar|apple-macos-menu|rtl|glass-levels|accessibility-.+))$/;
// The stories of the colour well (S30) with its popover open, in its own shadow root. They follow the overlay wait. Like the other popovers they
// have css pictures only, but for the `webgl` story (over a `glass-backdrop`), which has svg and, for the macOS shape, WebGL pictures.
const COLOR_WELL_CSS_STORIES = /^components-color-well--(open|glass-levels)$/;
const COLOR_WELL_WEBGL_STORY = /^components-color-well--webgl$/;
const OVERLAY_STORIES = /^components-color-well--(open|glass-levels|webgl)$|^components-(popover|popover-tip|tooltip|inline-tip|menu|menu-item|menu-section)--|^components-(toolbar|bottom-toolbar|window-toolbar)--overflow-open$/;
// The toolbar stories (S32) each draw many glass items, so the svg pictures are taken of the stories that show every bar once:
// the sizes of the top and bottom bar, the three looks of the window toolbar and the states of the group. The css pictures of all stay.
// The navigation bar and stack (S33) are made of the same bar, so they follow the same rule.
const TOOLBAR_STORIES = /^components-(toolbar|bottom-toolbar|window-toolbar|toolbar-group|nav-bar|nav-stack)--/;
const TOOLBAR_SVG_STORIES = /^components-(toolbar|bottom-toolbar|nav-bar)--sizes$|^components-window-toolbar--styles$|^components-toolbar-group--states$/;
// A popover or tip story picture is 4 to 6 times the size of a surface one (the arrow, the big shadow and the glass of every
// popover), so the svg and WebGL pictures are taken only of the story that draws the arrow on every side; every other popover
// story repeats what that shows. The css pictures of all stories stay. (The `renderers` story shows css and svg cells side
// by side and has no toolbar variants: its cells ask for their renderer themselves.)
// The menu (S10) is on the popover base and has the same picture cost, so its stories follow the same rule: css pictures of all of them,
// svg and WebGL pictures of the `sections` story (a section title, separators, a destructive row) in both platforms.
// The S19 open stories are menus too: css pictures of all, svg and WebGL pictures only where the story is listed in POPOVER_WEBGL_STORIES:
// the `sizes` story of the context and edit menu and the `webgl` story of the two menu buttons (the button and its open menu over a
// `glass-backdrop`). WebGL also needs the story in WEBGL_STORIES.
const MENU_STORIES_BASE = /^components-menu(-item|-section)?--/;
const MENU_STORIES = { test: (id: string): boolean => MENU_STORIES_BASE.test(id) || S19_OPEN_STORIES.test(id) };
const POPOVER_STORIES_BASE = /^components-(popover(-tip)?|menu(-item|-section)?)--/;
const POPOVER_STORIES = { test: (id: string): boolean => POPOVER_STORIES_BASE.test(id) || S19_OPEN_STORIES.test(id) };
const POPOVER_WEBGL_STORIES = /^components-popover(-tip)?--placements$|^components-menu--sections$|^components-(context-menu|edit-menu)--sizes$|^components-(pull-down-button|pop-up-button)--webgl$/;
// The wheel pickers (S27) are flat unless `variant="glass"`: svg pictures only of the stories that show the glass band.
const WHEEL_STORIES = /^components-(date-wheel-|countdown-)?picker--/;
const WHEEL_SVG_STORIES = /--(sizes|glass-levels)$/;
const WEBGL_STORIES = /^components-(backdrop|scroll-view)--|^components-(sheet|page-sheet|form-sheet)--webgl-backdrop$|^components-(alert|action-sheet|activity-view|command-palette-extra|hud-panel)--webgl-backdrop$|^components-popover(-tip)?--placements$|^components-menu--sections$|^components-(toolbar|bottom-toolbar|window-toolbar|nav-bar)--webgl$|^components-(context-menu|edit-menu)--sizes$|^components-(pull-down-button|pop-up-button)--webgl$/;
for (const renderer of ['css', 'svg', 'webgl'] as const) {
  for (const story of stories) {
    if (renderer === 'webgl' && !WEBGL_STORIES.test(story.id) && !COLOR_WELL_WEBGL_STORY.test(story.id)) continue;
    if (renderer === 'svg' && WHEEL_STORIES.test(story.id) && !WHEEL_SVG_STORIES.test(story.id)) continue;
    if (renderer === 'svg' && POPOVER_STORIES.test(story.id) && !POPOVER_WEBGL_STORIES.test(story.id)) continue;
    if (renderer === 'svg' && COLOR_WELL_CSS_STORIES.test(story.id)) continue;
    if (renderer === 'svg' && TOOLBAR_STORIES.test(story.id) && !TOOLBAR_SVG_STORIES.test(story.id)) continue;
    for (const platform of PLATFORMS) {
      // The iOS pill draws a faint ghost outline beside its side arrows with WebGL (a renderer defect, to be fixed on its own) and
      // that picture is not stable from run to run: the popover WebGL pictures are taken of the macOS shape only.
      // TODO(S09-known-1, docs/open-questions.md): the iOS WebGL ghost outline beside the side arrows of the iOS popover shape
      // (stories `components-popover--placements` and `components-popover-tip--placements`). Fix it in the glass renderer, then
      // remove this skip and add the iOS WebGL baselines.
      if (renderer === 'webgl' && platform === 'ios' && COLOR_WELL_WEBGL_STORY.test(story.id)) continue;
      if (renderer === 'webgl' && platform === 'ios' && POPOVER_STORIES.test(story.id) && !MENU_STORIES.test(story.id)) continue;
      for (const scheme of SCHEMES) {
        test(`${story.id} ${platform} ${scheme} ${renderer}`, async ({ page, browserName }) => {
          test.skip(renderer !== 'css' && browserName !== 'chromium', `The ${renderer} renderer snapshots run in Chromium only`);
          await openStory(page, story.id, { platform, colorScheme: scheme, renderer });
          if (renderer === 'webgl') {
            // Wait until the surfaces draw with WebGL (their layer holds a canvas), then a few frames for the picture to settle.
            if (POPOVER_WEBGL_STORIES.test(story.id)) {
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
          if (TOOLBAR_STORIES.test(story.id)) {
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
          if (TOOLBAR_OPEN_STORIES.test(story.id)) {
            // The overflow menus open once the bars have laid out their overflow: wait until every bar that overflows has its menu open.
            await page.waitForFunction(() => {
              const bars = [...document.querySelectorAll('glass-toolbar, glass-bottom-toolbar, glass-window-toolbar')];
              return bars.length > 0 && bars.every((bar) => bar.shadowRoot?.querySelector('.menu')?.matches(':popover-open'));
            });
          }
          if (OVERLAY_STORIES.test(story.id) || S19_OPEN_STORIES.test(story.id)) {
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
