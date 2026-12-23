import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { GlassFullScreenCoverPreview } from '../../../../../stories/overlay/full-screen-cover-preview';
import { renderComponent } from '../../../../../stories/template';

const meta: Meta = {
  title: 'Components/Full Screen Cover',
  component: 'glass-full-screen-cover',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassFullScreenCoverPreview);

/** A small page for the cover: a heading row with a close button, and some text. The close button is a plain `<button>` in the text colour of the cover (the default look of WebKit's button is light in dark mode). */
function page(lines: number): string {
  const rows = Array.from({ length: lines }, (_, index) => `<p style="margin: 0 0 12px">Line ${index + 1}: the cover holds the content of one task.</p>`).join('');
  return `<div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px"><strong>Camera</strong><button type="button" commandfor="cover" command="--close" style="font: inherit; color: inherit; background: transparent; border: 1px solid currentColor; border-radius: 6px; padding: 4px 12px">Done</button></div><div style="padding: 0 16px">${rows}</div>`;
}

const GRID = 'display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start;';

interface Frame {
  name: string;
  attributes?: Record<string, string | boolean>;
  lines?: number;
}

/** One labelled frame. `motion="none"`: the first frame is the final one, so a screenshot does not depend on timing. */
function addFrame(grid: HTMLElement, frame: Frame): void {
  const cell = document.createElement('figure');
  cell.setAttribute('style', 'margin: 0; display: flex; flex-direction: column; gap: 8px');
  const caption = document.createElement('figcaption');
  caption.className = 'glass-story-label';
  caption.textContent = frame.name;
  const element = renderComponent('glass-full-screen-cover-preview', { open: true, motion: 'none', 'aria-label': frame.name, ...frame.attributes }, page(frame.lines ?? 6));
  cell.append(caption, element);
  grid.append(cell);
}

function framesStory(frames: readonly Frame[]): StoryObj {
  return {
    // The close buttons are Tab stops.
    tags: ['focusable'],
    render: () => {
      register();
      const root = document.createElement('div');
      root.className = 'glass-story';
      root.setAttribute('style', `${GRID} padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label);`);
      for (const frame of frames) addFrame(root, frame);
      return root;
    },
  };
}

/** A cover that fills its frame (the window in a real page). */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { closedby: 'closerequest' },
  render: (args) => {
    register();
    const root = document.createElement('div');
    root.className = 'glass-story';
    root.setAttribute('style', `${GRID} padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label);`);
    const attributes: Record<string, string> = {};
    for (const [name, value] of Object.entries(args as Record<string, unknown>)) {
      if (value !== undefined && value !== '') attributes[name] = String(value);
    }
    addFrame(root, { name: 'cover', attributes });
    return root;
  },
};

/** The cover in its states: short content, content that scrolls, no safe area, right to left. */
export const States = framesStory([
  { name: 'short content', lines: 3 },
  { name: 'long content (scrolls)', lines: 40 },
  { name: 'closedby none', attributes: { closedby: 'none' } },
  { name: 'RTL', attributes: { dir: 'rtl' } },
]);

/** The safe-area padding: none, a notch and a home indicator, and the default of the window. */
export const Sizes = framesStory([
  { name: 'default safe area', attributes: {} },
  {
    name: 'notch and home indicator',
    attributes: { style: '--glass-full-screen-cover-padding-block-start: 47px; --glass-full-screen-cover-padding-block-end: 34px;' },
  },
  {
    name: 'landscape insets',
    attributes: { style: '--glass-full-screen-cover-padding-inline-start: 47px; --glass-full-screen-cover-padding-inline-end: 47px;' },
  },
  // A regular-width (tablet) window: the cover still fills all of it.
  { name: 'regular width', attributes: { style: 'inline-size: 768px;' } },
]);

// Global modes: the setting is global, so each mode is its own story.

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  const frames = framesStory([{ name: 'cover' }]);
  return {
    ...frames,
    render: (args, context) => {
      configure(modes);
      return frames.render!(args, context);
    },
  };
}

/** Reduce Transparency: the cover is opaque already, so it looks the same. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: the cover with the setting on. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
