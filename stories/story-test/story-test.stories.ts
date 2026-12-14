import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../packages/core/src/define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../template';
import { GlassStoryTest } from './story-test';

const meta: Meta = {
  title: 'Components/Story test',
  component: 'glass-story-test',
  tags: ['autodocs'],
};
export default meta;

const stories: ComponentStories = {
  tag: 'glass-story-test',
  register: () => define(GlassStoryTest),
  args: { label: 'Story test' },
  states: [
    { name: 'default', attributes: { label: 'Default' } },
    { name: 'selected', attributes: { label: 'Selected', selected: true } },
    { name: 'disabled', attributes: { label: 'Disabled', disabled: true } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);
