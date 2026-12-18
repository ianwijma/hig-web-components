import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, uniqueLabels, type ComponentStories } from '../../../../../stories/template';
import { GlassInspector } from './inspector';

const meta: Meta = {
  title: 'Components/Inspector',
  component: 'glass-inspector',
  tags: ['autodocs'],
};
export default meta;

/** An inspector on its own, outside a split view, at a height that fits the story. */
const BOX = 'block-size: 80px;';

const stories: ComponentStories = {
  tag: 'glass-inspector',
  register: () => define(GlassInspector),
  args: { label: 'Details', open: true, style: BOX },
  content: '<div style="padding: 16px">Details</div>',
  states: [
    { name: 'open (320)', attributes: { label: 'Open', open: true, style: BOX } },
    { name: 'closed (not shown)', attributes: { label: 'Closed', style: BOX } },
    { name: 'minimum (240)', attributes: { label: 'Minimum', open: true, width: '240', style: BOX } },
    { name: 'maximum (420)', attributes: { label: 'Maximum', open: true, width: '420', style: BOX } },
    { name: 'fixed (no divider)', attributes: { label: 'Fixed', open: true, fixed: true, style: BOX } },
    { name: 'right-to-left', attributes: { label: 'Right to left', open: true, dir: 'rtl', style: BOX } },
  ],
  // The width, from the minimum to the maximum.
  sizes: { attribute: 'width', values: ['240', '320', '420'] },
};

/** An open inspector with its divider on the leading edge. Focus the divider and use the arrow keys, Home and End. */
export const Default = defaultStory(stories);

/** Open, closed, minimum, maximum, fixed (no divider) and right-to-left. */
export const States: StoryObj = { ...uniqueLabels(statesStory(stories)), tags: ['focusable'] };

/** The widths of an inspector on iOS and macOS. */
export const Sizes: StoryObj = { ...uniqueLabels(sizesStory({ ...stories, args: { label: 'Details', open: true, style: BOX } })), tags: ['focusable'] };
