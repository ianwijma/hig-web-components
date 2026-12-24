import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassDigitEntry } from './digit-entry';

const meta: Meta = {
  title: 'Components/Digit entry',
  component: 'glass-digit-entry',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The control has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Verification code';

type Entry = HTMLElement & { updateComplete: Promise<unknown> };

const stories: ComponentStories = {
  tag: 'glass-digit-entry',
  register: () => define(GlassDigitEntry),
  args: { value: '123', length: 6, secure: false, 'secure-mark': 'dot', required: false, readonly: false, disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL, length: '6' } },
    { name: 'partly filled', attributes: { 'aria-label': LABEL, length: '6', value: '123' } },
    { name: 'complete', attributes: { 'aria-label': LABEL, length: '6', value: '123456' } },
    { name: 'secure (PIN)', attributes: { 'aria-label': 'PIN', secure: true, value: '123' } },
    { name: 'secure, asterisks', attributes: { 'aria-label': 'PIN', secure: true, 'secure-mark': 'asterisk', value: '123' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, length: '6', value: '123', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, length: '6', value: '123456', readonly: true } },
    { name: 'RTL (digits stay left to right)', attributes: { 'aria-label': LABEL, length: '6', dir: 'rtl', value: '123' } },
  ],
};

/** The pieces that need a user: focus, and a touched code that is not complete. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      const row = (name: string, element: HTMLElement): HTMLElement => {
        const line = document.createElement('div');
        line.className = 'glass-story-row';
        const label = document.createElement('span');
        label.className = 'glass-story-label';
        label.textContent = name;
        line.append(label, element);
        return line;
      };
      // Only one element can hold the focus. It is not the last row: Firefox starts Shift+Tab after a held element that is the last Tab stop.
      const focused = renderComponent('glass-digit-entry', { 'aria-label': LABEL, length: '6',value: '123' }) as Entry;
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      root.append(row('focused', focused));
      const invalid = renderComponent('glass-digit-entry', { 'aria-label': LABEL, length: '6',value: '123' }) as Entry;
      void invalid.updateComplete.then(() => invalid.shadowRoot!.querySelector('input')!.dispatchEvent(new Event('blur')));
      root.append(row('invalid (not complete, touched)', invalid));
      return root;
    },
  };
}

/** Focus in a filled cell: typing replaces its digit. */
function filledCellStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = wrapper();
      const entry = renderComponent('glass-digit-entry', { 'aria-label': LABEL, length: '6',value: '123456' }) as Entry;
      void entry.updateComplete.then(() => holdFocus(entry.shadowRoot!.querySelector('input')!));
      root.append(entry);
      return root;
    },
  };
}

/** Narrower than its cells: they shrink together. */
function narrowStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = wrapper();
      const box = document.createElement('div');
      box.setAttribute('style', 'inline-size: 200px');
      box.append(renderComponent('glass-digit-entry', { 'aria-label': LABEL, length: '6',value: '123' }));
      root.append(box);
      return root;
    },
  };
}

/** Increase Contrast: a strong ring on every cell. The setting is global, so the mode is its own story. */
function contrastStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure({ contrast: 'more' });
      const root = wrapper();
      root.style.display = 'grid';
      root.style.gap = 'var(--glass-space-content)';
      for (const extra of [{ value: '123' }, { value: '1234', length: '4', secure: true }, { value: '123', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-digit-entry', { 'aria-label': LABEL, length: '6',...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory({ ...stories, page: true });
export const States = statesWithHeld();
export const Sizes = sizesStory({ ...stories, args: { value: '12', length: 4, 'aria-label': LABEL } });
export const FilledCell = filledCellStory();
export const Narrow = narrowStory();
export const AccessibilityIncreaseContrast = contrastStory();
