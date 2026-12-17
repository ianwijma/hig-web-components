import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { GlassButton } from '../button/button';
import { GlassTooltip } from './tooltip';

const meta: Meta = {
  title: 'Components/Tooltip',
  component: 'glass-tooltip',
  // The anchors are buttons, so Tab has stops. Focusing one shows its tooltip at once.
  tags: ['autodocs', 'focusable'],
};
export default meta;

const register = () => define(GlassButton, GlassTooltip);

const SHORT = 'Save the document';
const LONG =
  'Saves the document to the folder you chose last time. If the file already exists a copy is made and the old one is kept, so nothing is lost.';

let sceneCount = 0;

interface SceneOptions {
  text: string;
  /** The tooltip is open (a story shows the open state; real use is hover and focus). */
  open?: boolean;
  placement?: string;
  /** Attributes of the tooltip. */
  tooltip?: Record<string, string>;
  /** Attributes of the anchor button. */
  anchor?: Record<string, string | boolean>;
  /** Button label. */
  label?: string;
}

/**
 * One anchor button and its tooltip, with room around them for the bubble.
 *
 * A story that shows a tooltip open writes `popover="manual"` after the tooltip connected, so several can be open
 * at once on one page (two `hint` popovers close each other). Story-only: a real tooltip keeps its own mode.
 */
function scene(options: SceneOptions): HTMLElement {
  register();
  const root = document.createElement('div');
  root.style.cssText = 'display: inline-flex; padding: 56px 72px; background: var(--glass-color-background);';
  const id = `glass-tooltip-story-${++sceneCount}`;
  const button = document.createElement('glass-button');
  button.id = id;
  button.setAttribute('type', 'button');
  button.setAttribute('variant', 'bordered');
  for (const [name, value] of Object.entries(options.anchor ?? {})) if (value !== false) button.setAttribute(name, value === true ? '' : value);
  button.textContent = options.label ?? 'Save';
  const tooltip = document.createElement('glass-tooltip') as GlassTooltip;
  tooltip.setAttribute('for', id);
  if (options.placement) tooltip.setAttribute('placement', options.placement);
  for (const [name, value] of Object.entries(options.tooltip ?? {})) tooltip.setAttribute(name, value);
  tooltip.textContent = options.text;
  root.append(button, tooltip);
  if (options.open) void openWhenReady(tooltip);
  return root;
}

async function openWhenReady(tooltip: GlassTooltip): Promise<void> {
  await customElements.whenDefined('glass-tooltip');
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await tooltip.updateComplete;
  if (!tooltip.isConnected) return;
  tooltip.setAttribute('popover', 'manual');
  tooltip.showPopover();
}

function column(...scenes: [string, HTMLElement][]): HTMLElement {
  const root = document.createElement('div');
  root.style.cssText = 'display: flex; flex-wrap: wrap; align-items: center; gap: var(--glass-space-content);';
  for (const [name, content] of scenes) {
    const cell = document.createElement('div');
    const title = document.createElement('div');
    title.textContent = name;
    title.style.cssText = 'padding-inline: 72px; color: var(--glass-color-label); background: var(--glass-color-background);';
    cell.append(title, content);
    root.append(cell);
  }
  return root;
}

/** One tooltip on one button. Hover the button for a second, or Tab to it. The text and placement are editable. */
export const Default: StoryObj = {
  args: { text: SHORT, placement: 'bottom' },
  render: (args) => scene({ text: String(args.text), placement: String(args.placement) }),
};

/** Hidden (what the page shows at rest), shown, long text that wraps, on top of the anchor, and a disabled anchor. */
export const States: StoryObj = {
  render: () =>
    column(
      ['hidden', scene({ text: SHORT })],
      ['shown', scene({ text: SHORT, open: true })],
      ['long text, wraps', scene({ text: LONG, open: true })],
      ['placement top', scene({ text: SHORT, open: true, placement: 'top' })],
      ['placement end', scene({ text: SHORT, open: true, placement: 'end' })],
      ['disabled anchor', scene({ text: SHORT, open: true, anchor: { disabled: true } })],
    ),
};

/** The kit has one size of help tag; iOS and macOS use it. Short, wrapping and one-word text on each platform. */
export const Sizes: StoryObj = {
  render: () =>
    column(
      ['ios, short', scene({ text: SHORT, open: true, tooltip: { platform: 'ios' }, anchor: { platform: 'ios' } })],
      ['ios, long', scene({ text: LONG, open: true, tooltip: { platform: 'ios' }, anchor: { platform: 'ios' } })],
      ['macos, short', scene({ text: SHORT, open: true, tooltip: { platform: 'macos' }, anchor: { platform: 'macos' } })],
      ['macos, long', scene({ text: LONG, open: true, tooltip: { platform: 'macos' }, anchor: { platform: 'macos' } })],
      ['one word', scene({ text: 'Save', open: true })],
    ),
};

/** The anchor is a `glass-button`: the tooltip describes its inner button, and the glass look sits behind it. */
export const OnGlassButton: StoryObj = {
  render: () => {
    const root = scene({ text: SHORT, open: true, anchor: { variant: 'glass', 'data-backdrop': '' } });
    root.style.background = 'linear-gradient(135deg, var(--glass-color-yellow), var(--glass-color-pink) 55%, var(--glass-color-indigo))';
    root.querySelector('glass-button')!.setAttribute('variant', 'glass');
    return root;
  },
};

/** Right to left: `start` and `end` swap sides, the text starts at the right. */
export const RTL: StoryObj = {
  render: () => {
    const root = column(
      ['bottom', scene({ text: 'حفظ المستند', open: true, label: 'حفظ' })],
      ['start', scene({ text: 'حفظ المستند', open: true, label: 'حفظ', placement: 'start' })],
      ['end', scene({ text: 'حفظ المستند', open: true, label: 'حفظ', placement: 'end' })],
    );
    root.setAttribute('dir', 'rtl');
    return root;
  },
};

/** Without `popover="hint"` the tooltip is `manual`: its own bubble, Esc through its own listener, never a `title`. */
export const Fallback: StoryObj = {
  render: () => scene({ text: `${SHORT} (manual fallback)`, open: true }),
};

/** Dark colour scheme. */
export const Dark: StoryObj = {
  render: () => {
    const root = column(
      ['short', scene({ text: SHORT, open: true, tooltip: { 'color-scheme': 'dark' }, anchor: { 'color-scheme': 'dark' } })],
      ['long', scene({ text: LONG, open: true, tooltip: { 'color-scheme': 'dark' }, anchor: { 'color-scheme': 'dark' } })],
    );
    root.style.colorScheme = 'dark';
    return root;
  },
};

/** Reduce Transparency: an opaque bubble. */
export const AccessibilityReduceTransparency: StoryObj = {
  render: () => {
    configure({ transparency: 'reduced' });
    return column(['reduced transparency', scene({ text: SHORT, open: true })]);
  },
};

/** Increase Contrast: a strong border. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return column(['increase contrast', scene({ text: SHORT, open: true })]);
  },
};

/** Forced colours: `Canvas` and `CanvasText`. Turn the emulation on in the browser's rendering panel; `tests/visual/tooltip.spec.ts` checks it. */
export const AccessibilityForcedColors: StoryObj = {
  render: () => column(['forced colours (emulate)', scene({ text: SHORT, open: true })]),
};
