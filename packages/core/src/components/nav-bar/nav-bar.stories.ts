import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { defaultStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { WIDE, accessibility, centreItems, el, grid, iconButton, registerToolbars, webglCells, type Cell } from '../../../../../stories/toolbar';
import { define } from '../../define';
import { tablerDots, tablerPencil } from '../../icons/tabler.generated';
import { GlassConfig } from '../config/config';
import { GlassNavBar } from './nav-bar';

const meta: Meta = {
  title: 'Components/Navigation bar',
  id: 'components-nav-bar',
  component: 'glass-nav-bar',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

function register(): void {
  registerToolbars();
  define(GlassNavBar, GlassConfig);
}

const stories: ComponentStories = {
  tag: 'glass-nav-bar',
  register,
  args: { heading: 'Inbox', 'back-button': 'visible', 'large-title': true, 'back-label': 'Back' },
  content: '<glass-button slot="trailing" type="button" variant="glass">Edit</glass-button>',
  states: [],
};

/** A bar with a back button, a title and an action; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  tags: ['focusable'],
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** A bar with two trailing actions, 402 px wide like an iPhone. */
function navBar(attributes: Record<string, string | boolean>, items: HTMLElement[] = [iconButton('Edit', tablerPencil), iconButton('More', tablerDots)]): HTMLElement {
  register();
  for (const item of items) if (!item.hasAttribute('data-centre')) item.setAttribute('slot', 'trailing');
  const { platform, 'glass-level': level = false, ...rest } = attributes;
  const bar = el('glass-nav-bar', { heading: 'Inbox', style: `--glass-nav-bar-inline-size: ${WIDE}px;`, ...rest });
  bar.append(...items);
  if (!platform) return bar;
  // An area, not attributes on the bar: the slotted items follow the platform and the level too.
  const area = el('glass-config', { platform, 'glass-level': level, style: 'display: contents;' });
  area.append(bar);
  return area;
}

/** Cells whose bars sit in a `<section>` each, as in an app: a `<header>` outside one would be the banner of the page. */
function screens(cells: Cell[]): HTMLElement {
  return grid(
    cells.map((cell) => {
      const section = el('section', { 'aria-label': `Screen, ${cell.name}` });
      section.append(cell.element);
      return { ...cell, element: section };
    }),
  );
}

/** Items for the centre of the bar. */
function centre(): HTMLElement[] {
  return centreItems(2).map((item) => {
    item.setAttribute('data-centre', '');
    return item;
  });
}

/** A phone-sized box that scrolls, with a bar and lines in it, scrolled down by `offset` px. */
function screen(offset: number, attributes: Record<string, string | boolean> = {}): HTMLElement {
  const box = el('section', {
    // Its own name per cell, because a landmark name must be unique on the page.
    'aria-label': `Inbox, scrolled ${offset}`,
    tabindex: '0',
    style: `inline-size: ${WIDE}px; block-size: 240px; overflow: auto; background: var(--glass-color-background);`,
  });
  box.append(navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true, ...attributes }));
  // The lines start below the title block, so a collapsed bar has empty space behind its title in the picture.
  for (let index = 1; index <= 12; index += 1) box.append(el('p', { style: 'margin: 0; padding: var(--glass-space-content);' }, `Line ${index}`));
  requestAnimationFrame(() => box.scrollTo({ top: offset, behavior: 'instant' }));
  return box;
}

/** The title in the bar and large, with and without a back button, a long title, centre items, on both platforms and right to left. */
export const States: StoryObj = {
  render: () =>
    screens([
      { name: 'ios', element: navBar({ platform: 'ios' }) },
      { name: 'ios back button', element: navBar({ platform: 'ios', 'back-button': 'visible' }) },
      { name: 'ios long title', element: navBar({ platform: 'ios', 'back-button': 'visible', heading: 'A title that is much too long for this bar' }) },
      { name: 'ios large title', element: navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true }) },
      { name: 'ios large title, centre items', element: navBar({ platform: 'ios', 'large-title': true }, centre()) },
      { name: 'ios large title RTL', element: navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true, dir: 'rtl' }) },
      { name: 'macos back button', element: navBar({ platform: 'macos', 'back-button': 'visible' }) },
      { name: 'macos RTL', element: navBar({ platform: 'macos', 'back-button': 'visible', dir: 'rtl' }) },
    ]),
};

/** iOS: 54 high, 105 with a large title. macOS: 44 high, no large title. */
export const Sizes: StoryObj = {
  render: () =>
    screens([
      { name: 'ios', element: navBar({ platform: 'ios', 'back-button': 'visible' }) },
      { name: 'ios large title', element: navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true }) },
      { name: 'macos', element: navBar({ platform: 'macos', 'back-button': 'visible' }) },
      { name: 'macos large title (not used on macOS)', element: navBar({ platform: 'macos', 'back-button': 'visible', 'large-title': true }) },
    ]),
};

/** The large title at the top, half way, and collapsed into the bar. Scroll the boxes. */
export const LargeTitleCollapse: StoryObj = {
  render: () =>
    grid([
      { name: 'at the top', element: screen(0) },
      { name: 'half way', element: screen(22) },
      { name: 'collapsed', element: screen(68) },
    ]),
};

/** One bar per glass level of the items (`frosted thick regular thin clear`). */
export const GlassLevels: StoryObj = {
  render: () =>
    screens(GLASS_LEVELS.map((level) => ({ name: `glass level ${level}`, element: navBar({ platform: 'ios', 'back-button': 'visible', 'glass-level': level }) }))),
};

/** The bar over a declared `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) its glass items are drawn by WebGL. */
export const Webgl: StoryObj = {
  render: () => {
    register();
    return webglCells([{ name: 'bar over a backdrop', element: navBar({ 'back-button': 'visible', 'large-title': true }) }]);
  },
};

/** The bars under Increase Contrast (a strong line around the glass items). */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    accessibility('contrast');
    return screens([
      { name: 'ios', element: navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true }) },
      { name: 'macos', element: navBar({ platform: 'macos', 'back-button': 'visible' }) },
    ]);
  },
};

/** The bars under Reduce Transparency (the glass items are opaque). */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    accessibility('transparency');
    return screens([
      { name: 'ios', element: navBar({ platform: 'ios', 'back-button': 'visible', 'large-title': true }) },
      { name: 'macos', element: navBar({ platform: 'macos', 'back-button': 'visible' }) },
    ]);
  },
};
