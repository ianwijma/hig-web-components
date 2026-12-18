import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import type { GlassSettings } from '../../config/settings';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { tablerSettings } from '../../icons/tabler.generated';
import {
  defaultStory,
  renderComponent,
  sizesStory,
  statesStory,
  type ComponentStories,
} from '../../../../../stories/template';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassIconButton } from './icon-button';

const meta: Meta = {
  title: 'Components/Icon Button',
  component: 'glass-icon-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const VARIANTS = ['borderless', 'bordered', 'bordered-tinted', 'bordered-prominent', 'glass', 'glass-prominent'] as const;
const ROLES = ['primary', 'destructive', 'cancel'] as const;
const GLASS_VARIANTS = ['glass', 'glass-prominent'] as const;

/** A colourful backdrop behind a glass look, so the glass shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

type Row = ComponentStories['states'][number];

/** One States row. `hold` keeps a pressed, hovered or focused look for the screenshot. */
function row(name: string, attributes: Record<string, string | boolean>, hold?: 'press' | 'hover' | 'focus'): Row {
  const glass = String(attributes.variant ?? '').startsWith('glass');
  return {
    name,
    attributes: {
      type: 'button',
      label: 'Settings',
      ...attributes,
      ...(hold ? { 'data-hold': hold } : {}),
      ...(glass ? { 'data-backdrop': '' } : {}),
    },
    properties: { icon: tablerSettings },
  };
}

function statesRows(): Row[] {
  const rows: Row[] = [];
  for (const variant of VARIANTS) {
    rows.push(
      row(`${variant}: rest`, { variant }),
      row(`${variant}: hover`, { variant }, 'hover'),
      row(`${variant}: pressed`, { variant }, 'press'),
      row(`${variant}: disabled`, { variant, disabled: true }),
      row(`${variant}: loading`, { variant, loading: true }),
    );
  }
  // Only one element can hold focus per page: this is the page's one focus row.
  rows.push(row('bordered: focus-visible', { variant: 'bordered' }, 'focus'));
  for (const role of ROLES) {
    for (const variant of VARIANTS) rows.push(row(`${role} ${variant}`, { variant, 'button-role': role }));
  }
  rows.push(
    row('RTL bordered', { variant: 'bordered', dir: 'rtl' }),
    row('RTL glass', { variant: 'glass', dir: 'rtl' }),
  );
  for (const variant of GLASS_VARIANTS) {
    for (const level of GLASS_LEVELS) rows.push(row(`${variant} level ${level}`, { variant, 'glass-level': level }));
  }
  for (const renderer of ['svg', 'webgl'] as const) {
    for (const variant of GLASS_VARIANTS) {
      rows.push(
        row(`renderer ${renderer} ${variant}`, { variant, renderer }),
        row(`renderer ${renderer} ${variant} pressed`, { variant, renderer }, 'press'),
      );
    }
  }
  return rows;
}

const stories: ComponentStories = {
  tag: 'glass-icon-button',
  register: () => define(GlassIconButton, GlassSurface, GlassSpinner, GlassTablerIcon),
  args: { variant: 'bordered', 'button-role': 'normal', 'control-size': 'medium', type: 'button', label: 'Settings', loading: false, disabled: false, icon: tablerSettings },
  states: statesRows(),
};

/** `holdPress` needs the inner `<button>`, which exists after the first render. This waits for it. */
async function pressWhenRendered(button: HTMLElement): Promise<void> {
  await (button as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await holdPress(button.shadowRoot!.querySelector('button')!);
}

/** `holdFocus` needs the inner `<button>`, which exists after the first render. */
async function focusWhenRendered(button: HTMLElement): Promise<void> {
  await (button as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await holdFocus(button.shadowRoot!.querySelector('button')!);
}

/** Puts the glass rows on a backdrop and starts the held press, hover and focus rows, after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const button of root.querySelectorAll<HTMLElement>('glass-icon-button')) {
    const hold = button.dataset.hold;
    if (hold === 'press') void pressWhenRendered(button);
    if (hold === 'hover') void holdHover(button);
    if (hold === 'focus') void focusWhenRendered(button);
    if ('backdrop' in button.dataset) {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('style', BACKDROP);
      button.replaceWith(wrapper);
      wrapper.append(button);
    }
  }
  return root;
}

const states = statesStory(stories);

/** Every look in rest, hover, pressed, disabled and loading; roles; RTL; glass levels; the svg and webgl renderers. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultButton = defaultStory(stories);

/** One icon button on the system background, so the icon contrast is judged against the real page colour in dark too. */
export const Default: StoryObj = {
  ...defaultButton,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultButton.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

/** iOS and macOS by small, medium and large: a circle on iOS and on macOS large, a rounded rectangle on macOS small and medium. */
export const Sizes: StoryObj = sizesStory({ ...stories, args: { type: 'button', label: 'Settings', icon: tablerSettings } });

/** A grid of every look in rest, disabled and loading, on a backdrop, under one global mode. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);`);
      for (const variant of VARIANTS) {
        for (const extra of [{}, { disabled: true }, { loading: true }] as Record<string, boolean>[]) {
          root.append(renderComponent('glass-icon-button', { type: 'button', label: 'Settings', variant, ...extra }, undefined, { icon: tablerSettings }));
        }
      }
      return root;
    },
  };
}

/** Increase Contrast: a strong border around the icon. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
/** Reduce Transparency: the glass looks become near-solid. */
export const AccessibilityReduceTransparency = modesStory({ transparency: 'reduced' });
