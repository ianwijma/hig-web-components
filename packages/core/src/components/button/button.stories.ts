import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import type { GlassSettings } from '../../config/settings';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { tablerShoppingCart } from '../../icons/tabler.generated';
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
import { GlassSvgIcon } from '../svg-icon/svg-icon';
import { GlassButton } from './button';

const meta: Meta = {
  title: 'Components/Button',
  component: 'glass-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const VARIANTS = ['borderless', 'bordered', 'bordered-tinted', 'bordered-prominent', 'glass', 'glass-prominent'] as const;
const ROLES = ['primary', 'destructive', 'cancel'] as const;
const GLASS_VARIANTS = ['glass', 'glass-prominent'] as const;

/** A colourful backdrop behind a glass look, so the glass shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/** The cart icon as markup (the story rows are plain markup, so the icon is an inline `<svg>`). */
const ICON = `<glass-svg-icon slot="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${tablerShoppingCart.nodes
  .map(([tag, attributes]) => `<${tag} ${Object.entries(attributes as Record<string, string>).map(([name, value]) => `${name}="${value}"`).join(' ')}></${tag}>`)
  .join('')}</svg></glass-svg-icon>`;

type Row = ComponentStories['states'][number];

/** One States row. `hold` keeps a pressed or hovered look for the screenshot; `icon` adds the leading icon. */
function row(name: string, attributes: Record<string, string | boolean>, options: { hold?: 'press' | 'hover' | 'focus'; icon?: boolean } = {}): Row {
  const glass = String(attributes.variant ?? '').startsWith('glass');
  return {
    name,
    attributes: {
      type: 'button',
      ...attributes,
      ...(options.hold ? { 'data-hold': options.hold } : {}),
      ...(glass ? { 'data-backdrop': '' } : {}),
    },
    properties: { innerHTML: `${options.icon ? ICON : ''}Button` },
  };
}

function statesRows(): Row[] {
  const rows: Row[] = [];
  for (const variant of VARIANTS) {
    rows.push(
      row(`${variant}: rest`, { variant }),
      row(`${variant}: hover`, { variant }, { hold: 'hover' }),
      row(`${variant}: pressed`, { variant }, { hold: 'press' }),
      row(`${variant}: disabled`, { variant, disabled: true }),
      row(`${variant}: loading`, { variant, loading: true }),
      row(`${variant}: loading with icon`, { variant, loading: true }, { icon: true }),
      row(`${variant}: icon`, { variant }, { icon: true }),
    );
  }
  // Only one element can hold focus per page: this is the page's one focus row.
  rows.push(row('bordered: focus-visible', { variant: 'bordered' }, { hold: 'focus' }));
  for (const role of ROLES) {
    for (const variant of VARIANTS) rows.push(row(`${role} ${variant}`, { variant, 'button-role': role }));
  }
  rows.push(
    row('RTL bordered with icon', { variant: 'bordered', dir: 'rtl' }, { icon: true }),
    row('RTL glass with icon', { variant: 'glass', dir: 'rtl' }, { icon: true }),
    row('RTL loading', { variant: 'bordered', dir: 'rtl', loading: true }, { icon: true }),
  );
  for (const variant of GLASS_VARIANTS) {
    for (const level of GLASS_LEVELS) rows.push(row(`${variant} level ${level}`, { variant, 'glass-level': level }));
  }
  for (const renderer of ['svg', 'webgl'] as const) {
    for (const variant of GLASS_VARIANTS) {
      rows.push(
        row(`renderer ${renderer} ${variant}`, { variant, renderer }),
        row(`renderer ${renderer} ${variant} pressed`, { variant, renderer }, { hold: 'press' }),
      );
    }
  }
  return rows;
}

const stories: ComponentStories = {
  tag: 'glass-button',
  register: () => define(GlassButton, GlassSurface, GlassSpinner, GlassSvgIcon),
  args: { variant: 'bordered', 'button-role': 'normal', 'control-size': 'medium', type: 'button', loading: false, disabled: false },
  content: 'Button',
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
  for (const button of root.querySelectorAll<HTMLElement>('glass-button')) {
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

// Each row carries its own content (`innerHTML` property): rows differ by the icon.
const states = statesStory({ ...stories, content: undefined });

/** Every look in rest, hover, pressed, disabled and loading; roles; RTL; glass levels; the svg and webgl renderers. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultButton = defaultStory(stories);

/** One button on the system background, so the label contrast is judged against the real page colour in dark too. */
export const Default: StoryObj = {
  ...defaultButton,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultButton.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

const sizes = (content: string) => sizesStory({ ...stories, content, args: { type: 'button' } });
const sizesText = sizes('Button');
const sizesIcon = sizes(`${ICON}Button`);

/** iOS and macOS by small, medium and large; text only, then with an icon. */
export const Sizes: StoryObj = {
  render: (args, context) => {
    const root = document.createElement('div');
    for (const part of [sizesText, sizesIcon]) root.append((part.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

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
          const button = renderComponent('glass-button', { type: 'button', variant, ...extra }, 'Button');
          root.append(button);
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
