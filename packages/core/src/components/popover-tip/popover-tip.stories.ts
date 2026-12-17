import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerSparkles } from '../../icons/tabler.generated';
import { glassPage } from '../../../../../stories/glass-page';
import { renderComponent } from '../../../../../stories/template';
import { holdTipClose, tipCloseHoldStyle } from '../../../../../stories/tip-close';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassPopoverTip } from './popover-tip';

const meta: Meta = {
  title: 'Components/Popover tip',
  component: 'glass-popover-tip',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassPopoverTip, GlassButton, GlassSurface, GlassTablerIcon);

/** A colourful backdrop, so the glass shows (like the popover stories). */
const BACKDROP =
  'padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo)); color: var(--glass-color-label);';

const TITLE = 'Try the new search';
const MESSAGE = 'Search all your albums at once, by place, person or date.';
const LONG_MESSAGE =
  'Search all your albums at once, by place, person or date. Results update while you type, and the people you search for most often are suggested first.';

type Hold = 'hover' | 'press' | 'focus';

/** What a tip shows. A part that is `false` is left out, so its slot is empty. */
interface TipContent {
  icon?: boolean;
  title?: string | false;
  message?: string | false;
  actions?: boolean;
}

/** Builds a tip with the given parts. It is `manual`, so every tip of a page can stay open. */
function buildTip(attributes: Record<string, string | boolean>, content: TipContent = {}): GlassPopoverTip {
  register();
  const tip = renderComponent('glass-popover-tip', { popover: 'manual', ...attributes }) as GlassPopoverTip;
  if (content.icon !== false) {
    const icon = document.createElement('glass-tabler-icon') as GlassTablerIcon;
    icon.slot = 'icon';
    icon.icon = tablerSparkles;
    icon.setAttribute('aria-hidden', 'true');
    tip.append(icon);
  }
  if (content.title !== false) {
    const title = document.createElement('span');
    title.slot = 'title';
    title.textContent = content.title ?? TITLE;
    tip.append(title);
  }
  if (content.message !== false) tip.append(document.createTextNode(content.message ?? MESSAGE));
  if (content.actions !== false) {
    for (const label of ['Learn more', 'Not now']) {
      const action = renderComponent('glass-button', { slot: 'actions', variant: 'borderless', type: 'button', 'control-size': 'small' }, label);
      tip.append(action);
    }
  }
  return tip;
}

/** Opens a tip on its anchor once both have rendered. */
function openOn(tip: GlassPopoverTip, anchor: HTMLElement | null): void {
  void tip.updateComplete.then(() => requestAnimationFrame(() => tip.showPopover(anchor ? { source: anchor } : undefined)));
}

/** Holds the hover, pressed or focus look of the close button of a tip, once the tip is open. */
function holdClose(tip: GlassPopoverTip, hold: Hold): void {
  void new Promise((resolve) => tip.addEventListener('toggle', resolve, { once: true })).then(() => holdTipClose(tip, hold));
}

interface Cell {
  label: string;
  attributes?: Record<string, string | boolean>;
  content?: TipContent;
  /** Height of the cell: room for the tip on the side it opens to. */
  height?: number;
  /** Where the anchor sits in the cell (CSS inset). */
  at?: string;
  dir?: 'rtl';
  /** The close button looks hovered, pressed or focused. */
  hold?: Hold;
}

/** Wide enough for a tip (up to 340px) on either side of the anchor, so no tip reaches into its neighbour. */
const CELL_STYLE = 'position: relative; inline-size: var(--tip-cell); flex: none;';

/** One labelled cell: an anchor button and a tip opened on it. */
function cell(options: Cell): HTMLElement {
  register();
  const root = document.createElement('div');
  root.setAttribute('style', `${CELL_STYLE} block-size: ${options.height ?? 280}px;`);
  if (options.dir) root.dir = options.dir;
  const label = document.createElement('div');
  label.className = 'glass-story-label';
  label.textContent = options.label;
  const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, 'Anchor');
  anchor.setAttribute('style', `position: absolute; ${options.at ?? 'inset-block-start: 20px; inset-inline-start: calc(var(--tip-cell) / 2 - 35px);'}`);
  const tip = buildTip(options.attributes ?? {}, options.content);
  root.append(label, anchor, tip);
  openOn(tip, anchor);
  if (options.hold) holdClose(tip, options.hold);
  return root;
}

/** A page of cells on a backdrop. */
function page(cells: HTMLElement[], columns = 3): HTMLElement {
  const root = glassPage();
  root.className = 'glass-story';
  // Three columns of 380px (a tip is 375px wide) fit the 1280px window; with two columns a side placement has room too.
  // Every cell stays within two rows, so a tip near the bottom of the window never flips over its neighbour.
  const cellWidth = columns >= 3 ? '380px' : '480px';
  // `inline-size: max-content` keeps the backdrop behind every cell, also when the grid is wider than the window.
  root.setAttribute(
    'style',
    `${BACKDROP} --tip-cell: ${cellWidth}; display: grid; grid-template-columns: repeat(${columns}, max-content); gap: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box;`,
  );
  root.append(tipCloseHoldStyle(), ...cells);
  return root;
}

/** Default: a button that toggles the tip through `commandfor`. Light dismiss and Esc are native. */
export const Default: StoryObj = {
  args: { placement: 'bottom', closeLabel: 'Close' },
  tags: ['focusable'],
  render: (args) => {
    register();
    const tip = buildTip({ placement: String(args.placement), 'close-label': String(args.closeLabel) });
    tip.id = 'story-tip';
    const root = document.createElement('div');
    root.setAttribute('style', `${BACKDROP} min-block-size: 360px;`);
    const button = renderComponent('glass-button', { variant: 'glass', type: 'button', commandfor: 'story-tip', command: 'toggle-popover' }, 'Show tip');
    root.append(button, tip);
    return root;
  },
};

/** Every layout state of a tip: icon or not, actions or not, title only, message only, a long message. */
export const States: StoryObj = {
  // The open tips hold Tab stops (the close button and the actions) in the top layer; the browser decides how Tab reaches them.
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell({ label: 'icon, title, message, actions' }),
      cell({ label: 'no icon', content: { icon: false } }),
      cell({ label: 'no actions', content: { actions: false } }),
      cell({ label: 'title only', content: { icon: false, message: false, actions: false } }),
      cell({ label: 'long message', content: { message: LONG_MESSAGE } }),
      cell({ label: 'message only', content: { icon: false, title: false, actions: false } }),
    ]),
};

/** The close button at rest, hovered, pressed and focused (held, for the screenshots). */
export const CloseStates: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell({ label: 'close hover', hold: 'hover' }),
      cell({ label: 'close pressed', hold: 'press' }),
      // Only one element can hold focus per page: this is the page's one focus row.
      cell({ label: 'close focus-visible', hold: 'focus' }),
    ]),
};

/** The same tip on iOS and on macOS: padding, gap, icon size, radius, arrow and shadow come from the tokens of the platform. */
export const Sizes: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page(
      [
        cell({ label: 'ios', attributes: { platform: 'ios' } }),
        cell({ label: 'macos', attributes: { platform: 'macos' } }),
        cell({ label: 'ios, long message', attributes: { platform: 'ios' }, content: { message: LONG_MESSAGE } }),
        cell({ label: 'macos, long message', attributes: { platform: 'macos' }, content: { message: LONG_MESSAGE } }),
      ],
      2,
    ),
};

/** The four placements. The arrow is on the edge that faces the anchor. */
export const Placements: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page(
      [
        cell({ label: 'bottom', attributes: { placement: 'bottom' } }),
        cell({ label: 'top', attributes: { placement: 'top' }, at: 'inset-block-end: 20px; inset-inline-start: calc(var(--tip-cell) / 2 - 35px);' }),
        cell({ label: 'end', attributes: { placement: 'end' }, at: 'inset-block-start: 60px; inset-inline-start: 20px;' }),
        cell({ label: 'start', attributes: { placement: 'start' }, at: 'inset-block-start: 60px; inset-inline-end: 20px;' }),
      ],
      2,
    ),
};

/** Near the edges of the window the tip is shifted inside and the arrow still points at the anchor, until it reaches the corner. */
export const ViewportEdges: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.className = 'glass-story';
    root.setAttribute('style', `${BACKDROP} min-block-size: 420px;`);
    for (const [label, inset, top] of [
      ['at the start edge', 'inset-inline-start: 4px', '16px'],
      ['near the start edge', 'inset-inline-start: 120px', '216px'],
      ['at the end edge', 'inset-inline-end: 4px', '16px'],
      ['near the end edge', 'inset-inline-end: 120px', '216px'],
    ] as const) {
      const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, label);
      anchor.setAttribute('style', `position: fixed; inset-block-start: ${top}; ${inset};`);
      const tip = buildTip({}, { message: 'Shifted inside the window.' });
      root.append(anchor, tip);
      openOn(tip, anchor);
    }
    return root;
  },
};

/** In a narrow window a tip stays a popover (TipKit does the same on iPhone): there is no sheet and no grabber. */
export const Compact: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.className = 'glass-story';
    root.setAttribute('style', `${BACKDROP} container: glass-layout / inline-size; inline-size: 390px; min-block-size: 360px;`);
    const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, 'Anchor');
    const tip = buildTip({ 'sheet-by': 'container' });
    root.append(anchor, tip);
    openOn(tip, anchor);
    return root;
  },
};

/** Right to left: `start` and `end` swap sides, the icon is at the right and the close button at the left. */
export const RTL: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    const content: TipContent = { title: 'جرّب البحث الجديد', message: 'ابحث في كل ألبوماتك دفعة واحدة.' };
    return page(
      [
        cell({ label: 'bottom', dir: 'rtl', content }),
        cell({ label: 'start (right)', dir: 'rtl', content, attributes: { placement: 'start' }, at: 'inset-block-start: 60px; inset-inline-end: 20px;' }),
        cell({ label: 'end (left)', dir: 'rtl', content, attributes: { placement: 'end' }, at: 'inset-block-start: 60px; inset-inline-start: 20px;' }),
        cell({ label: 'top', dir: 'rtl', content, attributes: { placement: 'top' }, at: 'inset-block-end: 20px; inset-inline-start: calc(var(--tip-cell) / 2 - 35px);' }),
      ],
      2,
    );
  },
};

/** Dark colour scheme. */
export const Dark: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    const root = page([cell({ label: 'dark' }), cell({ label: 'dark, no icon', content: { icon: false } })], 2);
    root.style.colorScheme = 'dark';
    return root;
  },
};

/** The five glass levels. The tip is `thick` unless it is told otherwise. */
export const GlassLevels: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => page(GLASS_LEVELS.map((level) => cell({ label: level === 'thick' ? 'thick (default)' : level, attributes: { 'glass-level': level } }))),
};

/** The three glass renderers. The arrow is drawn by each of them. */
export const Renderers: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => page(['css', 'svg', 'webgl'].map((renderer) => cell({ label: renderer, attributes: { renderer } }))),
};

/** One page under a global setting. The setting is global, so each mode is its own story. */
function accessibility(settings: Parameters<typeof configure>[0]): StoryObj {
  return {
    tags: ['keyboard-exempt'],
    render: () => {
      register();
      configure(settings);
      return page([cell({ label: 'bottom' }), cell({ label: 'top', attributes: { placement: 'top' }, at: 'inset-block-end: 20px; inset-inline-start: calc(var(--tip-cell) / 2 - 35px);' })], 2);
    },
  };
}

// The tags are written here, not inside `accessibility()`: Storybook reads them from the export, not from a function result.
export const AccessibilityReduceTransparency: StoryObj = { ...accessibility({ transparency: 'reduced' }), tags: ['keyboard-exempt'] };
export const AccessibilityIncreaseContrast: StoryObj = { ...accessibility({ contrast: 'more' }), tags: ['keyboard-exempt'] };
export const AccessibilityReduceMotion: StoryObj = { ...accessibility({ motion: 'reduced' }), tags: ['keyboard-exempt'] };

/** Forced colours cannot be set from a story. The panel is `Canvas` with a 1px `CanvasText` border and has no arrow; the browser test checks it. */
export const AccessibilityForcedColours: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => page([cell({ label: 'forced colours: emulate it in the browser tools to see the border, no arrow' })], 1),
};
