import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassBox } from './box';

const meta: Meta = {
  title: 'Components/Box',
  component: 'glass-box',
  tags: ['autodocs'],
};
export default meta;

/** Width for a box in a story row (a block box fills its flex row otherwise). */
const WIDE = 'inline-size: 240px';

const CONTENT = '<p style="margin: 0">Signed in as Sam. Your plan renews on the first of the month.</p>';

// A box is not glass, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-box',
  register: () => define(GlassBox),
  args: { label: 'Account' },
  content: CONTENT,
  states: [
    { name: 'with label', attributes: { label: 'Account', style: WIDE } },
    { name: 'without label', attributes: { 'aria-label': 'Account', style: WIDE } },
    { name: 'long label', attributes: { label: 'A title that is long enough to wrap onto a second line', style: WIDE } },
    { name: 'RTL', attributes: { label: 'Account', dir: 'rtl', style: WIDE } },
  ],
};

/**
 * A single box on the page background. The macOS fill is translucent, so the box needs a page colour behind it
 * (axe measures a translucent fill over the real backdrop, not over an unset one).
 */
function onPage(box: HTMLElement): HTMLElement {
  const page = document.createElement('div');
  page.style.background = 'var(--glass-color-background)';
  page.style.padding = '16px';
  page.append(box);
  return page;
}

const standard = defaultStory(stories);
export const Default: StoryObj = {
  ...standard,
  render: (args, context) => onPage((standard.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};
export const States = statesStory(stories);
export const Sizes = sizesStory({
  ...stories,
  args: { style: WIDE },
  sizes: { attribute: 'label', values: ['Account', 'Notifications', 'Privacy'] },
});

/** The title in the `label` slot, with markup. The slot wins over the `label` attribute. */
export const LabelSlot: StoryObj = {
  render: () => {
    define(GlassBox);
    const box = document.createElement('glass-box');
    box.setAttribute('label', 'Ignored');
    box.setAttribute('style', WIDE);
    box.innerHTML = `<span slot="label">Notes <em>(3)</em></span>${CONTENT}`;
    return onPage(box);
  },
};

/** The box under a global accessibility mode. The mode is global, so each is its own story. */
function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      define(GlassBox);
      configure(modes);
      const box = document.createElement('glass-box');
      box.setAttribute('label', 'Account');
      box.setAttribute('style', WIDE);
      box.innerHTML = CONTENT;
      return onPage(box);
    },
  };
}

/** Increase Contrast: the box has a thin outline. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });

/** Reduce Transparency: the macOS fill is opaque. */
export const AccessibilityReducedTransparency = modeStory({ transparency: 'reduced' });
