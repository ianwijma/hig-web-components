import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTextView } from './text-view';

const meta: Meta = {
  title: 'Components/Text view',
  component: 'glass-text-view',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A text view has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Message';
const SAMPLE = 'Ada Lovelace wrote the first program.\nIt computed Bernoulli numbers.';

const stories: ComponentStories = {
  tag: 'glass-text-view',
  register: () => define(GlassTextView),
  args: { placeholder: 'Message', value: '', rows: 3, wrap: 'soft', disabled: false, readonly: false, required: false, 'aria-label': LABEL },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Message' } },
    { name: 'filled', attributes: { 'aria-label': LABEL, value: SAMPLE } },
    { name: 'overflow (scrolls inside)', attributes: { 'aria-label': LABEL, rows: '2', value: `${SAMPLE}\nThird line\nFourth line` } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: SAMPLE, disabled: true } },
    { name: 'disabled, empty', attributes: { 'aria-label': LABEL, placeholder: 'Message', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: SAMPLE, readonly: true } },
    { name: 'RTL filled', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'عدا لافلايس\nأول برنامج' } },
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
      const focused = renderComponent('glass-text-view', { 'aria-label': LABEL, value: SAMPLE }) as HTMLElement & { updateComplete: Promise<unknown> };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('textarea')!));
      add('focused', focused);
      // Invalid: a required view the user left empty. The `invalid` state starts after a touch, so the story touches it.
      const invalid = renderComponent('glass-text-view', { 'aria-label': LABEL, required: true, placeholder: 'Message' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void invalid.updateComplete.then(() => invalid.shadowRoot!.querySelector('textarea')!.dispatchEvent(new Event('blur')));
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
      for (const extra of [{ placeholder: 'Message' }, { value: SAMPLE }, { value: SAMPLE, disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-text-view', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
