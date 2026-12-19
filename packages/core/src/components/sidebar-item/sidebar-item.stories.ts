import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { tablerInbox, tablerSend, tablerStar } from '../../icons/tabler.generated';
import { CONTROL_SIZES } from '../../glass-element';
import { wrapper } from '../../../../../stories/template';
import { GlassBadge } from '../badge/badge';
import { GlassSidebar } from '../sidebar/sidebar';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassSidebarItem } from './sidebar-item';

const meta: Meta = {
  title: 'Components/Sidebar item',
  component: 'glass-sidebar-item',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassSidebar);
  define(GlassSidebarItem);
  define(GlassBadge);
  define(GlassTablerIcon);
}

const ICONS = { inbox: tablerInbox, send: tablerSend, star: tablerStar };
const BACKDROP =
  'display: flex; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-accent), var(--glass-color-background-grouped)); border-radius: var(--glass-radius-sheet);';
/** A sidebar around the items of the stories: fixed width, so there is no handle. */
const FRAME = 'block-size: 180px;';

/** One item: an icon, a label and an optional badge. */
function item(label: string, attributes: Record<string, string | boolean> = {}, icon: keyof typeof ICONS = 'inbox', badge = ''): HTMLElement {
  const element = document.createElement('glass-sidebar-item');
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  const symbol = document.createElement('glass-tabler-icon') as HTMLElement & { icon: unknown };
  symbol.setAttribute('slot', 'icon');
  symbol.setAttribute('aria-hidden', 'true');
  symbol.icon = ICONS[icon];
  element.append(symbol, label);
  if (badge) {
    const count = document.createElement('glass-badge');
    count.setAttribute('slot', 'badge');
    count.setAttribute('variant', 'plain');
    count.setAttribute('count', badge);
    count.setAttribute('label', `${badge} unread`);
    element.append(count);
  }
  return element;
}

let count = 0;

/** A fixed sidebar around items (an item needs its sidebar), on a backdrop so the glass shows. */
function frame(attributes: Record<string, string | boolean>, items: HTMLElement[]): HTMLElement {
  register();
  count += 1;
  const sidebar = document.createElement('glass-sidebar');
  sidebar.setAttribute('style', FRAME);
  sidebar.setAttribute('label', `Items ${count}`);
  sidebar.setAttribute('fixed', '');
  sidebar.setAttribute('width', '240');
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    sidebar.setAttribute(name, value === true ? '' : value);
  }
  sidebar.append(...items);
  const backdrop = document.createElement('div');
  backdrop.setAttribute('style', BACKDROP);
  backdrop.append(sidebar);
  return backdrop;
}

/** The three items of a row of the grids. */
function threeItems(links = false): HTMLElement[] {
  const href = (value: string): Record<string, string | boolean> => (links ? { href: `#${value}` } : {});
  return [
    item('Inbox', { value: 'inbox', selected: true, ...href('inbox') }, 'inbox', '3'),
    item('Sent', { value: 'sent', ...href('sent') }, 'send'),
    item('Starred', { value: 'starred', ...href('starred') }, 'star'),
  ];
}

/** A page of labelled cells. */
function grid(cells: { name: string; element: HTMLElement }[], columns = 2): HTMLElement {
  const root = wrapper();
  const page = document.createElement('div');
  page.setAttribute('style', `display: grid; grid-template-columns: repeat(${columns}, max-content); gap: var(--glass-space-content);`);
  for (const cell of cells) {
    const box = document.createElement('div');
    const name = document.createElement('div');
    name.setAttribute('style', 'margin-block-end: var(--glass-space-content);');
    name.textContent = cell.name;
    box.append(name, cell.element);
    page.append(box);
  }
  root.append(page);
  return root;
}

/** An item with an icon, a label and a badge, in its sidebar. Arrow keys move between the items. */
export const Default: StoryObj = {
  tags: ['focusable'],
  render: () => {
    count = 0;
    return grid([{ name: 'item', element: frame({}, threeItems()) }], 1);
  },
};

/** States of the item: selected, disabled, with a badge, a drop target (hover a drag over it), and the current page of a sidebar of links. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () => {
    count = 0;
    return grid([
      { name: 'selected, badge', element: frame({}, [item('Inbox', { selected: true }, 'inbox', '3'), item('Sent', {}, 'send')]) },
      { name: 'disabled', element: frame({}, [item('Inbox', { disabled: true }, 'inbox'), item('Sent', {}, 'send')]) },
      { name: 'drop-target', element: frame({}, [item('Inbox', { 'drop-target': true }, 'inbox'), item('Sent', {}, 'send')]) },
      { name: 'links: current page', element: frame({}, [item('Inbox', { href: '#inbox', selected: true }, 'inbox', '3'), item('Sent', { href: '#sent' }, 'send')]) },
      { name: 'links: disabled', element: frame({}, [item('Inbox', { href: '#inbox', disabled: true }, 'inbox'), item('Sent', { href: '#sent' }, 'send')]) },
      { name: 'right-to-left', element: frame({ dir: 'rtl' }, [item('Inbox', { selected: true }, 'inbox', '3'), item('Sent', {}, 'send')]) },
    ]);
  },
};

/** The row heights on iOS and macOS (`control-size` of the sidebar): macOS 24, 32 and 36 high; iOS has one size in the kit (44), so the three are equal. */
export const Sizes: StoryObj = {
  tags: ['focusable'],
  render: () => {
    count = 0;
    const cells: { name: string; element: HTMLElement }[] = [];
    for (const platform of ['ios', 'macos']) {
      for (const size of CONTROL_SIZES) cells.push({ name: `${platform} ${size}`, element: frame({ platform, 'control-size': size }, threeItems()) });
    }
    return grid(cells, 3);
  },
};
