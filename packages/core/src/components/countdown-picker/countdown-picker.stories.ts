import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, type ComponentStories } from '../../../../../stories/template';
import { WHEEL_WIDTH, wheelGlassStory, wheelRtlStory, wheelSettingStory, wheelStatesStory } from '../../../../../stories/wheel-stories';
import { GlassCountdownPicker } from './countdown-picker';

const meta: Meta = {
  title: 'Components/Countdown picker',
  component: 'glass-countdown-picker',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The picker has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const BASE = { 'aria-label': 'Timer', lang: 'en-US', style: WHEEL_WIDTH };

const stories: ComponentStories = {
  tag: 'glass-countdown-picker',
  register: () => define(GlassCountdownPicker),
  args: { value: '01:30', variant: 'flat', disabled: false, ...BASE },
  page: true,
  states: [
    { name: 'one hour', attributes: { ...BASE, value: '01:30' } },
    { name: 'no value', attributes: BASE },
    { name: '15 minutes, at most 4 hours', attributes: { ...BASE, value: '03:45', 'minute-interval': '15', min: '00:15', max: '04:00' } },
    { name: 'glass band', attributes: { ...BASE, value: '12:05', variant: 'glass' } },
    { name: 'disabled', attributes: { ...BASE, value: '01:30', disabled: true } },
    { name: 'nl-NL', attributes: { ...BASE, lang: 'nl-NL', value: '02:10' } },
  ],
  sizes: { attribute: 'variant', values: ['flat', 'glass'] },
};

export const Default = defaultStory(stories);
export const States = wheelStatesStory(stories);
/** There is one size per platform, so the columns show the two looks. */
export const Sizes = sizesStory(stories);
export const RTL = wheelRtlStory(stories, { ...BASE, lang: 'ar-EG', value: '05:10' });
export const GlassLevels = wheelGlassStory(stories, { ...BASE, value: '01:30' });
export const AccessibilityIncreaseContrast = wheelSettingStory(stories, { ...BASE, value: '01:30' }, { contrast: 'more' });
export const AccessibilityReducedTransparency = wheelSettingStory(stories, { ...BASE, value: '01:30' }, { transparency: 'reduced' });
