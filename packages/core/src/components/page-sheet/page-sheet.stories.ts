import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { GlassPageSheetPreview, type CardFrame } from '../../../../../stories/overlay/card-sheet-preview';
import { renderComponent } from '../../../../../stories/template';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassSurface } from '../surface/surface';
import { GlassPageSheet } from './page-sheet';

const meta: Meta = {
  title: 'Components/Page Sheet',
  component: 'glass-page-sheet',
  tags: ['autodocs'],
};
export default meta;

const NAME = 'Page sheet';
const GRABBER_LABEL = 'Resize sheet';

/** What the sheet holds in these stories: a title, text and a field. */
const CONTENT =
  '<h2 style="margin: 0 0 8px">Page sheet</h2><p style="margin: 0 0 12px">A page sheet shows a task that belongs to the page behind it. In a wide window it is a card in the middle, in a narrow one a bottom sheet.</p><input aria-label="Name" value="Text field" style="inline-size: 100%; box-sizing: border-box">';

const register = (): void => define(GlassPageSheet, GlassPageSheetPreview, GlassSurface);

const page = 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 240px;';

/** A button opens a real modal page sheet in the top layer. A window wider than 640px shows the centred card, a narrower one the bottom sheet. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { detents: 'medium large', detent: 'medium', closedby: 'any', 'glass-level': 'regular', 'large-glass': 'solid' },
  render: (args) => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', page);
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.textContent = 'Open page sheet';
    opener.setAttribute('style', 'background: var(--glass-color-fill); color: var(--glass-color-label); border: 1px solid var(--glass-color-label); padding: 8px 16px; font: inherit;');
    const attributes: Record<string, string> = { 'aria-label': NAME, 'grabber-label': GRABBER_LABEL };
    for (const [name, value] of Object.entries(args as Record<string, unknown>)) {
      if (value !== undefined && value !== '') attributes[name] = String(value);
    }
    const sheet = renderComponent('glass-page-sheet', attributes, CONTENT) as GlassPageSheet;
    opener.addEventListener('click', () => void sheet.show());
    root.append(opener, sheet);
    return root;
  },
};

const GRID = 'display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start;';

/** The same fixed frame for every row. `motion="none"`: the first frame is the final one, so a screenshot does not depend on timing. */
const FRAME = { open: true, motion: 'none', 'aria-label': NAME, 'grabber-label': GRABBER_LABEL } as const;

interface Frame {
  name: string;
  frame?: CardFrame;
  attributes?: Record<string, string | boolean>;
  content?: string;
  /** What to hold after the sheet opened: a pull below the card (px) or the held exit. */
  pull?: number;
  exit?: number;
}

function addFrame(grid: HTMLElement, frame: Frame): void {
  const cell = document.createElement('figure');
  cell.setAttribute('style', 'margin: 0; display: flex; flex-direction: column; gap: 8px');
  const caption = document.createElement('figcaption');
  caption.className = 'glass-story-label';
  caption.textContent = frame.name;
  const sheet = renderComponent('glass-page-sheet-preview', { ...FRAME, frame: frame.frame ?? 'phone', ...frame.attributes }, frame.content ?? CONTENT) as GlassPageSheetPreview;
  cell.append(caption, sheet);
  grid.append(cell);
  // `data-holding` (a pending count) marks the grid until every hold is done; tests wait for it.
  grid.dataset.holding = String(Number(grid.dataset.holding ?? 0) + 1);
  void (async () => {
    try {
      await sheet.hold({ pull: frame.pull, exit: frame.exit, dragging: frame.pull !== undefined ? true : undefined, closing: frame.exit !== undefined ? true : undefined });
    } finally {
      const pending = Number(grid.dataset.holding) - 1;
      if (pending > 0) grid.dataset.holding = String(pending);
      else grid.removeAttribute('data-holding');
    }
  })();
}

function grid(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'glass-story';
  root.setAttribute('style', `${GRID} padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label);`);
  return root;
}

const TWO = { detents: 'medium large' } as const;

/** Page sheets in a tablet frame (regular width: the centred card) and a phone frame (compact width: the bottom sheet). */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = grid();
    addFrame(root, { name: 'regular width: centred card', frame: 'tablet' });
    addFrame(root, { name: 'regular width: pulled down (dismiss pull)', frame: 'tablet', pull: 140 });
    addFrame(root, { name: 'regular width: closing', frame: 'tablet', exit: 260 });
    addFrame(root, { name: 'regular width: RTL', frame: 'tablet', attributes: { dir: 'rtl' } });
    addFrame(root, { name: 'regular width: large-glass frosted', frame: 'tablet', attributes: { 'large-glass': 'frosted' } });
    addFrame(root, { name: 'regular width: large-glass same', frame: 'tablet', attributes: { 'large-glass': 'same' } });
    // The solid card covers the dim, so the text has the normal colour (G24b-t).
    addFrame(root, { name: 'regular width: glass level clear', frame: 'tablet', attributes: { 'glass-level': 'clear' } });
    addFrame(root, { name: 'compact width: medium', attributes: TWO });
    addFrame(root, { name: 'compact width: large', attributes: { ...TWO, detent: 'large' } });
    addFrame(root, { name: 'compact width: RTL', attributes: { ...TWO, dir: 'rtl' } });
    return root;
  },
};

/** `glass-backdrop` declares what is behind the glass, so the sheet can draw with real WebGL (without one it uses CSS). */
const BACKDROP_GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';

/** Page sheets over a `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) the glass is drawn by WebGL. */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop);
    registerRenderer(webglRenderer);
    register();
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', BACKDROP_GRADIENT);
    const root = grid();
    root.setAttribute('style', `${GRID} padding: 24px;`);
    addFrame(root, { name: 'regular width: same glass', frame: 'tablet', attributes: { 'large-glass': 'same' } });
    addFrame(root, { name: 'compact width: medium', attributes: TWO });
    backdrop.append(root);
    return backdrop;
  },
};

/** iOS and macOS: the platform sets the corner radius of the card (38 and 16). The page sheet has no control size. */
export const Sizes: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = grid();
    for (const platform of ['ios', 'macos']) {
      addFrame(root, { name: `${platform} regular width`, frame: 'tablet', attributes: { platform } });
      addFrame(root, { name: `${platform} compact width`, attributes: { ...TWO, platform } });
    }
    return root;
  },
};

// Global modes: the setting is global, so each mode is its own story.

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return {
    tags: ['focusable'],
    render: () => {
      register();
      configure(modes);
      const root = grid();
      addFrame(root, { name: 'regular width', frame: 'tablet' });
      addFrame(root, { name: 'compact width: medium', attributes: TWO });
      addFrame(root, { name: 'compact width: large', attributes: { ...TWO, detent: 'large' } });
      return root;
    },
  };
}

/** Reduce Transparency: the glass is frostier. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: a stronger grabber (compact width). */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
