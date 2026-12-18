import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassComboBox } from './combo-box';

const meta: Meta = {
  title: 'Components/Combo box',
  component: 'glass-combo-box',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Fruit';
const TOGGLE = 'Show suggestions';

/** The choices are `<option>` children. */
const OPTIONS = '<option>Apple</option><option>Apricot</option><option>Banana</option><option>Cherry</option>';

const stories: ComponentStories = {
  tag: 'glass-combo-box',
  register: () => define(GlassComboBox),
  content: OPTIONS,
  args: { placeholder: 'Fruit', value: '', filter: 'prefix', disabled: false, readonly: false, required: false, 'aria-label': LABEL, 'toggle-label': TOGGLE },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL, 'toggle-label': TOGGLE } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Fruit', 'toggle-label': TOGGLE } },
    { name: 'filled', attributes: { 'aria-label': LABEL, value: 'Apple', 'toggle-label': TOGGLE } },
    { name: 'filter none', attributes: { 'aria-label': LABEL, value: 'Apple', filter: 'none', 'toggle-label': TOGGLE } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: 'Apple', disabled: true, 'toggle-label': TOGGLE } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: 'Apple', readonly: true, 'toggle-label': TOGGLE } },
    { name: 'RTL filled', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'تفاح', 'toggle-label': TOGGLE } },
  ],
};

/** The rows that need a user: focus. Each is its own element. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      const row = document.createElement('div');
      row.className = 'glass-story-row';
      const label = document.createElement('span');
      label.className = 'glass-story-label';
      label.textContent = 'focused';
      // Only one element can hold focus per page. It is not the last row, because Firefox starts Shift+Tab after a held
      // element that is the last Tab stop (the keyboard check needs the last stop reached).
      const focused = renderComponent('glass-combo-box', { 'aria-label': LABEL, value: 'Apple', 'toggle-label': TOGGLE }, OPTIONS) as HTMLElement & {
        updateComplete: Promise<unknown>;
      };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      row.append(label, focused);
      root.append(row);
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
      for (const extra of [{ placeholder: 'Fruit' }, { value: 'Apple' }, { value: 'Apple', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-combo-box', { 'aria-label': LABEL, 'toggle-label': TOGGLE, ...extra }, OPTIONS));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
