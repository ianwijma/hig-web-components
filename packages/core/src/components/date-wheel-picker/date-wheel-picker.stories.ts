import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, renderComponent, sizesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { WHEEL_WIDTH, wheelGlassStory, wheelRtlStory, wheelSettingStory, wheelStatesStory } from '../../../../../stories/wheel-stories';
import { GlassDateWheelPicker } from './date-wheel-picker';

const meta: Meta = {
  title: 'Components/Date wheel picker',
  component: 'glass-date-wheel-picker',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The picker has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const BASE = { 'aria-label': 'Date', lang: 'en-US', style: WHEEL_WIDTH };

const stories: ComponentStories = {
  tag: 'glass-date-wheel-picker',
  register: () => define(GlassDateWheelPicker),
  args: { mode: 'date', value: '2024-08-17', variant: 'flat', disabled: false, ...BASE },
  page: true,
  states: [
    { name: 'date', attributes: { ...BASE, value: '2024-08-17' } },
    { name: 'time', attributes: { ...BASE, mode: 'time', value: '17:30' } },
    { name: 'time, 5 minutes', attributes: { ...BASE, mode: 'time', value: '09:25', 'minute-interval': '5' } },
    { name: 'date and time', attributes: { ...BASE, mode: 'date-time', value: '2024-08-17T09:05' } },
    { name: 'short month', attributes: { ...BASE, value: '2023-02-27' } },
    { name: 'min and max', attributes: { ...BASE, value: '2024-08-17', min: '2023-05-10', max: '2024-08-19' } },
    { name: 'glass band', attributes: { ...BASE, value: '2024-08-17', variant: 'glass' } },
    { name: 'disabled', attributes: { ...BASE, value: '2024-08-17', disabled: true } },
  ],
  sizes: { attribute: 'variant', values: ['flat', 'glass'] },
};

export const Default = defaultStory(stories);
export const States = wheelStatesStory(stories);
/** There is one size per platform, so the columns show the two looks. */
export const Sizes = sizesStory(stories);
/** The locale picks the order of the wheels, the names, the digits and the clock. */
export const Locales: StoryObj = {
  render: () => {
    stories.register?.();
    const root = wrapper();
    for (const lang of ['nl-NL', 'ja-JP', 'th-TH', 'ko-KR']) {
      const row = document.createElement('div');
      row.className = 'glass-story-row';
      const label = document.createElement('span');
      label.className = 'glass-story-label';
      label.textContent = lang;
      row.append(
        label,
        renderComponent('glass-date-wheel-picker', { ...BASE, lang, 'aria-label': `Date ${lang}`, value: '2024-08-17' }),
        renderComponent('glass-date-wheel-picker', { ...BASE, lang, 'aria-label': `Time ${lang}`, mode: 'time', value: '17:30' }),
      );
      root.append(row);
    }
    return root;
  },
};
export const RTL = wheelRtlStory(stories, { ...BASE, lang: 'ar-EG', mode: 'date-time', value: '2024-08-17T17:30' });
export const GlassLevels = wheelGlassStory(stories, { ...BASE, value: '2024-08-17' });
export const AccessibilityIncreaseContrast = wheelSettingStory(stories, { ...BASE, value: '2023-02-27' }, { contrast: 'more' });
export const AccessibilityReducedTransparency = wheelSettingStory(stories, { ...BASE, value: '2023-02-27' }, { transparency: 'reduced' });
