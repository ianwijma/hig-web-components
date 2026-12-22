import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { tablerArchive, tablerFlag } from '../../icons/tabler';
import { GlassList } from '../list/list';
import { GlassListRow } from '../list-row/list-row';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassSwipeActions } from './swipe-actions';

const meta: Meta = {
  title: 'Components/Swipe actions',
  component: 'glass-swipe-actions',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassList);
  define(GlassListRow);
  define(GlassSwipeActions);
  define(GlassTablerIcon);
}

const PAGE =
  'display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, max-content)); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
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

interface Cell {
  name: string;
  /** Attributes of the `glass-swipe-actions`. */
  swipe?: Record<string, string | boolean>;
  /** Attributes of the list (platform, direction). */
  list?: Record<string, string | boolean>;
  /** Attributes of the row. */
  row?: Record<string, string | boolean>;
  /** Hold a drag of the row after it rendered: positive is towards the leading side (a fraction of the row width). */
  drag?: number;
  /** The text of the cell: English (default) or Arabic, for the right-to-left cells. */
  copy?: 'en' | 'ar';
  /** Native `<button>` actions with an icon above the label (a `glass-button` cannot stack an icon over its label). */
  native?: boolean;
  /** Focus the outermost action of the open side, as the keyboard does (shows the focus ring). */
  focus?: boolean;
  /** Hold a pointer press on the outermost action of the open side (shows the pressed look). */
  press?: boolean;
}

/** The words of a cell. The Arabic ones are real copy: an inbox message with Unread, Delete and Flag. */
const COPY = {
  en: { list: 'Inbox', actions: 'Message actions', row: 'Inbox message', other: 'Another message', unread: 'Unread', remove: 'Delete', flag: 'Flag', archive: 'Archive' },
  ar: { list: 'البريد الوارد', actions: 'إجراءات الرسالة', row: 'رسالة واردة', other: 'رسالة أخرى', unread: 'غير مقروء', remove: 'حذف', flag: 'تمييز', archive: 'أرشفة' },
};

/** A native action: an icon above the label, filled by the styles of the swipe actions. */
function nativeAction(label: string, slot: string, icon: typeof tablerArchive): HTMLElement {
  const button = el('button', { type: 'button' }, undefined, slot);
  const glyph = el('glass-tabler-icon', { 'text-style': 'title-3' });
  (glyph as GlassTablerIcon).icon = icon;
  button.append(glyph, el('span', {}, label));
  return button;
}

/** A list of two rows; the first has actions on both sides: Unread (leading), Delete and Flag (trailing, Delete outermost). */
function swipeList(cell: Cell, deferOpen: boolean): HTMLElement {
  const words = COPY[cell.copy ?? 'en'];
  const lang: Record<string, string> = cell.copy === 'ar' ? { lang: 'ar' } : {};
  const list = el('glass-list', { style: WIDTH, 'aria-label': words.list, variant: 'plain', ...lang, ...cell.list });
  const { open, ...rest } = cell.swipe ?? {};
  // A held drag sends a pointerdown that the document sees: an open row elsewhere on the page would close ("a press outside closes").
  // So when the story holds drags, the open rows are opened after them (`show()`, see `grid`).
  const swipe = el('glass-swipe-actions', { slot: 'swipe-actions', label: words.actions, ...(deferOpen ? rest : cell.swipe) });
  if (deferOpen && open) swipe.dataset.openAfter = String(open);
  const platform = cell.list?.platform;
  const own: Record<string, string> = platform ? { platform: String(platform) } : {};
  if (cell.native) {
    swipe.append(nativeAction(words.archive, 'leading', tablerArchive), nativeAction(words.flag, 'trailing', tablerFlag));
  } else {
    swipe.append(
      el('glass-button', { ...own, type: 'button' }, words.unread, 'leading'),
      el('glass-button', { ...own, type: 'button', 'button-role': 'destructive' }, words.remove, 'trailing'),
      el('glass-button', { ...own, type: 'button' }, words.flag, 'trailing'),
    );
  }
  const first = el('glass-list-row', cell.row ?? {}, words.row);
  first.append(swipe);
  list.append(first, el('glass-list-row', {}, words.other));
  return list;
}

/** Holds a drag of the row, with synthetic pointer events, so a static snapshot shows a swipe in progress. */
async function hold(row: HTMLElement, fraction: number): Promise<void> {
  await customElements.whenDefined('glass-swipe-actions');
  const swipe = row.querySelector<GlassSwipeActions>('glass-swipe-actions');
  await swipe?.updateComplete;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const box = row.getBoundingClientRect();
  const rtl = getComputedStyle(row).direction === 'rtl';
  // Right is positive on the screen: the leading side is on the right in right-to-left text.
  const dx = fraction * box.width * (rtl ? -1 : 1);
  const init = { bubbles: true, composed: true, pointerId: 41, isPrimary: true, pointerType: 'mouse', button: 0, clientY: box.top + box.height / 2 };
  row.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1, clientX: box.left + box.width / 2 }));
  row.dispatchEvent(new PointerEvent('pointermove', { ...init, buttons: 1, clientX: box.left + box.width / 2 + Math.sign(dx) * 24 }));
  row.dispatchEvent(new PointerEvent('pointermove', { ...init, buttons: 1, clientX: box.left + box.width / 2 + dx }));
}

/** Holds a pointer press on an action, with a synthetic `pointerdown`: the pressed look stays until a `pointerup`. */
function pressAction(action: HTMLElement): void {
  const box = action.getBoundingClientRect();
  action.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 42, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }),
  );
}

/** The outermost action of the open side of a swipe element. */
function outermost(swipe: GlassSwipeActions): HTMLElement | null {
  return swipe.querySelector<HTMLElement>(`:scope > [slot="${swipe.open}"]`);
}

/** A labelled grid of cells. `data-holding` marks the grid until the held drags and presses are in place (see openStory). */
function grid(cells: Cell[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  // Rows skip their paint while they are off screen (`content-visibility: auto`): the story draws all of them.
  root.append(el('style', {}, 'glass-list-row { content-visibility: visible; }'));
  const drags: Promise<void>[] = [];
  const presses: GlassSwipeActions[] = [];
  const focuses: GlassSwipeActions[] = [];
  const deferOpen = cells.some((cell) => cell.drag !== undefined || cell.press || cell.focus);
  for (const cell of cells) {
    const wrapper = el('div');
    const list = swipeList(cell, deferOpen);
    wrapper.append(el('div', {}, cell.name), list);
    root.append(wrapper);
    if (cell.drag !== undefined) drags.push(hold(list.querySelector<HTMLElement>('glass-list-row')!, cell.drag));
    const swipe = list.querySelector<GlassSwipeActions>('glass-swipe-actions')!;
    if (cell.press) presses.push(swipe);
    if (cell.focus) focuses.push(swipe);
  }
  if (deferOpen) {
    root.dataset.holding = '1';
    // Every pointerdown that the document sees closes the open rows elsewhere ("a press outside closes"), so the order is: the held
    // drags, then each pressed row (opened and pressed on its own), then the other rows opened, then the focus.
    void Promise.allSettled(drags)
      .then(async () => {
        for (const swipe of presses) {
          await swipe.show(swipe.dataset.openAfter as 'leading' | 'trailing');
          const action = outermost(swipe);
          if (action) pressAction(action);
        }
        const rest = [...root.querySelectorAll<GlassSwipeActions>('glass-swipe-actions[data-open-after]')].filter((swipe) => !presses.includes(swipe));
        await Promise.all(rest.map((swipe) => swipe.show(swipe.dataset.openAfter as 'leading' | 'trailing')));
        for (const swipe of focuses) outermost(swipe)?.focus({ preventScroll: true });
      })
      .finally(() => root.removeAttribute('data-holding'));
  }
  return root;
}

/** A list row with swipe actions. Drag the row sideways, or focus it and press ArrowLeft or ArrowRight. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { open: '', 'full-swipe': 'both', label: 'Message actions' },
  argTypes: {
    open: { control: 'inline-radio', options: ['', 'leading', 'trailing'] },
    'full-swipe': { control: 'inline-radio', options: ['both', 'leading', 'trailing', 'none'] },
  },
  render: (args) => {
    const swipe: Record<string, string | boolean> = {};
    for (const name of ['open', 'full-swipe', 'label']) if (args[name] !== undefined && args[name] !== '') swipe[name] = String(args[name]);
    return grid([{ name: 'swipe the first row', swipe }]);
  },
};

/**
 * Closed, revealed leading, revealed trailing, a full swipe held past the threshold, a focused and a pressed action, icon plus label
 * actions (native buttons), right-to-left (Arabic copy), macOS and a disabled row.
 */
export const States: StoryObj = {
  // The focused-action cell moves focus by itself on load, so Tab and Shift+Tab start from different places.
  tags: ['focusable', 'keyboard-exempt'],
  render: () =>
    grid([
      { name: 'closed', swipe: {} },
      { name: 'revealed leading', swipe: { open: 'leading' } },
      { name: 'revealed trailing', swipe: { open: 'trailing' } },
      { name: 'full swipe, destructive (held)', swipe: {}, drag: -0.8 },
      { name: 'full swipe off, stretched (held)', swipe: { 'full-swipe': 'none' }, drag: -0.8 },
      { name: 'focused action (keyboard)', swipe: { open: 'trailing' }, focus: true },
      { name: 'pressed action', swipe: { open: 'trailing' }, press: true },
      { name: 'icon and label actions (native buttons)', swipe: { open: 'trailing' }, native: true },
      { name: 'RTL leading', swipe: { open: 'leading' }, list: { dir: 'rtl' }, copy: 'ar' },
      { name: 'RTL trailing', swipe: { open: 'trailing' }, list: { dir: 'rtl' }, copy: 'ar' },
      { name: 'macOS trailing', swipe: { open: 'trailing' }, list: { platform: 'macos' } },
      { name: 'disabled row', swipe: {}, row: { disabled: true } },
    ]),
};

/** The metrics of each platform: iOS and macOS, closed and revealed on both sides. */
export const Sizes: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid(
      ['ios', 'macos'].flatMap((platform) => [
        { name: `${platform} leading`, swipe: { open: 'leading' }, list: { platform, variant: platform === 'ios' ? 'inset-grouped' : 'plain' } },
        { name: `${platform} trailing`, swipe: { open: 'trailing' }, list: { platform, variant: platform === 'ios' ? 'inset-grouped' : 'plain' } },
      ]),
    ),
};
