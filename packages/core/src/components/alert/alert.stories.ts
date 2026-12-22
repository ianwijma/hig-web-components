import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerAlertTriangle } from '../../icons/tabler.generated';
import { GlassAlertPreview } from '../../../../../stories/overlay/alert-preview';
import { renderComponent } from '../../../../../stories/template';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { alert } from './alert';

const meta: Meta = {
  title: 'Components/Alert',
  component: 'glass-alert',
  tags: ['autodocs'],
};
export default meta;

const HEADING = 'Delete the photo?';
const MESSAGE = 'You can’t undo this.';

const register = (): void => define(GlassAlertPreview, GlassButton, GlassSurface);

// The buttons. They are light DOM of the alert, so they follow the settings of the page: a story that sets `platform` on an alert sets it here too.
const OK = '<glass-button button-role="primary">OK</glass-button>';
const CANCEL = '<glass-button button-role="cancel">Cancel</glass-button>';
const CANCEL_PRIMARY = `${CANCEL}<glass-button button-role="primary">Delete</glass-button>`;
const CANCEL_DESTRUCTIVE = `${CANCEL}<glass-button button-role="destructive">Delete</glass-button>`;
const THREE = `<glass-button button-role="primary">Save</glass-button><glass-button>Don’t save</glass-button>${CANCEL}`;
const LONG = '<glass-button button-role="cancel">Keep it on this device</glass-button><glass-button button-role="primary">Delete it everywhere</glass-button>';

/** A 64 icon for the icon slot (macOS only), from the Tabler set. */
const ICON = `<svg slot="icon" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tablerAlertTriangle.nodes
  .map(([tag, attributes]) => `<${tag} ${Object.entries(attributes as Record<string, string>).map(([name, value]) => `${name}="${value}"`).join(' ')}></${tag}>`)
  .join('')}</svg>`;

// Frames: alerts side by side

const GRID = 'display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start;';

/** The same frame for every row. `motion="none"`: the first frame is the final one, so a screenshot does not depend on timing. */
const FRAME = { open: true, motion: 'none', heading: HEADING, message: MESSAGE } as const;

interface Frame {
  name: string;
  attributes?: Record<string, string | boolean>;
  buttons?: string;
  /** Slotted content before the buttons (the icon). */
  extra?: string;
}

/** Puts a setting on the buttons too: they belong to the page, not to the alert. */
function withSettings(buttons: string, attributes: Record<string, string | boolean>): string {
  const own = ['platform', 'renderer', 'glass-level', 'accent']
    .filter((name) => typeof attributes[name] === 'string')
    .map((name) => `${name}="${attributes[name] as string}"`)
    .join(' ');
  return own === '' ? buttons : buttons.replaceAll('<glass-button', `<glass-button ${own}`);
}

/** One labelled frame. `data-holding` (a pending count) marks the grid until the alert has opened and measured its buttons; tests wait for it. */
function addFrame(grid: HTMLElement, frame: Frame): void {
  const cell = document.createElement('figure');
  cell.setAttribute('style', 'margin: 0; display: flex; flex-direction: column; gap: 8px');
  const caption = document.createElement('figcaption');
  caption.className = 'glass-story-label';
  caption.textContent = frame.name;
  const attributes = { ...FRAME, ...frame.attributes };
  const element = renderComponent('glass-alert-preview', attributes, `${frame.extra ?? ''}${withSettings(frame.buttons ?? CANCEL_PRIMARY, attributes)}`) as GlassAlertPreview;
  cell.append(caption, element);
  grid.append(cell);
  grid.dataset.holding = String(Number(grid.dataset.holding ?? 0) + 1);
  void (async () => {
    try {
      await element.updateComplete;
      await Promise.all([...element.children].map((child) => (child as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete));
      // The alert opens in its own task, then measures its buttons; give the layout a few frames.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    } finally {
      const pending = Number(grid.dataset.holding) - 1;
      if (pending > 0) grid.dataset.holding = String(pending);
      else grid.removeAttribute('data-holding');
    }
  })();
}

function grid(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'glass-story';
  root.setAttribute('style', `${GRID} padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label);`);
  return root;
}

/** A story with the given frames. */
function framesStory(frames: readonly Frame[]): StoryObj {
  return {
    // The buttons are Tab stops.
    tags: ['focusable'],
    render: () => {
      register();
      const root = grid();
      for (const frame of frames) addFrame(root, frame);
      return root;
    },
  };
}

// Default

/** One alert with an OK button, in a frame. Change the text and the layout in the controls. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { heading: HEADING, message: MESSAGE, 'button-layout': 'auto' },
  render: (args) => {
    register();
    const root = grid();
    const attributes: Record<string, string> = {};
    for (const [name, value] of Object.entries(args as Record<string, unknown>)) {
      if (value !== undefined && value !== '') attributes[name] = String(value);
    }
    addFrame(root, { name: 'one button', attributes, buttons: OK });
    return root;
  },
};

// The buttons

/** Two buttons side by side: the cancel button leads. */
export const TwoButtons = framesStory([{ name: 'cancel and primary', buttons: CANCEL_PRIMARY }]);

/** A destructive choice: red label, the cancel button leads. */
export const Destructive = framesStory([{ name: 'cancel and destructive', buttons: CANCEL_DESTRUCTIVE }]);

/** Three buttons are always stacked, and the cancel button is last. */
export const ThreeButtons = framesStory([{ name: 'three buttons', buttons: THREE }]);

/** Two buttons whose labels do not fit on one line in half the row are stacked by `auto`. */
export const LongLabels = framesStory([{ name: 'long labels', buttons: LONG }]);

/** `button-layout` forces the layout: `horizontal` and `vertical`. */
export const ButtonLayout = framesStory([
  { name: 'horizontal (two buttons)', attributes: { 'button-layout': 'horizontal' }, buttons: CANCEL_PRIMARY },
  { name: 'vertical (two buttons)', attributes: { 'button-layout': 'vertical' }, buttons: CANCEL_PRIMARY },
]);

/** The icon row of macOS (an iOS alert has no icon, so this story is macOS). */
export const Icon = framesStory([{ name: 'macOS icon', attributes: { platform: 'macos' }, extra: ICON, buttons: CANCEL_PRIMARY }]);

// Helper: a real modal alert from code

/** A button calls `alert()` and shows what the user chose. */
export const Helper: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassButton);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px; display: flex; gap: 16px; align-items: center;');
    const opener = renderComponent('glass-button', {}, 'Show alert');
    const result = document.createElement('output');
    result.textContent = 'No answer yet';
    opener.addEventListener('click', () => {
      void alert({
        heading: HEADING,
        message: MESSAGE,
        actions: [{ label: 'Cancel', role: 'cancel', value: 'cancel' }, { label: 'Delete', role: 'destructive', value: 'delete' }],
      }).then((value) => {
        result.textContent = `Answer: ${value ?? 'none'}`;
      });
    });
    root.append(opener, result);
    return root;
  },
};

// States, sizes

/** The alert in its states: buttons, text, layout, glass level and direction. */
export const States = framesStory([
  { name: 'one button', buttons: OK },
  { name: 'two buttons', buttons: CANCEL_PRIMARY },
  { name: 'destructive', buttons: CANCEL_DESTRUCTIVE },
  { name: 'three buttons (stacked)', buttons: THREE },
  { name: 'long labels (stacked)', buttons: LONG },
  { name: 'heading only', attributes: { message: '' }, buttons: OK },
  { name: 'long message', attributes: { message: 'You can’t undo this. The photo is removed from this device and from every device that is signed in with the same account.' }, buttons: CANCEL_PRIMARY },
  { name: 'disabled button', buttons: '<glass-button button-role="cancel">Cancel</glass-button><glass-button button-role="primary" disabled>Delete</glass-button>' },
  ...GLASS_LEVELS.map((level): Frame => ({ name: `glass level ${level}`, attributes: { 'glass-level': level }, buttons: CANCEL_PRIMARY })),
  { name: 'glass level clear destructive', attributes: { 'glass-level': 'clear' }, buttons: CANCEL_DESTRUCTIVE },
  { name: 'RTL two buttons', attributes: { dir: 'rtl' }, buttons: CANCEL_PRIMARY },
  { name: 'RTL three buttons', attributes: { dir: 'rtl' }, buttons: THREE },
]);

/** iOS and macOS: the platform sets the width (300 and 260), the type, the icon row and the button height (48 and 28). */
export const Sizes = framesStory(
  ['ios', 'macos'].flatMap((platform): Frame[] => [
    { name: `${platform} one button`, attributes: { platform }, extra: ICON, buttons: OK },
    { name: `${platform} two buttons`, attributes: { platform }, buttons: CANCEL_PRIMARY },
    { name: `${platform} three buttons`, attributes: { platform }, buttons: THREE },
  ]),
);

// WebGL: alerts over a declared backdrop

const BACKDROP_GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';

/** `glass-backdrop` declares what is behind the glass, so the alert can draw with real WebGL (without one it uses CSS). */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    register();
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', BACKDROP_GRADIENT);
    const root = grid();
    root.setAttribute('style', `${GRID} padding: 24px;`);
    addFrame(root, { name: 'two buttons over a backdrop', buttons: CANCEL_PRIMARY });
    addFrame(root, { name: 'three buttons over a backdrop', buttons: THREE });
    backdrop.append(root);
    return backdrop;
  },
};

// Global modes: the setting is global, so each mode is its own story.

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return {
    tags: ['focusable'],
    render: () => {
      register();
      configure(modes);
      const root = grid();
      addFrame(root, { name: 'one button', buttons: OK });
      addFrame(root, { name: 'two buttons', buttons: CANCEL_PRIMARY });
      addFrame(root, { name: 'three buttons', buttons: THREE });
      return root;
    },
  };
}

/** Reduce Transparency: the glass is frostier. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: a border around the alert and its buttons. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
