import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassDisclosureGroup } from './disclosure-group';

const meta: Meta = {
  title: 'Components/Disclosure Group',
  component: 'glass-disclosure-group',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** Width of a group in a story row (a flex item has no width of its own). */
const WIDE = 'inline-size: 240px';

const stories: ComponentStories = {
  tag: 'glass-disclosure-group',
  register: () => define(GlassDisclosureGroup),
  args: { label: 'Advanced options', open: false },
  content: 'The content is shown while the group is open.',
  states: [
    { name: 'closed', attributes: { label: 'Advanced options', style: WIDE } },
    { name: 'open', attributes: { label: 'Advanced options', open: true, style: WIDE } },
    { name: 'long label', attributes: { label: 'A label that is long enough to wrap onto a second line', open: true, style: WIDE } },
    { name: 'named (one open)', attributes: { label: 'Named', name: 'story-group', open: true, style: WIDE } },
    { name: 'RTL closed', attributes: { label: 'Advanced options', dir: 'rtl', style: WIDE } },
    { name: 'RTL open', attributes: { label: 'Advanced options', dir: 'rtl', open: true, style: WIDE } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory({
  ...stories,
  args: { label: 'Advanced options', open: true, style: WIDE },
  sizes: { attribute: 'dir', values: ['ltr', 'rtl'] },
});
export const Sizes = sizes;

/** Controls go in the `accessory` slot: beside the summary at the trailing edge, outside it (a link inside the summary would be flattened). */
export const Accessory: StoryObj = {
  render: () => {
    stories.register?.();
    const wrap = document.createElement('div');
    wrap.className = 'glass-story';
    wrap.innerHTML = ['ltr', 'rtl']
      .map(
        (dir) =>
          `<glass-disclosure-group label="Attachments" dir="${dir}" open style="${WIDE}"><button slot="accessory" type="button">Add</button>The content is shown while the group is open.</glass-disclosure-group>`,
      )
      .join('');
    return wrap;
  },
};

/** Increase Contrast: the triangle takes the bold stroke. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Reduce Transparency: a group has no glass, so it looks the same; the story shows that. */
export const AccessibilityReducedTransparency: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ transparency: 'reduced' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
