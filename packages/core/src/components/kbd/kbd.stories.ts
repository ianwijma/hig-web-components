import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { TEXT_STYLES } from '../../tokens/metrics';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassKbd } from './kbd';

const meta: Meta = {
  title: 'Components/Kbd',
  component: 'glass-kbd',
  tags: ['autodocs'],
};
export default meta;

// No glass in kbd, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-kbd',
  register: () => define(GlassKbd),
  args: { keys: 'mod+shift+k', variant: 'plain' },
  // Shown by the slot row only: the other rows set `keys`, which wins over the slot.
  content: 'Free text',
  states: [
    { name: 'plain', attributes: { keys: 'mod+shift+k' } },
    { name: 'keycap', attributes: { keys: 'mod+shift+k', variant: 'keycap' } },
    { name: 'Apple keys forced', attributes: { keys: 'ctrl+alt+shift+cmd+enter', 'key-style': 'apple' } },
    { name: 'PC keys forced', attributes: { keys: 'ctrl+alt+shift+cmd+enter', 'key-style': 'pc' } },
    { name: 'Apple keycap', attributes: { keys: 'mod+backspace', variant: 'keycap', 'key-style': 'apple' } },
    { name: 'PC keycap', attributes: { keys: 'mod+backspace', variant: 'keycap', 'key-style': 'pc' } },
    { name: 'named keys', attributes: { keys: 'escape+tab+space+up+pagedown+f12', variant: 'keycap', 'key-style': 'apple' } },
    { name: 'slot text', attributes: {} },
    { name: 'slot text keycap', attributes: { variant: 'keycap' } },
    { name: 'RTL', attributes: { keys: 'mod+shift+k', variant: 'keycap', dir: 'rtl' } },
    { name: 'motion none', attributes: { keys: 'mod+shift+k', motion: 'none' } },
  ],
};

// Kbd has no surface of its own and inherits the text colour, so the default story sits on the page background:
// in dark the light label would otherwise stand on the white canvas.
const plainDefault = defaultStory(stories);
export const Default: StoryObj = {
  ...plainDefault,
  render: (args, context) => {
    const host = document.createElement('div');
    host.style.cssText = 'padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label);';
    host.append((plainDefault.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return host;
  },
};
export const States = statesStory(stories);
// Every text style as a column, on iOS and macOS rows.
const sizes = sizesStory({
  ...stories,
  args: { keys: 'mod+shift+k', variant: 'keycap' },
  sizes: { attribute: 'text-style', values: TEXT_STYLES.map((style) => style.name) },
});
export const Sizes = sizes;

/** Increase Contrast: the keycap rows with the stronger border. */
const keycaps = statesStory({ ...stories, states: stories.states.filter((state) => state.attributes.variant === 'keycap') });
export const AccessibilityIncreaseContrast: StoryObj = {
  ...keycaps,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (keycaps.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
