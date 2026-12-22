import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import type { GlassTableColumn, GlassTableRow } from '../../bases/table-base';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassTable } from './table';

const meta: Meta = {
  title: 'Components/Table',
  component: 'glass-table',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassTable);
  define(GlassScrollView);
}

/**
 * The columns of the stories: a sortable name, a sortable size, a kind, with the size aligned to the end. The widths leave room for
 * the text on iOS too, where a cell has 16 px of padding on each side (a column keeps the width it is given and cuts text with `…`).
 */
const COLUMNS: GlassTableColumn[] = [
  { key: 'name', label: 'Name', sortable: true, width: 160 },
  { key: 'size', label: 'Size', sortable: true, align: 'end', width: 100 },
  { key: 'kind', label: 'Kind', sortable: true, width: 150 },
];

/** Generic file data. No dates, no randomness: the stories are the same every time. */
const ROWS: GlassTableRow[] = [
  { id: 'notes', cells: { name: 'Notes', size: 4, kind: 'Document' } },
  { id: 'photos', cells: { name: 'Photos', size: 2048, kind: 'Folder' } },
  { id: 'readme', cells: { name: 'Readme', size: 12, kind: 'Document' } },
  { id: 'budget', cells: { name: 'Budget', size: 96, kind: 'Spreadsheet' } },
  { id: 'archive', cells: { name: 'Archive', size: 10240, kind: 'Folder' } },
];

/** The data every story shares, as properties: a table takes its columns and rows as data, not as markup. */
const DATA = { columns: COLUMNS, rows: ROWS };

const stories: ComponentStories = {
  tag: 'glass-table',
  register,
  args: { label: 'Files', ...DATA },
  states: [
    { name: 'plain', attributes: { label: 'Plain' }, properties: DATA },
    { name: 'sorted ascending', attributes: { label: 'Sorted ascending', 'sort-key': 'name', 'sort-direction': 'ascending' }, properties: DATA },
    { name: 'sorted descending', attributes: { label: 'Sorted descending', 'sort-key': 'size', 'sort-direction': 'descending' }, properties: DATA },
    { name: 'single selection', attributes: { label: 'Single', selection: 'single' }, properties: { ...DATA, selectedIds: ['readme'] } },
    { name: 'multiple selection', attributes: { label: 'Multiple', selection: 'multiple' }, properties: { ...DATA, selectedIds: ['notes', 'budget'] } },
    {
      name: 'disabled row',
      attributes: { label: 'Disabled row', selection: 'multiple' },
      properties: { ...DATA, rows: ROWS.map((row) => (row.id === 'photos' ? { ...row, disabled: true } : row)), selectedIds: ['notes'] },
    },
    { name: 'disabled', attributes: { label: 'Disabled', selection: 'single', disabled: true }, properties: DATA },
    { name: 'right to left', attributes: { label: 'Right to left', dir: 'rtl', selection: 'single' }, properties: { ...DATA, selectedIds: ['notes'] } },
  ],
};

/** A table with sortable columns; edit the attributes in the controls. */
export const Default = defaultStory(stories);

/** Every state: sorted, selected, a disabled row, disabled, right to left. */
export const States = statesStory(stories);

/** The row height of each control size on iOS and macOS. */
export const Sizes = sizesStory(stories);

/** The sorted header cell: the chevron for ascending and descending, and Increase Contrast lines. */
export const Sorting: StoryObj = {
  render: () => {
    register();
    const root = document.createElement('div');
    root.style.cssText = 'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);';
    for (const [key, direction] of [
      ['name', 'ascending'],
      ['name', 'descending'],
    ] as const) {
      const table = document.createElement('glass-table') as GlassTable;
      table.setAttribute('label', `Sorted by ${key} ${direction}`);
      table.setAttribute('sort-key', key);
      table.setAttribute('sort-direction', direction);
      table.columns = COLUMNS;
      table.rows = ROWS;
      root.append(table);
    }
    return root;
  },
};

/** Increase Contrast: the stronger line under the header and the rows, with a sorted header and a selected row. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    const table = document.createElement('glass-table') as GlassTable;
    table.setAttribute('label', 'Increase Contrast');
    table.setAttribute('selection', 'single');
    table.setAttribute('sort-key', 'name');
    table.setAttribute('sort-direction', 'ascending');
    table.columns = COLUMNS;
    table.rows = ROWS;
    table.selectedIds = ['readme'];
    return table;
  },
};

/** A long table in a scroll view: the header sticks to the top. 60 rows are about ten times the height of the view; more only slow axe down (WebKit passed 30 s with 500). */
export const LongTable: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const rows: GlassTableRow[] = [];
    for (let index = 0; index < 60; index += 1) {
      rows.push({ id: `row-${index}`, cells: { name: `Item ${index + 1}`, size: (index * 37) % 1000, kind: index % 3 === 0 ? 'Folder' : 'Document' } });
    }
    const table = document.createElement('glass-table') as GlassTable;
    table.setAttribute('label', 'Long table');
    table.setAttribute('selection', 'multiple');
    table.columns = COLUMNS;
    table.rows = rows;
    const view = document.createElement('glass-scroll-view');
    view.style.cssText = 'inline-size: 360px; block-size: 260px;';
    view.append(table);
    return view;
  },
};
