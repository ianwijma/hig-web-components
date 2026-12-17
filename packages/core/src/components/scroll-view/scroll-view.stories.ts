import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, type ComponentStories } from '../../../../../stories/template';
import { holdOverscroll, scrollToState } from '../../../../../stories/scroll';
import { GlassSurface } from '../surface/surface';
import { GlassSeparator } from '../separator/separator';
import { GlassScrollView } from './scroll-view';

const meta: Meta = {
  title: 'Components/Scroll view',
  component: 'glass-scroll-view',
  tags: ['autodocs'],
};
export default meta;

/** The busy background behind the edge bands, so the blur is visible. */
const BACKDROP =
  'background: repeating-linear-gradient(45deg, var(--glass-color-indigo) 0 14px, var(--glass-color-yellow) 14px 28px, var(--glass-color-pink) 28px 42px);';
/** A box for a scroll view in a story row (a scroll view needs a size to scroll). */
const BOX = 'inline-size: 200px; block-size: 160px;';

function register(): void {
  define(GlassScrollView);
  define(GlassSurface);
  define(GlassSeparator);
}

/** Thirty rows with a separator between them and two glass cards, so every edge has content behind it. */
const CONTENT = `${Array.from({ length: 30 }, (_, index) => `${index > 0 ? '<glass-separator></glass-separator>' : ''}<div style="padding: 8px 12px; font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans); color: var(--glass-color-label);">Row ${index + 1}</div>`).join('')}<glass-surface style="display: block; margin: 8px; padding: 8px;">Card</glass-surface><glass-surface style="display: block; margin: 8px; padding: 8px;">Card</glass-surface>`;

const stories: ComponentStories = {
  tag: 'glass-scroll-view',
  register,
  args: { 'edge-effect': 'automatic', edges: 'top bottom', scrollbar: 'thin', style: `${BOX} ${BACKDROP}` },
  content: CONTENT,
  states: [],
};

/** A scroll view on the backdrop, from attributes. */
function make(attributes: Record<string, string | boolean>): HTMLElement {
  const view = document.createElement('glass-scroll-view');
  view.setAttribute('style', `${BOX} ${BACKDROP}`);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    view.setAttribute(name, value === true ? '' : value);
  }
  view.innerHTML = CONTENT;
  return view;
}

/** A labelled grid of scroll views. */
function grid(rows: { name: string; attributes: Record<string, string | boolean>; after?: (view: HTMLElement) => void }[]): HTMLElement {
  register();
  const root = document.createElement('div');
  root.setAttribute(
    'style',
    'display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);',
  );
  for (const row of rows) {
    const cell = document.createElement('div');
    const caption = document.createElement('div');
    caption.textContent = row.name;
    const view = make(row.attributes);
    cell.append(caption, view);
    root.append(cell);
    if (row.after) row.after(view);
  }
  return root;
}

/** A scroll view with the edge effect on (`automatic`); edit the attributes in the controls. */
export const Default = defaultStory(stories);

/** Where the content is scrolled to: at the start (no band), in the middle (both) and at the end (bottom none). */
export const States: StoryObj = {
  render: () =>
    grid([
      { name: 'at start', attributes: {} },
      { name: 'middle', attributes: {}, after: (view) => void scrollToState(view, { top: 200 }) },
      { name: 'end', attributes: {}, after: (view) => void scrollToState(view, { top: 100000 }) },
      { name: 'RTL middle', attributes: { dir: 'rtl' }, after: (view) => void scrollToState(view, { top: 200 }) },
    ]),
};

/** The edge effect styles in the middle of the content: soft, hard, none and automatic. */
export const Styles: StoryObj = {
  render: () => {
    const toMiddle = (view: HTMLElement): void => void scrollToState(view, { top: 200 });
    return grid([
      { name: 'automatic', attributes: { 'edge-effect': 'automatic' }, after: toMiddle },
      { name: 'soft', attributes: { 'edge-effect': 'soft' }, after: toMiddle },
      { name: 'hard', attributes: { 'edge-effect': 'hard' }, after: toMiddle },
      { name: 'none', attributes: { 'edge-effect': 'none' }, after: toMiddle },
    ]);
  },
};

/** Platform by control size (the edge band height follows the size). */
export const Sizes: StoryObj = {
  render: () => {
    const toMiddle = (view: HTMLElement): void => void scrollToState(view, { top: 200 });
    const rows: Parameters<typeof grid>[0] = [];
    for (const platform of ['ios', 'macos']) {
      for (const size of ['small', 'medium', 'large']) {
        rows.push({ name: `${platform} ${size}`, attributes: { platform, 'control-size': size }, after: toMiddle });
      }
    }
    return grid(rows);
  },
};

/** Which edges get a band: top, bottom, leading, trailing, all. Content scrolls on both axes. */
export const Edges: StoryObj = {
  render: () => {
    const toMiddle = (view: HTMLElement): void => void scrollToState(view, { top: 200, inline: 60 });
    return grid([
      { name: 'top bottom', attributes: { edges: 'top bottom' }, after: toMiddle },
      { name: 'top', attributes: { edges: 'top' }, after: toMiddle },
      { name: 'leading trailing', attributes: { edges: 'leading trailing' }, after: toMiddle },
      { name: 'all', attributes: { edges: 'all' }, after: toMiddle },
      { name: 'all, RTL', attributes: { edges: 'all', dir: 'rtl' }, after: toMiddle },
    ]);
  },
};

/** The scrollbar styles: thin (default), auto (system width) and hidden. */
export const Scrollbars: StoryObj = {
  render: () =>
    grid([
      { name: 'thin', attributes: { scrollbar: 'thin' } },
      { name: 'auto', attributes: { scrollbar: 'auto' } },
      { name: 'hidden', attributes: { scrollbar: 'hidden' } },
    ]),
};

/** Keyboard focus on the scroll view: the focus ring (an overflowing scroll view is a tab stop). */
export const Focused: StoryObj = {
  render: () =>
    grid([
      {
        name: 'focused',
        attributes: { 'aria-label': 'Rows' },
        after: (view) => {
          // The tab stop is set a frame after the first render, so wait for it.
          void (async () => {
            await (view as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            view.focus({ focusVisible: true } as FocusOptions);
          })();
        },
      },
    ]),
};

/** Pulled past the top edge (rubber band): the band follows the stretch. */
export const Overscrolled: StoryObj = {
  render: () =>
    grid([
      { name: 'past the top', attributes: { platform: 'ios' }, after: (view) => void holdOverscroll(view, 0, -60) },
      {
        name: 'past the end',
        attributes: { platform: 'ios' },
        after: (view) =>
          void scrollToState(view, { top: 100000 }).then(() => holdOverscroll(view, 0, 60)),
      },
    ]),
};

/** The Styles row under Increase Contrast. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    return (Styles.render as () => HTMLElement)();
  },
};

/** The Styles row under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    register();
    configure({ transparency: 'reduced' });
    return (Styles.render as () => HTMLElement)();
  },
};

/** The Styles row with both modes on. */
export const AccessibilityBoth: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more', transparency: 'reduced' });
    return (Styles.render as () => HTMLElement)();
  },
};
