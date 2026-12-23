import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { CONTROL_SIZES } from '../../glass-element';
import { define } from '../../define';
import { wrapper } from '../../../../../stories/template';
import { GlassTree } from '../tree/tree';
import { GlassTreeItem } from './tree-item';

const meta: Meta = {
  title: 'Components/Tree item',
  component: 'glass-tree-item',
  tags: ['autodocs'],
};
export default meta;

/** An item needs a tree around it: every story shows items in one. */
function tree(label: string, content: string, attributes: Record<string, string> = {}): GlassTree {
  define(GlassTree, GlassTreeItem);
  const element = document.createElement('glass-tree') as GlassTree;
  element.setAttribute('aria-label', label);
  element.setAttribute('selection', 'single');
  element.style.inlineSize = '240px';
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.innerHTML = content;
  return element;
}

/** One item with an item below it. */
export const Default: StoryObj = {
  args: { label: 'Documents', expanded: true, disabled: false },
  render: (args) => {
    const element = tree('Item', '<glass-tree-item value="item"></glass-tree-item>');
    const item = element.firstElementChild as GlassTreeItem;
    item.append(String(args.label));
    item.insertAdjacentHTML('beforeend', '<glass-tree-item value="below">Notes</glass-tree-item>');
    item.expanded = Boolean(args.expanded);
    item.disabled = Boolean(args.disabled);
    return element;
  },
};

/** A leaf, closed, open, selected, disabled, and with a subtitle and a detail. */
export const States: StoryObj = {
  render: () => {
    const root = wrapper();
    root.append(
      tree(
        'States',
        `<glass-tree-item>Leaf</glass-tree-item>
         <glass-tree-item>Closed<glass-tree-item>Below</glass-tree-item></glass-tree-item>
         <glass-tree-item expanded>Open<glass-tree-item>Below</glass-tree-item></glass-tree-item>
         <glass-tree-item selected>Selected<glass-tree-item>Below</glass-tree-item></glass-tree-item>
         <glass-tree-item disabled>Disabled<glass-tree-item>Below</glass-tree-item></glass-tree-item>
         <glass-tree-item>Detail<span slot="subtitle" style="color: var(--glass-color-label)">Subtitle</span><span slot="trailing" style="color: var(--glass-color-label)">12</span></glass-tree-item>`,
      ),
    );
    return root;
  },
};

/** The row height and the indent per control size, on iOS and macOS. */
export const Sizes: StoryObj = {
  render: () => {
    const root = wrapper();
    for (const platform of ['ios', 'macos'] as const) {
      const row = document.createElement('div');
      row.className = 'glass-story-row';
      for (const size of CONTROL_SIZES) {
        row.append(
          tree(`${platform} ${size}`, `<glass-tree-item expanded>${platform} ${size}<glass-tree-item>Below</glass-tree-item></glass-tree-item>`, {
            platform,
            'control-size': size,
          }),
        );
      }
      root.append(row);
    }
    return root;
  },
};
