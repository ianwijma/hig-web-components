import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, renderComponent, sideBySide, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassColorPicker } from './color-picker';

const meta: Meta = {
  title: 'Components/Color picker',
  component: 'glass-color-picker',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The picker has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const LABEL = 'Tint';

const stories: ComponentStories = {
  tag: 'glass-color-picker',
  register: () => define(GlassColorPicker),
  args: { value: '#0f74cf', view: 'grid', alpha: false, disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'grid', attributes: { 'aria-label': 'Grid view', value: '#0b6bc1' } },
    { name: 'spectrum', attributes: { 'aria-label': 'Spectrum view', view: 'spectrum', value: '#33cc66' } },
    { name: 'sliders', attributes: { 'aria-label': 'Sliders view', view: 'sliders', value: '#ff9500' } },
    { name: 'opacity', attributes: { 'aria-label': 'With opacity', view: 'sliders', alpha: true, value: '#af52de80' } },
    { name: 'disabled', attributes: { 'aria-label': 'Disabled', view: 'spectrum', value: '#ff3b30', disabled: true } },
  ],
  // The picker has one size per platform.
  sizes: { attribute: 'control-size', values: ['medium'] },
  page: true,
};

/** The three views on both platforms, in a wrapper with the given attributes. */
function views(attributes: Record<string, string>): HTMLElement {
  stories.register?.();
  const root = wrapper();
  for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
  const grid = document.createElement('div');
  grid.setAttribute('style', 'display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);');
  for (const platform of ['ios', 'macos']) {
    for (const view of ['grid', 'spectrum', 'sliders']) {
      grid.append(renderComponent('glass-color-picker', { 'aria-label': `${view} ${platform}`, platform, view, alpha: view === 'sliders', value: view === 'grid' ? '#ffffff' : '#0f74cf99' }));
    }
  }
  root.append(grid);
  return root;
}

export const Default = defaultStory(stories);
export const States = sideBySide(statesStory(stories), 480);
export const Sizes = sizesStory(stories);
export const RTL: StoryObj = { render: () => views({ dir: 'rtl' }) };
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return views({});
  },
};
