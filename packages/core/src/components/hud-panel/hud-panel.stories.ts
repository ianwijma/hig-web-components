import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { dialogFrames, type DialogFrame } from '../../../../../stories/overlay/anchored-dialog-preview';
import { GlassHudPanelPreview } from '../../../../../stories/overlay/panel-preview';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import { GlassSlider } from '../slider/slider';
import { GlassHudPanel } from './hud-panel';

const meta: Meta = {
  title: 'Components/HUD panel',
  component: 'glass-hud-panel',
  tags: ['autodocs'],
};
export default meta;

const SLIDERS = `<label style="display: grid; gap: 4px">Exposure<glass-slider value="40"></glass-slider></label>
  <label style="display: grid; gap: 4px; margin-block-start: 8px">Contrast<glass-slider value="70"></glass-slider></label>`;
const AT = { heading: 'Adjust', x: '40', y: '30', width: '240' };

function story(frames: readonly DialogFrame[], media = false): StoryObj {
  return {
    // The title bar, the close button and the resize corner are Tab stops.
    tags: ['focusable'],
    render: () => {
      define(GlassHudPanelPreview, GlassSlider);
      // On a dark page axe measures the light text against the page (it cannot see through glass), as for the clear level of the action sheet.
      return dialogFrames('glass-hud-panel-preview', frames, media);
    },
  };
}

/** One HUD panel in a frame. Drag the title bar and the edges, or use the arrow keys on them. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { heading: 'Adjust', x: 40, y: 40, width: 240 },
  render: (args) => {
    define(GlassHudPanelPreview, GlassSlider);
    const attributes = Object.fromEntries(Object.entries(args as Record<string, unknown>).filter(([, value]) => value !== '' && value !== undefined).map(([name, value]) => [name, String(value)]));
    return dialogFrames('glass-hud-panel-preview', [{ name: 'HUD panel', attributes, content: SLIDERS }], true);
  },
};

/** The HUD panel over the page, over media, in right-to-left text and without handles. It is dark in both colour schemes. */
export const States = story(
  [
    { name: 'over the page', attributes: AT, content: SLIDERS },
    { name: 'over media', attributes: { ...AT, media: true }, content: SLIDERS },
    { name: 'right-to-left', attributes: { heading: 'ضبط', width: '240', dir: 'rtl', media: true }, content: SLIDERS },
    { name: 'no-move no-resize closedby="none"', attributes: { ...AT, 'no-move': true, 'no-resize': true, closedby: 'none', media: true }, content: SLIDERS },
  ],
  true,
);

/** Every glass level. `regular` is the default; `thick` keeps the text readable over a bright page. */
export const Levels = story(GLASS_LEVELS.map((level): DialogFrame => ({ name: level, attributes: { ...AT, 'glass-level': level, media: true }, content: SLIDERS })), true);

/** macOS (title bar 31, radius 15) and iOS (44, 26), with the default width. */
export const Sizes = story(['ios', 'macos'].map((platform): DialogFrame => ({ name: platform, attributes: { heading: 'Adjust', platform, x: '10', y: '30', media: true }, content: SLIDERS })), true);

/** The real thing, in the top layer over a page that stays usable. */
export const Live: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassHudPanel, GlassButton, GlassSlider);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px;');
    root.innerHTML = `<glass-button>Adjust</glass-button><glass-hud-panel heading="Adjust">${SLIDERS}</glass-hud-panel>`;
    const panel = root.querySelector('glass-hud-panel') as GlassHudPanel;
    root.querySelector('glass-button')!.addEventListener('click', () => void panel.show());
    return root;
  },
};

/** `glass-backdrop` declares what is behind the glass, so the panel can draw with real WebGL (without one it uses CSS). */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop, GlassHudPanelPreview, GlassSlider);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', '{"type":"linear","angle":135,"stops":[[0,"#14213d"],[0.55,"#7a1f4b"],[1,"#143d2b"]]}');
    const frames = dialogFrames('glass-hud-panel-preview', [{ name: 'over a backdrop', attributes: { ...AT, bare: true }, content: SLIDERS }], true);
    frames.style.background = 'none';
    backdrop.append(frames);
    return backdrop;
  },
};

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  const base = story([{ name: 'over media', attributes: { ...AT, media: true }, content: SLIDERS }], true);
  return {
    ...base,
    render: (...args) => {
      configure(modes);
      return base.render!(...args);
    },
  };
}

/** Reduce Transparency: the glass is frostier. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: a border around the panel. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
