import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { tablerCopy, tablerShare, tablerTrash } from '../../icons/tabler.generated';
import { menuCell, menuPage, type Entry } from '../../../../../stories/menu-cell';

const meta: Meta = {
  title: 'Components/Menu item',
  component: 'glass-menu-item',
  tags: ['autodocs'],
};
export default meta;

/** The three types, checked and not, then a disabled and a destructive item. Items live in a menu, so each story is a menu. */
const TYPES: Entry[] = [
  { label: 'Action' },
  { section: [{ label: 'Checkbox, checked', type: 'checkbox', checked: true }, { label: 'Checkbox', type: 'checkbox' }] },
  { section: [{ label: 'Radio, checked', type: 'radio', checked: true }, { label: 'Radio', type: 'radio' }] },
  { section: [{ label: 'Disabled', disabled: true }, { label: 'Destructive', destructive: true }] },
];

/** Subtitle, icon and shortcut. */
const CONTENT: Entry[] = [
  { label: 'Copy', icon: tablerCopy, shortcut: 'mod+c' },
  { label: 'Share', icon: tablerShare, subtitle: 'With people nearby' },
  { label: 'Delete', icon: tablerTrash, destructive: true, shortcut: 'mod+backspace' },
];

/** A submenu item, with its submenu open. */
const SUBMENU: Entry[] = [{ label: 'Open' }, { label: 'Share', openSubmenu: true, submenu: [{ label: 'Mail' }, { label: 'Messages' }] }];

function pair(entries: Entry[], height = 460): StoryObj {
  return {
    render: () =>
      menuPage([
        menuCell({ label: 'ios', entries, attributes: { platform: 'ios' }, width: 420, height }),
        menuCell({ label: 'macos', entries, attributes: { platform: 'macos' }, width: 520, height }),
      ]),
  };
}

/** A plain action item in a menu. */
export const Default: StoryObj = {
  // An open menu takes focus on load and Tab closes it (APG): the keyboard run cannot walk it. The browser test covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => menuPage([menuCell({ label: 'action item', entries: [{ label: 'Copy' }, { label: 'Paste' }], height: 260 })], 1),
};
/** Every type and state: action, checkbox, radio (checked and not), disabled, destructive. */
export const States: StoryObj = { ...pair(TYPES, 520), tags: ['keyboard-exempt'] };
/** The row on iOS (40 high, 60 with a subtitle) and on macOS (24 high), with icon, subtitle and shortcut. */
export const Sizes: StoryObj = { ...pair(CONTENT, 420), tags: ['keyboard-exempt'] };
/** One submenu is open per page (a submenu is an `auto` popover), so the open one is on macOS. The iOS one is in the menu stories. */
export const WithSubmenu: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => menuPage([menuCell({ label: 'macos', entries: SUBMENU, attributes: { platform: 'macos' }, width: 520, height: 380 })], 1),
};
