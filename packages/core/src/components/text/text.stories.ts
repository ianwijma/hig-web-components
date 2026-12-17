import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { TEXT_STYLES } from '../../tokens/metrics';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassText } from './text';

const meta: Meta = {
  title: 'Components/Text',
  component: 'glass-text',
  tags: ['autodocs'],
};
export default meta;

// No glass in text, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-text',
  register: () => define(GlassText),
  args: { 'text-style': 'body' },
  content: 'The quick brown fox',
  states: [
    { name: 'default', attributes: {} },
    { name: 'emphasized', attributes: { emphasized: true } },
    { name: 'primary', attributes: { color: 'primary' } },
    { name: 'secondary', attributes: { color: 'secondary' } },
    { name: 'tertiary', attributes: { color: 'tertiary' } },
    { name: 'quaternary', attributes: { color: 'quaternary' } },
    { name: 'monospaced', attributes: { monospaced: true } },
    { name: 'line-limit 1', attributes: { 'line-limit': '1', style: 'max-inline-size: 12ch' } },
    { name: 'line-limit 2', attributes: { 'line-limit': '2', style: 'max-inline-size: 12ch' } },
    { name: 'RTL', attributes: { dir: 'rtl' } },
    { name: 'motion none', attributes: { motion: 'none' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
// All 11 text styles as columns, on iOS and macOS rows.
const sizes = sizesStory({
  ...stories,
  args: {},
  sizes: { attribute: 'text-style', values: TEXT_STYLES.map((style) => style.name) },
});
export const Sizes = sizes;

/** Increase Contrast: the sizes under the global contrast mode, so the emphasized weight shows. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
