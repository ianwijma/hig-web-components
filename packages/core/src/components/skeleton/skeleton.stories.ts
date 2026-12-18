import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSkeleton } from './skeleton';

const meta: Meta = {
  title: 'Components/Skeleton',
  component: 'glass-skeleton',
  tags: ['autodocs'],
};
export default meta;

const WIDE = 'inline-size: 240px';
const ROUND = 'inline-size: 56px';
const BOX = 'inline-size: 240px; block-size: 80px';
const LOADED = '<p style="margin: 0">The message has loaded.</p>';
/** The app's own placeholder: a round avatar and two text bars, built from standalone shapes. */
const OWN_PLACEHOLDER = `<div slot="placeholder" style="display: flex; gap: 12px; align-items: center">
  <glass-skeleton shape="circle" style="inline-size: 40px"></glass-skeleton>
  <glass-skeleton lines="2" style="flex: 1"></glass-skeleton>
</div>`;

// No glass in a skeleton, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-skeleton',
  register: () => define(GlassSkeleton),
  args: { shape: 'text', lines: 3, style: WIDE },
  states: [
    { name: 'text', attributes: { style: WIDE } },
    { name: 'text, 3 lines', attributes: { lines: '3', style: WIDE } },
    { name: 'rect', attributes: { shape: 'rect', style: BOX } },
    { name: 'circle', attributes: { shape: 'circle', style: ROUND } },
    { name: 'wrapper: loading', attributes: { loading: true, style: WIDE }, properties: { innerHTML: LOADED } },
    { name: 'wrapper: loaded', attributes: { style: WIDE }, properties: { innerHTML: LOADED } },
    { name: 'wrapper: own placeholder', attributes: { loading: true, style: WIDE }, properties: { innerHTML: `${OWN_PLACEHOLDER}${LOADED}` } },
    { name: 'iOS', attributes: { platform: 'ios', lines: '2', style: WIDE } },
    { name: 'macOS', attributes: { platform: 'macos', lines: '2', style: WIDE } },
    { name: 'RTL', attributes: { lines: '3', dir: 'rtl', style: WIDE } },
    { name: 'motion none', attributes: { lines: '3', motion: 'none', style: WIDE } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);

/** Every platform and control size. The text bar follows the platform, the control size changes nothing for a skeleton. */
export const Sizes: StoryObj = sizesStory({ ...stories, args: { shape: 'text', lines: 2, style: 'inline-size: 120px' } });

/** Reduce Motion: the pulse keeps running, because only opacity changes (G24b-p). */
export const AccessibilityReduceMotion: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    const rows: ComponentStories = {
      ...stories,
      states: [
        { name: 'motion reduced', attributes: { motion: 'reduced', lines: '3', style: WIDE } },
        { name: 'wrapper, motion reduced', attributes: { motion: 'reduced', loading: true, style: WIDE }, properties: { innerHTML: LOADED } },
      ],
    };
    return (statesStory(rows).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Increase Contrast: a stronger fill. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (statesStory(stories).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
