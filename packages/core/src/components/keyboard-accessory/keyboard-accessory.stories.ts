import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { GlassKeyboardAccessoryPreview, keyboardFrame } from '../../../../../stories/overlay/keyboard-accessory-preview';
import { renderComponent, wrapper } from '../../../../../stories/template';
import { GlassButton } from '../button/button';
import { GlassTextField } from '../text-field/text-field';
import { GlassKeyboardAccessory } from './keyboard-accessory';

/**
 * The bar shows only while an on-screen keyboard is open, so the stories draw it in frames with a fake keyboard. The `Live`
 * story is the real component: open it on a phone and tap the field.
 */
const meta: Meta = {
  title: 'Components/Keyboard accessory',
  component: 'glass-keyboard-accessory',
  tags: ['autodocs', 'focusable'],
};
export default meta;

const ITEMS =
  '<glass-button variant="borderless" type="button">Previous</glass-button><glass-button variant="borderless" type="button">Next</glass-button>' +
  '<glass-button slot="trailing" variant="borderless" type="button">Done</glass-button>';

let count = 0;

/** One bar in its frame. Every group has a name of its own. */
function cell(name: string, attributes: Record<string, string> = {}, content = ITEMS): HTMLElement {
  define(GlassKeyboardAccessoryPreview);
  define(GlassButton);
  const bar = renderComponent('glass-keyboard-accessory-preview', { label: `Field tools ${++count}`, ...attributes }, content);
  return keyboardFrame(bar, { name });
}

function grid(cells: HTMLElement[]): HTMLElement {
  const root = wrapper();
  root.style.display = 'grid';
  root.style.gridTemplateColumns = 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))';
  root.style.gap = 'var(--glass-space-content)';
  root.append(...cells);
  return root;
}

const story = (render: () => HTMLElement): StoryObj => ({ render });

export const Default = story(() => grid([cell('above the keyboard')]));

export const States = story(() =>
  grid([
    cell('leading and trailing controls'),
    cell('trailing only', {}, '<glass-button slot="trailing" variant="borderless" type="button">Done</glass-button>'),
    cell('text and a control', {}, '<span>Up to 160 characters</span><glass-button slot="trailing" variant="borderless" type="button">Done</glass-button>'),
    cell('a disabled control', {}, ITEMS.replace('type="button">Previous', 'type="button" disabled>Previous')),
    cell('right to left', { dir: 'rtl' }),
  ]),
);

export const Sizes = story(() => grid([cell('ios', { platform: 'ios' }), cell('macos', { platform: 'macos' })]));

export const GlassLevels = story(() => grid(GLASS_LEVELS.map((level) => cell(level, { 'glass-level': level }))));

/** The setting is global, so each mode is its own story. */
export const AccessibilityIncreaseContrast = story(() => {
  configure({ contrast: 'more' });
  return grid([cell('increase contrast')]);
});

export const AccessibilityReducedTransparency = story(() => {
  configure({ transparency: 'reduced' });
  return grid([cell('reduce transparency')]);
});

/** The real component. Nothing shows without an on-screen keyboard. */
export const Live = story(() => {
  define(GlassKeyboardAccessory);
  define(GlassTextField);
  define(GlassButton);
  const root = wrapper();
  const field = renderComponent('glass-text-field', { id: 'live-amount', 'aria-label': 'Amount', placeholder: 'Tap here on a phone', inputmode: 'decimal' });
  const bar = renderComponent(
    'glass-keyboard-accessory',
    { id: 'live-bar', for: 'live-amount', label: 'Amount tools' },
    '<glass-button slot="trailing" variant="borderless" type="button" commandfor="live-bar" command="--dismiss">Done</glass-button>',
  );
  root.append(field, bar);
  return root;
});
