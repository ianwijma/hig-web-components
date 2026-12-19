import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { tablerArchive, tablerFolder, tablerInbox, tablerSend, tablerStar, tablerTrash } from '../../icons/tabler.generated';
import { defaultStory, sizesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassBadge } from '../badge/badge';
import { GlassDisclosureGroup } from '../disclosure-group/disclosure-group';
import { GlassSidebarItem } from '../sidebar-item/sidebar-item';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassSidebar } from './sidebar';

const meta: Meta = {
  title: 'Components/Sidebar',
  component: 'glass-sidebar',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassSidebar);
  define(GlassSidebarItem);
  define(GlassDisclosureGroup);
  define(GlassBadge);
  define(GlassTablerIcon);
}

/** Every sidebar of the stories is this high; a longer list scrolls inside the glass. */
const HEIGHT = 'block-size: 260px;';
/** A busy backdrop, so the glass of the sidebar is visible. The colours are the accent and the grouped background. */
const BACKDROP =
  'display: flex; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-accent), var(--glass-color-background-grouped)); border-radius: var(--glass-radius-sheet);';
const PAGE =
  'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';

const ICONS = { inbox: tablerInbox, send: tablerSend, star: tablerStar, folder: tablerFolder, archive: tablerArchive, trash: tablerTrash };

/** Gives every `glass-tabler-icon[data-icon]` of a story its icon data (a property: markup cannot carry it). */
function withIcons<T extends HTMLElement>(root: T): T {
  for (const icon of root.querySelectorAll<HTMLElement>('glass-tabler-icon[data-icon]')) {
    (icon as HTMLElement & { icon: unknown }).icon = ICONS[icon.dataset.icon as keyof typeof ICONS];
  }
  return root;
}

/** One item with an icon, a label and an optional badge (markup). */
function item(value: string, label: string, icon: keyof typeof ICONS, extra = '', badge = ''): string {
  const badgeHtml = badge ? `<glass-badge slot="badge" variant="plain" count="${badge}" label="${badge} unread"></glass-badge>` : '';
  return `<glass-sidebar-item value="${value}"${extra}><glass-tabler-icon slot="icon" data-icon="${icon}" aria-hidden="true"></glass-tabler-icon>${label}${badgeHtml}</glass-sidebar-item>`;
}

/** The content of the stories: top items with an icon and a badge, and an open group with two items. */
const CONTENT = [
  item('inbox', 'Inbox', 'inbox', '', '3'),
  item('sent', 'Sent', 'send'),
  item('starred', 'Starred', 'star'),
  `<glass-disclosure-group label="Folders" open>${item('archive', 'Archive', 'archive')}${item('trash', 'Trash', 'trash')}</glass-disclosure-group>`,
].join('');

/** The same list as links: the sidebar is a `<nav>` of links and the current page is marked. */
const LINKS = [
  item('inbox', 'Inbox', 'inbox', ' href="#inbox" selected', '3'),
  item('sent', 'Sent', 'send', ' href="#sent"'),
  item('starred', 'Starred', 'star', ' href="#starred"'),
  `<glass-disclosure-group label="Folders" open>${item('archive', 'Archive', 'archive', ' href="#archive"')}${item('trash', 'Trash', 'trash', ' href="#trash"')}</glass-disclosure-group>`,
].join('');

/** A sidebar with attributes and the given content (default: the tree). */
function sidebar(attributes: Record<string, string | boolean>, content = CONTENT): HTMLElement {
  register();
  const element = document.createElement('glass-sidebar');
  element.setAttribute('style', HEIGHT);
  element.setAttribute('label', 'Mailboxes');
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  element.innerHTML = content;
  // The first top item is the selected one in a tree.
  if (!('href' in attributes) && !content.includes('href=')) element.querySelector('glass-sidebar-item')?.setAttribute('selected', '');
  return element;
}

/** Numbers the names of the sidebars of a story ("Mailboxes 1"): a landmark name must be unique on the page (axe `landmark-unique`). */
function numbered(root: HTMLElement): void {
  const all = root.localName === 'glass-sidebar' ? [root] : [...root.querySelectorAll('glass-sidebar')];
  if (all.length < 2) return;
  all.forEach((element, index) => element.setAttribute('label', `${element.getAttribute('label')} ${index + 1}`));
}

/** A labelled grid of sidebars on the busy backdrop. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = wrapper();
  const page = document.createElement('div');
  page.setAttribute('style', PAGE);
  for (const cell of cells) {
    const box = document.createElement('div');
    const name = document.createElement('div');
    name.setAttribute('style', 'margin-block-end: var(--glass-space-content);');
    name.textContent = cell.name;
    const backdrop = document.createElement('div');
    backdrop.setAttribute('style', BACKDROP);
    backdrop.append(cell.element);
    box.append(name, backdrop);
    page.append(box);
  }
  root.append(page);
  numbered(root);
  return withIcons(root);
}

const stories: ComponentStories = {
  tag: 'glass-sidebar',
  register,
  // The width is an attribute (the sidebar sets its own inline size from it): the three columns of the Sizes grid fit the window.
  args: { label: 'Mailboxes', style: HEIGHT, selection: 'single', width: 240 },
  content: CONTENT,
  states: [],
};

/** Wraps a story of the template: icons get their data, and the first item is the selected one. */
function prepared(story: StoryObj): StoryObj {
  return {
    ...story,
    tags: ['focusable'],
    render: (args, context) => {
      let root = (story.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      for (const element of root.localName === 'glass-sidebar' ? [root] : root.querySelectorAll('glass-sidebar')) {
        element.querySelector('glass-sidebar-item')?.setAttribute('selected', '');
      }
      if (root.localName === 'glass-sidebar') {
        // A single sidebar sits on the backdrop of the other stories: the glass needs something behind it (and the label contrast is read there).
        const backdrop = document.createElement('div');
        backdrop.setAttribute('style', BACKDROP);
        backdrop.append(root);
        const page = wrapper();
        page.append(backdrop);
        root = page;
      }
      numbered(root);
      return withIcons(root);
    },
  };
}

/** The tree: items with an icon, a label and a badge, and an open group. Arrow keys move, Right and Left open and close the group. Drag the edge to resize. */
export const Default: StoryObj = prepared(defaultStory(stories));

/** A sidebar of links: every link is a Tab stop and the current page has `aria-current="page"`. */
export const Links: StoryObj = {
  tags: ['focusable'],
  render: () => grid([{ name: 'links', element: sidebar({}, LINKS) }]),
};

/** Collapsed: no width, the handle is at the leading edge and drags the sidebar out again. */
export const Collapsed: StoryObj = {
  tags: ['focusable'],
  render: () => grid([{ name: 'collapsed', element: sidebar({ collapsed: true }) }]),
};

/** Every glass level of the toolbar is on the sidebar through the setting; here the five levels side by side. */
export const GlassLevels: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid(['regular', 'clear', 'frosted', 'thin', 'thick'].map((level) => ({ name: level, element: sidebar({ 'glass-level': level, width: '240' }) }))),
};

/** Right-to-left: the sidebar and its handle are at the other edge, and the keys flip. */
export const RightToLeft: StoryObj = {
  tags: ['focusable'],
  render: () => grid([{ name: 'rtl', element: sidebar({ dir: 'rtl' }) }]),
};

/** States of the sidebar: open, collapsed, fixed width (no handle), a narrow width, no selection and multiple selection. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'open', element: sidebar({}) },
      { name: 'collapsed', element: sidebar({ collapsed: true }) },
      { name: 'fixed', element: sidebar({ fixed: true }) },
      { name: 'width="200" max-width="200"', element: sidebar({ width: '200', 'max-width': '200' }) },
      { name: 'selection="multiple"', element: sidebar({ selection: 'multiple' }) },
      { name: 'links', element: sidebar({}, LINKS) },
    ]),
};

/** The row sizes on iOS and macOS (`control-size`): macOS 24, 32 and 36 high, iOS has one size in the kit (44, so the three are equal). */
export const Sizes: StoryObj = prepared(sizesStory(stories));
