import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { defaultStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { accessibility, bar, el, grid, iconButton, registerToolbars, styleGroup } from '../../../../../stories/toolbar';
import { tablerBold, tablerItalic } from '../../icons/tabler.generated';

const meta: Meta = {
  title: 'Components/Toolbar group',
  component: 'glass-toolbar-group',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

const stories: ComponentStories = {
  tag: 'glass-toolbar-group',
  register: registerToolbars,
  args: { label: 'Text style', orientation: 'horizontal' },
  content:
    '<glass-button type="button" variant="glass">Bold</glass-button><glass-button type="button" variant="glass">Italic</glass-button><glass-button type="button" variant="glass">Underline</glass-button>',
  states: [],
};

/** Three glass buttons in one capsule; edit the attributes in the controls. */
const defaultBase = defaultStory(stories);
export const Default: StoryObj = {
  ...defaultBase,
  render: (args, context) => {
    const page = wrapper();
    page.append((defaultBase.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return page;
  },
};

/** The group in a bar, a disabled member, vertical, and right-to-left. */
export const States: StoryObj = {
  render: () => {
    const disabled = el('glass-toolbar-group', { label: 'Text style' });
    disabled.append(iconButton('Bold', tablerBold), iconButton('Italic', tablerItalic, { disabled: true }));
    const vertical = styleGroup({ orientation: 'vertical' });
    return grid([
      { name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup()] }) },
      { name: 'ios disabled member', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [disabled] }) },
      { name: 'ios RTL', element: bar('glass-toolbar', { attributes: { platform: 'ios', dir: 'rtl' }, centre: [styleGroup()] }) },
      { name: 'vertical, outside a bar', element: vertical },
    ]);
  },
};

/** The group in a bar on each platform: the sizes follow the platform. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup()] }) },
      { name: 'macos', element: bar('glass-toolbar', { attributes: { platform: 'macos' }, centre: [styleGroup()] }) },
    ]),
};

/** One group per glass level. */
export const GlassLevels: StoryObj = {
  render: () =>
    grid(
      GLASS_LEVELS.map((level) => ({
        name: `glass level ${level}`,
        element: bar('glass-toolbar', { attributes: { platform: 'ios', 'glass-level': level }, centre: [styleGroup()] }),
      })),
    ),
};

/** Outside a bar the group behaves as a button group: one capsule, every button a Tab stop. */
export const Standalone: StoryObj = {
  render: () => grid([{ name: 'standalone', element: styleGroup() }]),
};

/** The group under Increase Contrast. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    accessibility('contrast');
    return grid([{ name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup()] }) }]);
  },
};

/** The group under Reduce Transparency. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    accessibility('transparency');
    return grid([{ name: 'ios', element: bar('glass-toolbar', { attributes: { platform: 'ios' }, centre: [styleGroup()] }) }]);
  },
};
