import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdDrag, holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassSurface } from '../surface/surface';
import { GlassSwitch } from './switch';

const meta: Meta = {
  title: 'Components/Switch',
  component: 'glass-switch',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The switch has no label of its own (decision G24b-m): an app names it with `<label>` or `aria-label`, as every story here does. */
const LABEL = 'Wi-Fi';

const stories: ComponentStories = {
  tag: 'glass-switch',
  register: () => define(GlassSwitch, GlassSurface),
  args: { checked: false, disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'off', attributes: { 'aria-label': LABEL } },
    { name: 'on', attributes: { 'aria-label': LABEL, checked: true } },
    { name: 'disabled off', attributes: { 'aria-label': LABEL, disabled: true } },
    { name: 'disabled on', attributes: { 'aria-label': LABEL, disabled: true, checked: true } },
    { name: 'RTL off', attributes: { 'aria-label': LABEL, dir: 'rtl' } },
    { name: 'RTL on', attributes: { 'aria-label': LABEL, dir: 'rtl', checked: true } },
  ],
};

/** A colourful backdrop behind the switch, so the glass lens of a pressed thumb shows (like the surface stories). */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/**
 * Pressed and dragged rows are held with synthetic pointer events (`stories/press.ts`). They set `motion="none"` so the
 * thumb is at its end state in the first frame: a spring that is still running would make the screenshot depend on timing.
 * The look at the end of the spring is the same.
 */
const HELD = { motion: 'none' } as const;

type Hold = 'press' | 'hover' | 'drag' | 'focus';

/** One switch for a held row. The hold starts after the switch has rendered. */
function heldSwitch(attributes: Record<string, string | boolean>, hold: Hold): HTMLElement {
  const element = renderComponent('glass-switch', { 'aria-label': LABEL, ...attributes }) as HTMLElement & { updateComplete: Promise<unknown> };
  void element.updateComplete.then(() => {
    const control = element.shadowRoot!.querySelector('input')!;
    if (hold === 'press') return holdPress(control);
    if (hold === 'hover') return holdHover(element);
    if (hold === 'focus') return holdFocus(control);
    // Half the travel of this switch, measured from its layout: the thumb is half way at every size.
    return holdDrag(control);
  });
  return element;
}

/** Appends one labelled row. `backdrop` puts the switch on a colourful background. */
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
      const pressedOff = { ...HELD };
      const pressedOn = { ...HELD, checked: true };
      addRow(root, 'off pressed', heldSwitch(pressedOff, 'press'), true);
      addRow(root, 'on pressed', heldSwitch(pressedOn, 'press'), true);
      addRow(root, 'hover', heldSwitch({}, 'hover'));
      // Only one element can hold focus per page: this is the page's one focus row.
      addRow(root, 'focus-visible', heldSwitch({ checked: true }, 'focus'));
      addRow(root, 'off dragged half way', heldSwitch({ ...HELD, platform: 'ios', 'control-size': 'large' }, 'drag'), true);
      for (const level of GLASS_LEVELS) {
        addRow(root, `pressed thumb ${level}`, heldSwitch({ ...pressedOn, 'glass-level': level }, 'press'), true);
      }
      for (const renderer of ['svg', 'webgl']) {
        addRow(root, `renderer ${renderer}`, heldSwitch({ ...pressedOn, renderer }, 'press'), true);
      }
      return root;
    },
  };
}

/** Increase Contrast: the I/O marks show on the track (decision G24b-n). The setting is global, so the mode is its own story. */
function contrastStory(): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure({ contrast: 'more' });
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(4, max-content); gap: var(--glass-space-content);`);
      for (const extra of [{}, { checked: true }, { disabled: true }, { disabled: true, checked: true }] as Record<string, boolean>[]) {
        root.append(renderComponent('glass-switch', { 'aria-label': LABEL, ...extra }));
      }
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const AccessibilityIncreaseContrast = contrastStory();
