import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { dialogFrames, GlassActionSheetPreview, type DialogFrame } from '../../../../../stories/overlay/anchored-dialog-preview';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import { GlassActionSheet } from './action-sheet';

const meta: Meta = {
  title: 'Components/Action sheet',
  component: 'glass-action-sheet',
  tags: ['autodocs'],
};
export default meta;

const HEADING = 'Keep this draft?';
const MESSAGE = 'You can finish the mail later.';
const TEXT = { heading: HEADING, message: MESSAGE };

const DRAFT = '<glass-button button-role="destructive" value="delete">Delete draft</glass-button><glass-button value="save">Save draft</glass-button>';
const OWN_CANCEL = `${DRAFT}<glass-button button-role="cancel" value="keep">Keep editing</glass-button>`;
const NATIVE = '<button value="save">Save draft</button><button value="copy" disabled>Copy text</button><button value="delete" button-role="destructive">Delete draft</button>';
const MANY = Array.from({ length: 9 }, (_, index) => `<glass-button value="${index}">Folder ${index + 1}</glass-button>`).join('');

function story(frames: readonly DialogFrame[]): StoryObj {
  return {
    // The buttons are Tab stops.
    tags: ['focusable'],
    render: () => {
      define(GlassActionSheetPreview, GlassButton);
      return dialogFrames('glass-action-sheet-preview', frames);
    },
  };
}

/** One action sheet. Change the text and the presentation in the controls. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { heading: HEADING, message: MESSAGE, presentation: 'stack', 'cancel-label': '' },
  render: (args) => {
    define(GlassActionSheetPreview, GlassButton);
    const attributes = Object.fromEntries(Object.entries(args as Record<string, unknown>).filter(([, value]) => value !== '' && value !== undefined)) as Record<string, string>;
    return dialogFrames('glass-action-sheet-preview', [{ name: 'action sheet', attributes, content: DRAFT }]);
  },
};

/** The three presentations: the stack at the bottom edge, the popover at its source (below or above it), the alert in the middle. */
export const Presentations = story([
  { name: 'stack', attributes: { ...TEXT, presentation: 'stack' }, content: DRAFT },
  { name: 'popover', attributes: { ...TEXT, presentation: 'popover' }, content: DRAFT },
  { name: 'popover above its source', attributes: { ...TEXT, presentation: 'popover', 'source-at': 'bottom' }, content: DRAFT },
  { name: 'popover near an edge', attributes: { ...TEXT, presentation: 'popover', 'source-at': 'end' }, content: DRAFT },
  { name: 'popover, own cancel button', attributes: { ...TEXT, presentation: 'popover' }, content: OWN_CANCEL },
  { name: 'popover, cancel-button="always"', attributes: { ...TEXT, presentation: 'popover', 'cancel-button': 'always' }, content: DRAFT },
  { name: 'alert', attributes: { ...TEXT, presentation: 'alert' }, content: DRAFT },
]);

/** The action sheet in its states: text, actions, cancel button, glass level and direction. */
export const States = story([
  { name: 'heading only', attributes: { heading: HEADING, presentation: 'stack' }, content: DRAFT },
  { name: 'no text', attributes: { 'aria-label': HEADING, presentation: 'stack' }, content: DRAFT },
  { name: 'own cancel button', attributes: { ...TEXT, presentation: 'stack' }, content: OWN_CANCEL },
  { name: 'cancel-label', attributes: { ...TEXT, presentation: 'stack', 'cancel-label': 'Annuleer' }, content: DRAFT },
  { name: 'native buttons', attributes: { ...TEXT, presentation: 'stack' }, content: NATIVE },
  { name: 'more than fits (scrolls)', attributes: { heading: 'Move to', presentation: 'stack' }, content: MANY },
  ...GLASS_LEVELS.filter((level) => level !== 'clear').map((level): DialogFrame => ({ name: `glass level ${level}`, attributes: { ...TEXT, presentation: 'stack', 'glass-level': level }, content: DRAFT })),
  { name: 'RTL popover near an edge', attributes: { ...TEXT, presentation: 'popover', dir: 'rtl', 'source-at': 'end' }, content: DRAFT },
]);

/** The clear glass level, over dark media: light text and light labels in both colour schemes. */
export const ClearLevel: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassActionSheetPreview, GlassButton);
    const frames = ['stack', 'popover'].map((presentation): DialogFrame => ({ name: presentation, attributes: { ...TEXT, presentation, 'glass-level': 'clear' }, content: DRAFT }));
    return dialogFrames('glass-action-sheet-preview', frames, true);
  },
};

/** iOS and macOS: the width (300 and 260), the type and the button height (48 and 28). */
export const Sizes = story(
  ['ios', 'macos'].flatMap((platform): DialogFrame[] =>
    ['stack', 'popover', 'alert'].map((presentation) => ({ name: `${platform} ${presentation}`, attributes: { ...TEXT, platform, presentation }, content: DRAFT })),
  ),
);

/** The real thing: a button opens the modal action sheet, the platform and the width of the window pick the presentation. */
export const Live: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassActionSheet, GlassButton);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px; display: flex; gap: 16px; align-items: center;');
    root.innerHTML = `<glass-button>Close mail</glass-button><output>No answer yet</output>
      <glass-action-sheet heading="${HEADING}" message="${MESSAGE}">${DRAFT}</glass-action-sheet>`;
    const sheet = root.querySelector('glass-action-sheet') as GlassActionSheet;
    const opener = root.querySelector('glass-button')!;
    opener.addEventListener('click', () => void sheet.show(opener));
    sheet.addEventListener('close', () => {
      root.querySelector('output')!.textContent = `Answer: ${sheet.returnValue}`;
    });
    return root;
  },
};

/** `glass-backdrop` declares what is behind the glass, so the sheet can draw with real WebGL (without one it uses CSS). */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop, GlassActionSheetPreview, GlassButton);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}');
    const frames = dialogFrames('glass-action-sheet-preview', [{ name: 'stack over a backdrop', attributes: { ...TEXT, presentation: 'stack' }, content: DRAFT }]);
    frames.style.background = 'none';
    backdrop.append(frames);
    return backdrop;
  },
};

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  const base = story([
    { name: 'stack', attributes: { ...TEXT, presentation: 'stack' }, content: DRAFT },
    { name: 'popover', attributes: { ...TEXT, presentation: 'popover' }, content: DRAFT },
  ]);
  return {
    ...base,
    render: (...args) => {
      configure(modes);
      return base.render!(...args);
    },
  };
}

/** Reduce Transparency: the glass is frostier. */
export const AccessibilityReduceTransparency = modeStory({ transparency: 'reduced' });

/** Increase Contrast: a border around the sheet and its buttons. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
