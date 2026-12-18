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
import { GlassSurface } from '../surface/surface';
import { GlassSvgIcon } from '../svg-icon/svg-icon';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassChip } from './chip';

const meta: Meta = {
  title: 'Components/Chip',
  component: 'glass-chip',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const VARIANTS = ['flat', 'glass'] as const;

/** A colourful backdrop behind a glass look, so the glass shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/** The cart icon as markup (the story rows are plain markup, so the icon is an inline `<svg>`). */
const ICON = `<glass-svg-icon slot="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${tablerShoppingCart.nodes
  .map(([tag, attributes]) => `<${tag} ${Object.entries(attributes as Record<string, string>).map(([name, value]) => `${name}="${value}"`).join(' ')}></${tag}>`)
  .join('')}</svg></glass-svg-icon>`;

type Row = ComponentStories['states'][number];

/** One States row. `hold` keeps a pressed, hovered or focused look for the screenshot; `icon` adds the leading icon. */
function row(name: string, attributes: Record<string, string | boolean>, options: { hold?: 'press' | 'hover' | 'focus'; icon?: boolean } = {}): Row {
  const glass = attributes.variant === 'glass';
  return {
    name,
    attributes: {
      selectable: true,
      ...attributes,
      ...(options.hold ? { 'data-hold': options.hold } : {}),
      ...(glass ? { 'data-backdrop': '' } : {}),
    },
    properties: { innerHTML: `${options.icon ? ICON : ''}Swift` },
  };
}

function statesRows(): Row[] {
  const rows: Row[] = [];
  for (const variant of VARIANTS) {
    rows.push(
      row(`${variant}: off`, { variant }),
      row(`${variant}: selected`, { variant, selected: true }),
      row(`${variant}: off hover`, { variant }, { hold: 'hover' }),
      row(`${variant}: selected hover`, { variant, selected: true }, { hold: 'hover' }),
      row(`${variant}: off pressed`, { variant }, { hold: 'press' }),
      row(`${variant}: selected pressed`, { variant, selected: true }, { hold: 'press' }),
      row(`${variant}: off disabled`, { variant, disabled: true }),
      row(`${variant}: selected disabled`, { variant, selected: true, disabled: true }),
      row(`${variant}: not selectable`, { variant, selectable: false }),
      row(`${variant}: icon`, { variant }, { icon: true }),
      row(`${variant}: removable`, { variant, removable: true }),
      row(`${variant}: selected removable icon`, { variant, selected: true, removable: true }, { icon: true }),
      row(`${variant}: removable disabled`, { variant, removable: true, disabled: true }),
      row(`${variant}: not selectable removable`, { variant, selectable: false, removable: true }),
    );
  }
  // Only one element can hold focus per page: this is the page's one focus row.
  rows.push(row('selected removable: focus-visible', { selected: true, removable: true }, { hold: 'focus' }));
  rows.push(
    row('RTL selected removable icon', { selected: true, removable: true, dir: 'rtl' }, { icon: true }),
    row('RTL glass removable icon', { variant: 'glass', removable: true, dir: 'rtl' }, { icon: true }),
  );
  for (const level of GLASS_LEVELS) rows.push(row(`glass level ${level}`, { variant: 'glass', 'glass-level': level }));
  for (const level of GLASS_LEVELS) rows.push(row(`glass selected level ${level}`, { variant: 'glass', selected: true, 'glass-level': level }));
  for (const renderer of ['svg', 'webgl'] as const) rows.push(row(`renderer ${renderer} glass`, { variant: 'glass', renderer }));
  return rows;
}

const stories: ComponentStories = {
  tag: 'glass-chip',
  register: () => define(GlassChip, GlassSurface, GlassTablerIcon, GlassSvgIcon),
  args: { variant: 'flat', selectable: true, selected: false, removable: false, disabled: false },
  content: 'Swift',
  states: statesRows(),
};

async function whenRendered(chip: HTMLElement): Promise<HTMLButtonElement> {
  await (chip as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  return chip.shadowRoot!.querySelector('button')!;
}

/** Puts the glass rows on a backdrop and starts the held press, hover and focus rows, after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const chip of root.querySelectorAll<HTMLElement>('glass-chip')) {
    const hold = chip.dataset.hold;
    if (hold === 'press') void whenRendered(chip).then(holdPress);
    if (hold === 'hover') void holdHover(chip);
    if (hold === 'focus') void whenRendered(chip).then(holdFocus);
    if ('backdrop' in chip.dataset) {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('style', BACKDROP);
      chip.replaceWith(wrapper);
      wrapper.append(chip);
    }
  }
  return root;
}

// Each row carries its own content (`innerHTML` property): rows differ by the icon.
const states = statesStory({ ...stories, content: undefined });

/** Flat and glass chips: off, selected, hover, pressed, disabled, plain, with icon and remove button; RTL; glass levels and renderers. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultChip = defaultStory(stories);

/** One chip on the system background. */
export const Default: StoryObj = {
  ...defaultChip,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultChip.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

const sizesRemovable = sizesStory({ ...stories, content: 'Swift', args: { selectable: true, selected: true, removable: true } });

/** iOS and macOS, selected with a remove button. */
export const Sizes: StoryObj = sizesRemovable;

/** The app removes a chip when it hears `glass-remove`; the chip never removes itself. */
export const RemovableList: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.setAttribute('style', 'display: flex; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);');
    for (const name of ['Swift', 'Rust', 'Go']) {
      root.append(renderComponent('glass-chip', { selectable: true, removable: true }, name));
    }
    root.addEventListener('glass-remove', (event) => {
      const chip = event.target as HTMLElement;
      // Focus moves to the next chip (or the previous one): the chip does not do it.
      const next = (chip.nextElementSibling ?? chip.previousElementSibling) as HTMLElement | null;
      chip.remove();
      next?.shadowRoot?.querySelector<HTMLElement>('button')?.focus();
    });
    return root;
  },
};

/** A grid of flat and glass chips off, selected and disabled, on a backdrop, under one global mode. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);`);
      for (const variant of VARIANTS) {
        for (const extra of [{}, { selected: true }, { disabled: true }] as Record<string, boolean>[]) {
          root.append(renderComponent('glass-chip', { selectable: true, removable: true, variant, ...extra }, 'Swift'));
        }
      }
      return root;
    },
  };
}

/** Increase Contrast: a strong border and a bold label. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
/** Reduce Transparency: the glass look becomes near-solid. */
export const AccessibilityReduceTransparency = modesStory({ transparency: 'reduced' });
