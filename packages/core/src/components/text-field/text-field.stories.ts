import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTextField } from './text-field';

const meta: Meta = {
  title: 'Components/Text field',
  component: 'glass-text-field',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Name';
const CLEAR = 'Clear text';

const stories: ComponentStories = {
  tag: 'glass-text-field',
  register: () => define(GlassTextField),
  args: { placeholder: 'Name', value: '', type: 'text', 'clear-button': 'auto', disabled: false, readonly: false, required: false, 'aria-label': LABEL, 'clear-label': CLEAR },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Name' } },
    { name: 'filled', attributes: { 'aria-label': LABEL, value: 'Ada Lovelace', 'clear-label': CLEAR } },
    { name: 'filled, no clear button', attributes: { 'aria-label': LABEL, value: 'Ada Lovelace', 'clear-button': 'never' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: 'Ada Lovelace', disabled: true, 'clear-label': CLEAR } },
    { name: 'disabled, empty', attributes: { 'aria-label': LABEL, placeholder: 'Name', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: 'Ada Lovelace', readonly: true, 'clear-label': CLEAR } },
    { name: 'email', attributes: { 'aria-label': 'Email', type: 'email', placeholder: 'name@example.com' } },
    { name: 'RTL filled', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'عدا لافلايس', 'clear-label': CLEAR } },
  ],
};

/** The pieces that need a user: focus and a touched field that is invalid. Each is its own element. */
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
      // Only one element can hold focus per page: this is the page's one focus row. It is not the last row, because Firefox
      // starts Shift+Tab after a held element that is the last Tab stop (the keyboard check needs the last stop reached).
      const focused = renderComponent('glass-text-field', { 'aria-label': LABEL, value: 'Ada Lovelace', 'clear-label': CLEAR }) as HTMLElement & { updateComplete: Promise<unknown> };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      add('focused', focused);
      // Invalid: a required field the user left empty. The `invalid` state starts after a touch, so the story touches it.
      const invalid = renderComponent('glass-text-field', { 'aria-label': LABEL, required: true, placeholder: 'Name' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void invalid.updateComplete.then(() => {
        const control = invalid.shadowRoot!.querySelector('input')!;
        control.dispatchEvent(new Event('blur'));
      });
      add('invalid (required, touched)', invalid);
      const invalidEmail = renderComponent('glass-text-field', { 'aria-label': 'Email', type: 'email', value: 'not an email', 'clear-label': CLEAR }) as HTMLElement & { updateComplete: Promise<unknown> };
      void invalidEmail.updateComplete.then(() => invalidEmail.shadowRoot!.querySelector('input')!.dispatchEvent(new Event('blur')));
      add('invalid (email)', invalidEmail);
      return root;
    },
  };
}

/** Increase Contrast: a strong ring. The setting is global, so the mode is its own story. */
function contrastStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure({ contrast: 'more' });
      const root = document.createElement('div');
      root.setAttribute('style', 'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); max-inline-size: 320px; background: var(--glass-color-background);');
      for (const extra of [{ placeholder: 'Name' }, { value: 'Ada Lovelace', 'clear-label': CLEAR }, { value: 'Ada Lovelace', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-text-field', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
