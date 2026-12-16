import type { Meta } from '@storybook/web-components-vite';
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
export const Sizes = sizesStory({ ...stories, args: { 'aria-hidden': 'true' } });
