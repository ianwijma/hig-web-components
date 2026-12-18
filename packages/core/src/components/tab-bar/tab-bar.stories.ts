import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerBell, tablerHome, tablerSettings, tablerStar, tablerWifi } from '../../icons/tabler.generated';
import { defaultStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassTabAccessory } from '../tab-accessory/tab-accessory';
import { GlassTabBarItem } from '../tab-bar-item/tab-bar-item';
import { GlassTabBar } from './tab-bar';

const meta: Meta = {
  title: 'Components/Tab bar',
  component: 'glass-tab-bar',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassTabBar);
  define(GlassTabBarItem);
  define(GlassTabAccessory);
  define(GlassScrollView);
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

/** An item with a label and an icon. */
function item(label: string, attributes: Record<string, string | boolean>, icon: typeof tablerHome): HTMLElement {
  const element = el('glass-tab-bar-item', attributes, label);
  (element as HTMLElement & { icon: unknown }).icon = icon;
  return element;
}

/** The four items of the demo bars; `extra` adds attributes to the item with that value. */
function items(extra: Record<string, Record<string, string | boolean>> = {}, links = false): HTMLElement[] {
  const entries: [string, string, typeof tablerHome][] = [
    ['home', 'Home', tablerHome],
    ['wifi', 'Network', tablerWifi],
    ['bell', 'Alerts', tablerBell],
    ['settings', 'Settings', tablerSettings],
  ];
  return entries.map(([value, label, icon]) => item(label, { value, ...(links ? { href: `#${value}` } : {}), ...extra[value] }, icon));
}

/** A mini player for the accessory. */
function accessory(label = 'Now playing'): HTMLElement {
  const element = el('glass-tab-accessory', { label }, undefined, 'accessory');
  element.append(el('span', {}, 'Song title'));
  return element;
}

/** A bar with the given attributes, items and an optional accessory. */
function bar(attributes: Record<string, string | boolean>, children: HTMLElement[] = items(), withAccessory = false): HTMLElement {
  const element = el('glass-tab-bar', { style: WIDTH, 'aria-label': 'Sections', ...attributes });
  element.append(...children);
  if (withAccessory) element.append(accessory());
  return element;
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  for (const cell of cells) {
    // Every bar and accessory on the page has its own name (landmarks of the same kind need distinct names).
    for (const found of [cell.element, ...cell.element.querySelectorAll('glass-tab-bar')]) {
      if (found.localName === 'glass-tab-bar') found.setAttribute('aria-label', `Sections, ${cell.name}`);
    }
    for (const found of cell.element.querySelectorAll('glass-tab-accessory')) found.setAttribute('label', `Now playing, ${cell.name}`);
    const wrapper = el('div');
    wrapper.append(el('div', { style: 'margin-block-end: var(--glass-space-content);' }, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

/** The bars of the contrast and transparency stories: selected, disabled, badges, the compact bar and an accessory, on both platforms. */
function contrastCells(): { name: string; element: HTMLElement }[] {
  const cells: { name: string; element: HTMLElement }[] = [];
  for (const platform of ['ios', 'macos']) {
    cells.push({
      name: `${platform} states`,
      element: bar({ platform, value: 'wifi' }, items({ home: { badge: '3' }, bell: { disabled: true }, settings: { badge: 'New' } })),
    });
    cells.push({ name: `${platform} accessory`, element: bar({ platform }, items(), true) });
    cells.push({ name: `${platform} minimised`, element: bar({ platform, minimised: true }, items(), true) });
  }
  return cells;
}

const stories: ComponentStories = {
  tag: 'glass-tab-bar',
  register,
  args: { activation: 'automatic', minimise: 'never', style: WIDTH, 'aria-label': 'Sections' },
  content:
    '<glass-tab-bar-item value="home">Home</glass-tab-bar-item><glass-tab-bar-item value="search">Search</glass-tab-bar-item><glass-tab-bar-item value="library">Library</glass-tab-bar-item>',
  states: [],
};

/** A bar of three tabs; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  // On the page background like the other stories: the bar is glass, so the label colours depend on what is behind it.
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** Selected (the second tab), disabled, a count badge and a text badge; and right-to-left. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'ios selected, badges', element: bar({ platform: 'ios', value: 'wifi' }, items({ home: { badge: '3' }, settings: { badge: 'New' } })) },
      { name: 'ios disabled', element: bar({ platform: 'ios', value: 'home' }, items({ wifi: { disabled: true }, bell: { disabled: true } })) },
      { name: 'ios RTL', element: bar({ platform: 'ios', dir: 'rtl', value: 'bell' }, items({ home: { badge: '12' } })) },
      { name: 'macos selected, badges', element: bar({ platform: 'macos', value: 'wifi' }, items({ home: { badge: '3' }, settings: { badge: 'New' } })) },
    ]),
};

/** The metrics of each platform: the iOS bar and the macOS sizes, with and without an accessory. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: bar({ platform: 'ios' }) },
      { name: 'macos', element: bar({ platform: 'macos' }) },
      { name: 'ios with accessory', element: bar({ platform: 'ios' }, items(), true) },
      { name: 'macos with accessory', element: bar({ platform: 'macos' }, items(), true) },
    ]),
};

/** Automatic activation (the selection follows the arrow keys) beside manual (the arrow keys move focus, Space or Enter select). */
export const ActivationManual: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'activation automatic (default)', element: bar({ platform: 'ios', activation: 'automatic' }) },
      { name: 'activation manual', element: bar({ platform: 'ios', activation: 'manual' }) },
    ]),
};

/** Links mode: an item with `href` makes the bar a nav of links; the selected one has `aria-current="page"`. Every link is a Tab stop. */
export const LinksMode: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'ios links', element: bar({ platform: 'ios', value: 'home' }, items({}, true)) },
      { name: 'macos links', element: bar({ platform: 'macos', value: 'bell' }, items({}, true)) },
    ]),
};

/** The compact bar (`minimised`): only the selected item as an icon. A static state, on both platforms. */
export const Minimised: StoryObj = {
  render: () =>
    grid([
      { name: 'ios minimised', element: bar({ platform: 'ios', minimised: true, value: 'bell' }) },
      { name: 'macos minimised', element: bar({ platform: 'macos', minimised: true, value: 'bell' }) },
    ]),
};

/** The accessory above the bar, and beside the compact bar (inline) while the bar is minimised. */
export const Accessory: StoryObj = {
  render: () =>
    grid([
      { name: 'ios expanded', element: bar({ platform: 'ios' }, items(), true) },
      { name: 'ios inline (minimised)', element: bar({ platform: 'ios', minimised: true }, items(), true) },
      { name: 'macos expanded', element: bar({ platform: 'macos' }, items(), true) },
      { name: 'macos inline (minimised)', element: bar({ platform: 'macos', minimised: true }, items(), true) },
    ]),
};

/** Minimise on scroll: scroll the content down and the bar shrinks; scroll back up (or tap the compact bar) and it restores. */
export const MinimiseDemo: StoryObj = {
  render: () => {
    register();
    const view = el('glass-scroll-view', { style: 'inline-size: 360px; block-size: 480px;', 'aria-label': 'Content' });
    for (let index = 1; index <= 30; index += 1) view.append(el('p', { style: 'margin: 0; padding: var(--glass-space-content);' }, `Line ${index}`));
    const tabs = bar({ platform: 'ios', minimise: 'scroll-down', style: 'position: absolute; inset-inline: 0; inset-block-end: 0; padding: 8px;' }, items(), true);
    (tabs as HTMLElement & { scrollTarget: Element | null }).scrollTarget = view;
    const stage = el('div', { style: 'position: relative; inline-size: 360px;' });
    stage.append(view, tabs);
    return grid([{ name: 'minimise="scroll-down" in a scroll view', element: stage }]);
  },
};

/** The states under Increase Contrast (a strong line around the bar). */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    return grid(contrastCells());
  },
};

/** The states under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return grid(contrastCells());
  },
};
