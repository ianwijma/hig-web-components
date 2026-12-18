import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import type { GlassSettings } from '../../config/settings';
import { define } from '../../define';
import { tablerRun } from '../../icons/tabler.generated';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { GlassSurface } from '../surface/surface';
import { GlassSvgIcon } from '../svg-icon/svg-icon';
import { GlassShortcutTile } from './shortcut-tile';

const meta: Meta = {
  title: 'Components/Shortcut tile',
  component: 'glass-shortcut-tile',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** A colourful backdrop behind the glass tile, so the glass shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/** The run icon as markup (the story rows are plain markup, so the icon is an inline `<svg>`). */
const ICON = `<glass-svg-icon slot="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${tablerRun.nodes
  .map(([tag, attributes]) => `<${tag} ${Object.entries(attributes as Record<string, string>).map(([name, value]) => `${name}="${value}"`).join(' ')}></${tag}>`)
  .join('')}</svg></glass-svg-icon>`;

type Row = ComponentStories['states'][number];

/** One States row. `hold` keeps a pressed, hovered or focused look for the screenshot. */
function row(name: string, attributes: Record<string, string | boolean>, options: { hold?: 'press' | 'hover' | 'focus'; label?: string } = {}): Row {
  return {
    name,
    attributes: {
      ...attributes,
      ...(options.hold ? { 'data-hold': options.hold } : {}),
      ...(attributes.glass ? { 'data-backdrop': '' } : {}),
    },
    properties: { innerHTML: `${ICON}${options.label ?? 'Start a run'}` },
  };
}

const stories: ComponentStories = {
  tag: 'glass-shortcut-tile',
  register: () => define(GlassShortcutTile, GlassSurface, GlassSvgIcon),
  args: { color: '#34c759', glass: false, disabled: false },
  states: [
    row('default accent', {}),
    row('green', { color: '#34c759' }),
    row('orange', { color: '#ff9500' }),
    row('hover', { color: '#34c759' }, { hold: 'hover' }),
    row('pressed', { color: '#34c759' }, { hold: 'press' }),
    row('disabled', { color: '#34c759', disabled: true }),
    row('two lines', { color: '#5856d6' }, { label: 'Log a long outdoor run with a friend' }),
    row('glass', { color: '#34c759', glass: true }),
    row('glass pressed', { color: '#34c759', glass: true }, { hold: 'press' }),
    row('RTL', { color: '#34c759', dir: 'rtl' }),
    // Only one element can hold focus per page: this is the page's one focus row.
    row('focus-visible', { color: '#34c759' }, { hold: 'focus' }),
  ],
};

async function whenRendered(tile: HTMLElement): Promise<HTMLButtonElement> {
  await (tile as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  return tile.shadowRoot!.querySelector('button')!;
}

/** Puts the glass rows on a backdrop and starts the held press, hover and focus rows, after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const tile of root.querySelectorAll<HTMLElement>('glass-shortcut-tile')) {
    const hold = tile.dataset.hold;
    if (hold === 'press') void whenRendered(tile).then(holdPress);
    if (hold === 'hover') void holdHover(tile);
    if (hold === 'focus') void whenRendered(tile).then(holdFocus);
    if ('backdrop' in tile.dataset) {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('style', BACKDROP);
      tile.replaceWith(wrapper);
      wrapper.append(tile);
    }
  }
  return root;
}

// Each row carries its own content (`innerHTML` property): rows differ by the label.
const states = statesStory({ ...stories, content: undefined });

/** The tile in solid and glass looks: colours, hover, pressed, disabled, a two line label, RTL. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultTile = defaultStory({ ...stories, content: `${ICON}Start a run` });

/** One tile on the system background. */
export const Default: StoryObj = {
  ...defaultTile,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultTile.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

/** iOS (160x84) and macOS (150x76) rows, in three colours. */
export const Sizes: StoryObj = sizesStory({
  ...stories,
  args: {},
  content: `${ICON}Start a run`,
  sizes: { attribute: 'color', values: ['#34c759', '#ff9500', '#5856d6'] },
});

/** A row of tiles, like the shortcuts in a Spotlight result. */
export const Row: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.setAttribute('style', 'display: flex; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);');
    for (const [color, text] of [['#34c759', 'Start a run'], ['#ff9500', 'Add a note'], ['#5856d6', 'Open the timer']] as const) {
      root.append(renderComponent('glass-shortcut-tile', { color }, `${ICON}${text}`));
    }
    return root;
  },
};

/** Tiles under one global accessibility mode. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content);`);
      for (const glass of [false, true]) root.append(renderComponent('glass-shortcut-tile', { color: '#34c759', glass }, `${ICON}Start a run`));
      return root;
    },
  };
}

/** Increase Contrast: the tile gets an outline. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
/** Reduce Transparency: the glass tile is the opaque material. */
export const AccessibilityReduceTransparency = modesStory({ transparency: 'reduced' });
