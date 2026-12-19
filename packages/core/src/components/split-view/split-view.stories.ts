import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, uniqueLabels, type ComponentStories } from '../../../../../stories/template';
import { GlassButton } from '../button/button';
import { GlassInspector } from '../inspector/inspector';
import { GlassSplitPane } from '../split-pane/split-pane';
import { GlassSplitView } from './split-view';

const meta: Meta = {
  title: 'Components/Split view',
  component: 'glass-split-view',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassButton);
  define(GlassSplitView);
  define(GlassSplitPane);
  define(GlassInspector);
}

const PAGE =
  'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The split views of the stories are this high and 900px wide at most. */
const VIEW = 'block-size: 180px; inline-size: 900px; max-inline-size: 100%; border: 1px solid var(--glass-color-separator);';
/** The pane content: a padded block. */
const CONTENT = 'padding: var(--glass-space-content);';

/** An element with attributes and text. */
function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A split pane with some content. */
function pane(name: string, label: string, attributes: Record<string, string | boolean> = {}): HTMLElement {
  const element = el('glass-split-pane', { name, label, ...attributes });
  element.append(el('div', { style: CONTENT }, label));
  return element;
}

/** An inspector with some content. */
function inspector(attributes: Record<string, string | boolean> = {}): HTMLElement {
  const element = el('glass-inspector', { label: 'Details', ...attributes });
  element.append(el('div', { style: CONTENT }, 'Details'));
  return element;
}

/** The views made so far: each one numbers its labels, because a landmark name must be unique on the page (axe `landmark-unique`). */
let viewCount = 0;

/** A split view with the given attributes and children. */
function view(attributes: Record<string, string | boolean>, children: HTMLElement[]): HTMLElement {
  register();
  viewCount += 1;
  for (const child of children) child.setAttribute('label', `${child.getAttribute('label')} ${viewCount}`);
  const element = el('glass-split-view', { style: VIEW, ...attributes });
  element.append(...children);
  return element;
}

/** A labelled column of views. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  for (const cell of cells) {
    const wrapper = el('div');
    wrapper.append(el('div', {}, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

// The rows and the grid of the States and Sizes stories hold views that are low, so the whole story fits in the window: a full page
// picture of a taller page makes Chromium lay the page out again for the capture, and the text is then drawn with slightly different
// anti-aliasing from one run to the next.
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = '.glass-story glass-split-view { block-size: 100px; border: 1px solid var(--glass-color-separator); }';
  document.head.append(style);
}

const stories: ComponentStories = {
  tag: 'glass-split-view',
  register,
  args: { style: VIEW },
  content:
    '<glass-split-pane name="sidebar" label="Sidebar"><div style="padding: 16px">Sidebar</div></glass-split-pane><glass-split-pane name="detail" label="Detail"><div style="padding: 16px">Detail</div></glass-split-pane>',
  states: [
    { name: 'two columns', attributes: { style: 'inline-size: 700px;' } },
    { name: 'right-to-left', attributes: { style: 'inline-size: 700px;', dir: 'rtl' } },
    { name: 'compact-pane="sidebar" (regular width: no effect)', attributes: { style: 'inline-size: 700px;', 'compact-pane': 'sidebar' } },
  ],
  // The widths of the view, narrow to wide (the three columns of the grid fit the window). Below the sum of the pane minimums (400 px)
  // the view stacks like compact width.
  sizes: { attribute: 'style', values: ['inline-size: 260px;', 'inline-size: 340px;', 'inline-size: 420px;'] },
};

/** Two columns: the first has a width and a divider, the second fills the rest. Drag the divider, or focus it and use the arrow keys. */
export const Default = defaultStory(stories);

/** Two columns, and three columns. The last column fills the rest. */
export const Columns: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'two columns', element: view({}, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail')]) },
      { name: 'three columns', element: view({}, [pane('sidebar', 'Sidebar', { width: '220' }), pane('content', 'Content', { width: '280' }), pane('detail', 'Detail')]) },
    ]),
};

/** An inspector at the trailing end. The button opens and closes it. */
export const WithInspector: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const detail = inspector({ open: true });
    const toggle = el('glass-button', { variant: 'bordered' }, 'Toggle inspector');
    toggle.addEventListener('click', () => {
      detail.toggleAttribute('open');
    });
    const wrapper = el('div');
    wrapper.append(toggle, view({}, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail'), detail]));
    return grid([{ name: 'two columns and an inspector', element: wrapper }]);
  },
};

/** Compact width (a container below 640px): the view collapses to a stack that shows the last pane, or the one `compact-pane` names. */
export const Compact: StoryObj = {
  render: () => {
    const narrow = (attributes: Record<string, string | boolean>, children: HTMLElement[]): HTMLElement => {
      const frame = el('div', { style: 'container: glass-layout / inline-size; inline-size: 480px;' });
      frame.append(view({ ...attributes, style: 'block-size: 180px; border: 1px solid var(--glass-color-separator);' }, children));
      return frame;
    };
    return grid([
      { name: 'compact: the last pane', element: narrow({}, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail')]) },
      { name: 'compact: compact-pane="sidebar"', element: narrow({ 'compact-pane': 'sidebar' }, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail')]) },
      { name: 'compact: inspector open (overlay from the bottom)', element: narrow({}, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail'), inspector({ open: true })]) },
    ]);
  },
};

/** Right-to-left: the first column is on the right, the divider and the keys flip. */
export const RightToLeft: StoryObj = {
  tags: ['focusable'],
  render: () => grid([{ name: 'rtl', element: view({ dir: 'rtl' }, [pane('sidebar', 'Sidebar'), pane('detail', 'Detail'), inspector({ open: true })]) }]),
};

/** States of the view: two columns, right-to-left, and `compact-pane` in regular width. The states of one pane are in the split pane and inspector stories. */
export const States: StoryObj = { ...uniqueLabels(statesStory(stories)), tags: ['focusable'] };

/** The widths of the view on iOS and macOS: the panes shrink when the view is narrow. */
export const Sizes: StoryObj = { ...uniqueLabels(sizesStory(stories)), tags: ['focusable'] };
