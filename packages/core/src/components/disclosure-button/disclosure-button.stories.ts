import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdFocus, holdPress } from '../../../../../stories/press';
import { GlassDisclosureButton } from './disclosure-button';

const meta: Meta = {
  title: 'Components/Disclosure Button',
  component: 'glass-disclosure-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** Width of a button with its content in a story row (a flex item has no width of its own). */
const WIDE = 'inline-size: 200px';

const stories: ComponentStories = {
  tag: 'glass-disclosure-button',
  register: () => define(GlassDisclosureButton),
  args: { label: 'Show details', open: false },
  content: 'Details that the button reveals.',
  states: [
    { name: 'closed', attributes: { label: 'Show details', style: WIDE } },
    { name: 'open', attributes: { label: 'Show details', open: true, style: WIDE } },
    { name: 'pressed', attributes: { label: 'Show details', 'data-hold': 'press', style: WIDE } },
    { name: 'focus-visible', attributes: { label: 'Show details', 'data-hold': 'focus', style: WIDE } },
    { name: 'RTL open', attributes: { label: 'Show details', dir: 'rtl', open: true, style: WIDE } },
  ],
};

export const Default = defaultStory(stories);

const states = statesStory(stories);

/** Closed, open, held press and focus, RTL. The held rows need the summary, which exists after the first render. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => {
    const root = (states.render as (a: unknown, c: unknown) => HTMLElement)(args, context);
    for (const element of root.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-disclosure-button')) {
      const hold = element.dataset.hold;
      if (!hold) continue;
      void element.updateComplete.then(() => {
        const summary = element.shadowRoot!.querySelector('summary')!;
        return hold === 'press' ? holdPress(summary) : holdFocus(summary);
      });
    }
    return root;
  },
};

const sizes = sizesStory({
  ...stories,
  args: { label: 'Show details', open: true, style: WIDE },
  sizes: { attribute: 'dir', values: ['ltr', 'rtl'] },
});
/** iOS and macOS, left to right and right to left (the button is 24 by 24 on both, S18-d). */
export const Sizes = sizes;

/** Increase Contrast: a border around the button. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Reduce Transparency: the button has no glass, so it looks the same; the story shows that. */
export const AccessibilityReducedTransparency: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ transparency: 'reduced' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
