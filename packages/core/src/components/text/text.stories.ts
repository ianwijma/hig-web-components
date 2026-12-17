import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { TEXT_STYLES } from '../../tokens/metrics';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassText } from './text';

const meta: Meta = {
  title: 'Components/Text',
  component: 'glass-text',
  tags: ['autodocs'],
};
export default meta;

// No glass in text, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-text',
  register: () => define(GlassText),
  args: { 'text-style': 'body' },
  content: 'The quick brown fox',
  states: [
    { name: 'default', attributes: {} },
    { name: 'emphasized', attributes: { emphasized: true } },
    { name: 'primary', attributes: { color: 'primary' } },
    { name: 'secondary', attributes: { color: 'secondary' } },
    { name: 'tertiary', attributes: { color: 'tertiary' } },
    { name: 'quaternary', attributes: { color: 'quaternary' } },
    { name: 'monospaced', attributes: { monospaced: true } },
    { name: 'unselectable', attributes: { unselectable: true } },
    { name: 'numeric', attributes: { numeric: true } },
    { name: 'numeric, motion none', attributes: { numeric: true, motion: 'none' } },
    { name: 'line-limit 1', attributes: { 'line-limit': '1', style: 'max-inline-size: 12ch' } },
    { name: 'line-limit 2', attributes: { 'line-limit': '2', style: 'max-inline-size: 12ch' } },
    { name: 'RTL', attributes: { dir: 'rtl' } },
    { name: 'motion none', attributes: { motion: 'none' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
// All 11 text styles as columns, on iOS and macOS rows.
const sizes = sizesStory({
  ...stories,
  args: {},
  sizes: { attribute: 'text-style', values: TEXT_STYLES.map((style) => style.name) },
});
export const Sizes = sizes;

/**
 * A numeric counter: the changed digits roll when the number changes. Reduce Motion (or `motion="reduced"`) cross-fades
 * instead, `motion="none"` changes at once. Select the number first and the change is instant.
 */
export const NumericCounter: StoryObj = {
  render: () => {
    define(GlassText);
    const root = document.createElement('div');
    root.style.cssText = 'display: grid; gap: 12px; justify-items: start;';
    const text = document.createElement('glass-text');
    text.setAttribute('numeric', '');
    text.setAttribute('text-style', 'large-title');
    text.textContent = '129';
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 8px;';
    let value = 129;
    for (const [label, step] of [
      ['-1', -1],
      ['+1', 1],
      ['+10', 10],
      ['+100', 100],
    ] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      // Token colours, so the label reads in light and dark (the browser's own button colours do not follow the toolbar scheme).
      button.style.cssText =
        'color: var(--glass-color-label); background: var(--glass-color-background-secondary); border: 1px solid var(--glass-color-label-tertiary); border-radius: 6px; padding: 4px 10px; font: inherit;';
      button.textContent = label;
      button.addEventListener('click', () => {
        value = Math.max(0, value + step);
        text.textContent = String(value);
      });
      row.append(button);
    }
    root.append(text, row);
    return root;
  },
};

/** Increase Contrast: the sizes under the global contrast mode, so the emphasized weight shows. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
