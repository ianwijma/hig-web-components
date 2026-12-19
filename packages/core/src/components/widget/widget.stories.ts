import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassText } from '../text/text';
import { GlassWidget, WIDGET_FAMILIES, WIDGET_RENDERING_MODES } from './widget';

const meta: Meta = {
  title: 'Components/Widget',
  component: 'glass-widget',
  tags: ['autodocs'],
};
export default meta;

const CONTENT = '<strong>Tasks</strong><br /><span widget-accentable>7</span> left today';

const DIM = 'opacity: 0.7';
const SMALL = `<glass-text text-style="headline">Tasks</glass-text>
<glass-text widget-accentable text-style="title-1" emphasized>7</glass-text>
<glass-text text-style="caption-1" style="${DIM}">left today</glass-text>`;
const MEDIUM = `${SMALL}
<glass-text text-style="caption-1" style="${DIM}">Next: Review at 3 PM</glass-text>`;
const LARGE = `${MEDIUM}
<glass-text text-style="callout" style="display: block; margin-block-start: var(--glass-space-content)">Review the pull request</glass-text>
<glass-text text-style="callout" style="display: block">Plan the sprint</glass-text>
<glass-text text-style="callout" style="display: block">Book the flight</glass-text>`;
const FAMILY_CONTENT: Record<string, string> = {
  'system-small': SMALL,
  'system-medium': MEDIUM,
  'system-large': LARGE,
  'system-extra-large': LARGE,
  'accessory-circular': `<glass-text widget-accentable text-style="title-2" emphasized>7</glass-text><glass-text text-style="caption-2">tasks</glass-text>`,
  'accessory-rectangular': `<glass-text text-style="caption-1" emphasized>Tasks</glass-text>
<glass-text text-style="caption-1">7 left today</glass-text>
<glass-text text-style="caption-1" style="${DIM}">Next: 3 PM</glass-text>`,
  'accessory-inline': '<glass-text text-style="footnote" emphasized>7 tasks left today</glass-text>',
};

/** A colourful wallpaper that fills the whole area behind the grid, so the glass of the widgets shows. */
const WALLPAPER =
  'background: linear-gradient(135deg, var(--glass-color-indigo), var(--glass-color-pink) 45%, var(--glass-color-orange) 75%, var(--glass-color-yellow));';

const stories: ComponentStories = {
  tag: 'glass-widget',
  register: () => define(GlassWidget),
  args: { family: 'system-small', 'rendering-mode': 'full-color' },
  content: CONTENT,
  states: [
    { name: 'full-color', attributes: { family: 'system-medium', 'rendering-mode': 'full-color' } },
    { name: 'accented', attributes: { family: 'system-medium', 'rendering-mode': 'accented' } },
    { name: 'vibrant', attributes: { family: 'system-medium', 'rendering-mode': 'vibrant' } },
    { name: 'accessory default (vibrant)', attributes: { family: 'accessory-rectangular' } },
    { name: 'glass level clear', attributes: { family: 'system-small', 'glass-level': 'clear' } },
    { name: 'label', attributes: { family: 'system-small', label: 'Tasks' } },
    { name: 'RTL', attributes: { family: 'system-medium', dir: 'rtl' } },
  ],
};

/**
 * The full-area wallpaper of the families story behind the widgets: a widget is glass, so it needs a picture under it (Apple draws
 * the vibrant widgets over a wallpaper only). The story root is made transparent so the wallpaper shows, not the opaque page colour.
 * Axe cannot compute the text contrast over a gradient and leaves it out, as for the other glass stories.
 */
function onWallpaper(story: StoryObj): StoryObj {
  const render = story.render as (args: unknown, context: unknown) => HTMLElement;
  return {
    ...story,
    render: (args, context) => {
      const page = document.createElement('div');
      page.setAttribute('style', `padding: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box; ${WALLPAPER}`);
      const content = render(args, context);
      if (content.classList.contains('glass-story')) content.style.background = 'transparent';
      page.append(content);
      return page;
    },
  };
}

/** Full colour, accented and vibrant, the accessory default, a clear glass level, a label and right-to-left text. */
export const States = onWallpaper(statesStory(stories));

export const Default = onWallpaper(defaultStory(stories));

/** iOS and macOS rows by every family. */
export const Sizes = onWallpaper(
  sizesStory({
    ...stories,
    args: {},
    sizes: { attribute: 'family', values: WIDGET_FAMILIES },
  }),
);

/** Every family (columns) in every rendering mode (rows), as the visual matrix renders it in light and dark. */
export const Families: StoryObj = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    define(GlassWidget, GlassText);
    const root = document.createElement('div');
    root.setAttribute(
      'style',
      `padding: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box; color: var(--glass-color-label); font-family: var(--glass-font-sans); ${WALLPAPER}`,
    );
    const lines = document.createElement('style');
    lines.textContent = 'glass-text[data-line] { display: block; }';
    root.append(lines);
    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `repeat(${WIDGET_FAMILIES.length}, max-content)`;
    grid.style.alignItems = 'start';
    grid.style.gap = 'var(--glass-space-content)';
    for (const mode of WIDGET_RENDERING_MODES) {
      for (const family of WIDGET_FAMILIES) {
        grid.append(renderComponent('glass-widget', { family, 'rendering-mode': mode, label: `${family}, ${mode}` }, (FAMILY_CONTENT[family] ?? '').replaceAll('<glass-text ', '<glass-text data-line ')));
      }
    }
    root.append(grid);
    return root;
  },
};

/** The widget under a global accessibility mode. The mode is global, so each is its own story. */
function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return onWallpaper({
    render: () => {
      define(GlassWidget);
      configure(modes);
      return renderComponent('glass-widget', { family: 'system-medium' }, CONTENT);
    },
  });
}

/** Increase Contrast: the widget has a thin outline. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });

/** Reduce Transparency: the glass is the opaque material. */
export const AccessibilityReducedTransparency = modeStory({ transparency: 'reduced' });
