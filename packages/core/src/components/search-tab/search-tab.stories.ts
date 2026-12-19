import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerBell, tablerHome, tablerSettings } from '../../icons/tabler.generated';
import { wrapper } from '../../../../../stories/template';
import { GlassSearchField } from '../search-field/search-field';
import { GlassTabBarItem } from '../tab-bar-item/tab-bar-item';
import { GlassTabBar } from '../tab-bar/tab-bar';
import { GlassSearchTab } from './search-tab';

const meta: Meta = {
  title: 'Components/Search tab',
  component: 'glass-search-tab',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassTabBar);
  define(GlassTabBarItem);
  define(GlassSearchTab);
  define(GlassSearchField);
}

const PAGE =
  'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The width of one bar in a story grid. */
const WIDTH = 'inline-size: 360px;';

/** An element with attributes and text. */
function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string, slot?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (slot) element.setAttribute('slot', slot);
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A search tab with its field. `name` makes the accessible names of a page with several bars distinct. */
function searchTab(attributes: Record<string, string | boolean>, name: string, slot: string | undefined = 'search'): HTMLElement {
  const tab = el('glass-search-tab', { value: 'search', ...attributes }, 'Search', slot);
  tab.append(el('glass-search-field', { 'aria-label': `Search, ${name}`, 'clear-label': 'Clear search', placeholder: 'Search' }, undefined, 'field'));
  return tab;
}

/** A bar with three tabs and a search tab. */
function bar(name: string, attributes: Record<string, string | boolean>, search: Record<string, string | boolean> = {}): HTMLElement {
  const element = el('glass-tab-bar', { style: WIDTH, 'aria-label': `Sections, ${name}`, ...attributes });
  for (const [value, label, icon] of [
    ['home', 'Home', tablerHome],
    ['alerts', 'Alerts', tablerBell],
    ['settings', 'Settings', tablerSettings],
  ] as const) {
    const tab = el('glass-tab-bar-item', { value }, label);
    (tab as HTMLElement & { icon: unknown }).icon = icon;
    element.append(tab);
  }
  element.append(searchTab(search, name));
  return element;
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  for (const cell of cells) {
    const wrap = el('div');
    wrap.append(el('div', { style: 'margin-block-end: var(--glass-space-content);' }, cell.name), cell.element);
    root.append(wrap);
  }
  return root;
}

/** The cells of the states and of the accessibility stories: collapsed, expanded and keep-tabs on both platforms. */
function stateCells(): { name: string; element: HTMLElement }[] {
  const cells: { name: string; element: HTMLElement }[] = [];
  for (const platform of ['ios', 'macos']) {
    cells.push({ name: `${platform} collapsed`, element: bar(`${platform} collapsed`, { platform, value: 'alerts' }) });
    cells.push({ name: `${platform} expanded`, element: bar(`${platform} expanded`, { platform, value: 'alerts' }, { expanded: true }) });
    cells.push({ name: `${platform} keep-tabs`, element: bar(`${platform} keep-tabs`, { platform, value: 'alerts' }, { expanded: true, 'keep-tabs': true }) });
  }
  return cells;
}

/** A bar with a search tab; edit the attributes in the controls. Press the search circle to expand it. */
export const Default: StoryObj = {
  args: { expanded: false, 'keep-tabs': false },
  render: (args) => {
    register();
    const page = wrapper();
    page.append(bar('default', { platform: 'ios', value: 'home' }, { expanded: Boolean(args.expanded), 'keep-tabs': Boolean(args['keep-tabs']) }));
    return page;
  },
};

/** Collapsed (the circle at the inline end), expanded (the previous tab as a compact capsule, the field filling the rest) and keep-tabs; a disabled search tab. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () => grid([...stateCells(), { name: 'ios disabled', element: bar('disabled', { platform: 'ios', value: 'home' }, { disabled: true }) }]),
};

/** The metrics of each platform: the circle is as high as the bar. Collapsed and expanded. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios collapsed', element: bar('ios collapsed', { platform: 'ios' }) },
      { name: 'ios expanded', element: bar('ios expanded', { platform: 'ios' }, { expanded: true }) },
      { name: 'macos collapsed', element: bar('macos collapsed', { platform: 'macos' }) },
      { name: 'macos expanded', element: bar('macos expanded', { platform: 'macos' }, { expanded: true }) },
    ]),
};

/** Right-to-left: the circle is at the left, and the compact previous tab sits at the right when it is expanded. */
export const RTL: StoryObj = {
  render: () =>
    grid([
      { name: 'ios collapsed', element: bar('rtl collapsed', { platform: 'ios', dir: 'rtl', value: 'alerts' }) },
      { name: 'ios expanded', element: bar('rtl expanded', { platform: 'ios', dir: 'rtl', value: 'alerts' }, { expanded: true }) },
    ]),
};

/** Reduce Motion: the morph is a fade, so the resting states look the same as with full motion. */
export const ReduceMotion: StoryObj = {
  render: () => {
    register();
    configure({ motion: 'reduced' });
    return grid(stateCells());
  },
};

/** Standalone, outside a tab bar: its own glass circle, which expands in place on a click and collapses on Esc. */
export const Standalone: StoryObj = {
  render: () => {
    register();
    const collapsed = el('div', { style: 'inline-size: 320px;' });
    collapsed.append(searchTab({ platform: 'ios' }, 'standalone collapsed', undefined));
    const open = el('div', { style: 'inline-size: 320px;' });
    open.append(searchTab({ platform: 'ios', expanded: true }, 'standalone expanded', undefined));
    return grid([
      { name: 'collapsed', element: collapsed },
      { name: 'expanded', element: open },
    ]);
  },
};

/** The states under Increase Contrast (a strong line around the capsule and the circle). */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    return grid(stateCells());
  },
};

/** The states under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return grid(stateCells());
  },
};
