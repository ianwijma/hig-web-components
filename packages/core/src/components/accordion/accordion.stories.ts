import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassAccordion } from './accordion';

const meta: Meta = {
  title: 'Components/Accordion (extra)',
  component: 'glass-accordion',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** Width of an accordion in a story row. */
const WIDE = 'inline-size: 260px';

/** Three panels; the second is open when `open` is given. */
const panels = (open = false) =>
  `<glass-disclosure-group label="First panel">Content of the first panel.</glass-disclosure-group>` +
  `<glass-disclosure-group label="Second panel"${open ? ' open' : ''}>Content of the second panel.</glass-disclosure-group>` +
  `<glass-disclosure-group label="Third panel">Content of the third panel.</glass-disclosure-group>`;

const stories: ComponentStories = {
  tag: 'glass-accordion',
  register: () => define(GlassAccordion),
  args: { style: WIDE },
  content: panels(true),
  states: [
    { name: 'one open', attributes: { style: WIDE } },
    { name: 'RTL', attributes: { dir: 'rtl', style: WIDE } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory({ ...stories, sizes: { attribute: 'dir', values: ['ltr', 'rtl'] } });
export const Sizes = sizes;

/** Increase Contrast: the lines between the panels use the tertiary label colour. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Reduce Transparency: the lines use the tertiary label colour. */
export const AccessibilityReducedTransparency: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ transparency: 'reduced' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
