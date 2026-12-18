import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { tablerCopy, tablerDownload, tablerFolder, tablerPencil, tablerShare, tablerStar, tablerTrash } from '../../icons/tabler.generated';
import { BAND_BACKGROUND } from '../../../../../stories/glass-page';
import { buildMenu, menuCell, menuPage, registerMenus, type Entry } from '../../../../../stories/menu-cell';
import { renderComponent } from '../../../../../stories/template';

const meta: Meta = {
  title: 'Components/Menu',
  component: 'glass-menu',
  tags: ['autodocs'],
};
export default meta;

const BACKDROP = `padding: var(--glass-space-content); ${BAND_BACKGROUND} color: var(--glass-color-label);`;

/** A plain menu of actions. */
const BASIC: Entry[] = [{ label: 'Copy' }, { label: 'Paste' }, { label: 'Select all' }, { label: 'Share' }];

/** Sections with titles. */
const SECTIONS: Entry[] = [
  { section: [{ label: 'New folder' }, { label: 'Get info' }], label: 'File' },
  { section: [{ label: 'Rename' }, { label: 'Duplicate' }], label: 'Edit' },
  { section: [{ label: 'Move to trash', destructive: true }] },
];

/** A checkbox group and a radio group. */
const TOGGLES: Entry[] = [
  { section: [{ label: 'Show hidden', type: 'checkbox', checked: true }, { label: 'Show sizes', type: 'checkbox' }], label: 'View' },
  {
    section: [
      { label: 'Name', type: 'radio', checked: true },
      { label: 'Date', type: 'radio' },
      { label: 'Size', type: 'radio' },
    ],
    label: 'Sort by',
  },
];

const SHORTCUTS: Entry[] = [
  { label: 'Copy', shortcut: 'mod+c' },
  { label: 'Paste', shortcut: 'mod+v' },
  { label: 'Select all', shortcut: 'mod+a' },
  { label: 'Find', shortcut: 'mod+shift+f' },
];

const ICONS: Entry[] = [
  { label: 'Copy', icon: tablerCopy },
  { label: 'Share', icon: tablerShare, subtitle: 'With people nearby' },
  { label: 'Favourite', icon: tablerStar },
  { label: 'Download', icon: tablerDownload },
];

const STATES: Entry[] = [
  { label: 'Edit', icon: tablerPencil },
  { label: 'Move', icon: tablerFolder, disabled: true },
  { section: [{ label: 'Delete', icon: tablerTrash, destructive: true }] },
];

/** Submenu open on the second row. */
const SUBMENU: Entry[] = [
  { label: 'Open' },
  { label: 'Share', openSubmenu: true, submenu: [{ label: 'Mail' }, { label: 'Messages' }, { label: 'Notes' }] },
  { label: 'Rename' },
];

/** The small and medium layouts (iOS and iPadOS), above a list. */
const LAYOUTS: Entry[] = [
  {
    section: [
      { label: 'Copy', icon: tablerCopy },
      { label: 'Share', icon: tablerShare },
      { label: 'Star', icon: tablerStar },
      { label: 'Trash', icon: tablerTrash },
    ],
    layout: 'small',
  },
  {
    section: [
      { label: 'Copy', icon: tablerCopy },
      { label: 'Share', icon: tablerShare },
      { label: 'Star', icon: tablerStar },
    ],
    layout: 'medium',
  },
  { section: [{ label: 'Rename' }, { label: 'Duplicate' }] },
];

/** Default: a button that toggles the menu through `commandfor`. Light dismiss, Esc and the keyboard are the component's. */
function defaultStory(): StoryObj {
  return {
    tags: ['focusable'],
    render: () => {
      registerMenus();
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} min-block-size: 320px;`);
      const button = renderComponent('glass-button', { variant: 'glass', type: 'button', commandfor: 'story-menu', command: 'toggle-popover' }, 'Actions');
      const menu = buildMenu([...BASIC, { section: [{ label: 'Delete', destructive: true }] }], { id: 'story-menu', label: 'Actions' });
      root.append(button, menu);
      return root;
    },
  };
}

function cellsStory(cells: Parameters<typeof menuCell>[0][], columns = 2): StoryObj {
  return { render: () => menuPage(cells.map(menuCell), columns) };
}

/** The same menu on iOS and on macOS: width, radius, padding and rows come from the tokens of the platform. */
function sizesStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: [...BASIC], attributes: { platform: 'ios' } },
    { label: 'macos', entries: [...BASIC], attributes: { platform: 'macos' } },
  ]);
}

function sectionsStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: SECTIONS, attributes: { platform: 'ios' } },
    { label: 'macos', entries: SECTIONS, attributes: { platform: 'macos' } },
  ]);
}

/** Checkbox and radio items: a macOS menu keeps the checkmark column in every row, an iOS menu only shows the checked rows. */
function togglesStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: TOGGLES, attributes: { platform: 'ios' }, height: 560 },
    { label: 'macos', entries: TOGGLES, attributes: { platform: 'macos' }, height: 560 },
  ]);
}

function shortcutsStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: SHORTCUTS, attributes: { platform: 'ios' } },
    { label: 'macos', entries: SHORTCUTS, attributes: { platform: 'macos' } },
  ]);
}

/** Icons trail on iOS and lead on macOS. A subtitle makes the iOS row taller. */
function iconsStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: ICONS, attributes: { platform: 'ios' } },
    { label: 'macos', entries: ICONS, attributes: { platform: 'macos' } },
  ]);
}

/** A disabled item is dimmed and skipped; a destructive one has a red label. */
function statesStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: STATES, attributes: { platform: 'ios' } },
    { label: 'macos', entries: STATES, attributes: { platform: 'macos' } },
  ]);
}

/**
 * A submenu that is open, on macOS: it cascades to the end side of its row. The two platforms are two stories because a submenu is
 * an `auto` popover, and opening one closes every other `auto` popover that is not its ancestor: one submenu is open per page.
 */
function submenuStory(): StoryObj {
  return cellsStory([{ label: 'macos', entries: SUBMENU, attributes: { platform: 'macos' }, width: 520, height: 440 }], 1);
}

/** A submenu that is open, on iOS: it is laid over the parent menu, with its top edge at its row, and the parent is dimmed. */
function submenuIosStory(): StoryObj {
  return cellsStory([{ label: 'ios', entries: SUBMENU, attributes: { platform: 'ios' }, width: 420, height: 440 }], 1);
}

/** `small` (up to four icon-only items) and `medium` (up to three tiles) sections: iOS and iPadOS only, macOS draws a list. */
function layoutsStory(): StoryObj {
  return cellsStory([
    { label: 'ios', entries: LAYOUTS, attributes: { platform: 'ios' }, height: 520 },
    { label: 'macos (drawn as a list)', entries: LAYOUTS, attributes: { platform: 'macos' }, height: 520 },
  ]);
}

/** Right-to-left: the checkmark, icon, shortcut and chevron swap sides and the submenu opens to the left. */
function rtlStory(): StoryObj {
  // One submenu is open per page (see the Submenu story), so the iOS cell has the submenu row closed.
  const closed = SUBMENU.map((entry) => ({ ...entry, openSubmenu: false }));
  return cellsStory(
    [
      { label: 'ios', dir: 'rtl', entries: [...TOGGLES.slice(0, 1), ...closed], attributes: { platform: 'ios' }, height: 520 },
      { label: 'macos', dir: 'rtl', entries: [...TOGGLES.slice(0, 1), ...SUBMENU], attributes: { platform: 'macos' }, width: 520, height: 520 },
    ],
    2,
  );
}

/** The five glass levels. A menu is `regular` unless it is told otherwise. */
function glassLevelsStory(): StoryObj {
  return {
    // Three columns: the second row stays inside the window, so no menu flips up over the cell above it.
    render: () =>
      menuPage(
        GLASS_LEVELS.map((level) => menuCell({ label: level === 'regular' ? 'regular (default)' : level, entries: BASIC, attributes: { 'glass-level': level }, height: 300 })),
        3,
      ),
  };
}

/** The CSS and the SVG glass renderer, side by side. */
function renderersStory(): StoryObj {
  return { render: () => menuPage(['css', 'svg'].map((renderer) => menuCell({ label: renderer, entries: BASIC, attributes: { renderer }, height: 300 }))) };
}

/** One page under a global setting. The setting is global, so each mode is its own story. */
function accessibility(settings: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      registerMenus();
      configure(settings);
      return menuPage([menuCell({ label: 'menu', entries: [...TOGGLES.slice(0, 1), ...STATES], height: 440 })], 1);
    },
  };
}

export const Default = defaultStory();
// The tags are written here, not inside the functions: Storybook reads them from the export, not from a function result.
// An open menu takes focus on load and Tab closes it (APG), so the keyboard run (Tab forward and back) cannot walk these pages.
// The browser test (tests/overlay/menu-browser.test.ts) covers the keyboard; the Default story has a Tab stop and is walked.
const EXEMPT = ['keyboard-exempt'];
export const Sizes: StoryObj = { ...sizesStory(), tags: EXEMPT };
export const Sections: StoryObj = { ...sectionsStory(), tags: EXEMPT };
export const Toggles: StoryObj = { ...togglesStory(), tags: EXEMPT };
export const Shortcuts: StoryObj = { ...shortcutsStory(), tags: EXEMPT };
export const Icons: StoryObj = { ...iconsStory(), tags: EXEMPT };
export const States: StoryObj = { ...statesStory(), tags: EXEMPT };
export const Submenu: StoryObj = { ...submenuStory(), tags: EXEMPT };
export const SubmenuIos: StoryObj = { ...submenuIosStory(), tags: EXEMPT };
export const Layouts: StoryObj = { ...layoutsStory(), tags: EXEMPT };
export const RTL: StoryObj = { ...rtlStory(), tags: EXEMPT };
export const GlassLevels: StoryObj = { ...glassLevelsStory(), tags: EXEMPT };
export const Renderers: StoryObj = { ...renderersStory(), tags: EXEMPT };
export const AccessibilityReduceTransparency: StoryObj = { ...accessibility({ transparency: 'reduced' }), tags: EXEMPT };
export const AccessibilityIncreaseContrast: StoryObj = { ...accessibility({ contrast: 'more' }), tags: EXEMPT };
export const AccessibilityReduceMotion: StoryObj = { ...accessibility({ motion: 'reduced' }), tags: EXEMPT };
