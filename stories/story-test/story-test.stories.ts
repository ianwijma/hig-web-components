import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../packages/core/src/define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../template';
import { GlassStoryTest } from './story-test';

const meta: Meta = {
  title: 'Internal/Story test',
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

// The `focusable` tag declares that the story has a Tab stop; the keyboard run fails if Tab finds none.
export const Default = { ...defaultStory(stories), tags: ['focusable'] };
export const States = { ...statesStory(stories), tags: ['focusable'] };
export const Sizes = { ...sizesStory(stories), tags: ['focusable'] };
