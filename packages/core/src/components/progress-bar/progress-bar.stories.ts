import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassProgressBar } from './progress-bar';

const meta: Meta = {
  title: 'Components/Progress bar',
  component: 'glass-progress-bar',
  tags: ['autodocs'],
};
export default meta;

const WIDE = 'inline-size: 240px';

// No glass in a progress bar, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-progress-bar',
  register: () => define(GlassProgressBar),
  args: { label: 'Upload', value: 0.4, max: 1, style: WIDE },
  states: [
    { name: '0 %', attributes: { label: 'Upload', value: '0', style: WIDE } },
    { name: '40 %', attributes: { label: 'Upload', value: '0.4', style: WIDE } },
    { name: '100 %', attributes: { label: 'Upload', value: '1', style: WIDE } },
    { name: 'max 8, value 3', attributes: { label: 'Files', value: '3', max: '8', 'value-text': '3 of 8 files', style: WIDE } },
    { name: 'indeterminate', attributes: { label: 'Loading', style: WIDE } },
    { name: 'iOS 40 %', attributes: { label: 'Upload', value: '0.4', platform: 'ios', style: WIDE } },
    { name: 'macOS 40 %', attributes: { label: 'Upload', value: '0.4', platform: 'macos', style: WIDE } },
    { name: 'RTL 40 %', attributes: { label: 'Upload', value: '0.4', dir: 'rtl', style: WIDE } },
    { name: 'RTL indeterminate', attributes: { label: 'Loading', dir: 'rtl', style: WIDE } },
    { name: 'indeterminate, motion none', attributes: { label: 'Loading', motion: 'none', style: WIDE } },
    { name: 'accent green', attributes: { label: 'Upload', value: '0.6', style: WIDE, accent: 'green' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
/** The thickness: iOS 4 px at every size, macOS small 6 px and medium 10 px. */
export const Sizes: StoryObj = sizesStory({ ...stories, args: { label: 'Upload', value: 0.4, style: 'inline-size: 120px' } });

/** Reduce Motion: a value change jumps, and an indeterminate segment stands still over the track and pulses its opacity (Q12). */
export const AccessibilityReduceMotion: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    const rows: ComponentStories = {
      ...stories,
      states: [
        { name: 'determinate, reduced', attributes: { label: 'Upload', value: '0.4', motion: 'reduced', style: WIDE } },
        { name: 'indeterminate, reduced', attributes: { label: 'Loading', motion: 'reduced', style: WIDE } },
      ],
    };
    return (statesStory(rows).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Increase Contrast: the track has a stronger edge. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (statesStory(stories).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
