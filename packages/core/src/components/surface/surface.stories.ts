import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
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
    { name: 'tint', attributes: { style: BACKDROP, tint: 'rgb(0 136 255 / 0.35)' } },
    { name: 'renderer svg', attributes: { style: BACKDROP, renderer: 'svg' } },
    { name: 'renderer webgl', attributes: { style: BACKDROP, renderer: 'webgl' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);
