import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { BAND_BACKGROUND, glassPage } from '../../../../../stories/glass-page';
import { defaultStory, renderComponent, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassPopover } from './popover';

const meta: Meta = {
  title: 'Components/Popover',
  component: 'glass-popover',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassPopover, GlassButton, GlassSurface, GlassTablerIcon);

const CONTENT = '<p style="margin: 0; inline-size: 200px">Share this album with people nearby.</p>';
const LONG_CONTENT =
  '<p style="margin: 0; inline-size: 320px">A longer text wraps inside the popover. The popover is as wide as its content, up to its maximum width, and then the lines break.</p>';

/** A colourful backdrop of flat bands, so the glass shows (the same bands as the `glass-backdrop` of the cells). */
const BACKDROP = `padding: var(--glass-space-content); ${BAND_BACKGROUND} color: var(--glass-color-label);`;

const stories: ComponentStories = {
  tag: 'glass-popover',
  register,
  args: { placement: 'bottom', sheetDismiss: 'grabber', closeLabel: 'Close' },
  content: CONTENT,
  states: [],
};

/** Opens a popover on its anchor once both have rendered. `manual` keeps all of them open together. */
function openOn(popover: HTMLElement & { updateComplete: Promise<unknown> }, anchor: HTMLElement | null): void {
  void popover.updateComplete.then(() =>
    requestAnimationFrame(() => (popover as unknown as { showPopover(options?: object): void }).showPopover(anchor ? { source: anchor } : undefined)),
  );
}

type Hold = 'hover' | 'press' | 'focus';

/** One labelled cell: an anchor button and a popover opened on it. */
interface Cell {
  label: string;
  attributes?: Record<string, string | boolean>;
  content?: string;
  /** Height of the cell: room for the popover on the side it opens to. */
  height?: number;
  /** Where the anchor sits in the cell (CSS inset). */
  at?: string;
  dir?: 'rtl';
  /** The anchor looks hovered, pressed or focused. */
  hold?: Hold;
  /** Leave the popover closed. */
  closed?: boolean;
}

const CELL_STYLE = 'display: flex; flex-direction: column; inline-size: 380px; flex: none;';

/** Builds a cell: its label above a stage (a backdrop of bands) with its anchor and its open popover. */
function cell(options: Cell): HTMLElement {
  register();
  const root = document.createElement('div');
  root.setAttribute('style', `${CELL_STYLE} block-size: ${options.height ?? 230}px;`);
  if (options.dir) root.dir = options.dir;
  const label = document.createElement('div');
  label.className = 'glass-story-label';
  label.setAttribute('style', 'inline-size: auto;');
  label.textContent = options.label;
  const stage = glassPage();
  stage.setAttribute('style', 'position: relative; flex: 1;');
  const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, 'Anchor');
  anchor.setAttribute('style', `position: absolute; ${options.at ?? 'inset-block-start: 20px; inset-inline-start: 150px;'}`);
  const popover = renderComponent('glass-popover', { popover: 'manual', ...options.attributes }, options.content ?? CONTENT);
  // The anchor and the popover go in a plain box inside the backdrop, not straight into its slot: in WebKit the `anchor()`
  // inset of the `start` and `end` placements finds no anchor when both are slotted children of a custom element.
  const inner = document.createElement('div');
  inner.setAttribute('style', 'position: relative; block-size: 100%;');
  inner.append(anchor, popover);
  stage.append(inner);
  root.append(label, stage);
  if (!options.closed) openOn(popover as HTMLElement & { updateComplete: Promise<unknown> }, anchor);
  if (options.hold) {
    void (anchor as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete.then(() => {
      const inner = anchor.shadowRoot!.querySelector('button')!;
      if (options.hold === 'hover') return holdHover(anchor);
      if (options.hold === 'press') return holdPress(inner);
      return holdFocus(inner);
    });
  }
  return root;
}

/** A page of cells. Each cell has its own backdrop, so the page stays small (a PNG of flat bands compresses well). */
function page(cells: HTMLElement[], columns = 2): HTMLElement {
  const root = wrapper();
  root.setAttribute(
    'style',
    `display: grid; grid-template-columns: repeat(${columns}, max-content); gap: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box;`,
  );
  root.append(...cells);
  return root;
}

/** Default: a button that toggles the popover through `commandfor`. Light dismiss and Esc are native. */
function defaultWithInvoker(): StoryObj {
  const base = defaultStory(stories);
  return {
    ...base,
    tags: ['focusable'],
    render: (args, context) => {
      const popover = (base.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      popover.id = 'story-popover';
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} min-block-size: 320px;`);
      const button = renderComponent('glass-button', { variant: 'glass', type: 'button', commandfor: 'story-popover', command: 'toggle-popover' }, 'Open popover');
      root.append(button, popover);
      return root;
    },
  };
}

/** Every state of a popover in one page: closed, open, no hover, hover, pressed and focus of the anchor, long content. */
function statesStory(): StoryObj {
  return {
    tags: ['focusable'],
    render: () => {
      return page([
        cell({ label: 'closed', closed: true }),
        cell({ label: 'open' }),
        cell({ label: 'open, long content', content: LONG_CONTENT }),
        cell({ label: 'anchor hover', hold: 'hover' }),
        cell({ label: 'anchor pressed', hold: 'press' }),
        // Only one element can hold focus per page: this is the page's one focus row.
        cell({ label: 'anchor focus-visible', hold: 'focus' }),
      ]);
    },
  };
}

/** The same popover on iOS and on macOS: size, radius, arrow and shadow come from the tokens of the platform. (Long content is in the States story.) */
function sizesStory(): StoryObj {
  return {
    render: () =>
      page([
        cell({ label: 'ios', attributes: { platform: 'ios' } }),
        cell({ label: 'macos', attributes: { platform: 'macos' } }),
      ], 2),
  };
}

/** The four placements. The arrow is on the edge that faces the anchor. */
function placementsStory(): StoryObj {
  return {
    render: () =>
      page(
        [
          cell({ label: 'bottom', attributes: { placement: 'bottom' } }),
          cell({ label: 'top', attributes: { placement: 'top' }, at: 'inset-block-end: 20px; inset-inline-start: 150px;' }),
          cell({ label: 'end', attributes: { placement: 'end' }, at: 'inset-block-start: 60px; inset-inline-start: 20px;' }),
          cell({ label: 'start', attributes: { placement: 'start' }, at: 'inset-block-start: 60px; inset-inline-end: 20px;' }),
        ],
        2,
      ),
  };
}

/** A popover that does not fit on its side flips to the other side, and the arrow flips with it. */
function flippedStory(): StoryObj {
  return {
    render: () => {
      register();
      const root = document.createElement('div');
      root.className = 'glass-story';
      root.setAttribute('style', `${BACKDROP} min-block-size: 320px;`);
      // Fixed to the viewport edges: there is no room below the bottom anchor and none above the top one.
      for (const [label, edge, placement] of [
        ['bottom placement, no room below', 'inset-block-end: 8px', 'bottom'],
        ['top placement, no room above', 'inset-block-start: 8px', 'top'],
      ] as const) {
        const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, label);
        anchor.setAttribute('style', `position: fixed; ${edge}; inset-inline-start: ${placement === 'top' ? '50%' : '8px'};`);
        const popover = renderComponent('glass-popover', { popover: 'manual', placement }, CONTENT);
        root.append(anchor, popover);
        openOn(popover as HTMLElement & { updateComplete: Promise<unknown> }, anchor);
      }
      return root;
    },
  };
}

/** Near a window edge the popover is shifted inside and the arrow still points at the anchor, until it reaches the corner. */
function viewportEdgesStory(): StoryObj {
  return {
    render: () => {
      register();
      const root = document.createElement('div');
      root.className = 'glass-story';
      root.setAttribute('style', `${BACKDROP} min-block-size: 360px;`);
      for (const [label, inset, top] of [
        ['at the start edge', 'inset-inline-start: 4px', '16px'],
        ['near the start edge', 'inset-inline-start: 120px', '176px'],
        ['at the end edge', 'inset-inline-end: 4px', '16px'],
        ['near the end edge', 'inset-inline-end: 120px', '176px'],
      ] as const) {
        const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, label);
        anchor.setAttribute('style', `position: fixed; inset-block-start: ${top}; ${inset};`);
        const popover = renderComponent('glass-popover', { popover: 'manual' }, '<p style="margin: 0; inline-size: 260px">Shifted inside the window.</p>');
        root.append(anchor, popover);
        openOn(popover as HTMLElement & { updateComplete: Promise<unknown> }, anchor);
      }
      return root;
    },
  };
}

/** Narrow container: a popover that is a sheet. `sheet-by="container"` makes the container width decide. */
function sheet(dismiss: 'default' | 'grabber' | 'close' | 'both', hold?: Hold): StoryObj {
  return {
    // The sheet is open on load and its grabber and close button are Tab stops inside the open popover. The keyboard run
    // walks Tab from the page start and Shift+Tab from the page end, which reach a top layer popover differently (the
    // browser decides, as with a modal). The browser test (tests/components/popover.test.ts) covers the keyboard.
    tags: ['keyboard-exempt'],
    render: () => {
      register();
      const root = document.createElement('div');
      root.className = 'glass-story';
      root.setAttribute('style', `${BACKDROP} container: glass-layout / inline-size; inline-size: 390px; min-block-size: 420px;`);
      const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, 'Anchor');
      const popover = renderComponent(
        'glass-popover',
        { popover: 'manual', 'sheet-by': 'container', ...(dismiss === 'default' ? {} : { 'sheet-dismiss': dismiss }), motion: 'none' },
        '<p style="margin: 0">Share this album with people nearby. A sheet comes from the bottom edge of the window.</p>',
      ) as HTMLElement & { updateComplete: Promise<unknown> };
      root.append(anchor, popover);
      openOn(popover, anchor);
      if (hold) {
        // The close button is only shown (and so only focusable) once the sheet is open.
        void new Promise((resolve) => popover.addEventListener('toggle', resolve, { once: true })).then(async () => {
          const close = popover.shadowRoot!.querySelector('glass-button.close') as HTMLElement & { updateComplete: Promise<unknown> };
          // (the sheet close button is a glass-button, so its hover and press are held like the button's)
          await close.updateComplete;
          const inner = close.shadowRoot!.querySelector('button')!;
          if (hold === 'hover') return holdHover(close);
          if (hold === 'press') return holdPress(inner);
          return holdFocus(inner);
        });
      }
      return root;
    },
  };
}

/** Right-to-left: `start` and `end` swap sides, the arrow side stays physical and the layout is mirrored. (`top` and `bottom` do not change, see Placements.) */
function rtlStory(): StoryObj {
  return {
    render: () =>
      page(
        [
          cell({ label: 'start (right)', dir: 'rtl', attributes: { placement: 'start' }, at: 'inset-block-start: 60px; inset-inline-end: 20px;' }),
          cell({ label: 'end (left)', dir: 'rtl', attributes: { placement: 'end' }, at: 'inset-block-start: 60px; inset-inline-start: 20px;' }),
        ],
        2,
      ),
  };
}

/** The five glass levels. The popover is `thick` unless it is told otherwise. */
function glassLevelsStory(): StoryObj {
  return {
    render: () => page(GLASS_LEVELS.map((level) => cell({ label: level === 'thick' ? 'thick (default)' : level, attributes: { 'glass-level': level } }))),
  };
}

/** The CSS and the SVG glass renderer, side by side. The arrow is drawn by each of them. (WebGL: the Placements story with the toolbar renderer `webgl`; a cell that asks for WebGL beside two others makes the picture change from run to run.) */
function renderersStory(): StoryObj {
  return {
    render: () => page(['css', 'svg'].map((renderer) => cell({ label: renderer, attributes: { renderer } })), 2),
  };
}

/** One page under a global setting. The setting is global, so each mode is its own story. */
function accessibility(settings: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      register();
      configure(settings);
      return page([cell({ label: 'bottom' })], 1);
    },
  };
}

/** Forced colours cannot be set from a story. The panel is `Canvas` with a 1px `CanvasText` border and has no arrow; the browser test checks it. */
function forcedColoursNote(): StoryObj {
  return {
    render: () => {
      register();
      const root = page([cell({ label: 'forced colours: emulate it in the browser tools to see the border, no arrow' })], 1);
      return root;
    },
  };
}

export const Default = defaultWithInvoker();
export const States = statesStory();
export const Sizes = sizesStory();
export const Placements = placementsStory();
export const Flipped = flippedStory();
export const ViewportEdges = viewportEdgesStory();
// The tags are written here, not inside `sheet()`: Storybook reads them from the export, not from a function result.
/** No `sheet-dismiss`: the default (S09-a) is the grabber only. `sheet-dismiss="grabber"` looks the same, so it has no story of its own. */
export const SheetDefault: StoryObj = { ...sheet('default'), tags: ['keyboard-exempt'] };
export const SheetClose: StoryObj = { ...sheet('close'), tags: ['keyboard-exempt'] };
export const SheetBoth: StoryObj = { ...sheet('both'), tags: ['keyboard-exempt'] };
export const SheetCloseHover: StoryObj = { ...sheet('close', 'hover'), tags: ['keyboard-exempt'] };
export const SheetClosePressed: StoryObj = { ...sheet('close', 'press'), tags: ['keyboard-exempt'] };
export const SheetCloseFocus: StoryObj = { ...sheet('close', 'focus'), tags: ['keyboard-exempt'] };
export const RTL = rtlStory();
export const GlassLevels = glassLevelsStory();
export const Renderers = renderersStory();
export const AccessibilityReduceTransparency = accessibility({ transparency: 'reduced' });
export const AccessibilityIncreaseContrast = accessibility({ contrast: 'more' });
export const AccessibilityReduceMotion = accessibility({ motion: 'reduced' });
export const AccessibilityForcedColours = forcedColoursNote();
