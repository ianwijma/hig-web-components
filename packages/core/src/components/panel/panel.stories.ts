import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { dialogFrames, type DialogFrame } from '../../../../../stories/overlay/anchored-dialog-preview';
import { GlassPanelPreview } from '../../../../../stories/overlay/panel-preview';
import { configure } from '../../config/store';
import { define } from '../../define';
import { GlassButton } from '../button/button';
import { GlassSlider } from '../slider/slider';
import { GlassPanel } from './panel';

const meta: Meta = {
  title: 'Components/Panel',
  component: 'glass-panel',
  tags: ['autodocs'],
};
export default meta;

const SLIDERS = `<label style="display: grid; gap: 4px">Size<glass-slider value="40"></glass-slider></label>
  <label style="display: grid; gap: 4px; margin-block-start: 8px">Spacing<glass-slider value="70"></glass-slider></label>`;
const LONG = Array.from({ length: 14 }, (_, index) => `<div style="padding-block: 4px">Style ${index + 1}</div>`).join('');

function story(frames: readonly DialogFrame[]): StoryObj {
  return {
    // The title bar, the close button and the resize corner are Tab stops.
    tags: ['focusable'],
    render: () => {
      define(GlassPanelPreview, GlassSlider);
      return dialogFrames('glass-panel-preview', frames);
    },
  };
}

/** One panel in a frame. Drag the title bar and the edges, or use the arrow keys on them. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { heading: 'Fonts', x: 30, y: 40, width: 260 },
  render: (args) => {
    define(GlassPanelPreview, GlassSlider);
    const attributes = Object.fromEntries(Object.entries(args as Record<string, unknown>).filter(([, value]) => value !== '' && value !== undefined).map(([name, value]) => [name, String(value)]));
    return dialogFrames('glass-panel-preview', [{ name: 'panel', attributes, content: SLIDERS }]);
  },
};

/** The panel in its states: place, size, content that scrolls, what the user may do, direction. */
export const States = story([
  { name: 'no place: top, inline end', attributes: { heading: 'Fonts', width: '220' }, content: SLIDERS },
  { name: 'right-to-left', attributes: { heading: 'خطوط', dir: 'rtl', width: '220' }, content: SLIDERS },
  { name: 'more than fits (scrolls)', attributes: { heading: 'Styles', x: '40', y: '30', width: '220', height: '200' }, content: LONG },
  { name: 'long title', attributes: { heading: 'Paragraph and character styles', x: '40', y: '30', width: '220' }, content: SLIDERS },
  { name: 'no-move no-resize', attributes: { heading: 'Fonts', x: '40', y: '30', width: '220', 'no-move': true, 'no-resize': true }, content: SLIDERS },
  { name: 'closedby="none"', attributes: { heading: 'Fonts', x: '40', y: '30', width: '220', closedby: 'none' }, content: SLIDERS },
]);

/** macOS (title bar 31, radius 15) and iOS (44, 26), with the default width. */
export const Sizes = story(['ios', 'macos'].map((platform): DialogFrame => ({ name: platform, attributes: { heading: 'Fonts', platform, x: '10', y: '30' }, content: SLIDERS })));

/** The real thing, in the top layer: two panels over a page that stays usable. A click brings a panel to the front. */
export const Live: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassPanel, GlassButton, GlassSlider);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px; display: flex; gap: 16px; align-items: start;');
    root.innerHTML = `<glass-button>Fonts</glass-button><glass-button>Styles</glass-button>
      <glass-panel heading="Fonts">${SLIDERS}</glass-panel><glass-panel heading="Styles" x="160" y="120" height="240">${LONG}</glass-panel>`;
    const panels = [...root.querySelectorAll('glass-panel')] as GlassPanel[];
    root.querySelectorAll('glass-button').forEach((button, index) => button.addEventListener('click', () => void panels[index]!.show()));
    return root;
  },
};

/** Increase Contrast: a clear line around the panel. (Reduce Transparency changes nothing: the panel is not glass.) */
export const AccessibilityIncreaseContrast: StoryObj = {
  tags: ['focusable'],
  render: () => {
    configure({ contrast: 'more' });
    define(GlassPanelPreview, GlassSlider);
    return dialogFrames('glass-panel-preview', [{ name: 'panel', attributes: { heading: 'Fonts', x: '40', y: '30', width: '220' }, content: SLIDERS }]);
  },
};
