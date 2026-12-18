import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { tablerCopy, tablerShare, tablerStar, tablerTrash } from '../../icons/tabler.generated';
import { menuCell, menuPage, type Entry } from '../../../../../stories/menu-cell';

const meta: Meta = {
  title: 'Components/Menu section',
  component: 'glass-menu-section',
  tags: ['autodocs'],
};
export default meta;

/** Sections with and without a title: a line separates them, none before the first or after the last. */
const TITLES: Entry[] = [
  { section: [{ label: 'One' }, { label: 'Two' }] },
  { section: [{ label: 'Three' }, { label: 'Four' }], label: 'Titled' },
  { section: [{ label: 'Five' }], label: 'Another title' },
];

const ICONS = [
  { label: 'Copy', icon: tablerCopy },
  { label: 'Share', icon: tablerShare },
  { label: 'Star', icon: tablerStar },
  { label: 'Trash', icon: tablerTrash },
];

/** `small` and `medium` (iOS and iPadOS). */
const LAYOUTS: Entry[] = [{ section: ICONS, layout: 'small' }, { section: ICONS.slice(0, 3), layout: 'medium' }, { section: [{ label: 'Rename' }] }];

function pair(entries: Entry[], height: number): StoryObj {
  return {
    render: () =>
      menuPage([
        menuCell({ label: 'ios', entries, attributes: { platform: 'ios' }, height }),
        menuCell({ label: 'macos', entries, attributes: { platform: 'macos' }, height }),
      ]),
  };
}

/** A titled section in a menu. */
export const Default: StoryObj = {
  // An open menu takes focus on load and Tab closes it (APG): the keyboard run cannot walk it. The browser test covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => menuPage([menuCell({ label: 'titled sections', entries: TITLES, attributes: { platform: 'macos' }, height: 420 })], 1),
};
/** Sections with and without a title, and the separators between them. */
export const States: StoryObj = { ...pair(TITLES, 420), tags: ['keyboard-exempt'] };
/** The `small` and `medium` layouts (iOS and iPadOS); macOS draws a list. */
export const Sizes: StoryObj = { ...pair(LAYOUTS, 480), tags: ['keyboard-exempt'] };
