import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { GLASS_LEVELS } from '../../config/settings';
import { setTitlebarInsets } from '../../layout/insets';
import { defaultStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import {
  NARROW,
  accessibility,
  addButton,
  bar,
  centreItems,
  el,
  grid,
  iconButton,
  openOverflow,
  registerToolbars,
  sidebarToggle,
  styleGroup,
  webglCells,
  type BarOptions,
  type Cell,
} from '../../../../../stories/toolbar';
import { tablerShare } from '../../icons/tabler.generated';

const meta: Meta = {
  title: 'Components/Window toolbar',
  component: 'glass-window-toolbar',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The room the window controls take at the left of the window (traffic lights), set as the titlebar inset. */
const CONTROLS = 78;

const stories: ComponentStories = {
  tag: 'glass-window-toolbar',
  register: registerToolbars,
  args: { 'aria-label': 'Window', 'toolbar-style': 'unified', 'drag-region': 'auto', 'overflow-label': 'More' },
  content:
    '<glass-button slot="leading" type="button" variant="glass">Sidebar</glass-button><span slot="title">Documents</span><glass-button type="button" variant="glass">Edit</glass-button><glass-button slot="trailing" type="button" variant="glass">Share</glass-button>',
  states: [],
};

/** The toolbar in the titlebar of a window; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** The window bar options of the stories: a sidebar toggle, a title and a share button. */
function windowBar(options: BarOptions = {}, extra: Record<string, string | boolean> = {}): HTMLElement {
  setTitlebarInsets({ x: CONTROLS });
  return bar('glass-window-toolbar', {
    title: 'Documents',
    leading: [sidebarToggle()],
    trailing: [iconButton('Share', tablerShare, {}, 'trailing')],
    centre: centreItems(2),
    ...options,
    attributes: { 'aria-label': 'Window', ...options.attributes, ...extra },
  });
}

/** A window cell: the bar with the three window controls drawn at the left of the window (a story prop, not part of the component). */
function windowCell(name: string, element: HTMLElement, rtl = false, stage = ''): Cell {
  const lights = el('div', { style: 'position: absolute; inset-block-start: 14px; left: 14px; display: flex; gap: 8px; pointer-events: none;' });
  for (const colour of ['#ff5f57', '#febc2e', '#28c840']) lights.append(el('span', { style: `inline-size: 12px; block-size: 12px; border-radius: 50%; background: ${colour};` }));
  const frame = el('div', { style: 'position: relative; inline-size: max-content;' });
  frame.append(element, lights);
  return { name, element: frame, stage: `${rtl ? 'direction: rtl; ' : ''}${stage}` };
}

/** The three looks: unified (52 high, the title in the row), compact (38 high) and expanded (a title row above the toolbar row). */
export const Styles: StoryObj = {
  render: () =>
    grid([
      windowCell('unified (default)', windowBar({ attributes: { platform: 'macos' } })),
      windowCell('compact', windowBar({ attributes: { platform: 'macos' } }, { 'toolbar-style': 'compact' })),
      windowCell('expanded', windowBar({ attributes: { platform: 'macos' } }, { 'toolbar-style': 'expanded' })),
    ]),
};

/** The three looks right-to-left: the room for the window controls is at the end, where the controls stay (the left of the window). */
export const StylesRtl: StoryObj = {
  render: () =>
    grid([
      windowCell('unified RTL', windowBar({ attributes: { platform: 'macos', dir: 'rtl' } }), true),
      windowCell('compact RTL', windowBar({ attributes: { platform: 'macos', dir: 'rtl' } }, { 'toolbar-style': 'compact' }), true),
      windowCell('expanded RTL', windowBar({ attributes: { platform: 'macos', dir: 'rtl' } }, { 'toolbar-style': 'expanded' }), true),
    ]),
};

/** The window toolbar is a macOS component: on the iOS platform it keeps the macOS sizes. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      windowCell('macos', windowBar({ attributes: { platform: 'macos' } })),
      windowCell('ios platform', windowBar({ attributes: { platform: 'ios' } })),
    ]),
};

/**
 * The active window with every item enabled, and with a disabled item. The inactive window is global (it is the focus of the whole page),
 * so it cannot share a grid with these: see `Inactive` and `InactiveDim`.
 */
export const States: StoryObj = {
  render: () =>
    grid([
      windowCell('active', windowBar({ attributes: { platform: 'macos' } })),
      windowCell('disabled item', windowBar({ attributes: { platform: 'macos' }, trailing: [iconButton('Share', tablerShare, { disabled: true }, 'trailing')] })),
    ]),
};

/** The window lost its focus: the title is tertiary and the items lose their tint. */
export const Inactive: StoryObj = {
  render: () => {
    const root = grid([windowCell('inactive window', windowBar({ attributes: { platform: 'macos' } }))]);
    // The window state reads `document.hasFocus()` at the blur event: tell it the window lost focus after the bars have connected.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document.hasFocus = () => false;
        window.dispatchEvent(new Event('blur'));
      }),
    );
    return root;
  },
};

/** The same with the global `windowInactiveDim` setting on: the whole bar is dimmed as well. */
export const InactiveDim: StoryObj = {
  render: () => {
    configure({ windowInactiveDim: true });
    const root = grid([windowCell('inactive and dimmed', windowBar({ attributes: { platform: 'macos' } }))]);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document.hasFocus = () => false;
        window.dispatchEvent(new Event('blur'));
      }),
    );
    return root;
  },
};

/** One bar per glass level of the items. */
export const GlassLevels: StoryObj = {
  render: () =>
    grid(GLASS_LEVELS.map((level) => windowCell(`glass level ${level}`, windowBar({ attributes: { platform: 'macos', 'glass-level': level } })))),
};

/** The centre items that do not fit move into the overflow menu (chevrons on macOS). */
export const Overflow: StoryObj = {
  render: () =>
    grid([
      windowCell('overflow', windowBar({ attributes: { platform: 'macos' }, width: NARROW + 100, centre: centreItems() })),
      windowCell('overflow RTL', windowBar({ attributes: { platform: 'macos', dir: 'rtl' }, width: NARROW + 100, centre: centreItems() }), true),
    ]),
};

/** The overflow menu open. */
export const OverflowOpen: StoryObj = {
  // The open menu takes focus on load and Tab closes it, so the keyboard test is skipped; the browser test covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => {
    const root = grid([windowCell('menu open', windowBar({ width: NARROW + 100, centre: centreItems() }), false, 'min-block-size: 330px;')]);
    void openOverflow(root);
    return root;
  },
};

/** The bar over a declared `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) its glass items are drawn by WebGL. */
export const Webgl: StoryObj = {
  render: () => webglCells([windowCell('bar over a backdrop', windowBar({ attributes: { platform: 'macos' } }))]),
};

/** A group of items in one glass capsule. */
export const Groups: StoryObj = {
  render: () => grid([windowCell('group', windowBar({ attributes: { platform: 'macos' }, centre: [styleGroup(), addButton()] }))]),
};

/** The bars under Increase Contrast. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    accessibility('contrast');
    return grid([windowCell('unified', windowBar({ attributes: { platform: 'macos' } })), windowCell('expanded', windowBar({ attributes: { platform: 'macos' } }, { 'toolbar-style': 'expanded' }))]);
  },
};

/** The bars under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    accessibility('transparency');
    return grid([windowCell('unified', windowBar({ attributes: { platform: 'macos' } })), windowCell('expanded', windowBar({ attributes: { platform: 'macos' } }, { 'toolbar-style': 'expanded' }))]);
  },
};
