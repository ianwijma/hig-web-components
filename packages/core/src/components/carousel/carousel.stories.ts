import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, type ComponentStories } from '../../../../../stories/template';
import { GlassCarousel } from './carousel';

const meta: Meta = {
  title: 'Components/Carousel',
  component: 'glass-carousel',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassCarousel);
}

const PAGE =
  'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The width of one carousel in a story: about three cards of the macOS size, so the shelf scrolls. */
const WIDTH = 'inline-size: 720px; max-inline-size: 100%;';
const CARD =
  'box-sizing: border-box; block-size: 160px; padding: var(--glass-space-content); border-radius: var(--glass-radius-medium); background: var(--glass-color-background-secondary); border: var(--glass-width-separator) solid var(--glass-color-separator); display: flex; flex-direction: column; justify-content: flex-end; gap: 4px;';

const TITLES = ['Maps', 'Notes', 'Photos', 'Music', 'Books', 'Files', 'Clock', 'Weather'];

/** An element with attributes and text. */
function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (text !== undefined) element.textContent = text;
  return element;
}

/** One plain card: a title and a subtitle. */
function card(index: number): HTMLElement {
  const slide = el('div', { style: CARD });
  slide.append(el('strong', {}, TITLES[index % TITLES.length]), el('span', {}, `Card ${index + 1}`));
  return slide;
}

/** One card with a link and a button inside (a Tab stop in the slide). */
function linkCard(index: number): HTMLElement {
  const slide = el('div', { style: CARD });
  const link = el('a', { href: `#${TITLES[index % TITLES.length]}`, style: 'color: var(--glass-color-accent-text);' }, TITLES[index % TITLES.length]);
  // A bare button takes the browser's own colours, and WebKit's in the dark scheme do not read on the card: the story sets them.
  const button = el('button', { type: 'button', style: 'align-self: flex-start; padding: 0; border: 0; background: transparent; font: inherit; color: var(--glass-color-accent-text);' }, 'Get');
  slide.append(link, button);
  return slide;
}

/** A carousel with the given attributes and `count` slides made by `make`. */
function carousel(attributes: Record<string, string | boolean>, make: (index: number) => HTMLElement = card, count = 8): HTMLElement {
  register();
  const element = el('glass-carousel', { label: 'Featured apps', style: WIDTH, ...attributes });
  element.append(...Array.from({ length: count }, (_, index) => make(index)));
  return element;
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  for (const [index, cell] of cells.entries()) {
    const wrapper = el('div');
    cell.element.setAttribute('label', `${cell.element.getAttribute('label') ?? 'Carousel'} ${index + 1}`);
    wrapper.append(el('div', {}, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

const stories: ComponentStories = {
  tag: 'glass-carousel',
  register,
  args: { label: 'Featured apps', controls: 'automatic', snap: 'start', style: WIDTH },
  content: TITLES.map((title, index) => `<div style="${CARD}"><strong>${title}</strong><span>Card ${index + 1}</span></div>`).join(''),
  states: [],
};

/** A shelf of cards like the App Store: scroll, swipe or use the buttons (hover it on macOS). Edit the attributes in the controls. */
export const Default = { ...defaultStory(stories), tags: ['focusable'] } satisfies StoryObj;

/** The buttons: `automatic` (macOS only, on hover or focus), `always` on both platforms, and `none`. Hover a macOS carousel to see the buttons. */
export const Controls: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'macos automatic (hover or focus shows the buttons)', element: carousel({ platform: 'macos', controls: 'automatic' }) },
      { name: 'ios automatic (no buttons)', element: carousel({ platform: 'ios', controls: 'automatic', style: `${WIDTH} inline-size: 390px;` }) },
      { name: 'macos always', element: carousel({ platform: 'macos', controls: 'always' }) },
      { name: 'ios always', element: carousel({ platform: 'ios', controls: 'always', style: `${WIDTH} inline-size: 390px;` }) },
      { name: 'macos none', element: carousel({ platform: 'macos', controls: 'none' }) },
    ]),
};

/** States: the start of the shelf (previous is disabled), one slide (both buttons disabled), custom button and slide labels, and no controls. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'at the start (previous disabled)', element: carousel({ platform: 'macos', controls: 'always' }) },
      { name: 'one slide (both disabled)', element: carousel({ platform: 'macos', controls: 'always' }, card, 1) },
      {
        name: 'custom labels (previous-label, next-label, slide-label)',
        element: carousel({ platform: 'macos', controls: 'always', 'previous-label': 'Earlier', 'next-label': 'Later', 'slide-label': 'Card {index} of {count}' }),
      },
      { name: 'controls none', element: carousel({ platform: 'macos', controls: 'none' }) },
    ]),
};

/** Where a slide stops: `start` (the shelf), `center`, and `none` (the scroll stays where it is let go). */
export const Snap: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'snap start', element: carousel({ platform: 'macos', controls: 'always', snap: 'start' }) },
      { name: 'snap center', element: carousel({ platform: 'macos', controls: 'always', snap: 'center' }) },
      { name: 'snap none', element: carousel({ platform: 'macos', controls: 'always', snap: 'none' }) },
    ]),
};

/** Slides with links and buttons: Tab goes through them and the shelf scrolls the focused one into view. */
export const MixedContent: StoryObj = {
  tags: ['focusable'],
  render: () => grid([{ name: 'links and buttons in the slides', element: carousel({ platform: 'macos', controls: 'always' }, linkCard) }]),
};

/** Sizes through the CSS properties: a narrow card, a wide gap, no inset. */
export const Sizes: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'default (iOS)', element: carousel({ platform: 'ios', controls: 'always', style: 'inline-size: 390px;' }) },
      { name: 'default (macOS)', element: carousel({ platform: 'macos', controls: 'always' }) },
      {
        name: '--glass-carousel-item-size: 160px, gap 24px, inset 0',
        element: carousel({ platform: 'macos', controls: 'always', style: `${WIDTH} --glass-carousel-item-size: 160px; --glass-carousel-gap: 24px; --glass-carousel-inset: 0px;` }),
      },
    ]),
};

/** Right-to-left: the shelf starts at the right, the buttons and chevrons are mirrored, next goes left. */
export const RightToLeft: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'macos RTL, buttons always', element: carousel({ platform: 'macos', dir: 'rtl', controls: 'always' }) },
      { name: 'ios RTL', element: carousel({ platform: 'ios', dir: 'rtl', style: `${WIDTH} inline-size: 390px;` }) },
    ]),
};

/** Reduce Motion: the buttons page with a jump, and fade in and out at once. */
export const ReduceMotion: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    configure({ motion: 'reduced' });
    return grid([{ name: 'motion reduced', element: carousel({ platform: 'macos', controls: 'always' }) }]);
  },
};

/** Increase Contrast: the buttons get a strong border. */
export const AccessibilityIncreaseContrast: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    configure({ contrast: 'more' });
    return grid([{ name: 'increase contrast', element: carousel({ platform: 'macos', controls: 'always' }) }]);
  },
};

/** Reduce Transparency: the carousel draws no glass, so it looks the same. */
export const AccessibilityReducedTransparency: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return grid([{ name: 'reduced transparency', element: carousel({ platform: 'macos', controls: 'always' }) }]);
  },
};
