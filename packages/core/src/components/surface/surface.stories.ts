import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import type { GlassSettings } from '../../config/settings';
import { define } from '../../define';
import {
  defaultStory,
  renderComponent,
  sizesStory,
  statesStory,
  type ComponentStories,
} from '../../../../../stories/template';
import { GlassSurface } from './surface';

const meta: Meta = {
  title: 'Components/Surface',
  component: 'glass-surface',
  tags: ['autodocs'],
};
export default meta;

/** Size, padding and a colourful backdrop behind the surface, so the glass shows. */
const BACKDROP =
  'padding: var(--glass-space-content); min-inline-size: 160px; text-align: center; color: var(--glass-color-label); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

const stories: ComponentStories = {
  tag: 'glass-surface',
  register: () => define(GlassSurface),
  args: { style: BACKDROP },
  content: 'Glass surface',
  states: [
    { name: 'default (capsule)', attributes: { style: BACKDROP } },
    { name: 'radius 12', attributes: { style: BACKDROP, radius: '12' } },
    { name: 'radius small', attributes: { style: BACKDROP, radius: 'small' } },
    { name: 'radius medium', attributes: { style: BACKDROP, radius: 'medium' } },
    { name: 'radius large', attributes: { style: BACKDROP, radius: 'large' } },
    { name: 'radius popover', attributes: { style: BACKDROP, radius: 'popover' } },
    { name: 'tint', attributes: { style: BACKDROP, tint: 'rgb(0 136 255 / 0.35)' } },
    { name: 'renderer svg', attributes: { style: BACKDROP, renderer: 'svg' } },
    { name: 'renderer webgl', attributes: { style: BACKDROP, renderer: 'webgl' } },
  ],
};

const LEVELS = ['frosted', 'thick', 'regular', 'thin', 'clear'] as const;

/** A busy backdrop (stripes and blobs), so every level shows how much it blurs and tints. */
const BUSY =
  'display: flex; gap: var(--glass-space-content); flex-wrap: wrap; padding: var(--glass-space-content); background: repeating-linear-gradient(45deg, var(--glass-color-red) 0 12px, var(--glass-color-yellow) 12px 24px, var(--glass-color-blue) 24px 36px);';
const CELL = 'min-inline-size: 120px; padding: var(--glass-space-content); text-align: center; color: var(--glass-color-label);';

/** One labelled surface per level over a busy backdrop. */
function levelRow(): HTMLElement {
  const row = document.createElement('div');
  row.setAttribute('style', BUSY);
  for (const level of LEVELS) row.append(renderComponent('glass-surface', { 'glass-level': level, style: CELL }, level));
  return row;
}

/** Builds a story with one row of five levels. Global modes use `configure()`; the toolbar decorator resets config before the next story. */
function levelsStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      define(GlassSurface);
      configure(modes);
      const root = document.createElement('div');
      root.append(levelRow());
      return root;
    },
  };
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const RENDERERS = ['css', 'svg', 'webgl'] as const;
/** The tail: 39 x 13 px (the macOS popover arrow of the kit, 56 wide on iOS). Its size is a story number, not a token. */
const TAIL = { width: 39, height: 13 };
/** A surface box with the tail strip included: the body is the box minus the tail height on the tail side. */
const ARROW_BOX = 'inline-size: 200px; block-size: 90px; display: flex; align-items: center; justify-content: center; text-align: center; color: var(--glass-color-label);';

/** One surface with a tail on `side`, `offset` px from the start of that edge (`centre` is the middle of the edge). */
function arrowCell(side: (typeof SIDES)[number], offset: number | 'centre', renderer: string, scheme: string): HTMLElement {
  const horizontal = side === 'top' || side === 'bottom';
  const length = horizontal ? 200 : 90;
  const at = offset === 'centre' ? length / 2 : offset;
  const cell = renderComponent(
    'glass-surface',
    { radius: 'popover', renderer, 'color-scheme': scheme, style: `${ARROW_BOX} padding-${side}: ${TAIL.height}px;` },
    `${side}, ${offset === 'centre' ? 'centred' : `${offset}px`}`,
    { tail: { side, offset: at, ...TAIL } },
  );
  return cell;
}

/** A busy backdrop for one colour scheme. */
function arrowBackdrop(scheme: 'light' | 'dark', renderer: string): HTMLElement {
  const grid = document.createElement('div');
  grid.setAttribute(
    'style',
    `color-scheme: ${scheme}; display: grid; grid-template-columns: repeat(2, max-content); gap: 28px 36px; padding: 36px; background: repeating-linear-gradient(45deg, var(--glass-color-red) 0 12px, var(--glass-color-yellow) 12px 24px, var(--glass-color-blue) 24px 36px);`,
  );
  // Every side in the middle of its edge, and the four tails that sit near an edge (the offset is clamped clear of the corner radius).
  for (const [side, offset] of [
    ['top', 'centre'],
    ['top', 24],
    ['bottom', 'centre'],
    ['bottom', 176],
    ['left', 'centre'],
    ['left', 10],
    ['right', 'centre'],
    ['right', 90],
  ] as const) {
    grid.append(arrowCell(side, offset, renderer, scheme));
  }
  return grid;
}

export const Default = defaultStory(stories);
/**
 * The tail (arrow) of a surface, as a popover draws it: all four sides, a tail in the middle and one near the edge (it is
 * clamped clear of the corner), light and dark. Pick the renderer with the control; `Renderers` shows all three.
 */
export const Arrow: StoryObj = {
  args: { renderer: 'css' },
  argTypes: { renderer: { control: 'inline-radio', options: [...RENDERERS] } },
  render: (args) => {
    define(GlassSurface);
    const root = document.createElement('div');
    root.setAttribute('style', 'display: flex; flex-wrap: wrap; gap: 24px;');
    for (const scheme of ['light', 'dark'] as const) root.append(arrowBackdrop(scheme, String(args.renderer ?? 'css')));
    return root;
  },
};
/** The tail in each renderer, in one row of three: the shape, the rim and the shadow follow the arrow in css, svg and webgl. */
export const ArrowRenderers: StoryObj = {
  render: () => {
    define(GlassSurface);
    const root = document.createElement('div');
    root.setAttribute('style', 'display: flex; flex-wrap: wrap; gap: 24px;');
    for (const renderer of RENDERERS) root.append(arrowBackdrop('light', renderer));
    return root;
  },
};
/** The five levels side by side over a busy backdrop. */
export const Levels = levelsStory({});
/** Reduce Transparency: every level becomes near-solid frost. The setting is global, so each mode is its own story. */
export const AccessibilityReduceTransparency = levelsStory({ transparency: 'reduced' });
/** Increase Contrast: stronger tint, 2px border, no shadow, bold label-coloured text. */
export const AccessibilityIncreaseContrast = levelsStory({ contrast: 'more' });
/** Reduce Transparency and Increase Contrast together. */
export const AccessibilityBoth = levelsStory({ transparency: 'reduced', contrast: 'more' });
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);
