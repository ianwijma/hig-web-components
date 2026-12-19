// Storybook only. Never import this from `packages/*/src`.
// Builds the cells of the toolbar stories (toolbar, bottom toolbar, window toolbar and toolbar group): a bar with icon buttons
// over flat colour bands (the bar is transparent, so the glass items are what shows), laid out in a labelled grid.
import { configure } from '../packages/core/src/config/store';
import { define } from '../packages/core/src/define';
import { GlassBackdrop } from '../packages/core/src/components/backdrop/backdrop';
import { registerRenderer } from '../packages/core/src/glass/registry';
import { webglRenderer } from '../packages/core/src/glass/renderer-webgl';
import { GlassBottomToolbar } from '../packages/core/src/components/bottom-toolbar/bottom-toolbar';
import { GlassButton } from '../packages/core/src/components/button/button';
import { GlassIconButton } from '../packages/core/src/components/icon-button/icon-button';
import { GlassScrollView } from '../packages/core/src/components/scroll-view/scroll-view';
import { GlassToolbar } from '../packages/core/src/components/toolbar/toolbar';
import { GlassToolbarGroup } from '../packages/core/src/components/toolbar-group/toolbar-group';
import { GlassWindowToolbar } from '../packages/core/src/components/window-toolbar/window-toolbar';
import {
  tablerArrowLeft,
  tablerBold,
  tablerItalic,
  tablerLayoutSidebar,
  tablerPencil,
  tablerPhoto,
  tablerPlus,
  tablerSend,
  tablerShare,
  tablerTrash,
  tablerUnderline,
} from '../packages/core/src/icons/tabler.generated';
import type { TablerIconData } from '../packages/core/src/icons/types';
import { BAND_BACKGROUND } from './glass-page';

/** Registers every element the stories use. The bars register the button, the icon and the menu themselves (G26-e). */
export function registerToolbars(): void {
  define(GlassToolbar, GlassBottomToolbar, GlassWindowToolbar, GlassToolbarGroup, GlassButton, GlassIconButton, GlassScrollView);
}

/** The page around the cells: a background and the footnote text. */
export const PAGE =
  'display: grid; grid-template-columns: max-content; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';

/** The width of an iPhone bar. */
export const WIDE = 402;
/** A width where the centre items of the demo bars do not fit. */
export const NARROW = 270;

/** An element with attributes and text. */
export function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string, slot?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (slot) element.setAttribute('slot', slot);
  if (text !== undefined) element.textContent = text;
  return element;
}

/** An icon button. */
export function iconButton(label: string, icon: TablerIconData, attributes: Record<string, string | boolean> = {}, slot?: string): HTMLElement {
  const button = el('glass-icon-button', { variant: 'glass', label, ...attributes }, undefined, slot);
  (button as HTMLElement & { icon: unknown }).icon = icon;
  return button;
}

/** The text style group: three glass buttons in one capsule. */
export function styleGroup(attributes: Record<string, string | boolean> = {}): HTMLElement {
  const group = el('glass-toolbar-group', { label: 'Text style', ...attributes });
  group.append(iconButton('Bold', tablerBold), iconButton('Italic', tablerItalic), iconButton('Underline', tablerUnderline));
  return group;
}

/** The centre items of the demo bars: a group and four icon buttons (`count` limits how many). */
export function centreItems(count = 5): HTMLElement[] {
  const all = [
    styleGroup(),
    iconButton('Photo', tablerPhoto),
    iconButton('Pencil', tablerPencil),
    iconButton('Share', tablerShare),
    iconButton('Delete', tablerTrash),
  ];
  return all.slice(0, count);
}

/** Options of a demo bar. */
export interface BarOptions {
  /** Attributes of the bar. */
  attributes?: Record<string, string | boolean>;
  /** The title text; none when `undefined`. */
  title?: string;
  /** The centre items. */
  centre?: HTMLElement[];
  /** Leading and trailing items. Default: a back button and a send button. */
  leading?: HTMLElement[];
  trailing?: HTMLElement[];
  /** Width in px. Default 402. */
  width?: number;
}

/** A bar of the given tag with leading, centre and trailing items and a title. */
export function bar(tag: string, options: BarOptions = {}): HTMLElement {
  const { attributes = {}, title, centre = centreItems(), width = WIDE } = options;
  const leading = options.leading ?? [iconButton('Back', tablerArrowLeft, {}, 'leading')];
  const trailing = options.trailing ?? [iconButton('Send', tablerSend, { variant: 'glass-prominent' }, 'trailing')];
  const element = el(tag, { 'aria-label': 'Document', style: `--glass-${tag.replace('glass-', '')}-inline-size: ${width}px;`, ...attributes });
  for (const item of leading) {
    item.setAttribute('slot', 'leading');
    element.append(item);
  }
  if (title !== undefined) element.append(el('span', {}, title, 'title'));
  element.append(...centre);
  for (const item of trailing) {
    item.setAttribute('slot', 'trailing');
    element.append(item);
  }
  return element;
}

/** A sidebar toggle for the window toolbar. */
export function sidebarToggle(): HTMLElement {
  return iconButton('Sidebar', tablerLayoutSidebar, {}, 'leading');
}

/** A plus button. */
export function addButton(): HTMLElement {
  return iconButton('Add', tablerPlus);
}

/** One labelled cell of a story grid. */
export interface Cell {
  name: string;
  element: HTMLElement;
  /** Extra style of the stage (for example `direction: rtl`). */
  stage?: string;
}

/** A labelled grid of cells. Every bar gets its own name (landmarks of one kind need distinct names). */
export function grid(cells: Cell[]): HTMLElement {
  registerToolbars();
  const root = el('div', { style: PAGE });
  for (const cell of cells) {
    for (const found of [cell.element, ...cell.element.querySelectorAll('glass-toolbar, glass-bottom-toolbar, glass-window-toolbar')]) {
      if (found.localName.endsWith('toolbar')) found.setAttribute('aria-label', `Document, ${cell.name}`);
    }
    for (const found of cell.element.querySelectorAll('glass-toolbar-group')) found.setAttribute('label', `Text style, ${cell.name}`);
    const wrapper = el('div');
    const stage = el('div', { style: `${BAND_BACKGROUND} padding-block: var(--glass-space-content); ${cell.stage ?? ''}` });
    stage.append(cell.element);
    wrapper.append(el('div', { style: 'margin-block-end: var(--glass-space-content);' }, cell.name), stage);
    root.append(wrapper);
  }
  return root;
}

/** The gradient `glass-backdrop` declares behind the bars of the WebGL stories. */
const BACKDROP_GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';

/**
 * Puts the cells in a `glass-backdrop`: the glass items of the bars are drawn by the WebGL renderer when the toolbar `renderer` is
 * `webgl` (without a declared backdrop they use CSS). The renderer registers when the story asks for it, never on import.
 */
export function webglCells(cells: Cell[]): HTMLElement {
  define(GlassBackdrop);
  registerRenderer(webglRenderer);
  const backdrop = el('glass-backdrop', { gradient: BACKDROP_GRADIENT });
  backdrop.append(grid(cells));
  return backdrop;
}

/** Waits for the bar to have laid out its overflow, then opens its overflow menu. */
export async function openOverflow(root: HTMLElement): Promise<void> {
  const bars = [...root.querySelectorAll('glass-toolbar, glass-bottom-toolbar, glass-window-toolbar')] as (HTMLElement & { updateComplete: Promise<unknown> })[];
  for (const element of bars) await element.updateComplete;
  // The overflow is laid out in a microtask after the first render and once the bars are in the page.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const frame = (): Promise<unknown> => new Promise((resolve) => requestAnimationFrame(resolve));
  for (const element of bars) {
    const button = element.shadowRoot?.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>('.overflow');
    if (!button) continue;
    // The bar measures its items once they have upgraded and laid out in a frame of its own, so a slow page shows the button later:
    // wait for it (at most about two seconds of frames) instead of clicking a button that is not shown yet.
    for (let frames = 0; button.hidden && frames < 120; frames++) await frame();
    if (button.hidden) continue;
    await button.updateComplete;
    button.click();
  }
}

/** Sets the accessibility modes of the contrast and transparency stories. */
export function accessibility(mode: 'contrast' | 'transparency'): void {
  registerToolbars();
  configure(mode === 'contrast' ? { contrast: 'more' } : { transparency: 'reduced' });
}
