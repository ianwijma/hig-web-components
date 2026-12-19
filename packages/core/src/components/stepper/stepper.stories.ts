import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassStepper } from './stepper';

const meta: Meta = {
  title: 'Components/Stepper',
  component: 'glass-stepper',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The stepper shows no value (decision S23-d): an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Quantity';

const stories: ComponentStories = {
  tag: 'glass-stepper',
  register: () => define(GlassStepper),
  args: { value: '3', min: '0', max: '10', step: '1', variant: 'flat', disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'iOS', attributes: { 'aria-label': LABEL, platform: 'ios', value: '3', min: '0', max: '10' } },
    { name: 'macOS', attributes: { 'aria-label': LABEL, platform: 'macos', value: '3', min: '0', max: '10' } },
    { name: 'iOS glass', attributes: { 'aria-label': LABEL, platform: 'ios', variant: 'glass', value: '3', min: '0', max: '10' } },
    { name: 'macOS glass', attributes: { 'aria-label': LABEL, platform: 'macos', variant: 'glass', value: '3', min: '0', max: '10' } },
    { name: 'iOS at min', attributes: { 'aria-label': LABEL, platform: 'ios', value: '0', min: '0', max: '10' } },
    { name: 'iOS at max', attributes: { 'aria-label': LABEL, platform: 'ios', value: '10', min: '0', max: '10' } },
    { name: 'macOS at min', attributes: { 'aria-label': LABEL, platform: 'macos', value: '0', min: '0', max: '10' } },
    { name: 'iOS disabled', attributes: { 'aria-label': LABEL, platform: 'ios', value: '3', disabled: true } },
    { name: 'macOS disabled', attributes: { 'aria-label': LABEL, platform: 'macos', value: '3', disabled: true } },
    { name: 'iOS RTL', attributes: { 'aria-label': LABEL, platform: 'ios', dir: 'rtl', value: '3', min: '0', max: '10' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
// The kit has one size per platform: the columns are the two looks.
export const Sizes = sizesStory({ ...stories, sizes: { attribute: 'variant', values: ['flat', 'glass'] } });
