import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../packages/core/src/define';
import { defaultStory, type ComponentStories } from '../template';
import { GlassDragTest } from './drag-test';

const meta: Meta = {
  title: 'Internal/Drag test',
  component: 'glass-drag-test',
  tags: ['autodocs'],
};
export default meta;

const drag: ComponentStories = {
  tag: 'glass-drag-test',
  register: () => define(GlassDragTest),
  args: { gesture: 'drag' },
  states: [],
};

const swipe: ComponentStories = { ...drag, args: { gesture: 'swipe' } };

// The knob is a Tab stop, so both stories carry the `focusable` tag (G21).
export const Drag = { ...defaultStory(drag), tags: ['focusable'] };
export const Swipe = { ...defaultStory(swipe), tags: ['focusable'] };
