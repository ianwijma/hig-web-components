import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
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
  styleGroup,
  webglCells,
  type Cell,
} from '../../../../../stories/toolbar';
import { tablerPlus } from '../../icons/tabler.generated';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { define } from '../../define';

const meta: Meta = {
  title: 'Components/Toolbar',
  component: 'glass-toolbar',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

const stories: ComponentStories = {
  tag: 'glass-toolbar',
  register: registerToolbars,
  args: { 'aria-label': 'Document', 'overflow-label': 'More' },
  content:
    '<glass-button slot="leading" type="button" variant="glass">Back</glass-button><span slot="title">Notes</span><glass-button type="button" variant="glass">Edit</glass-button><glass-button type="button" variant="glass">Share</glass-button><glass-button slot="trailing" type="button" variant="glass-prominent">Done</glass-button>',
  states: [],
};

/** A top bar with a back button, a title, two actions and a primary action; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  tags: ['focusable'],
  // On the page background like the other stories: the bar is transparent, the glass items show what is behind them.
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** Title or no title, a disabled item, a left-to-right and a right-to-left bar, on both platforms. */
export const States: StoryObj = {
  render: () =>
    grid([
      { name: 'ios with title (centred, no centre items)', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, title: 'Notes', centre: [] }) },
      { name: 'ios without title', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: centreItems(2) }) },
      {
        name: 'ios disabled item',
        element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [iconButton('Add', tablerPlus, { disabled: true }), addButton()] }),
      },
      { name: 'ios RTL', element: bar('glass-toolbar', { attributes: { platform: 'ios', dir: 'rtl' }, title: 'Notes', centre: [] }) },
      { name: 'macos with title', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, title: 'Notes', centre: centreItems(2) }) },
      { name: 'macos RTL', element: bar('glass-toolbar', { attributes: { platform: 'macos', dir: 'rtl' }, title: 'Notes', centre: centreItems(2) }) },
    ]),
};

/** The metrics of each platform: iOS 54 high (items 44), macOS 44 high (items 36). */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, title: 'Notes', centre: [] }) },
      { name: 'ios with centre items', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: centreItems(2) }) },
      { name: 'macos', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, title: 'Notes', centre: centreItems(2) }) },
    ]),
};

/** One bar per glass level of the items (`frosted thick regular thin clear`). */
export const GlassLevels: StoryObj = {
  render: () =>
    grid(
      GLASS_LEVELS.map((level) => ({
        name: `glass level ${level}`,
        element: bar('glass-toolbar', { attributes: { platform: 'ios', 'glass-level': level }, centre: centreItems(2) }),
      })),
    ),
};

/** The centre items that do not fit move into the menu of the overflow button: dots on iOS, chevrons on macOS. A group goes as a whole. */
export const Overflow: StoryObj = {
  render: () =>
    grid([
      { name: 'ios overflow', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, width: NARROW }) },
      { name: 'macos overflow', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, width: NARROW }) },
      { name: 'ios RTL overflow', element: bar('glass-toolbar', { attributes: { platform: 'ios', dir: 'rtl' }, width: NARROW }) },
      { name: 'macos RTL overflow', element: bar('glass-toolbar', { attributes: { platform: 'macos', dir: 'rtl' }, width: NARROW }) },
    ]),
};

/** `overflow="never"` keeps an item in the bar: the pencil stays and the others go into the menu. */
export const OverflowNever: StoryObj = {
  render: () => {
    const centre = centreItems();
    centre[2]!.setAttribute('overflow', 'never');
    return grid([{ name: 'ios, the pencil never overflows', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, width: NARROW, centre }) }]);
  },
};

/** The overflow menu open (iOS and macOS follow the platform setting of the toolbar). */
export const OverflowOpen: StoryObj = {
  // The open menu takes focus on load and Tab closes it, so the keyboard test is skipped; the browser test covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => {
    const root = grid([
      // One bar: an open menu is a popover and the next one closes it. The platform comes from the toolbar globals.
      { name: 'menu open', element: bar('glass-toolbar', { width: NARROW }), stage: 'min-block-size: 330px;' },
    ]);
    void openOverflow(root);
    return root;
  },
};

/** The bar over a declared `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) its glass items are drawn by WebGL. */
export const Webgl: StoryObj = {
  render: () => webglCells([{ name: 'bar over a backdrop', element: bar('glass-toolbar', { title: 'Notes', centre: centreItems(2) }) }]),
};

/** A group of items in one glass capsule, beside separate items. */
export const Groups: StoryObj = {
  render: () =>
    grid([
      { name: 'ios group', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup(), addButton()] }) },
      { name: 'macos group', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, centre: [styleGroup(), addButton()] }) },
    ]),
};

/** Scroll the content under the bar: the bar sets its scrolled-under state and the edge channel (`--glass-toolbar-scroll-edge`). */
export const ScrollUnder: StoryObj = {
  render: () => {
    registerToolbars();
    define(GlassScrollView);
    const view = el('glass-scroll-view', { style: 'inline-size: 402px; block-size: 360px;', 'aria-label': 'Content' });
    for (let index = 1; index <= 30; index += 1) view.append(el('p', { style: 'margin: 0; padding: var(--glass-space-content);' }, `Line ${index}`));
    const toolbar = bar('glass-toolbar', { attributes: { platform: 'ios', style: 'position: absolute; inset-block-start: 0; inset-inline-start: 0;' }, title: 'Notes', centre: [] });
    (toolbar as HTMLElement & { scrollTarget: Element | null }).scrollTarget = view;
    const stage = el('div', { style: 'position: relative; inline-size: 402px;' });
    stage.append(view, toolbar);
    const cells: Cell[] = [{ name: 'scroll-target on a scroll view', element: stage }];
    return grid(cells);
  },
};

/** The bars under Increase Contrast (a strong line around the glass items). */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    accessibility('contrast');
    return grid([
      { name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, title: 'Notes', centre: [] }) },
      { name: 'macos', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, title: 'Notes', centre: centreItems(2) }) },
    ]);
  },
};

/** The bars under Reduce Transparency (the glass items are opaque). */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    accessibility('transparency');
    return grid([
      { name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, title: 'Notes', centre: [] }) },
      { name: 'macos', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, title: 'Notes', centre: centreItems(2) }) },
    ]);
  },
};
