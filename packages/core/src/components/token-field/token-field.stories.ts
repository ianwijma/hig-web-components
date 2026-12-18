import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTokenField } from './token-field';

const meta: Meta = {
  title: 'Components/Token field',
  component: 'glass-token-field',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Tags';
const REMOVE = 'Remove';

/** The suggestions are `<option>` children. */
const OPTIONS = '<option>Swift</option><option>Design</option><option>Icons</option><option>Glass</option>';

const stories: ComponentStories = {
  tag: 'glass-token-field',
  register: () => define(GlassTokenField),
  content: OPTIONS,
  args: { placeholder: 'Add a tag', value: 'Swift, Design', filter: 'prefix', disabled: false, readonly: false, required: false, 'aria-label': LABEL, 'remove-label': REMOVE },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL, 'remove-label': REMOVE } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Add a tag', 'remove-label': REMOVE } },
    { name: 'tokens', attributes: { 'aria-label': LABEL, value: 'Swift, Design', 'remove-label': REMOVE } },
    { name: 'many tokens (wraps)', attributes: { 'aria-label': LABEL, value: 'Swift, Design, Icons, Glass, Liquid, Material, Vibrancy, Accessibility', 'remove-label': REMOVE, style: 'inline-size: 280px' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: 'Swift, Design', disabled: true, 'remove-label': REMOVE } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: 'Swift, Design', readonly: true, 'remove-label': REMOVE } },
    { name: 'RTL tokens', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'زجاج, تصميم', 'remove-label': REMOVE } },
  ],
};

/** The rows that need a user: focus, and a touched required field. Each is its own element. */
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
      // Only one element can hold focus per page. It is not the last row, because Firefox starts Shift+Tab after a held
      // element that is the last Tab stop (the keyboard check needs the last stop reached).
      const focused = renderComponent('glass-token-field', { 'aria-label': LABEL, value: 'Swift, Design', 'remove-label': REMOVE }, OPTIONS) as HTMLElement & {
        updateComplete: Promise<unknown>;
      };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      add('focused', focused);
      // Invalid: a required field with no tokens the user left. The `invalid` state starts after a touch, so the story touches it.
      const invalid = renderComponent('glass-token-field', { 'aria-label': LABEL, required: true, placeholder: 'Add a tag' }, OPTIONS) as HTMLElement & {
        updateComplete: Promise<unknown>;
      };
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
      for (const extra of [{ placeholder: 'Add a tag' }, { value: 'Swift, Design' }, { value: 'Swift, Design', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-token-field', { 'aria-label': LABEL, 'remove-label': REMOVE, ...extra }, OPTIONS));
      }
      return root;
    },
  };
}

/** Default on the page background: the chips are translucent, so axe needs an opaque colour behind them to measure the label. */
function defaultOnBackground(): StoryObj {
  const plain = defaultStory(stories);
  return {
    ...plain,
    render: (args, context) => {
      const root = document.createElement('div');
      root.setAttribute('style', 'padding: var(--glass-space-content); background: var(--glass-color-background);');
      root.append((plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context));
      return root;
    },
  };
}

export const Default = defaultOnBackground();
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
