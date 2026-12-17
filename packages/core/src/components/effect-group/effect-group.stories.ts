import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { GLASS_LEVELS } from '../../config/settings';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdPress } from '../../../../../stories/press';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { GlassSvgIcon } from '../svg-icon/svg-icon';
import { GlassEffectGroup } from './effect-group';

const meta: Meta = {
  title: 'Components/Effect group',
  component: 'glass-effect-group',
  // Every story has glass buttons, so every story has Tab stops.
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The default `spacing` (the token `--glass-space-effect-group`), for the gaps of the States rows. */
const SPACING = 16;

/** A backdrop with bands and a hard edge behind the glass, so the blur, the rim and the neck show. It is declared, so the WebGL renderer samples the same picture. */
const GRADIENT =
  '{"type":"linear","angle":115,"stops":[[0,"#ffd60a"],[0.2,"#ff375f"],[0.4,"#5e5ce6"],[0.55,"#0a84ff"],[0.7,"#30d158"],[0.85,"#ff9f0a"],[1,"#bf5af2"]]}';

/** Size and padding of the backdrop, so a group sits well inside it. */
const FONT = 'font: var(--glass-font-body-weight) var(--glass-font-body-size) / var(--glass-font-body-line-height) var(--glass-font-sans);';
const SCENE = `padding: calc(var(--glass-space-content) * 2); min-inline-size: 360px; ${FONT}`;

/** Registers every element the stories use. The WebGL renderer registers when the app asks for it, never on import. */
function register(): void {
  define(GlassEffectGroup, GlassBackdrop, GlassButton, GlassSurface, GlassSpinner, GlassSvgIcon);
  registerRenderer(webglRenderer);
}

/** One glass button of a member row. */
function glass(label: string, attributes = '', variant = 'glass'): string {
  return `<glass-button type="button" variant="${variant}" ${attributes}>${label}</glass-button>`;
}

/** Three glass buttons. `attributes` is one string per button, or one for all of them. */
function trio(attributes: string | readonly [string, string, string] = ''): string {
  const each = typeof attributes === 'string' ? [attributes, attributes, attributes] : attributes;
  return ['Cut', 'Copy', 'Paste'].map((label, index) => glass(label, each[index])).join('');
}

/** A group with `content` in it. The layout is the app's: here a flex row with the given gap. */
function group(content: string, options: { gap?: number; spacing?: number; attributes?: string; style?: string } = {}): string {
  const { gap = 8, spacing, attributes = '', style = '' } = options;
  const spacingAttribute = spacing === undefined ? '' : `spacing="${spacing}"`;
  return `<glass-effect-group ${spacingAttribute} ${attributes} style="display: flex; align-items: center; gap: ${gap}px; inline-size: max-content; ${style}">${content}</glass-effect-group>`;
}

type Row = ComponentStories['states'][number];

/** One States row: a backdrop that holds the markup. `press` values (a `data-hold` button) are held pressed for the screenshot. */
function row(name: string, markup: string, attributes: Record<string, string | boolean> = {}): Row {
  return {
    name,
    attributes: { style: SCENE, gradient: GRADIENT, ...attributes },
    properties: { innerHTML: markup },
  };
}

/** The rows of the States story: from touching to split, then every kind of member and non-member. */
function statesRows(): Row[] {
  return [
    row('touching (gap 0)', group(trio(), { gap: 0 })),
    row('neck (gap 8, spacing 16)', group(trio(), { gap: 8 })),
    row(`just apart (gap ${SPACING + 4})`, group(trio(), { gap: SPACING + 4 })),
    row(`split (gap ${SPACING * 2 + 8})`, group(trio(), { gap: SPACING * 2 + 8 })),
    row('mixed levels (never merge)', group(trio(['glass-level="frosted"', 'glass-level="regular"', 'glass-level="clear"']), { gap: 0 })),
    row(
      'tinted (same tint merges)',
      group(
        ['Cut', 'Copy', 'Paste']
          .map((label) => `<glass-surface tint="rgb(0 136 255 / 0.35)" style="padding: var(--glass-space-content); color: var(--glass-color-label); font-size: var(--glass-font-button-label-size);">${label}</glass-surface>`)
          .join(''),
        { gap: 8 },
      ),
    ),
    row('pressed member', group(trio(['', 'data-hold="press"', '']), { gap: 8 })),
    row('disabled member', group(trio(['', 'disabled', '']), { gap: 8 })),
    row('single member', group(glass('Alone'))),
    row('nested group (inner and outer never merge)', group(`${glass('Outer')}${group(`${glass('In 1')}${glass('In 2')}`, { gap: 4 })}${glass('Outer')}`, { gap: 4 })),
    row('glass-prominent member', group(`${glass('Cut')}${glass('Copy', '', 'glass-prominent')}${glass('Paste')}`, { gap: 8 })),
    row(
      'non-glass child and text between members',
      group(`${glass('One')}<span style="color: var(--glass-color-label);">text between</span>${glass('Two')}<button type="button">Native</button>`, { gap: 8 }),
    ),
    row('RTL', group(trio(), { gap: 8, attributes: 'dir="rtl"' })),
  ];
}

const stories: ComponentStories = {
  tag: 'glass-backdrop',
  register,
  states: statesRows(),
  // The Sizes cells are backdrops; `decorateSizes` copies the platform and the size to the group and its buttons.
  sizes: { attribute: 'data-size', values: ['small', 'medium', 'large'] },
};

/** Holds the `data-hold="press"` buttons pressed (a static pressed look for the screenshot), after they rendered. */
async function pressWhenRendered(button: HTMLElement): Promise<void> {
  await (button as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await holdPress(button.shadowRoot!.querySelector('button')!);
}

type Render = (args: unknown, context: unknown) => HTMLElement;

const statesBase = statesStory(stories);

/** From touching to split by gap and spacing, mixed levels, tints, a pressed, a disabled and a prominent member, nesting, RTL. */
export const States: StoryObj = {
  ...statesBase,
  render: (args, context) => {
    const root = (statesBase.render as Render)(args, context);
    for (const button of root.querySelectorAll<HTMLElement>('glass-button[data-hold="press"]')) void pressWhenRendered(button);
    return root;
  },
};

const sizesBase = sizesStory(stories);

/** iOS and macOS by small, medium and large buttons in a group. */
export const Sizes: StoryObj = {
  ...sizesBase,
  render: (args, context) => {
    const root = (sizesBase.render as Render)(args, context);
    for (const cell of root.querySelectorAll<HTMLElement>('glass-backdrop[data-size]')) {
      cell.innerHTML = group(trio(), { gap: 4 });
      const platform = cell.getAttribute('platform');
      const size = cell.dataset.size!;
      for (const element of cell.querySelectorAll('glass-effect-group, glass-button')) {
        if (platform) element.setAttribute('platform', platform);
        if (element.localName === 'glass-button') element.setAttribute('control-size', size);
      }
      cell.setAttribute('style', SCENE);
      cell.setAttribute('gradient', GRADIENT);
    }
    return root;
  },
};

/** Builds a backdrop with a group in it, for the stories that are not rows. */
function scene(content: string, style = ''): HTMLElement {
  return renderComponent('glass-backdrop', { style: `${SCENE} ${style}`, gradient: GRADIENT }, content);
}

/** Three glass buttons in a group. `spacing` is the distance at which the glass merges; `gap` is the layout gap between the buttons. */
export const Default: StoryObj = {
  args: { spacing: SPACING, gap: 8 },
  argTypes: { gap: { control: { type: 'range', min: 0, max: 80, step: 1 }, description: 'The layout gap in px between the members (the app sets it, not the group).' } },
  render: (args) => {
    register();
    const { spacing, gap } = args as { spacing?: number | null; gap?: number };
    return scene(group(trio(), { gap: gap ?? 8, spacing: spacing ?? undefined }));
  },
};

/** One row per glass level, each a merged group. Levels never merge with each other, so every row is one level. */
export const Levels: StoryObj = {
  render: () => {
    register();
    return scene(
      GLASS_LEVELS.map((level) => `<div style="margin-block-end: var(--glass-space-content);">${group(trio(`glass-level="${level}"`), { gap: 8 })}</div>`).join(''),
    );
  },
};

/** The numbers of members of the `Many` story: three groups of 12 and one that is cut at 32 (`MAX_SHAPE_RECTS`). */
const MANY = [12, 12, 12, 32] as const;

/** Small numbered buttons, wrapped in rows that touch each other, so every group is one cluster. */
function manyGroup(count: number): string {
  const members = Array.from({ length: count }, (_, index) => glass(String(index + 1), 'control-size="small"')).join('');
  return `<div style="margin-block-end: var(--glass-space-content);">${group(members, { gap: 4, style: 'flex-wrap: wrap; max-inline-size: 640px;' })}</div>`;
}

/** Three groups of 12 members and one of 32: a check of the cost (every group is one shape surface, however many members it has). */
export const Many: StoryObj = {
  render: () => {
    register();
    return scene(MANY.map(manyGroup).join(''), 'min-inline-size: 700px;');
  },
};

/** A group on a `glass-surface` panel. The members merge with each other; the panel glass stays its own (glass does not sample glass). */
export const OverGlass: StoryObj = {
  name: 'Over glass',
  render: () => {
    register();
    return scene(
      `<glass-surface radius="large" style="display: block; inline-size: max-content; padding: calc(var(--glass-space-content) * 2); color: var(--glass-color-label);">
        <p style="margin: 0 0 var(--glass-space-content);">A panel</p>
        ${group(trio(), { gap: 8 })}
      </glass-surface>`,
    );
  },
};

/** A text label around a control, so the control has an accessible name. */
function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement('label');
  label.setAttribute('style', 'display: inline-flex; align-items: center; gap: var(--glass-space-content);');
  label.append(text, control);
  return label;
}

/** A range input that calls `apply` with its number. */
function slider(max: number, value: number, apply: (value: number) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = String(max);
  input.value = String(value);
  input.addEventListener('input', () => apply(Number(input.value)));
  return input;
}

/** Add, remove and reorder members and change the spacing and the gap: the morph, by hand. Starts still: nothing moves on the first layout. */
export const Morph: StoryObj = {
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', `display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); ${FONT}`);
    const stage = scene(group(trio(), { gap: 8 }));
    const effectGroup = stage.querySelector<HTMLElement & { spacing: number | null }>('glass-effect-group')!;
    let count = 3;

    const control = (text: string, action: () => void): HTMLElement => {
      const button = renderComponent('glass-button', { type: 'button', variant: 'bordered' }, text);
      button.addEventListener('click', action);
      return button;
    };
    const bar = document.createElement('div');
    bar.setAttribute('style', 'display: flex; flex-wrap: wrap; align-items: center; gap: var(--glass-space-content);');
    bar.append(
      // A new member joins in the middle, so its neighbours slide apart.
      control('Add', () => {
        const member = renderComponent('glass-button', { type: 'button', variant: 'glass' }, `Item ${++count}`);
        effectGroup.insertBefore(member, effectGroup.children[1] ?? null);
      }),
      control('Remove', () => effectGroup.lastElementChild?.remove()),
      // The first member goes to the end, so the others slide to the front.
      control('Reorder', () => {
        const first = effectGroup.firstElementChild;
        if (first) effectGroup.append(first);
      }),
      labelled('Spacing', slider(80, SPACING, (value) => (effectGroup.spacing = value))),
      labelled('Gap', slider(80, 8, (value) => effectGroup.style.setProperty('gap', `${value}px`))),
    );
    root.append(bar, stage);
    return root;
  },
};
