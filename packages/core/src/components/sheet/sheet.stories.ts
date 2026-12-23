import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { FRAME_HEIGHT, GlassSheetPreview, type HeldSheet } from '../../../../../stories/overlay/sheet-preview';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { renderComponent } from '../../../../../stories/template';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassSurface } from '../surface/surface';
import { GlassSheet } from './sheet';

const meta: Meta = {
  title: 'Components/Sheet',
  component: 'glass-sheet',
  tags: ['autodocs'],
};
export default meta;

const NAME = 'Sheet';
const GRABBER_LABEL = 'Resize sheet';

/** What a sheet holds in these stories: a title, text and a field. */
const CONTENT =
  '<h2 style="margin: 0 0 8px">Sheet title</h2><p style="margin: 0 0 12px">A sheet shows a task that belongs to the page behind it. Drag it up or down, or use the grabber.</p><input aria-label="Name" value="Text field" style="inline-size: 100%; box-sizing: border-box">';

/** The same content with more text, for a sheet that reads over clear glass. */
const TEXT =
  '<h2 style="margin: 0 0 8px">Clear glass</h2><p style="margin: 0">The text on clear glass has to stay readable over the page behind it. The sheet gives it a dimming layer, and this text is long enough to cover several lines of the sheet, so the contrast shows.</p>';

const register = (): void => define(GlassSheet, GlassSheetPreview, GlassSurface);

/**
 * The sheet has no control size (it is a container, not a control), so there is no control-size axis. The platform sets
 * its corner radius: 38 on iOS and 16 on macOS. The Sizes story shows both.
 */
const page = 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 240px;';

// Default: the real modal sheet

/** A button opens a real modal sheet in the top layer. Drag the sheet or use the grabber to change its detent. */
export const Default: StoryObj = {
  // The opener is a Tab stop, so the story carries the `focusable` tag (G21).
  tags: ['focusable'],
  args: { detents: 'medium large', detent: 'medium', grabber: 'auto', closedby: 'any', 'glass-level': 'regular' },
  render: (args) => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', page);
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.textContent = 'Open sheet';
    opener.setAttribute('style', 'background: var(--glass-color-fill); color: var(--glass-color-label); border: 1px solid var(--glass-color-label); padding: 8px 16px; font: inherit;');
    const attributes: Record<string, string> = { 'aria-label': NAME, 'grabber-label': GRABBER_LABEL };
    for (const [name, value] of Object.entries(args as Record<string, unknown>)) {
      if (value !== undefined && value !== '') attributes[name] = String(value);
    }
    const sheet = renderComponent('glass-sheet', attributes, CONTENT) as GlassSheet;
    opener.addEventListener('click', () => void sheet.show());
    root.append(opener, sheet);
    return root;
  },
};

// Frames: sheets side by side

const GRID = 'display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start;';

/** The same fixed frame for every row. `motion="none"`: the first frame is the final one, so a screenshot does not depend on timing. */
const FRAME = { open: true, motion: 'none', 'aria-label': NAME, 'grabber-label': GRABBER_LABEL } as const;

interface Frame {
  name: string;
  attributes?: Record<string, string | boolean>;
  content?: string;
  /** What to hold after the sheet opened. */
  hold?: HeldSheet;
  /** What to hold on the grabber. */
  grabber?: 'press' | 'hover' | 'focus';
}

/** One labelled frame. */
function addFrame(grid: HTMLElement, frame: Frame): void {
  const cell = document.createElement('figure');
  cell.setAttribute('style', 'margin: 0; display: flex; flex-direction: column; gap: 8px');
  const caption = document.createElement('figcaption');
  caption.className = 'glass-story-label';
  caption.textContent = frame.name;
  const sheet = renderComponent('glass-sheet-preview', { ...FRAME, ...frame.attributes }, frame.content ?? CONTENT) as GlassSheetPreview;
  cell.append(caption, sheet);
  grid.append(cell);
  // `data-holding` (a pending count) marks the grid until every hold is done; tests wait for it (see openStory).
  grid.dataset.holding = String(Number(grid.dataset.holding ?? 0) + 1);
  void (async () => {
    try {
      await sheet.hold(frame.hold ?? {});
      const grabber = sheet.shadowRoot?.querySelector<HTMLElement>('[part~="grabber"]');
      if (!grabber) return;
      if (frame.grabber === 'press') await holdPress(grabber);
      else if (frame.grabber === 'hover') await holdHover(sheet);
      else if (frame.grabber === 'focus') await holdFocus(grabber);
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

/** Heights of the frame: the medium detent is 0.5252 of it, large leaves 10px at the top. */
const MEDIUM = Math.round(FRAME_HEIGHT * 0.5252);
const LARGE = FRAME_HEIGHT - 10;

/**
 * Sheets in phone frames (the story-only `glass-sheet-preview`: the same sheet, not modal, measured from its frame).
 * Held rows (a drag, a pull, an exit) write the values the styles read, with `motion="none"`.
 */
export const States: StoryObj = {
  // Every grabber is a Tab stop.
  tags: ['focusable'],
  render: () => {
    register();
    const root = grid();
    addFrame(root, { name: 'medium', attributes: TWO });
    addFrame(root, { name: 'large', attributes: { ...TWO, detent: 'large' } });
    addFrame(root, { name: 'custom detent (320px)', attributes: { detents: '320px large' } });
    addFrame(root, { name: 'one detent: no grabber', attributes: { detents: 'large' } });
    addFrame(root, { name: 'grabber hover', attributes: TWO, grabber: 'hover' });
    addFrame(root, { name: 'grabber pressed', attributes: TWO, grabber: 'press' });
    addFrame(root, { name: 'grabber focus ring', attributes: TWO, grabber: 'focus' });
    addFrame(root, { name: 'dragging between medium and large', attributes: TWO, hold: { height: Math.round((MEDIUM + LARGE) / 2), dragging: true } });
    addFrame(root, { name: 'dragging below the smallest (dismiss pull)', attributes: TWO, hold: { pull: 140, dragging: true } });
    addFrame(root, { name: 'closing', attributes: TWO, hold: { exit: 260, closing: true } });
    addFrame(root, { name: 'on-screen keyboard (336px)', attributes: { ...TWO, 'keyboard-inset': '336' } });
    for (const level of GLASS_LEVELS) addFrame(root, { name: `glass level ${level}`, attributes: { ...TWO, 'glass-level': level } });
    addFrame(root, { name: 'clear with text', attributes: { ...TWO, 'glass-level': 'clear' }, content: TEXT });
    // On the solid large look the dim is covered, so the text has the normal colour again (G24b-t).
    addFrame(root, { name: 'clear with text, large', attributes: { ...TWO, detent: 'large', 'glass-level': 'clear' }, content: TEXT });
    addFrame(root, { name: 'RTL medium', attributes: { ...TWO, dir: 'rtl' } });
    addFrame(root, { name: 'RTL large', attributes: { ...TWO, dir: 'rtl', detent: 'large' } });
    // large-glass: what fades in at the largest detent (the plain `large` row above is the default, `solid`).
    addFrame(root, { name: 'large-glass frosted, large', attributes: { ...TWO, detent: 'large', 'large-glass': 'frosted' } });
    addFrame(root, { name: 'large-glass same, large', attributes: { ...TWO, detent: 'large', 'large-glass': 'same' } });
    addFrame(root, { name: 'large-glass solid, halfway', attributes: TWO, hold: { height: Math.round((MEDIUM + LARGE) / 2) } });
    addFrame(root, { name: 'large-glass frosted, halfway', attributes: { ...TWO, 'large-glass': 'frosted' }, hold: { height: Math.round((MEDIUM + LARGE) / 2) } });
    return root;
  },
};

// Undimmed: a real sheet, the page stays usable at the medium detent

/**
 * A real sheet with `undimmed-detent="medium"`: at medium the page behind is usable (try the button and the scroll), above it
 * the sheet is modal and the page dims. A frame cannot show it (a frame is never modal), so this is the real element.
 * `undimmed-detent` is read when the sheet opens (S11-r): the sheet is shown as a non-modal top-layer dialog and the page is held while it is dimmed.
 */
export const Undimmed: StoryObj = {
  tags: ['focusable'],
  args: { detents: 'medium large', detent: 'medium', 'undimmed-detent': 'medium', grabber: 'auto', closedby: 'any', 'glass-level': 'regular' },
  render: (args) => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', `${page} min-height: 480px;`);
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.textContent = 'Open sheet';
    opener.setAttribute('style', 'background: var(--glass-color-fill); color: var(--glass-color-label); border: 1px solid var(--glass-color-label); padding: 8px 16px; font: inherit;');
    const note = document.createElement('p');
    note.textContent = 'At the medium detent this page stays usable. Above it the sheet is modal.';
    const attributes: Record<string, string> = { 'aria-label': NAME, 'grabber-label': GRABBER_LABEL };
    for (const [name, value] of Object.entries(args as Record<string, unknown>)) {
      if (value !== undefined && value !== '') attributes[name] = String(value);
    }
    const sheet = renderComponent('glass-sheet', attributes, CONTENT) as GlassSheet;
    opener.addEventListener('click', () => void sheet.show());
    root.append(opener, note, sheet);
    return root;
  },
};

// WebGL: sheets over a declared backdrop

/** `glass-backdrop` declares what is behind the glass, so the sheet can draw with real WebGL (without one it uses CSS). */
const BACKDROP_GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';

/**
 * Sheets in phone frames over a `glass-backdrop`: with the WebGL renderer (toolbar `renderer`) the glass is drawn by WebGL,
 * with the others by CSS or SVG. Other stories have no backdrop declared, so their WebGL sheets fall back to CSS.
 */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    register();
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', BACKDROP_GRADIENT);
    const root = grid();
    root.setAttribute('style', `${GRID} padding: 24px;`);
    addFrame(root, { name: 'medium over a backdrop', attributes: TWO });
    addFrame(root, { name: 'large over a backdrop', attributes: { ...TWO, detent: 'large', 'large-glass': 'frosted' } });
    backdrop.append(root);
    return backdrop;
  },
};

/** iOS and macOS: the platform sets the corner radius of the sheet (38 and 16). The sheet has no control size. */
export const Sizes: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = grid();
    for (const platform of ['ios', 'macos']) {
      addFrame(root, { name: `${platform} medium`, attributes: { ...TWO, platform } });
      addFrame(root, { name: `${platform} large`, attributes: { ...TWO, platform, detent: 'large' } });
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
      addFrame(root, { name: 'medium', attributes: TWO });
      addFrame(root, { name: 'large', attributes: { ...TWO, detent: 'large' } });
      addFrame(root, { name: 'grabber pressed', attributes: TWO, grabber: 'press' });
      return root;
    },
  };
}

/** Reduce Transparency: the glass is frostier. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: a stronger grabber. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
