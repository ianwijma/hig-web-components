import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { GlassList } from '../list/list';
import { GlassListRow } from '../list-row/list-row';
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
}

/** A list of two rows; the first has actions on both sides: Unread (leading), Delete and Flag (trailing, Delete outermost). */
function swipeList(cell: Cell, deferOpen: boolean): HTMLElement {
  const list = el('glass-list', { style: WIDTH, 'aria-label': 'Inbox', variant: 'plain', ...cell.list });
  const { open, ...rest } = cell.swipe ?? {};
  // A held drag sends a pointerdown that the document sees: an open row elsewhere on the page would close ("a press outside closes").
  // So when the story holds drags, the open rows are opened after them (`show()`, see `grid`).
  const swipe = el('glass-swipe-actions', { slot: 'swipe-actions', label: 'Message actions', ...(deferOpen ? rest : cell.swipe) });
  if (deferOpen && open) swipe.dataset.openAfter = String(open);
  const platform = cell.list?.platform;
  const own: Record<string, string> = platform ? { platform: String(platform) } : {};
  swipe.append(
    el('glass-button', { ...own, type: 'button' }, 'Unread', 'leading'),
    el('glass-button', { ...own, type: 'button', 'button-role': 'destructive' }, 'Delete', 'trailing'),
    el('glass-button', { ...own, type: 'button' }, 'Flag', 'trailing'),
  );
  const first = el('glass-list-row', cell.row ?? {}, 'Inbox message');
  first.append(swipe);
  list.append(first, el('glass-list-row', {}, 'Another message'));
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

/** A labelled grid of cells. `data-holding` marks the grid until the held drags are in place (see openStory). */
function grid(cells: Cell[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  // Rows skip their paint while they are off screen (`content-visibility: auto`): the story draws all of them.
  root.append(el('style', {}, 'glass-list-row { content-visibility: visible; }'));
  let pending = 0;
  const holds: Promise<void>[] = [];
  const deferOpen = cells.some((cell) => cell.drag !== undefined);
  for (const cell of cells) {
    const wrapper = el('div');
    const list = swipeList(cell, deferOpen);
    wrapper.append(el('div', {}, cell.name), list);
    root.append(wrapper);
    if (cell.drag !== undefined) {
      pending += 1;
      root.dataset.holding = String(pending);
      const row = list.querySelector<HTMLElement>('glass-list-row')!;
      holds.push(hold(row, cell.drag));
    }
  }
  if (deferOpen) {
    root.dataset.holding = String(pending);
    void Promise.allSettled(holds)
      .then(async () => {
        const swipes = [...root.querySelectorAll<GlassSwipeActions>('glass-swipe-actions[data-open-after]')];
        await Promise.all(swipes.map((swipe) => swipe.show(swipe.dataset.openAfter as 'leading' | 'trailing')));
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

/** Closed, revealed leading, revealed trailing, a full swipe held past the threshold, right-to-left, macOS and a disabled row. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () =>
    grid([
      { name: 'closed', swipe: {} },
      { name: 'revealed leading', swipe: { open: 'leading' } },
      { name: 'revealed trailing', swipe: { open: 'trailing' } },
      { name: 'full swipe, destructive (held)', swipe: {}, drag: -0.8 },
      { name: 'full swipe off, stretched (held)', swipe: { 'full-swipe': 'none' }, drag: -0.8 },
      { name: 'RTL leading', swipe: { open: 'leading' }, list: { dir: 'rtl' } },
      { name: 'RTL trailing', swipe: { open: 'trailing' }, list: { dir: 'rtl' } },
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
