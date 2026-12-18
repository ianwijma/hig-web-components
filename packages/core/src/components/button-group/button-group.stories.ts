import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import type { GlassSettings } from '../../config/settings';
import { configure } from '../../config/store';
import { tablerBold, tablerItalic, tablerUnderline } from '../../icons/tabler.generated';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdPress } from '../../../../../stories/press';
import { GlassButton } from '../button/button';
import { GlassEffectGroup } from '../effect-group/effect-group';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassButtonGroup } from './button-group';

const meta: Meta = {
  title: 'Components/Button Group',
  component: 'glass-button-group',
  // Every story has buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A colourful backdrop behind the glass, so the merged shape shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/** Registers every element the stories use. */
function register(): void {
  define(GlassButtonGroup, GlassEffectGroup, GlassButton, GlassIconButton, GlassSurface, GlassSpinner, GlassTablerIcon);
}

/** Three text buttons with the given look. */
function buttons(variant: string, attributes = ''): string {
  return ['Cut', 'Copy', 'Paste'].map((label) => `<glass-button type="button" variant="${variant}" ${attributes}>${label}</glass-button>`).join('');
}

type Row = ComponentStories['states'][number];

/** One States row: the group markup goes in a backdrop through `innerHTML` of a wrapper. */
function row(name: string, content: string, attributes: Record<string, string | boolean> = {}): Row {
  return { name, attributes: { 'aria-label': name, ...attributes }, properties: { innerHTML: content } };
}

const stories: ComponentStories = {
  tag: 'glass-button-group',
  register,
  args: { orientation: 'horizontal' },
  content: buttons('glass'),
  states: [
    row('glass', buttons('glass')),
    row('glass-prominent', buttons('glass-prominent')),
    row(
      'mixed glass and glass-prominent',
      '<glass-button type="button" variant="glass">Cut</glass-button><glass-button type="button" variant="glass-prominent">Copy</glass-button><glass-button type="button" variant="glass">Paste</glass-button>',
    ),
    row('pressed member', buttons('glass').replace('type="button"', 'type="button" data-hold="press"')),
    row('disabled member', buttons('glass').replace('type="button"', 'type="button" disabled')),
    row('bordered (does not merge)', buttons('bordered')),
    row('bordered-prominent (does not merge)', buttons('bordered-prominent')),
    row(
      'icon buttons',
      ['Bold', 'Italic', 'Underline']
        .map((label, index) => `<glass-icon-button type="button" variant="glass" label="${label}" data-icon="${index}"></glass-icon-button>`)
        .join(''),
    ),
    row('vertical', buttons('glass'), { orientation: 'vertical' }),
    row('RTL', buttons('glass'), { dir: 'rtl' }),
  ],
};

/** `holdPress` needs the inner `<button>`, which exists after the first render. */
async function pressWhenRendered(button: HTMLElement): Promise<void> {
  await (button as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await holdPress(button.shadowRoot!.querySelector('button')!);
}

const ICONS = [tablerBold, tablerItalic, tablerUnderline];

/** Gives the icon buttons their icon data (a property), holds the pressed rows and puts every group on a backdrop. */
function decorate(root: HTMLElement): HTMLElement {
  for (const button of root.querySelectorAll<HTMLElement>('glass-icon-button[data-icon]')) {
    (button as unknown as { icon: unknown }).icon = ICONS[Number(button.dataset.icon)];
  }
  for (const button of root.querySelectorAll<HTMLElement>('glass-button[data-hold="press"]')) void pressWhenRendered(button);
  for (const group of root.querySelectorAll<HTMLElement>('glass-button-group')) {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('style', BACKDROP);
    group.replaceWith(wrapper);
    wrapper.append(group);
  }
  return root;
}

type Render = (args: unknown, context: unknown) => HTMLElement;

// No shared `content`: the template would set it after the row's own `innerHTML` and replace the row's buttons.
const states = statesStory({ ...stories, content: undefined });

/** Glass looks that merge into one shape, a pressed and a disabled member, looks that do not merge, icon buttons, vertical and RTL. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorate((states.render as Render)(args, context)),
};

const defaultGroup = defaultStory(stories);

/** Three glass buttons in one capsule. */
export const Default: StoryObj = {
  ...defaultGroup,
  argTypes: { orientation: { control: 'inline-radio', options: ['horizontal', 'vertical'] } },
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', BACKDROP);
    const group = (defaultGroup.render as Render)(args, context);
    group.setAttribute('aria-label', 'Clipboard');
    root.append(group);
    return root;
  },
};

const sizes = sizesStory({ ...stories, args: {} });

/** iOS and macOS by small, medium and large buttons. The size and platform go to the group and to its buttons. */
export const Sizes: StoryObj = {
  ...sizes,
  render: (args, context) => {
    const root = (sizes.render as Render)(args, context);
    for (const group of root.querySelectorAll<HTMLElement>('glass-button-group')) {
      const size = group.getAttribute('control-size');
      const platform = group.getAttribute('platform');
      for (const button of group.querySelectorAll('glass-button')) {
        if (size) button.setAttribute('control-size', size);
        if (platform) button.setAttribute('platform', platform);
      }
      group.setAttribute('aria-label', 'Clipboard');
      const wrapper = document.createElement('div');
      wrapper.setAttribute('style', BACKDROP);
      group.replaceWith(wrapper);
      wrapper.append(group);
    }
    return root;
  },
};

/** The buttons in a column. */
export const Vertical: StoryObj = {
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', BACKDROP);
    root.append(renderComponent('glass-button-group', { orientation: 'vertical', 'aria-label': 'Clipboard' }, buttons('glass')));
    return root;
  },
};

/** A grid of every merging and non-merging look under one global mode. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      register();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; gap: var(--glass-space-content);`);
      for (const variant of ['glass', 'glass-prominent', 'bordered']) {
        root.append(renderComponent('glass-button-group', { 'aria-label': variant }, buttons(variant)));
      }
      return root;
    },
  };
}

/** Increase Contrast: one outline around the merged shape. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
/** Reduce Transparency: the merged glass becomes near-solid. */
export const AccessibilityReduceTransparency = modesStory({ transparency: 'reduced' });
