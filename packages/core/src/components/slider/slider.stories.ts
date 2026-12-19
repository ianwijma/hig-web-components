import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { define } from '../../define';
import { holdFocus, holdPress } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSurface } from '../surface/surface';
import { GlassSlider } from './slider';

const meta: Meta = {
  title: 'Components/Slider',
  component: 'glass-slider',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The slider has no label of its own: an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Volume';

/** A slider is as wide as its container, so the stories give it a width. */
const WIDTH = 'inline-size: 240px';

const stories: ComponentStories = {
  tag: 'glass-slider',
  register: () => define(GlassSlider, GlassSurface),
  args: { value: '40', disabled: false, 'aria-label': LABEL, style: WIDTH },
  states: [
    { name: 'minimum', attributes: { 'aria-label': LABEL, style: WIDTH, value: '0' } },
    { name: 'middle', attributes: { 'aria-label': LABEL, style: WIDTH, value: '50' } },
    { name: 'maximum', attributes: { 'aria-label': LABEL, style: WIDTH, value: '100' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, style: WIDTH, value: '40', disabled: true } },
    { name: 'RTL', attributes: { 'aria-label': LABEL, style: WIDTH, value: '30', dir: 'rtl' } },
    { name: 'dark', attributes: { 'aria-label': LABEL, style: WIDTH, value: '60', 'color-scheme': 'dark' } },
  ],
  // A slider has no size step: the Sizes story shows the value from one end to the other, on both platforms.
  sizes: { attribute: 'value', values: ['0', '50', '100'] },
};

/** A colourful backdrop behind the slider, so the glass lens of a pressed thumb shows (like the surface stories). */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/**
 * Pressed rows are held with synthetic pointer events (`stories/press.ts`). They set `motion="none"` so the thumb is at its end
 * state in the first frame: a spring that is still running would make the screenshot depend on timing.
 */
const HELD = { motion: 'none', style: WIDTH, value: '40' } as const;

type Hold = 'press' | 'focus';

/** One slider for a held row. The hold starts after the slider has rendered. */
function heldSlider(attributes: Record<string, string | boolean>, hold: Hold): HTMLElement {
  const element = renderComponent('glass-slider', { 'aria-label': LABEL, ...attributes }) as HTMLElement & { updateComplete: Promise<unknown> };
  void element.updateComplete.then(() => {
    const control = element.shadowRoot!.querySelector('input')!;
    return hold === 'press' ? holdPress(control) : holdFocus(control);
  });
  return element;
}

/** Appends one labelled row. `backdrop` puts the slider on a colourful background. */
function addRow(root: HTMLElement, name: string, element: HTMLElement, backdrop = false): void {
  const row = document.createElement('div');
  row.className = 'glass-story-row';
  const label = document.createElement('span');
  label.className = 'glass-story-label';
  label.textContent = name;
  let content: HTMLElement = element;
  if (backdrop) {
    content = document.createElement('div');
    content.setAttribute('style', BACKDROP);
    content.append(element);
  }
  row.append(label, content);
  root.append(row);
}

/** The States story of the template (the plain rows), plus the rows that need a held pointer. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      addRow(root, 'pressed', heldSlider({ ...HELD }, 'press'), true);
      addRow(root, 'pressed RTL', heldSlider({ ...HELD, dir: 'rtl' }, 'press'), true);
      // Only one element can hold focus per page: this is the page's one focus row.
      addRow(root, 'focus-visible', heldSlider({ style: WIDTH, value: '40' }, 'focus'));
      for (const level of GLASS_LEVELS) addRow(root, `pressed ${level}`, heldSlider({ ...HELD, 'glass-level': level }, 'press'), true);
      for (const renderer of ['svg', 'webgl']) addRow(root, `renderer ${renderer}`, heldSlider({ ...HELD, renderer }, 'press'), true);
      return root;
    },
  };
}

/** The min and max symbols (slots `leading` and `trailing`), which flip in right-to-left text. */
function symbolsStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      const root = document.createElement('div');
      root.setAttribute('style', 'display: grid; gap: var(--glass-space-content); inline-size: 320px; padding: var(--glass-space-content);');
      for (const dir of ['ltr', 'rtl']) {
        const slider = renderComponent(
          'glass-slider',
          { 'aria-label': LABEL, value: '40', dir },
          '<span slot="leading" aria-hidden="true">-</span><span slot="trailing" aria-hidden="true">+</span>',
        );
        root.append(slider);
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const Symbols = symbolsStory();
