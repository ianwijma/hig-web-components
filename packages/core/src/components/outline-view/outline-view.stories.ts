import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import type { GlassTableColumn, GlassTableRow } from '../../bases/table-base';
import { GlassOutlineView } from './outline-view';

const meta: Meta = {
  title: 'Components/Outline view',
  component: 'glass-outline-view',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassOutlineView);
}

/** The columns of the stories: a sortable name (the first column holds the triangles), a sortable size, a kind. */
const COLUMNS: GlassTableColumn[] = [
  { key: 'name', label: 'Name', sortable: true, width: 200 },
  { key: 'size', label: 'Size', sortable: true, align: 'end', width: 100 },
  { key: 'kind', label: 'Kind', width: 150 },
];

/** Generic folder data, three levels deep. No dates, no randomness: the stories are the same every time. */
const ROWS: GlassTableRow[] = [
  {
    id: 'documents',
    cells: { name: 'Documents', size: 120, kind: 'Folder' },
    children: [
      {
        id: 'reports',
        cells: { name: 'Reports', size: 80, kind: 'Folder' },
        children: [
          { id: 'q2', cells: { name: 'Report Q2', size: 30, kind: 'Document' } },
          { id: 'q1', cells: { name: 'Report Q1', size: 50, kind: 'Document' } },
        ],
      },
      { id: 'notes', cells: { name: 'Notes', size: 4, kind: 'Document' } },
      { id: 'budget', cells: { name: 'Budget', size: 36, kind: 'Spreadsheet' }, disabled: true },
    ],
  },
  {
    id: 'photos',
    cells: { name: 'Photos', size: 2048, kind: 'Folder' },
    children: [
      { id: 'beach', cells: { name: 'Beach', size: 1024, kind: 'Image' } },
      { id: 'forest', cells: { name: 'Forest', size: 1024, kind: 'Image' } },
    ],
  },
  { id: 'readme', cells: { name: 'Readme', size: 12, kind: 'Document' } },
];

/** The data every story shares, as properties: an outline takes its columns and rows as data, not as markup. */
const DATA = { columns: COLUMNS, rows: ROWS, expandedIds: ['documents', 'reports'] };

const stories: ComponentStories = {
  tag: 'glass-outline-view',
  register,
  args: { label: 'Files', ...DATA },
  states: [
    { name: 'closed', attributes: { label: 'Closed' }, properties: { ...DATA, expandedIds: [] } },
    { name: 'open', attributes: { label: 'Open' }, properties: DATA },
    { name: 'sorted descending', attributes: { label: 'Sorted descending', 'sort-key': 'name', 'sort-direction': 'descending' }, properties: DATA },
    { name: 'single selection', attributes: { label: 'Single', selection: 'single' }, properties: { ...DATA, selectedIds: ['q2'] } },
    { name: 'multiple selection', attributes: { label: 'Multiple', selection: 'multiple' }, properties: { ...DATA, selectedIds: ['reports', 'readme'] } },
    { name: 'disabled', attributes: { label: 'Disabled', selection: 'single', disabled: true }, properties: DATA },
    { name: 'right to left', attributes: { label: 'Right to left', dir: 'rtl', selection: 'single' }, properties: { ...DATA, selectedIds: ['notes'] } },
  ],
};

/** An outline of folders and files; open and close a row with its triangle, or with the arrow keys. */
export const Default = defaultStory(stories);

/** Every state: closed, open, sorted, selected, disabled, right to left. */
export const States = statesStory(stories);

/** The row height of each control size on iOS and macOS. */
export const Sizes = sizesStory(stories);

/** Sorting works within each level: the folders stay where they are and their children are sorted. */
export const Sorting: StoryObj = {
  render: () => {
    register();
    const outline = document.createElement('glass-outline-view') as GlassOutlineView;
    outline.setAttribute('label', 'Sorted outline');
    outline.setAttribute('sort-key', 'size');
    outline.setAttribute('sort-direction', 'descending');
    outline.columns = COLUMNS;
    outline.rows = ROWS;
    outline.expandedIds = ['documents', 'reports', 'photos'];
    return outline;
  },
};

/** Increase Contrast: the stronger lines and the open rows with a selected row. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    const outline = document.createElement('glass-outline-view') as GlassOutlineView;
    outline.setAttribute('label', 'Increase Contrast');
    outline.setAttribute('selection', 'single');
    outline.columns = COLUMNS;
    outline.rows = ROWS;
    outline.expandedIds = ['documents'];
    outline.selectedIds = ['documents'];
    return outline;
  },
};

/** Every row open, from code with `expandAll()`. */
export const Nested: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const outline = document.createElement('glass-outline-view') as GlassOutlineView;
    outline.setAttribute('label', 'Nested outline');
    outline.setAttribute('selection', 'single');
    outline.columns = COLUMNS;
    outline.rows = ROWS;
    outline.expandAll();
    return outline;
  },
};
