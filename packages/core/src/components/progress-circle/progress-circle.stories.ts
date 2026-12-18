import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassProgressCircle } from './progress-circle';

const meta: Meta = {
  title: 'Components/Progress circle',
  component: 'glass-progress-circle',
  tags: ['autodocs'],
};
export default meta;

// No glass in a progress circle, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-progress-circle',
  register: () => define(GlassProgressCircle),
  args: { label: 'Download', value: 0.6, max: 1 },
  states: [
    { name: '0 %', attributes: { label: 'Download', value: '0' } },
    { name: '25 %', attributes: { label: 'Download', value: '0.25' } },
    { name: '60 %', attributes: { label: 'Download', value: '0.6' } },
    { name: '100 %', attributes: { label: 'Download', value: '1' } },
    { name: 'indeterminate', attributes: { label: 'Loading' } },
    { name: 'iOS 60 %', attributes: { label: 'Download', value: '0.6', platform: 'ios' } },
    { name: 'macOS 60 %', attributes: { label: 'Download', value: '0.6', platform: 'macos' } },
    { name: 'RTL 60 %', attributes: { label: 'Download', value: '0.6', dir: 'rtl' } },
    { name: 'RTL indeterminate', attributes: { label: 'Loading', dir: 'rtl' } },
    { name: 'indeterminate, motion none', attributes: { label: 'Loading', motion: 'none' } },
    { name: 'accent green', attributes: { label: 'Download', value: '0.6', accent: 'green' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
/** iOS 14 / 20 / 35 px, macOS 16 / 24 / 32 px. */
export const Sizes: StoryObj = sizesStory({ ...stories, args: { label: 'Download', value: 0.6 } });

/** Reduce Motion: a value change jumps. The indeterminate spinner is the same (only opacity changes, G24b-p). */
export const AccessibilityReduceMotion: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    const rows: ComponentStories = {
      ...stories,
      states: [
        { name: 'determinate, reduced', attributes: { label: 'Download', value: '0.6', motion: 'reduced' } },
        { name: 'indeterminate, reduced', attributes: { label: 'Loading', motion: 'reduced' } },
      ],
    };
    return (statesStory(rows).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Increase Contrast: the track and the spokes are stronger. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (statesStory(stories).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
