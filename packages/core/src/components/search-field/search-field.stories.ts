import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassChip } from '../chip/chip';
import { GlassSearchField } from './search-field';

const meta: Meta = {
  title: 'Components/Search field',
  component: 'glass-search-field',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A field has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Search';
const CLEAR = 'Clear search';

/** Two search tokens: the chips the app adds in the `token` slot. */
const TOKENS =
  '<glass-chip slot="token" removable remove-label="Remove">Swift</glass-chip><glass-chip slot="token" removable remove-label="Remove">Design</glass-chip>';

const stories: ComponentStories = {
  tag: 'glass-search-field',
  register: () => define(GlassSearchField, GlassChip),
  args: { placeholder: 'Search', value: '', disabled: false, readonly: false, 'aria-label': LABEL, 'clear-label': CLEAR },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'placeholder', attributes: { 'aria-label': LABEL, placeholder: 'Search' } },
    { name: 'filled', attributes: { 'aria-label': LABEL, value: 'liquid glass', 'clear-label': CLEAR } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: 'liquid glass', disabled: true, 'clear-label': CLEAR } },
    { name: 'disabled, empty', attributes: { 'aria-label': LABEL, placeholder: 'Search', disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: 'liquid glass', readonly: true, 'clear-label': CLEAR } },
    { name: 'RTL filled', attributes: { 'aria-label': LABEL, dir: 'rtl', value: 'زجاج سائل', 'clear-label': CLEAR } },
  ],
};

/** The rows that need markup or a user: tokens, and focus. Each is its own element. */
function statesWithMore(): StoryObj {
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
      add('tokens', renderComponent('glass-search-field', { 'aria-label': LABEL, placeholder: 'Search', 'clear-label': CLEAR }, TOKENS));
      add('tokens and text', renderComponent('glass-search-field', { 'aria-label': LABEL, value: 'icons', 'clear-label': CLEAR }, TOKENS));
      add('RTL tokens', renderComponent('glass-search-field', { 'aria-label': LABEL, dir: 'rtl', placeholder: 'بحث', 'clear-label': CLEAR }, TOKENS));
      // Only one element can hold focus per page: this is the page's one focus row. It is not the last row, because Firefox
      // starts Shift+Tab after a held element that is the last Tab stop (the keyboard check needs the last stop reached).
      const focused = renderComponent('glass-search-field', { 'aria-label': LABEL, value: 'liquid glass', 'clear-label': CLEAR }) as HTMLElement & {
        updateComplete: Promise<unknown>;
      };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input')!));
      add('focused', focused);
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
      for (const extra of [{ placeholder: 'Search' }, { value: 'liquid glass', 'clear-label': CLEAR }, { value: 'liquid glass', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-search-field', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithMore();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
