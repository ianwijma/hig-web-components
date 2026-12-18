import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { APP_ICON_APPEARANCES, APP_ICON_SIZES, GlassAppIcon } from './app-icon';

const meta: Meta = {
  title: 'Components/App icon',
  component: 'glass-app-icon',
  tags: ['autodocs'],
};
export default meta;

/** A small picture drawn in the story, so no file is needed: a coloured tile with a bold glyph. */
function picture(background: string, glyph: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${background}"/>` +
    `<path d="M30 70 L50 25 L70 70 Z" fill="${glyph}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const SRC = picture('#2f6fed', '#ffffff');
const DARK_SRC = picture('#101a33', '#8fb4ff');
const TINTED_SRC = picture('#000000', '#ffffff');

const IMAGES = { src: SRC, 'dark-src': DARK_SRC, 'tinted-src': TINTED_SRC };

const stories: ComponentStories = {
  tag: 'glass-app-icon',
  register: () => define(GlassAppIcon),
  args: { ...IMAGES, label: 'Notes', size: 'medium', appearance: 'auto' },
  states: [
    { name: 'auto', attributes: { ...IMAGES, label: 'Notes' } },
    { name: 'default', attributes: { ...IMAGES, label: 'Notes', appearance: 'default' } },
    { name: 'dark', attributes: { ...IMAGES, label: 'Notes', appearance: 'dark' } },
    { name: 'clear', attributes: { ...IMAGES, label: 'Notes', appearance: 'clear' } },
    { name: 'tinted', attributes: { ...IMAGES, label: 'Notes', appearance: 'tinted' } },
    { name: 'tinted, no tinted-src', attributes: { src: SRC, label: 'Notes', appearance: 'tinted' } },
    { name: 'no label', attributes: { ...IMAGES, alt: 'Notes' } },
    { name: 'long label', attributes: { ...IMAGES, label: 'A very long app name' } },
    { name: 'RTL', attributes: { ...IMAGES, label: 'Notes', dir: 'rtl' } },
  ],
};

/** Every appearance, with and without a label, a long label and right-to-left text. */
export const States = statesStory(stories);

export const Default = defaultStory(stories);

/** iOS and macOS rows by the three sizes. */
export const Sizes = sizesStory({
  ...stories,
  args: { ...IMAGES, label: 'Notes' },
  sizes: { attribute: 'size', values: APP_ICON_SIZES },
});

/** Every appearance (columns) at every size (rows), as the visual matrix renders it in light and dark. */
export const Appearances: StoryObj = {
  render: () => {
    define(GlassAppIcon);
    const root = wrapper();
    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `repeat(${APP_ICON_APPEARANCES.length - 1}, max-content)`;
    grid.style.alignItems = 'start';
    grid.style.gap = 'var(--glass-space-content)';
    for (const size of APP_ICON_SIZES) {
      for (const appearance of APP_ICON_APPEARANCES) {
        if (appearance === 'auto') continue;
        grid.append(renderComponent('glass-app-icon', { ...IMAGES, size, appearance, label: appearance }));
      }
    }
    root.append(grid);
    return root;
  },
};

/** The icon as a trigger inside a link: it scales while it is pressed with a pointer. */
export const InALink: StoryObj = {
  render: () => {
    define(GlassAppIcon);
    const link = document.createElement('a');
    link.href = '#notes';
    link.setAttribute('aria-label', 'Notes');
    link.append(renderComponent('glass-app-icon', { ...IMAGES }));
    return link;
  },
  tags: ['focusable'],
};

/** The icon under a global accessibility mode. The mode is global, so each is its own story. */
function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      define(GlassAppIcon);
      configure(modes);
      return renderComponent('glass-app-icon', { ...IMAGES, appearance: 'clear', label: 'Notes' });
    },
  };
}

/** Increase Contrast: the label and the tile keep their colours. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });

/** Reduce Transparency: the clear glass is the opaque material. */
export const AccessibilityReducedTransparency = modeStory({ transparency: 'reduced' });
