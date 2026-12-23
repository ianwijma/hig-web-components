import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, type ComponentStories } from '../../../../../stories/template';
import { GlassButton } from '../button/button';
import { GlassCollectionItem } from '../collection-item/collection-item';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassCollection } from './collection';

const meta: Meta = {
  title: 'Components/Collection',
  component: 'glass-collection',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassButton);
  define(GlassCollection);
  define(GlassCollectionItem);
  define(GlassScrollView);
}

const PAGE =
  'display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, max-content)); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The width of one collection in a story grid. */
const WIDTH = 'inline-size: 300px;';

/** An element with attributes and text. */
function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A "photo": a gradient tile with a caption, so the stories need no image files. */
function photo(index: number, attributes: Record<string, string | boolean> = {}): HTMLElement {
  const item = el('glass-collection-item', { value: `photo-${index + 1}`, ...attributes });
  const tile = el('div', { style: `aspect-ratio: 1; border-radius: inherit; background: linear-gradient(135deg, hsl(${(index * 47) % 360} 70% 60%), hsl(${(index * 47 + 60) % 360} 70% 40%));` });
  tile.setAttribute('role', 'img');
  tile.setAttribute('aria-label', `Photo ${index + 1}`);
  item.append(tile);
  return item;
}

/** A collection with the given attributes and `count` photos. `selected` lists the photos that start selected. */
function collection(attributes: Record<string, string | boolean>, count = 8, selected: number[] = [], itemAttributes: (index: number) => Record<string, string | boolean> = () => ({})): HTMLElement {
  const element = el('glass-collection', { style: WIDTH, label: 'Photos', ...attributes });
  for (let index = 0; index < count; index += 1) element.append(photo(index, { ...(selected.includes(index) ? { selected: true } : {}), ...itemAttributes(index) }));
  return element;
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[], options: { longList?: boolean } = {}): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  // Items skip their paint while they are off screen (`content-visibility: auto`). A full page screenshot would show the
  // items below the first screen as empty boxes, so these short story collections draw all their items.
  if (!options.longList) root.append(el('style', {}, 'glass-collection-item { content-visibility: visible; }'));
  for (const cell of cells) {
    const wrapper = el('div');
    wrapper.append(el('div', {}, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

const stories: ComponentStories = {
  tag: 'glass-collection',
  register,
  args: { layout: 'grid', selection: 'none', label: 'Photos', style: WIDTH },
  content: Array.from({ length: 8 }, (_, index) => `<glass-collection-item value="${index}"><div role="img" aria-label="Photo ${index + 1}" style="aspect-ratio: 1; border-radius: inherit; background: hsl(${index * 47} 70% 50%)"></div></glass-collection-item>`).join(''),
  states: [],
};

/** A photo grid; edit the attributes in the controls. */
export const Default = defaultStory(stories);

/** The two layouts: a grid that wraps, and one row that scrolls inline in a scroll view. */
export const Layouts: StoryObj = {
  render: () => grid([
    { name: 'grid', element: collection({ layout: 'grid', platform: 'ios' }, 9) },
    { name: 'row', element: collection({ layout: 'row', platform: 'ios' }, 9) },
  ]),
};

/** Selection none, single and multiple on both platforms: a checkmark badge on iOS, an accent highlight on macOS. */
export const Selection: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const cells: { name: string; element: HTMLElement }[] = [];
    for (const platform of ['ios', 'macos']) {
      cells.push({ name: `${platform} none`, element: collection({ platform, selection: 'none' }, 6) });
      cells.push({ name: `${platform} single`, element: collection({ platform, selection: 'single' }, 6, [1]) });
      cells.push({ name: `${platform} multiple`, element: collection({ platform, selection: 'multiple' }, 6, [0, 4]) });
    }
    return grid(cells);
  },
};

/** In a form: the selected values are submitted with the name of the collection. Submit shows the FormData. */
export const InAForm: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const form = el('form', { style: PAGE }) as HTMLFormElement;
    const output = el('output', { style: 'display: block; grid-column: 1 / -1;' }, 'FormData: (not submitted)');
    form.append(
      collection({ selection: 'multiple', name: 'photos', required: true, label: 'Choose photos' }, 6, [2]),
      el('glass-button', { type: 'submit', variant: 'glass' }, 'Submit'),
      el('glass-button', { type: 'reset', variant: 'glass' }, 'Reset'),
      output,
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      output.textContent = `FormData: ${JSON.stringify([...new FormData(form).entries()])}`;
    });
    return form;
  },
};

/** A collection of `count` photos that logs every `glass-reorder` into a line of text under it. */
function reorderDemo(name: string, attributes: Record<string, string | boolean>, count = 6, itemAttributes: (index: number) => Record<string, string | boolean> = () => ({})): { name: string; element: HTMLElement } {
  const wrapper = el('div');
  const target = collection({ reorderable: true, ...attributes }, count, [], itemAttributes);
  const log = el('div', { style: 'min-block-size: 2lh; opacity: 0.7;' }, 'glass-reorder: (move an item)');
  target.addEventListener('glass-reorder', (event) => {
    const { item, from, to, keyboard } = (event as CustomEvent<{ item: HTMLElement; from: number; to: number; keyboard: boolean }>).detail;
    log.textContent = `glass-reorder: ${item.getAttribute('value')} from ${from} to ${to}${keyboard ? ' (keyboard)' : ''}`;
  });
  wrapper.append(target, log);
  return { name, element: wrapper };
}

/**
 * Reorder (`reorderable`): the menu on the "more" button (the main way), the Alt (Option) + arrow shortcut (Home and End go to the
 * ends), a pointer drag (a mouse after 3 px, a finger after a long press), and native drag and drop for items the app marks
 * `draggable`. `more-button` is `automatic` (on hover or focus, always on touch), `always` or `none` (the shortcut still works).
 */
export const Reorder: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const cells = [
      reorderDemo('menu: the more button (always)', { platform: 'ios', 'more-button': 'always' }),
      reorderDemo('menu on macOS', { platform: 'macos', 'more-button': 'always' }),
      reorderDemo('more-button automatic: hover or focus an item', { platform: 'ios', 'more-button': 'automatic' }),
      reorderDemo('more-button none: focus an item, then Alt+Arrow, Alt+Home, Alt+End', { platform: 'ios', 'more-button': 'none' }),
      reorderDemo('drag: a mouse after 3 px, a finger after a long press', { platform: 'macos', 'more-button': 'none' }),
      reorderDemo('native drag and drop: items 2 and 4 are draggable', { platform: 'ios', 'more-button': 'none' }, 6, (index): Record<string, string | boolean> => (index === 1 || index === 3 ? { draggable: 'true' } : {})),
      reorderDemo('right to left', { platform: 'ios', dir: 'rtl', 'more-button': 'always' }),
      reorderDemo('row layout', { platform: 'ios', layout: 'row', 'more-button': 'always' }, 9),
    ];
    return grid(cells);
  },
};

/** The size: the number of columns (`--glass-collection-columns`) and the minimum size of an item (`--glass-collection-item-min-size`). */
export const Sizes: StoryObj = {
  render: () => grid([
    { name: 'min size 64px', element: collection({ platform: 'ios', style: `${WIDTH} --glass-collection-item-min-size: 64px;` }, 10) },
    { name: 'min size 128px', element: collection({ platform: 'ios', style: `${WIDTH} --glass-collection-item-min-size: 128px;` }, 10) },
    { name: '3 columns', element: collection({ platform: 'macos', style: `${WIDTH} --glass-collection-columns: 3;` }, 10) },
    { name: 'gap 24px', element: collection({ platform: 'macos', style: `${WIDTH} --glass-collection-gap: 24px;` }, 10) },
  ]),
};

/** The second and the fourth item are disabled. */
function disabledItems(index: number): Record<string, string | boolean> {
  return index === 1 || index === 3 ? { disabled: true } : {};
}

/** States: a disabled item, a disabled collection, right-to-left on both platforms, and a required empty collection. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () => grid([
    { name: 'ios disabled items', element: collection({ platform: 'ios', selection: 'multiple' }, 6, [0, 1], disabledItems) },
    { name: 'macos disabled items', element: collection({ platform: 'macos', selection: 'multiple' }, 6, [0, 1], disabledItems) },
    { name: 'ios disabled collection', element: collection({ platform: 'ios', selection: 'single', disabled: true }, 6, [2]) },
    { name: 'ios RTL', element: collection({ platform: 'ios', dir: 'rtl', selection: 'multiple' }, 6, [0, 4]) },
    { name: 'macos RTL', element: collection({ platform: 'macos', dir: 'rtl', selection: 'multiple' }, 6, [0, 4]) },
    { name: 'ios required', element: collection({ platform: 'ios', selection: 'single', required: true }, 6) },
  ]),
};

/** A long collection in a scroll view. Items skip their layout and paint while they are off screen. */
export const LongCollection: StoryObj = {
  render: () => {
    register();
    const view = el('glass-scroll-view', { style: 'inline-size: 320px; block-size: 360px;', 'aria-label': 'Photos' });
    view.append(collection({ platform: 'macos', selection: 'multiple', style: '' }, 120));
    return grid([{ name: '120 items in a scroll view', element: view }], { longList: true });
  },
};

/** The Selection grid under Increase Contrast. */
export const AccessibilityIncreaseContrast: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    configure({ contrast: 'more' });
    return grid([
      { name: 'ios multiple', element: collection({ platform: 'ios', selection: 'multiple' }, 6, [0, 4]) },
      { name: 'macos multiple', element: collection({ platform: 'macos', selection: 'multiple' }, 6, [0, 4]) },
    ]);
  },
};

/** The Selection grid under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return grid([
      { name: 'ios multiple', element: collection({ platform: 'ios', selection: 'multiple' }, 6, [0, 4]) },
      { name: 'macos multiple', element: collection({ platform: 'macos', selection: 'multiple' }, 6, [0, 4]) },
    ]);
  },
};

/** Reduce Motion: a button adds an item and another removes one; both fade without scaling. */
export const AccessibilityReduceMotion: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const target = collection({ platform: 'ios', selection: 'multiple', motion: 'reduced' }, 5) as GlassCollection;
    let next = 5;
    const add = el('glass-button', { type: 'button', variant: 'glass' }, 'Add item');
    add.addEventListener('click', () => target.append(photo(next++)));
    const remove = el('glass-button', { type: 'button', variant: 'glass' }, 'Remove last item');
    remove.addEventListener('click', () => {
      const last = target.lastElementChild;
      if (last instanceof GlassCollectionItem) void target.removeItem(last);
    });
    const root = grid([{ name: 'reduced motion', element: target }]);
    root.append(add, remove);
    return root;
  },
};
