import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassDisclosureTriangle } from './disclosure-triangle';

const meta: Meta = {
  title: 'Components/Disclosure triangle',
  component: 'glass-disclosure-triangle',
  tags: ['autodocs'],
};
export default meta;

// No glass in a glyph, so there are no renderer rows. Light and dark come from the toolbar. No story animates on first render.
const stories: ComponentStories = {
  tag: 'glass-disclosure-triangle',
  register: () => define(GlassDisclosureTriangle),
  args: {},
  states: [
    { name: 'closed', attributes: {} },
    { name: 'open', attributes: { open: true } },
    { name: 'RTL closed', attributes: { dir: 'rtl' } },
    { name: 'RTL open', attributes: { dir: 'rtl', open: true } },
    { name: 'motion none open', attributes: { motion: 'none', open: true } },
  ],
  sizes: { attribute: 'scale', values: ['small', 'medium', 'large'] },
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory(stories);
export const Sizes = sizes;

/** Increase Contrast: the sizes under the global contrast mode (bold stroke), so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
