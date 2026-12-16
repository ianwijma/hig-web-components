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

export const Default = defaultStory(stories);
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
