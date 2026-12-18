import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, renderComponent, type ComponentStories } from '../../../../../stories/template';
import { GlassRadio } from '../radio/radio';
import { GlassRadioGroup } from './radio-group';

const meta: Meta = {
  title: 'Components/Radio group',
  component: 'glass-radio-group',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** Three radios; the middle one is checked. Plain text labels. */
const RADIOS = '<glass-radio value="s">Small</glass-radio><glass-radio value="m" checked>Medium</glass-radio><glass-radio value="l">Large</glass-radio>';

const stories: ComponentStories = {
  tag: 'glass-radio-group',
  register: () => define(GlassRadioGroup, GlassRadio),
  args: { label: 'Size', name: 'size', orientation: 'vertical', disabled: false, required: false },
  content: RADIOS,
  states: [],
};

const STATES: { name: string; attributes: Record<string, string | boolean> }[] = [
  { name: 'vertical', attributes: { label: 'Size', name: 'size' } },
  { name: 'horizontal', attributes: { label: 'Size', name: 'size', orientation: 'horizontal' } },
  { name: 'no label', attributes: { name: 'size', 'aria-label': 'Size' } },
  { name: 'disabled', attributes: { label: 'Size', name: 'size', disabled: true } },
  { name: 'required', attributes: { label: 'Size', name: 'size', required: true } },
  { name: 'RTL vertical', attributes: { label: 'Size', name: 'size', dir: 'rtl' } },
  { name: 'RTL horizontal', attributes: { label: 'Size', name: 'size', dir: 'rtl', orientation: 'horizontal' } },
];

/** One labelled row per group. */
function states(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = document.createElement('div');
      root.className = 'glass-story';
      for (const state of STATES) {
        const row = document.createElement('div');
        row.className = 'glass-story-row';
        const label = document.createElement('span');
        label.className = 'glass-story-label';
        label.textContent = state.name;
        row.append(label, renderComponent('glass-radio-group', state.attributes, RADIOS));
        root.append(row);
      }
      return root;
    },
  };
}

/** The group on both platforms: the radios have the macOS look at the platform size (S07-a). */
function sizes(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = document.createElement('div');
      root.className = 'glass-story';
      for (const platform of ['ios', 'macos']) {
        const row = document.createElement('div');
        row.className = 'glass-story-row';
        const label = document.createElement('span');
        label.className = 'glass-story-label';
        label.textContent = platform;
        // `platform` is a setting of each element: the radios carry it, the group has none.
        const radios = RADIOS.replaceAll('<glass-radio ', `<glass-radio platform="${platform}" `);
        row.append(label, renderComponent('glass-radio-group', { label: 'Size', name: `size-${platform}` }, radios));
        root.append(row);
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = states();
export const Sizes = sizes();
