import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerLayoutGrid, tablerList } from '../../icons/tabler.generated';
import { holdDrag, holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassSegmentedControl } from './segmented-control';

const meta: Meta = {
  title: 'Components/Segmented control',
  component: 'glass-segmented-control',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The control has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const LABEL = 'View';
const WIDTH = 'inline-size: 280px;';

const SEGMENTS = '<glass-segment value="day">Day</glass-segment><glass-segment value="week">Week</glass-segment><glass-segment value="month">Month</glass-segment>';
const WITH_DISABLED =
  '<glass-segment value="day">Day</glass-segment><glass-segment value="week" disabled>Week</glass-segment><glass-segment value="month">Month</glass-segment>';

const stories: ComponentStories = {
  tag: 'glass-segmented-control',
  register: () => define(GlassSegmentedControl, GlassTablerIcon),
  args: { value: 'week', disabled: false, required: false, 'aria-label': LABEL, style: WIDTH },
  content: SEGMENTS,
  states: [
    { name: 'first selected', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'day' } },
    { name: 'last selected', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'month' } },
    { name: 'none selected', attributes: { 'aria-label': LABEL, style: WIDTH } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'week', disabled: true } },
    { name: 'RTL', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'day', dir: 'rtl' } },
  ],
};

/** A colourful backdrop behind the control, so the glass lens of a pressed thumb shows. */
const BACKDROP =
  'display: inline-block; padding: var(--glass-space-content); background: linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo));';

/** Held rows set `motion="none"`, so the thumb is at its end state in the first frame (a running spring would make the screenshot depend on timing). */
const HELD = { motion: 'none' } as const;

type Hold = 'press' | 'hover' | 'drag' | 'focus';

/** One control for a held row. The hold starts after the control has rendered and its first radio exists. */
function heldControl(attributes: Record<string, string | boolean>, hold: Hold, content = SEGMENTS): HTMLElement {
  const element = renderComponent('glass-segmented-control', { 'aria-label': LABEL, style: WIDTH, ...attributes }, content) as HTMLElement & {
    updateComplete: Promise<unknown>;
  };
  void element.updateComplete.then(() => {
    const radios = element.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control');
    const selected = element.shadowRoot!.querySelector<HTMLInputElement>('input.control:checked') ?? radios[0]!;
    if (hold === 'press') return holdPress(selected);
    if (hold === 'hover') return holdHover(element);
    if (hold === 'focus') return holdFocus(selected);
    return holdDrag(selected);
  });
  return element;
}

/** Appends one labelled row. `backdrop` puts the control on a colourful background. */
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

/** An icon segment with a `label` for its accessible name. */
function iconSegment(value: string, label: string): string {
  return `<glass-segment value="${value}" label="${label}"><glass-tabler-icon></glass-tabler-icon></glass-segment>`;
}

/** Icon-only segments: each is named by its `label` attribute. The icon data is set as a property once the markup is in place. */
function iconControl(attributes: Record<string, string | boolean>): HTMLElement {
  stories.register?.();
  const element = renderComponent(
    'glass-segmented-control',
    { 'aria-label': 'Layout', style: 'inline-size: 120px;', ...attributes },
    iconSegment('list', 'List') + iconSegment('grid', 'Grid'),
  );
  const icons: Record<string, typeof tablerList> = { list: tablerList, grid: tablerLayoutGrid };
  for (const segment of element.querySelectorAll('glass-segment')) {
    (segment.firstElementChild as HTMLElement & { icon: unknown }).icon = icons[segment.getAttribute('value')!];
  }
  return element;
}

/** The States story of the template (the plain rows), plus the rows that need a user: pressed, hover, focus, drag, icons. */
function statesWithHeld(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      addRow(root, 'disabled segment', renderComponent('glass-segmented-control', { 'aria-label': LABEL, style: WIDTH, value: 'day' }, WITH_DISABLED));
      addRow(root, 'icons only', iconControl({ value: 'list' }));
      addRow(root, 'pressed', heldControl({ ...HELD, value: 'week' }, 'press'), true);
      addRow(root, 'hover', heldControl({ value: 'day' }, 'hover'));
      // Only one element can hold focus per page: this is the page's one focus row.
      addRow(root, 'focus-visible', heldControl({ value: 'week' }, 'focus'));
      addRow(root, 'dragged half way', heldControl({ ...HELD, value: 'day', platform: 'ios', 'control-size': 'large' }, 'drag'), true);
      return root;
    },
  };
}

/** The same states under a global setting. The setting is global, so each mode is its own story. */
function settingStory(setting: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(setting);
      const root = document.createElement('div');
      root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content);`);
      for (const platform of ['ios', 'macos']) {
        root.append(renderComponent('glass-segmented-control', { 'aria-label': `${LABEL} ${platform}`, style: WIDTH, platform, value: 'week' }, SEGMENTS));
        root.append(renderComponent('glass-segmented-control', { 'aria-label': `${LABEL} ${platform} disabled`, style: WIDTH, platform, value: 'week', disabled: true }, WITH_DISABLED));
      }
      root.append(heldControl({ ...HELD, value: 'week' }, 'press'));
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithHeld();
export const Sizes = sizesStory(stories);
export const RTL: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.setAttribute('dir', 'rtl');
    root.setAttribute('style', 'display: grid; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);');
    for (const platform of ['ios', 'macos']) {
      root.append(renderComponent('glass-segmented-control', { 'aria-label': `${LABEL} ${platform}`, style: WIDTH, platform, value: 'week' }, SEGMENTS));
    }
    root.append(iconControl({ value: 'grid', platform: 'ios' }));
    return root;
  },
};
export const AccessibilityIncreaseContrast = settingStory({ contrast: 'more' });
export const AccessibilityReducedTransparency = settingStory({ transparency: 'reduced' });
