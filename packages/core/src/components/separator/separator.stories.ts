import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSeparator } from './separator';

const meta: Meta = {
  title: 'Components/Separator',
  component: 'glass-separator',
  tags: ['autodocs'],
};
export default meta;

/** Width for a horizontal separator in a story row (a flex item has no width of its own). */
const WIDE = 'inline-size: 160px';

// No glass in a separator, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-separator',
  register: () => define(GlassSeparator),
  args: { orientation: 'horizontal', inset: 'none' },
  states: [
    { name: 'none', attributes: { inset: 'none', style: WIDE } },
    { name: 'leading', attributes: { inset: 'leading', style: WIDE } },
    { name: 'trailing', attributes: { inset: 'trailing', style: WIDE } },
    { name: 'both', attributes: { inset: 'both', style: WIDE } },
    { name: 'vertical', attributes: { orientation: 'vertical', style: 'block-size: 24px' } },
    { name: 'RTL leading', attributes: { inset: 'leading', dir: 'rtl', style: WIDE } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory({
  ...stories,
  args: { style: WIDE },
  sizes: { attribute: 'inset', values: ['none', 'leading', 'trailing', 'both'] },
});
export const Sizes = sizes;

/** Increase Contrast: the sizes under the global contrast mode, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Reduce Transparency: the sizes under the global transparency mode. */
export const AccessibilityReducedTransparency: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ transparency: 'reduced' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
