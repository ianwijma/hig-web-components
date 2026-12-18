import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassRating } from './rating';

const meta: Meta = {
  title: 'Components/Rating',
  component: 'glass-rating',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A rating has no label of its own: an app names it with `aria-label` or `<label>`, as every story here does. */
const LABEL = 'Rating';

const stories: ComponentStories = {
  tag: 'glass-rating',
  register: () => define(GlassRating),
  args: { max: 5, value: '3', readonly: false, disabled: false, clear: 'auto', 'aria-label': LABEL },
  // The size is the platform's (stars 24 on iOS, 16 on macOS): the columns are the number of stars.
  sizes: { attribute: 'max', values: ['3', '5', '7'] },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'one', attributes: { 'aria-label': LABEL, value: '1' } },
    { name: 'three', attributes: { 'aria-label': LABEL, value: '3' } },
    { name: 'full', attributes: { 'aria-label': LABEL, value: '5' } },
    { name: 'ten stars', attributes: { 'aria-label': LABEL, max: '10', value: '7' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: '3', disabled: true } },
    { name: 'disabled, empty', attributes: { 'aria-label': LABEL, disabled: true } },
    { name: 'read-only', attributes: { 'aria-label': LABEL, value: '3', readonly: true } },
    { name: 'RTL', attributes: { 'aria-label': LABEL, dir: 'rtl', value: '3' } },
  ],
};

function addRow(root: HTMLElement, name: string, element: HTMLElement): void {
  const row = document.createElement('div');
  row.className = 'glass-story-row';
  const label = document.createElement('span');
  label.className = 'glass-story-label';
  label.textContent = name;
  row.append(label, element);
  root.append(row);
}

/** The States story of the template, plus the row that needs focus held. */
function statesWithFocus(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      // Only one element can hold focus per page: this is the page's one focus row.
      const focused = renderComponent('glass-rating', { 'aria-label': LABEL, value: '3' }) as HTMLElement & { updateComplete: Promise<unknown> };
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector('input:checked')!));
      addRow(root, 'focus-visible', focused);
      return root;
    },
  };
}

/** Read-only: the stars show a value and take no input. They stay in the Tab order. */
function readonlyStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = wrapper();
      for (const value of ['0', '2', '4', '5']) {
        addRow(root, `read-only ${value}`, renderComponent('glass-rating', { 'aria-label': LABEL, value, readonly: true }));
      }
      return root;
    },
  };
}

/** Right-to-left: the row mirrors (the first star is at the right). The page language gives the names of the stars. */
function rtlStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = wrapper();
      for (const value of ['0', '2', '5']) {
        addRow(root, `RTL ${value}`, renderComponent('glass-rating', { 'aria-label': LABEL, dir: 'rtl', lang: 'ar', value }));
      }
      addRow(root, 'RTL read-only', renderComponent('glass-rating', { 'aria-label': LABEL, dir: 'rtl', lang: 'ar', value: '3', readonly: true }));
      return root;
    },
  };
}

/** Increase Contrast: the empty star in the full label colour. The setting is global, so the mode is its own story. */
function contrastStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure({ contrast: 'more' });
      const root = document.createElement('div');
      root.setAttribute('style', 'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);');
      for (const extra of [{}, { value: '3' }, { value: '3', disabled: true }] as Record<string, string | boolean>[]) {
        root.append(renderComponent('glass-rating', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithFocus();
export const Sizes = sizesStory(stories);
export const Readonly = readonlyStory();
export const RTL = rtlStory();
export const AccessibilityIncreaseContrast = contrastStory();
