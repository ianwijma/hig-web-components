import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerBell, tablerHome, tablerSettings, tablerStar, tablerWifi } from '../../icons/tabler.generated';
import { defaultStory, type ComponentStories } from '../../../../../stories/template';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassListRow } from '../list-row/list-row';
import { GlassListSection } from '../list-section/list-section';
import { GlassList } from './list';

const meta: Meta = {
  title: 'Components/List',
  component: 'glass-list',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassList);
  define(GlassListSection);
  define(GlassListRow);
  define(GlassScrollView);
  define(GlassTablerIcon);
}

const PAGE =
  'display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The width of one list in a story grid. */
const WIDTH = 'inline-size: 280px;';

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

/** A row; `subtitle`, `trailing` and `icon` fill the slots. */
function row(
  title: string,
  attributes: Record<string, string | boolean> = {},
  parts: { subtitle?: string; trailing?: string; icon?: typeof tablerHome } = {},
): HTMLElement {
  const item = el('glass-list-row', attributes, title);
  if (parts.icon) {
    const icon = el('glass-tabler-icon', {}, undefined, 'leading');
    (icon as HTMLElement & { icon: unknown }).icon = parts.icon;
    item.prepend(icon);
  }
  if (parts.subtitle) item.append(el('span', {}, parts.subtitle, 'subtitle'));
  if (parts.trailing) item.append(el('span', {}, parts.trailing, 'trailing'));
  return item;
}

/** A section with a header, rows and an optional footer. */
function section(header: string, rows: HTMLElement[], footer?: string): HTMLElement {
  const group = el('glass-list-section');
  group.append(el('span', {}, header, 'header'), ...rows);
  if (footer) group.append(el('span', {}, footer, 'footer'));
  return group;
}

/** A list with the given attributes and children. */
function list(attributes: Record<string, string | boolean>, children: HTMLElement[]): HTMLElement {
  const element = el('glass-list', { style: WIDTH, 'aria-label': 'Settings', ...attributes });
  element.append(...children);
  return element;
}

/** The settings rows used by the style and state stories. */
function settingsRows(): HTMLElement[] {
  return [
    section('Connections', [
      row('Wi-Fi', { accessory: 'disclosure' }, { icon: tablerWifi, trailing: 'Home' }),
      row('Notifications', { accessory: 'disclosure' }, { icon: tablerBell, subtitle: 'Banners, sounds' }),
    ]),
    section(
      'General',
      [row('Home', {}, { icon: tablerHome }), row('Favourites', {}, { icon: tablerStar }), row('Settings', { accessory: 'detail' }, { icon: tablerSettings })],
      'Changes apply to all devices.',
    ),
  ];
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[], options: { longList?: boolean } = {}): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  // Rows skip their paint while they are off screen (`content-visibility: auto`). A full page screenshot would show the
  // rows below the first screen as empty boxes, so these short story lists draw all their rows. The long list keeps the default.
  if (!options.longList) root.append(el('style', {}, 'glass-list-row { content-visibility: visible; }'));
  for (const cell of cells) {
    const wrapper = el('div');
    wrapper.append(el('div', {}, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

/** The three variants on iOS and macOS (`automatic` is `inset-grouped` on iOS and `plain` on macOS). */
function styleCells(): { name: string; element: HTMLElement }[] {
  const cells: { name: string; element: HTMLElement }[] = [];
  for (const platform of ['ios', 'macos']) {
    for (const variant of ['plain', 'grouped', 'inset-grouped']) {
      cells.push({ name: `${platform} ${variant}`, element: list({ platform, variant }, settingsRows()) });
    }
  }
  cells.push({ name: 'ios automatic', element: list({ platform: 'ios', variant: 'automatic' }, settingsRows()) });
  cells.push({ name: 'macos automatic', element: list({ platform: 'macos', variant: 'automatic' }, settingsRows()) });
  return cells;
}

const stories: ComponentStories = {
  tag: 'glass-list',
  register,
  args: { variant: 'automatic', selection: 'none', style: WIDTH, 'aria-label': 'Fruit' },
  content:
    '<glass-list-row accessory="disclosure">Apple</glass-list-row><glass-list-row accessory="disclosure">Banana</glass-list-row><glass-list-row accessory="disclosure">Cherry</glass-list-row>',
  states: [],
};

/** A list with the platform style (`automatic`); edit the attributes in the controls. */
export const Default = defaultStory(stories);

/** Every variant on iOS and macOS, plus `automatic` (the platform default). Headers, footers, icons, details and accessories. */
export const Styles: StoryObj = { render: () => grid(styleCells()) };

/** The metrics of each platform: iOS and macOS rows by the three variants, with plain rows and one section. */
export const Sizes: StoryObj = {
  render: () => {
    const cells: { name: string; element: HTMLElement }[] = [];
    for (const platform of ['ios', 'macos']) {
      for (const variant of ['plain', 'grouped', 'inset-grouped']) {
        cells.push({
          name: `${platform} ${variant}`,
          element: list({ platform, variant }, [section('Fruit', [row('Apple'), row('Banana'), row('Cherry', { accessory: 'disclosure' })])]),
        });
      }
    }
    return grid(cells);
  },
};

/** Single and multiple selection on both platforms: a checkmark on iOS, an accent highlight on macOS. */
export const Selection: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const fruit = (selected: string[]): HTMLElement[] => [
      section(
        'Fruit',
        ['Apple', 'Banana', 'Cherry', 'Date'].map((name) => row(name, { value: name.toLowerCase(), selected: selected.includes(name.toLowerCase()) })),
      ),
    ];
    const cells: { name: string; element: HTMLElement }[] = [];
    for (const platform of ['ios', 'macos']) {
      cells.push({ name: `${platform} single`, element: list({ platform, selection: 'single', variant: 'inset-grouped' }, fruit(['banana'])) });
      cells.push({ name: `${platform} multiple`, element: list({ platform, selection: 'multiple', variant: 'inset-grouped' }, fruit(['apple', 'cherry'])) });
      cells.push({ name: `${platform} plain single`, element: list({ platform, selection: 'single', variant: 'plain' }, fruit(['date'])) });
    }
    return grid(cells);
  },
};

/** A selected row with a subtitle and a trailing detail: white on the accent on macOS (contrast exception S13-i, S13-p), the checkmark on iOS. */
export const SelectionText: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const rows = (): HTMLElement[] => [
      section('Networks', [
        row('Home', { value: 'home', selected: true }, { subtitle: 'Connected', trailing: 'Strong' }),
        row('Office', { value: 'office' }, { subtitle: 'Saved', trailing: 'Weak' }),
      ]),
    ];
    return grid([
      { name: 'macos single', element: list({ platform: 'macos', selection: 'single', variant: 'plain' }, rows()) },
      { name: 'macos multiple', element: list({ platform: 'macos', selection: 'multiple', variant: 'plain' }, rows()) },
      { name: 'ios single', element: list({ platform: 'ios', selection: 'single', variant: 'inset-grouped' }, rows()) },
    ]);
  },
};

/** Row parts: leading icon, subtitle, trailing detail and each accessory. The detail button needs a list without selection (S13-j). */
export const Rows: StoryObj = {
  render: () => {
    const rows = (): HTMLElement[] => [
      row('Title only'),
      row('With subtitle', {}, { subtitle: 'A second line' }),
      row('With icon', {}, { icon: tablerHome }),
      row('With detail', {}, { trailing: 'Value' }),
      row('Disclosure', { accessory: 'disclosure' }),
      row('Checkmark', { accessory: 'checkmark' }),
      row('Detail button', { accessory: 'detail' }),
      row('Everything', { accessory: 'disclosure' }, { icon: tablerStar, subtitle: 'Subtitle', trailing: 'Value' }),
    ];
    return grid([
      { name: 'ios', element: list({ platform: 'ios', variant: 'inset-grouped' }, rows()) },
      { name: 'macos', element: list({ platform: 'macos', variant: 'plain' }, rows()) },
    ]);
  },
};

/** One thousand rows in a scroll view. Plain headers stick to the top; rows render only when near the viewport. */
export const LongList: StoryObj = {
  render: () => {
    register();
    const groups: HTMLElement[] = [];
    for (let groupIndex = 0; groupIndex < 10; groupIndex += 1) {
      const rows: HTMLElement[] = [];
      for (let index = 0; index < 100; index += 1) rows.push(row(`Row ${groupIndex * 100 + index + 1}`, { value: String(groupIndex * 100 + index) }));
      groups.push(section(`Group ${groupIndex + 1}`, rows));
    }
    const view = el('glass-scroll-view', { style: 'inline-size: 280px; block-size: 360px;' });
    view.append(list({ platform: 'macos', variant: 'plain', selection: 'single', style: '' }, groups));
    return grid([{ name: '1000 rows in a scroll view', element: view }], { longList: true });
  },
};

/** States: a disabled row, a disabled list, right-to-left, and a required empty list. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () => {
    const rows = (): HTMLElement[] => [
      section('Options', [
        row('Enabled', { value: 'a', accessory: 'disclosure' }),
        row('Selected', { value: 'b', selected: true }),
        row('Disabled', { value: 'c', disabled: true }),
        row('Disabled selected', { value: 'd', disabled: true, selected: true }),
      ]),
    ];
    return grid([
      { name: 'ios disabled row', element: list({ platform: 'ios', selection: 'multiple', variant: 'inset-grouped' }, rows()) },
      { name: 'macos disabled row', element: list({ platform: 'macos', selection: 'multiple', variant: 'inset-grouped' }, rows()) },
      { name: 'ios RTL', element: list({ platform: 'ios', dir: 'rtl', variant: 'inset-grouped' }, settingsRows()) },
      { name: 'macos RTL', element: list({ platform: 'macos', dir: 'rtl', variant: 'plain' }, settingsRows()) },
      { name: 'ios list disabled', element: list({ platform: 'ios', selection: 'single', disabled: true, variant: 'inset-grouped' }, rows()) },
      { name: 'ios required', element: list({ platform: 'ios', selection: 'single', required: true, variant: 'inset-grouped' }, rows()) },
    ]);
  },
};

/** The Styles grid under Increase Contrast (stronger separators and box borders). */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    return grid(styleCells());
  },
};

/** The Styles grid under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return grid(styleCells());
  },
};
