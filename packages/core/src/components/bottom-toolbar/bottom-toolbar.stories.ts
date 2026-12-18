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
} from '../../../../../stories/toolbar';
import { tablerPlus, tablerShare } from '../../icons/tabler.generated';
import { define } from '../../define';
import { GlassScrollView } from '../scroll-view/scroll-view';

const meta: Meta = {
  title: 'Components/Bottom toolbar',
  component: 'glass-bottom-toolbar',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

const stories: ComponentStories = {
  tag: 'glass-bottom-toolbar',
  register: registerToolbars,
  args: { 'aria-label': 'Actions', 'overflow-label': 'More' },
  content:
    '<glass-button slot="leading" type="button" variant="glass">Share</glass-button><glass-button type="button" variant="glass">Edit</glass-button><glass-button slot="trailing" type="button" variant="glass-prominent">Compose</glass-button>',
  states: [],
};

/** The bottom bar of a screen: actions at both edges and in the centre; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** Without items, with a disabled item, and right-to-left, on both platforms. */
export const States: StoryObj = {
  render: () => {
    const share = (): HTMLElement => iconButton('Share', tablerShare, {}, 'leading');
    return grid([
      { name: 'ios', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, leading: [share()], centre: centreItems(2) }) },
      {
        name: 'ios disabled item',
        element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, leading: [share()], centre: [iconButton('Add', tablerPlus, { disabled: true }), addButton()] }),
      },
      { name: 'ios RTL', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios', dir: 'rtl' }, leading: [share()], centre: centreItems(2) }) },
      { name: 'macos', element: bar('glass-bottom-toolbar', { attributes: { platform: 'macos' }, leading: [share()], centre: centreItems(2) }) },
    ]);
  },
};

/** The metrics of each platform: iPhone 84 high (4 above, 28 at the sides, 32 below), macOS the item row. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, centre: centreItems(2) }) },
      { name: 'macos', element: bar('glass-bottom-toolbar', { attributes: { platform: 'macos' }, centre: centreItems(2) }) },
    ]),
};

/** One bar per glass level of the items. */
export const GlassLevels: StoryObj = {
  render: () =>
    grid(
      GLASS_LEVELS.map((level) => ({
        name: `glass level ${level}`,
        element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios', 'glass-level': level }, centre: centreItems(2) }),
      })),
    ),
};

/** The centre items that do not fit move into the menu of the overflow button. */
export const Overflow: StoryObj = {
  render: () =>
    grid([
      { name: 'ios overflow', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, width: NARROW }) },
      { name: 'macos overflow', element: bar('glass-bottom-toolbar', { attributes: { platform: 'macos' }, width: NARROW }) },
    ]),
};

/** The overflow menu open. */
export const OverflowOpen: StoryObj = {
  // The open menu takes focus on load and Tab closes it, so the keyboard test is skipped; the browser test covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => {
    const root = grid([
      { name: 'menu open', element: bar('glass-bottom-toolbar', { width: NARROW }), stage: 'min-block-size: 330px; display: flex; align-items: end;' },
    ]);
    void openOverflow(root);
    return root;
  },
};

/** The bar over a declared `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) its glass items are drawn by WebGL. */
export const Webgl: StoryObj = {
  render: () => webglCells([{ name: 'bar over a backdrop', element: bar('glass-bottom-toolbar', { centre: centreItems(2) }) }]),
};

/** A group of items in one glass capsule. */
export const Groups: StoryObj = {
  render: () => grid([{ name: 'ios group', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup(), addButton()] }) }]),
};

/** Content scrolled below the visible area sets the scrolled-under state of the bottom bar. */
export const ScrollUnder: StoryObj = {
  render: () => {
    registerToolbars();
    define(GlassScrollView);
    const view = el('glass-scroll-view', { style: 'inline-size: 402px; block-size: 360px;', 'aria-label': 'Content' });
    for (let index = 1; index <= 30; index += 1) view.append(el('p', { style: 'margin: 0; padding: var(--glass-space-content);' }, `Line ${index}`));
    const toolbar = bar('glass-bottom-toolbar', { attributes: { platform: 'ios', style: 'position: absolute; inset-block-end: 0; inset-inline-start: 0;' }, centre: centreItems(2) });
    (toolbar as HTMLElement & { scrollTarget: Element | null }).scrollTarget = view;
    const stage = el('div', { style: 'position: relative; inline-size: 402px;' });
    stage.append(view, toolbar);
    return grid([{ name: 'scroll-target on a scroll view', element: stage }]);
  },
};

/** The bars under Increase Contrast. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    accessibility('contrast');
    return grid([
      { name: 'ios', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, centre: centreItems(2) }) },
      { name: 'macos', element: bar('glass-bottom-toolbar', { attributes: { platform: 'macos' }, centre: centreItems(2) }) },
    ]);
  },
};

/** The bars under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    accessibility('transparency');
    return grid([
      { name: 'ios', element: bar('glass-bottom-toolbar', { attributes: { platform: 'ios' }, centre: centreItems(2) }) },
      { name: 'macos', element: bar('glass-bottom-toolbar', { attributes: { platform: 'macos' }, centre: centreItems(2) }) },
    ]);
  },
};
