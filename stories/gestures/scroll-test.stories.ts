import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../packages/core/src/define';
import { defaultStory, type ComponentStories } from '../template';
import { GlassScrollTest } from './scroll-test';

const meta: Meta = {
  title: 'Internal/Scroll test',
  component: 'glass-scroll-test',
  tags: ['autodocs'],
};
export default meta;

const browser: ComponentStories = {
  tag: 'glass-scroll-test',
  register: () => define(GlassScrollTest),
  args: { scrolling: 'browser' },
  states: [],
};

const ios: ComponentStories = { ...browser, args: { scrolling: 'ios' } };

// The scroller is a Tab stop (a scrollable region), so both stories carry the `focusable` tag (G21).
export const Browser = { ...defaultStory(browser), tags: ['focusable'] };
export const Ios = { ...defaultStory(ios), tags: ['focusable'] };
