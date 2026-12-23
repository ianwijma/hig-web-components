import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerFile, tablerFolder } from '../../icons/tabler.generated';
import type { TablerIconData } from '../../icons/types';
import { defaultStory, sideBySide, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassTreeItem } from '../tree-item/tree-item';
import { GlassTree } from './tree';

const meta: Meta = {
  title: 'Components/Tree',
  component: 'glass-tree',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassTree, GlassTreeItem, GlassTablerIcon);
}

/** Generic folders and files, three levels deep: the same every time. */
const CONTENT = `
  <glass-tree-item value="documents" expanded>Documents
    <glass-tree-item value="reports" expanded>Reports
      <glass-tree-item value="q1">Report Q1</glass-tree-item>
      <glass-tree-item value="q2">Report Q2</glass-tree-item>
    </glass-tree-item>
    <glass-tree-item value="notes">Notes</glass-tree-item>
    <glass-tree-item value="budget" disabled>Budget</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="photos">Photos
    <glass-tree-item value="beach">Beach</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="readme">Readme</glass-tree-item>`;

/** A small tree for the stories that show many of them. */
const SMALL = `
  <glass-tree-item value="documents" expanded>Documents
    <glass-tree-item value="notes">Notes</glass-tree-item>
    <glass-tree-item value="budget" disabled>Budget</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="photos">Photos
    <glass-tree-item value="beach">Beach</glass-tree-item>
  </glass-tree-item>
  <glass-tree-item value="readme">Readme</glass-tree-item>`;

const WIDTH = 'inline-size: 240px';

const stories: ComponentStories = {
  tag: 'glass-tree',
  register,
  args: { 'aria-label': 'Files', selection: 'single' },
  content: CONTENT,
  states: [
    { name: 'no selection', attributes: { 'aria-label': 'No selection', style: WIDTH } },
    { name: 'single selection', attributes: { 'aria-label': 'Single', selection: 'single', value: 'notes', style: WIDTH } },
    { name: 'multiple selection', attributes: { 'aria-label': 'Multiple', selection: 'multiple', style: WIDTH }, properties: { selectedValues: ['documents', 'readme'] } },
    { name: 'disabled', attributes: { 'aria-label': 'Disabled', selection: 'single', disabled: true, style: WIDTH } },
    { name: 'right to left', attributes: { 'aria-label': 'Right to left', selection: 'single', value: 'notes', dir: 'rtl', style: WIDTH } },
  ],
};

/** Folders and files; open and close an item with its triangle, or with the arrow keys. */
export const Default = defaultStory(stories);

/** Every state: no, single and multiple selection, disabled, right to left. */
export const States = sideBySide(statesStory({ ...stories, content: SMALL }), 390);

/** The row height of each control size on iOS and macOS. */
export const Sizes = sizesStory({ ...stories, content: SMALL });

/** A tree of the shared content, with its attributes. */
function tree(attributes: Record<string, string>): GlassTree {
  register();
  const element = document.createElement('glass-tree') as GlassTree;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.innerHTML = CONTENT;
  return element;
}

/** An icon before the title (the `leading` slot) and a detail after it (`trailing`). */
export const Icons: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const element = tree({ 'aria-label': 'Files with icons', selection: 'single', value: 'notes' });
    for (const item of element.querySelectorAll('glass-tree-item')) {
      const folder = item.querySelector('glass-tree-item') !== null;
      const icon = document.createElement('glass-tabler-icon') as HTMLElement & { icon: TablerIconData };
      icon.slot = 'leading';
      icon.icon = folder ? tablerFolder : tablerFile;
      item.prepend(icon);
      if (!folder) continue;
      const count = document.createElement('span');
      count.slot = 'trailing';
      count.style.color = 'var(--glass-color-label)';
      count.textContent = String(item.querySelectorAll(':scope > glass-tree-item').length);
      item.append(count);
    }
    return element;
  },
};

/** Increase Contrast: the stronger lines of iOS. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return tree({ 'aria-label': 'Increase Contrast', selection: 'single', value: 'reports' });
  },
};
