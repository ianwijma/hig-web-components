import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../packages/core/src/define';
import { defaultStory, type ComponentStories } from '../template';
import { GlassDropTest } from './drop-test';

const meta: Meta = {
  title: 'Internal/Drop test',
  component: 'glass-drop-test',
  tags: ['autodocs'],
};
export default meta;

const drop: ComponentStories = {
  tag: 'glass-drop-test',
  register: () => define(GlassDropTest),
  args: {},
  states: [],
};

// Sources and targets are Tab stops, so the story carries the `focusable` tag (G21).
export const Drop = { ...defaultStory(drop), tags: ['focusable'] };
