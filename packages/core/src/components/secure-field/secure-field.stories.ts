import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSecureField } from './secure-field';

const meta: Meta = {
  title: 'Components/Secure field',
  component: 'glass-secure-field',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Password';
const REVEAL = 'Show password';

const stories: ComponentStories = {
  tag: 'glass-secure-field',
  register: () => define(GlassSecureField),
  args: { placeholder: 'Password', value: '', 'reveal-button': 'auto', disabled: false, readonly: false, required: false, 'aria-label': LABEL, 'reveal-label': REVEAL },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Password' } },
    { name: 'filled', attributes: { 'aria-label': LABEL, value: 'hunter2hunter2', 'reveal-label': REVEAL } },
    { name: 'revealed', attributes: { 'aria-label': LABEL, value: 'hunter2hunter2', reveal: true, 'reveal-label': REVEAL } },
    { name: 'filled, no reveal button', attributes: { 'aria-label': LABEL, value: 'hunter2hunter2', 'reveal-button': 'never' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: 'hunter2hunter2', disabled: true, 'reveal-label': REVEAL } },
    { name: 'disabled, empty', attributes: { 'aria-label': LABEL, placeholder: 'Password', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: 'hunter2hunter2', readonly: true, 'reveal-label': REVEAL } },
    { name: 'RTL filled', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'hunter2hunter2', 'reveal-label': REVEAL } },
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
      const focused = renderComponent('glass-secure-field', { 'aria-label': LABEL, value: 'hunter2hunter2', 'reveal-label': REVEAL }) as HTMLElement & { updateComplete: Promise<unknown> };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      add('focused', focused);
      // Invalid: a required field the user left empty. The `invalid` state starts after a touch, so the story touches it.
      const invalid = renderComponent('glass-secure-field', { 'aria-label': LABEL, required: true, placeholder: 'Password' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void invalid.updateComplete.then(() => invalid.shadowRoot!.querySelector('input')!.dispatchEvent(new Event('blur')));
      add('invalid (required, touched)', invalid);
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
      for (const extra of [{ placeholder: 'Password' }, { value: 'hunter2hunter2', 'reveal-label': REVEAL }, { value: 'hunter2hunter2', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-secure-field', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
