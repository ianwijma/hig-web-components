import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { defaultStory, renderComponent, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassRadio } from './radio';

const meta: Meta = {
  title: 'Components/Radio',
  component: 'glass-radio',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const LABEL = 'Medium';

const stories: ComponentStories = {
  tag: 'glass-radio',
  register: () => define(GlassRadio),
  args: { checked: false, disabled: false },
  content: LABEL,
  states: [
    { name: 'off', attributes: {} },
    { name: 'on', attributes: { checked: true } },
    { name: 'disabled off', attributes: { disabled: true } },
    { name: 'disabled on', attributes: { disabled: true, checked: true } },
    { name: 'no label', attributes: { 'aria-label': LABEL } },
    { name: 'RTL off', attributes: { dir: 'rtl' } },
    { name: 'RTL on', attributes: { dir: 'rtl', checked: true } },
  ],
};

/** Pressed and held rows use `motion="none"`, so the look is at its end state in the first frame. */
const HELD = { motion: 'none', 'aria-label': LABEL } as const;

type Hold = 'press' | 'hover' | 'focus';

function heldRadio(attributes: Record<string, string | boolean>, hold: Hold): HTMLElement {
  const element = renderComponent('glass-radio', { ...HELD, ...attributes }, LABEL) as HTMLElement & { updateComplete: Promise<unknown> };
  void element.updateComplete.then(() => {
    const control = element.shadowRoot!.querySelector('input')!;
    if (hold === 'press') return holdPress(control);
    if (hold === 'hover') return holdHover(element);
    return holdFocus(control);
  });
  return element;
}

function addRow(root: HTMLElement, name: string, element: HTMLElement): void {
  const row = document.createElement('div');
  row.className = 'glass-story-row';
  const label = document.createElement('span');
  label.className = 'glass-story-label';
  label.textContent = name;
  row.append(label, element);
  root.append(row);
}

/** The States story of the template (plain rows), plus the rows that need a held pointer. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      addRow(root, 'off pressed', heldRadio({}, 'press'));
      addRow(root, 'on pressed', heldRadio({ checked: true }, 'press'));
      addRow(root, 'hover', heldRadio({}, 'hover'));
      // Only one element can hold focus per page: this is the page's one focus row.
      addRow(root, 'focus-visible', heldRadio({ checked: true }, 'focus'));
      return root;
    },
  };
}

/** The macOS look on both platforms (S07-a): the platform sets only the size. Rows are platforms, columns off and on. */
function sizes(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = document.createElement('div');
      root.className = 'glass-story';
      root.setAttribute('style', 'display: grid; grid-template-columns: 120px repeat(2, max-content); gap: var(--glass-space-content); align-items: center; padding: var(--glass-space-content);');
      for (const platform of ['ios', 'macos']) {
        const label = document.createElement('span');
        label.textContent = platform;
        root.append(label);
        for (const extra of [{}, { checked: true }] as Record<string, boolean>[]) {
          root.append(renderComponent('glass-radio', { platform, ...extra }, LABEL));
        }
      }
      return root;
    },
  };
}

/** Increase Contrast: strong edges. The setting is global, so the mode is its own story. */
function contrastStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure({ contrast: 'more' });
      const root = document.createElement('div');
      root.setAttribute('style', 'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content);');
      for (const extra of [{}, { checked: true }] as Record<string, boolean>[]) {
        root.append(renderComponent('glass-radio', extra, LABEL));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizes();
export const AccessibilityIncreaseContrast = contrastStory();
