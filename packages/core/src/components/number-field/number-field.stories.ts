import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassNumberField } from './number-field';

const meta: Meta = {
  title: 'Components/Number field',
  component: 'glass-number-field',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Amount';

const stories: ComponentStories = {
  tag: 'glass-number-field',
  register: () => define(GlassNumberField),
  args: { placeholder: '0', value: '', format: 'auto', min: '', max: '', step: '', disabled: false, readonly: false, required: false, 'aria-label': LABEL },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: '0' } },
    { name: 'formatted (en-US)', attributes: { 'aria-label': LABEL, lang: 'en-US', value: '1234567.891' } },
    { name: 'formatted (de-DE)', attributes: { 'aria-label': LABEL, lang: 'de-DE', value: '1234.5' } },
    { name: 'formatted (ar-EG, RTL)', attributes: { 'aria-label': LABEL, lang: 'ar-EG', dir: 'rtl', value: '1234.5' } },
    { name: 'format none', attributes: { 'aria-label': LABEL, format: 'none', value: '1234.5' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: '1234.5', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: '1234.5', readonly: true } },
  ],
};

/** The pieces that need a user: focus (shows the raw number) and a touched field that is invalid. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      const add = (name: string, element: HTMLElement): void => {
        const row = document.createElement('div');
        row.className = 'glass-story-row';
        const label = document.createElement('span');
        label.className = 'glass-story-label';
        label.textContent = name;
        row.append(label, element);
        root.append(row);
      };
      // The focus row is not the last row, because Firefox starts Shift+Tab after a held element that is the last Tab stop
      // (the keyboard check needs the last stop reached).
      const focused = renderComponent('glass-number-field', { 'aria-label': LABEL, value: '1234.5', lang: 'de-DE' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      add('focused (raw number)', focused);
      const invalid = renderComponent('glass-number-field', { 'aria-label': LABEL, min: '0', max: '10', value: '11', lang: 'en-US' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void invalid.updateComplete.then(() => invalid.shadowRoot!.querySelector('input')!.dispatchEvent(new Event('blur')));
      add('invalid (above max, touched)', invalid);
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
