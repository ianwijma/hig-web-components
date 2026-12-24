import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, renderComponent, sizesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { WHEEL_WIDTH, wheelGlassStory, wheelRtlStory, wheelSettingStory, wheelStatesStory } from '../../../../../stories/wheel-stories';
import { GlassPicker } from './picker';

const meta: Meta = {
  title: 'Components/Picker',
  component: 'glass-picker',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The picker has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const BASE = { 'aria-label': 'Fruit', style: WHEEL_WIDTH };

const OPTIONS = [
  ['apple', 'Apple'],
  ['banana', 'Banana'],
  ['cherry', 'Cherry'],
  ['grape', 'Grape'],
  ['lemon', 'Lemon'],
  ['mango', 'Mango'],
  ['orange', 'Orange'],
  ['peach', 'Peach'],
  ['strawberry', 'Strawberry'],
]
  .map(([value, text]) => `<option value="${value}"${value === 'mango' ? ' disabled' : ''}>${text}</option>`)
  .join('');

const list = (values: readonly string[]) => values.map((value) => `<option>${value}</option>`).join('');
const GROUPS = `<optgroup label="Size">${list(['Small', 'Medium', 'Large', 'Extra large'])}</optgroup><optgroup label="Colour">${list(['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'])}</optgroup>`;

const stories: ComponentStories = {
  tag: 'glass-picker',
  register: () => define(GlassPicker),
  args: { value: 'grape', variant: 'flat', disabled: false, ...BASE },
  content: OPTIONS,
  page: true,
  states: [
    { name: 'middle, next to a disabled choice', attributes: { ...BASE, value: 'lemon' } },
    { name: 'first', attributes: { ...BASE, value: 'apple' } },
    { name: 'last', attributes: { ...BASE, value: 'strawberry' } },
    { name: 'glass band', attributes: { ...BASE, value: 'grape', variant: 'glass' } },
    { name: 'disabled', attributes: { ...BASE, value: 'grape', disabled: true } },
  ],
  sizes: { attribute: 'variant', values: ['flat', 'glass'] },
};

export const Default = defaultStory(stories);
export const States = wheelStatesStory(stories);
/** There is one size per platform, so the columns show the two looks. */
export const Sizes = sizesStory(stories);
export const SeveralWheels: StoryObj = {
  render: () => {
    stories.register?.();
    const root = wrapper();
    root.append(renderComponent('glass-picker', { 'aria-label': 'Shirt', style: WHEEL_WIDTH, value: 'Medium,Green' }, GROUPS));
    return root;
  },
};
export const RTL = wheelRtlStory({ ...stories, content: GROUPS }, { ...BASE, value: 'Medium,Green' });
export const GlassLevels = wheelGlassStory(stories, { ...BASE, value: 'grape' });
export const AccessibilityIncreaseContrast = wheelSettingStory(stories, { ...BASE, value: 'lemon' }, { contrast: 'more' });
export const AccessibilityReducedTransparency = wheelSettingStory(stories, { ...BASE, value: 'lemon' }, { transparency: 'reduced' });
