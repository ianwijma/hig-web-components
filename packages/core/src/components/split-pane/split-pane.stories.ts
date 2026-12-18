import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, uniqueLabels, type ComponentStories } from '../../../../../stories/template';
import { GlassSplitPane } from './split-pane';

const meta: Meta = {
  title: 'Components/Split pane',
  component: 'glass-split-pane',
  tags: ['autodocs'],
};
export default meta;

/** A pane on its own, outside a split view, at a height that fits the story (a pane has the height of its content otherwise). */
const BOX = 'block-size: 80px;';

const stories: ComponentStories = {
  tag: 'glass-split-pane',
  register: () => define(GlassSplitPane),
  args: { name: 'sidebar', label: 'Sidebar', style: BOX },
  content: '<div style="padding: 16px">Sidebar</div>',
  states: [
    { name: 'default (320)', attributes: { label: 'Default', style: BOX } },
    { name: 'minimum (200)', attributes: { label: 'Minimum', width: '200', style: BOX } },
    { name: 'maximum (480)', attributes: { label: 'Maximum', width: '480', style: BOX } },
    { name: 'fixed (no divider)', attributes: { label: 'Fixed', fixed: true, style: BOX } },
    { name: 'right-to-left', attributes: { label: 'Right to left', dir: 'rtl', style: BOX } },
  ],
  // The width, from the minimum to the maximum.
  sizes: { attribute: 'width', values: ['200', '320', '480'] },
};

/** One pane with its divider on the trailing edge. Focus the divider and use the arrow keys, Home and End. */
export const Default = defaultStory(stories);

/** Default width, minimum, maximum, fixed (no divider) and right-to-left. */
export const States: StoryObj = { ...uniqueLabels(statesStory(stories)), tags: ['focusable'] };

/** The widths of a pane on iOS and macOS. */
export const Sizes: StoryObj = { ...uniqueLabels(sizesStory({ ...stories, args: { label: 'Sidebar', style: BOX } })), tags: ['focusable'] };
