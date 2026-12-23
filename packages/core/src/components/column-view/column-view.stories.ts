import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerFile, tablerFolder } from '../../icons/tabler.generated';
import { defaultStory, sideBySide, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassColumnView, type GlassColumnViewItem } from './column-view';

const meta: Meta = {
  title: 'Components/Column view',
  component: 'glass-column-view',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassColumnView);
}

/** Generic folders and files, three levels deep: the same every time. */
const ITEMS: GlassColumnViewItem[] = [
  {
    id: 'documents',
    label: 'Documents',
    children: [
      {
        id: 'reports',
        label: 'Reports',
        children: [
          { id: 'q1', label: 'Report Q1' },
          { id: 'q2', label: 'Report Q2' },
        ],
      },
      { id: 'notes', label: 'Notes' },
      { id: 'budget', label: 'Budget', disabled: true },
    ],
  },
  { id: 'photos', label: 'Photos', children: [{ id: 'beach', label: 'Beach' }] },
  { id: 'empty', label: 'Empty folder', children: [] },
  { id: 'readme', label: 'A readme with a very long name.txt' },
];

/** The same items with a folder or a file icon. */
function withIcons(items: readonly GlassColumnViewItem[]): GlassColumnViewItem[] {
  return items.map((item) => ({ ...item, icon: item.children ? tablerFolder : tablerFile, children: item.children && withIcons(item.children) }));
}

const SIZE = 'inline-size: 440px; block-size: 140px';

const stories: ComponentStories = {
  tag: 'glass-column-view',
  register,
  args: { label: 'Files', items: ITEMS, value: 'reports' },
  states: [
    { name: 'nothing selected', attributes: { label: 'Nothing selected', style: SIZE }, properties: { items: ITEMS } },
    { name: 'folder selected', attributes: { label: 'Folder', value: 'reports', style: SIZE }, properties: { items: ITEMS } },
    { name: 'file selected', attributes: { label: 'File', value: 'notes', style: SIZE }, properties: { items: ITEMS } },
    { name: 'empty folder', attributes: { label: 'Empty folder', value: 'empty', style: SIZE }, properties: { items: ITEMS } },
    { name: 'fixed widths', attributes: { label: 'Fixed', value: 'reports', fixed: true, 'column-width': '140', style: SIZE }, properties: { items: ITEMS } },
    { name: 'disabled', attributes: { label: 'Disabled', value: 'notes', disabled: true, style: SIZE }, properties: { items: ITEMS } },
    { name: 'several selected', attributes: { label: 'Several', selection: 'multiple', style: SIZE }, properties: { items: ITEMS, selectedValues: ['reports', 'notes'] } },
    { name: 'right to left', attributes: { label: 'Right to left', value: 'reports', dir: 'rtl', style: SIZE }, properties: { items: ITEMS } },
  ],
};

/** Three levels of folders; choose an item to open the next column, or move with the arrow keys. */
export const Default = defaultStory(stories);

/** Every state: nothing, a folder, a file and an empty folder selected, fixed widths, disabled, right to left. */
export const States = sideBySide(statesStory(stories), 580);

/** The row height of each control size on iOS and macOS. */
export const Sizes = sizesStory({ ...stories, args: { label: 'Files', items: ITEMS, value: 'photos', 'column-width': 140 } });

/** A view with the shared items, with its attributes. */
function view(attributes: Record<string, string>, items: GlassColumnViewItem[] = ITEMS): GlassColumnView {
  register();
  const element = document.createElement('glass-column-view') as GlassColumnView;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.items = items;
  return element;
}

/** Icons, and a preview after the last column while a file is selected. The app fills the `preview` slot on `change`. */
export const Preview: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const element = view({ label: 'Files with a preview', value: 'notes', style: 'block-size: 220px' }, withIcons(ITEMS));
    const preview = document.createElement('div');
    preview.slot = 'preview';
    const show = (): void => {
      preview.textContent = `Preview of ${element.value}`;
    };
    show();
    element.addEventListener('change', show);
    element.append(preview);
    return element;
  },
};

/** Columns that are longer than the view scroll on their own; the strip scrolls sideways when the columns do not fit. */
export const Scrolling: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const files = (prefix: string): GlassColumnViewItem[] => Array.from({ length: 30 }, (_, index) => ({ id: `${prefix}-${index + 1}`, label: `${prefix} ${index + 1}` }));
    const items = [{ id: 'a', label: 'First folder', children: [{ id: 'b', label: 'Second folder', children: files('Deep') }, ...files('Middle')] }, ...files('Top')];
    return view({ label: 'Many files', value: 'Deep-2', style: 'inline-size: 420px; block-size: 200px' }, items);
  },
};

/** Increase Contrast: the stronger lines between the columns. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return view({ label: 'Increase Contrast', value: 'reports' });
  },
};
