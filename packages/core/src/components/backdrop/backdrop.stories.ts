import type { Meta } from '@storybook/web-components-vite';
import { define } from '../../define';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSurface } from '../surface/surface';
import { GlassBackdrop } from './backdrop';

const meta: Meta = {
  title: 'Components/Backdrop',
  component: 'glass-backdrop',
  tags: ['autodocs'],
};
export default meta;

const GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';
const RADIAL = '{"type":"radial","stops":[[0,"#64d2ff"],[0.6,"#bf5af2"],[1,"#30d158"]]}';

/** Size and padding of the backdrop, so a surface sits well inside it. */
const BOX = 'padding: var(--glass-space-content); min-inline-size: 240px; min-block-size: 120px;';

/** Glass over the backdrop. The surface takes its renderer from the toolbar, so the matrix shows css, svg and webgl. */
const CONTENT = '<glass-surface style="padding: var(--glass-space-content); color: var(--glass-color-label);">Glass over a backdrop</glass-surface>';

const stories: ComponentStories = {
  tag: 'glass-backdrop',
  register: () => {
    define(GlassBackdrop, GlassSurface);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
  },
  args: { style: BOX, gradient: GRADIENT },
  content: CONTENT,
  states: [
    { name: 'linear gradient', attributes: { style: BOX, gradient: GRADIENT } },
    { name: 'radial gradient', attributes: { style: BOX, gradient: RADIAL } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);
