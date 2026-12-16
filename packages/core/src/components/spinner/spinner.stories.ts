import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSpinner } from './spinner';

const meta: Meta = {
  title: 'Components/Spinner',
  component: 'glass-spinner',
  tags: ['autodocs'],
};
export default meta;

// No glass in a spinner, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-spinner',
  register: () => define(GlassSpinner),
  args: { label: 'Loading' },
  states: [
    { name: 'default', attributes: { 'aria-hidden': 'true' } },
    { name: 'labelled', attributes: { label: 'Loading' } },
    { name: 'RTL', attributes: { 'aria-hidden': 'true', dir: 'rtl' } },
    { name: 'motion none', attributes: { 'aria-hidden': 'true', motion: 'none' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory({ ...stories, args: { 'aria-hidden': 'true' } });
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
