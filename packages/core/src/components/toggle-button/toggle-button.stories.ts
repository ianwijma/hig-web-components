import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import type { GlassSettings } from '../../config/settings';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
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
import { GlassToggleButton } from './toggle-button';

const meta: Meta = {
  title: 'Components/Toggle button',
  component: 'glass-toggle-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const VARIANTS = ['borderless', 'bordered', 'bordered-tinted', 'bordered-prominent', 'glass', 'glass-prominent'] as const;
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
      ...attributes,
      ...(hold ? { 'data-hold': hold } : {}),
      ...(glass ? { 'data-backdrop': '' } : {}),
    },
  };
}

function statesRows(): Row[] {
  const rows: Row[] = [];
  for (const variant of VARIANTS) {
    rows.push(
      row(`${variant}: off`, { variant }),
      row(`${variant}: on`, { variant, pressed: true }),
      row(`${variant}: off hover`, { variant }, 'hover'),
      row(`${variant}: on hover`, { variant, pressed: true }, 'hover'),
      row(`${variant}: off pressed`, { variant }, 'press'),
      row(`${variant}: on pressed`, { variant, pressed: true }, 'press'),
      row(`${variant}: off disabled`, { variant, disabled: true }),
      row(`${variant}: on disabled`, { variant, pressed: true, disabled: true }),
      row(`${variant}: on loading`, { variant, pressed: true, loading: true }),
    );
  }
  // Only one element can hold focus per page: this is the page's one focus row.
  rows.push(row('on: focus-visible', { pressed: true }, 'focus'));
  rows.push(row('RTL on', { pressed: true, dir: 'rtl' }), row('RTL off glass', { variant: 'glass', dir: 'rtl' }));
  for (const variant of GLASS_VARIANTS) {
    for (const level of GLASS_LEVELS) rows.push(row(`off ${variant} level ${level}`, { variant, 'glass-level': level }));
  }
  for (const renderer of ['svg', 'webgl'] as const) rows.push(row(`renderer ${renderer} off glass`, { variant: 'glass', renderer }));
  return rows;
}

const stories: ComponentStories = {
  tag: 'glass-toggle-button',
  register: () => define(GlassToggleButton, GlassSurface, GlassSpinner),
  args: { variant: 'bordered', 'control-size': 'medium', pressed: false, loading: false, disabled: false },
  content: 'Bold',
  states: statesRows(),
};

async function whenRendered(button: HTMLElement): Promise<HTMLButtonElement> {
  await (button as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  return button.shadowRoot!.querySelector('button')!;
}

/** Puts the glass rows on a backdrop and starts the held press, hover and focus rows, after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const button of root.querySelectorAll<HTMLElement>('glass-toggle-button')) {
    const hold = button.dataset.hold;
    if (hold === 'press') void whenRendered(button).then(holdPress);
    if (hold === 'hover') void holdHover(button);
    if (hold === 'focus') void whenRendered(button).then(holdFocus);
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

/** Every look off and on (on is always the tinted look), in rest, hover, pressed, disabled and loading; RTL; glass levels and renderers. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultButton = defaultStory(stories);

/** One toggle button on the system background. */
export const Default: StoryObj = {
  ...defaultButton,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultButton.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

const sizes = sizesStory({ ...stories, args: { pressed: true } });

/** iOS and macOS by small, medium and large, on. */
export const Sizes: StoryObj = sizes;

/** A grid of every look off and on, on a backdrop, under one global mode. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);`);
      for (const variant of VARIANTS) {
        for (const extra of [{}, { pressed: true }, { disabled: true }] as Record<string, boolean>[]) {
          root.append(renderComponent('glass-toggle-button', { variant, ...extra }, 'Bold'));
        }
      }
      return root;
    },
  };
}

/** Increase Contrast: a strong border and a bold label. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
/** Reduce Transparency: the glass looks become near-solid. */
export const AccessibilityReduceTransparency = modesStory({ transparency: 'reduced' });
