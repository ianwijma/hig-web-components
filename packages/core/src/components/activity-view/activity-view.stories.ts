import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { dialogFrames, GlassActivityViewPreview, type DialogFrame } from '../../../../../stories/overlay/anchored-dialog-preview';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { tablerBookmark, tablerPrinter } from '../../icons/tabler';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import type { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassActivityView } from './activity-view';

const meta: Meta = {
  title: 'Components/Activity view',
  component: 'glass-activity-view',
  tags: ['autodocs'],
};
export default meta;

const TRIP = { heading: 'Lake trip', url: 'https://example.com/trips/lake' };
const ACTIONS =
  '<button value="pin"><glass-tabler-icon class="pin" aria-hidden="true"></glass-tabler-icon>Pin trip</button>' +
  '<button value="print"><glass-tabler-icon class="print" aria-hidden="true"></glass-tabler-icon>Print route</button>';
const PREVIEW = `<img slot="preview" alt="" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path fill="#34c759" d="M0 0h4v4H0z"/><path fill="#0a84ff" d="M0 2h4v2H0z"/></svg>')}">`;

/** The icons are values, so they are set as properties. */
function setIcons(element: HTMLElement): void {
  for (const icon of element.querySelectorAll<GlassTablerIcon>('.pin')) icon.icon = tablerBookmark;
  for (const icon of element.querySelectorAll<GlassTablerIcon>('.print')) icon.icon = tablerPrinter;
}

function setFiles(element: HTMLElement): void {
  (element as GlassActivityView).files = [new File(['route'], 'route.gpx'), new File(['map'], 'map.png')];
}

function story(frames: readonly DialogFrame[]): StoryObj {
  return {
    // The activities, the actions and the close button are Tab stops.
    tags: ['focusable'],
    render: () => {
      define(GlassActivityViewPreview);
      return dialogFrames(
        'glass-activity-view-preview',
        frames.map((frame) => ({ prepare: setIcons, ...frame })),
      );
    },
  };
}

/** One share sheet of the library. Change what is shared and the presentation in the controls. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { ...TRIP, text: '', presentation: 'sheet', exclude: '' },
  render: (args) => {
    define(GlassActivityViewPreview);
    const attributes = Object.fromEntries(Object.entries(args as Record<string, unknown>).filter(([, value]) => value !== '' && value !== undefined)) as Record<string, string>;
    return dialogFrames('glass-activity-view-preview', [{ name: 'share sheet', attributes, content: PREVIEW + ACTIONS, prepare: setIcons }]);
  },
};

/** The three presentations: the sheet at the bottom edge, the popover at its source, the macOS share menu. */
export const Presentations = story([
  { name: 'sheet', attributes: { ...TRIP, presentation: 'sheet' }, content: PREVIEW + ACTIONS },
  { name: 'popover', attributes: { ...TRIP, presentation: 'popover' }, content: PREVIEW + ACTIONS },
  { name: 'popover above its source', attributes: { ...TRIP, presentation: 'popover', 'source-at': 'bottom' }, content: PREVIEW + ACTIONS },
  { name: 'menu', attributes: { ...TRIP, presentation: 'menu' }, content: ACTIONS },
]);

/** The share sheet in its states: what is shared, the actions, glass level and direction. */
export const States = story([
  { name: 'link, no actions', attributes: { ...TRIP, presentation: 'sheet' }, content: '' },
  { name: 'text', attributes: { heading: 'Quote', text: 'The lake was colder than it looked.', presentation: 'sheet' }, content: '' },
  { name: 'files', attributes: { presentation: 'sheet' }, content: ACTIONS, prepare: (element) => (setIcons(element), setFiles(element)) },
  { name: 'exclude="mail"', attributes: { ...TRIP, presentation: 'sheet', exclude: 'mail' }, content: '' },
  { name: 'disabled action', attributes: { ...TRIP, presentation: 'sheet' }, content: ACTIONS.replace('value="pin"', 'value="pin" disabled') },
  ...GLASS_LEVELS.filter((level) => level !== 'clear').map((level): DialogFrame => ({ name: `glass level ${level}`, attributes: { ...TRIP, presentation: 'sheet', 'glass-level': level }, content: ACTIONS })),
  { name: 'RTL', attributes: { ...TRIP, presentation: 'sheet', dir: 'rtl' }, content: PREVIEW + ACTIONS },
  { name: 'RTL menu', attributes: { ...TRIP, presentation: 'menu', dir: 'rtl' }, content: ACTIONS },
]);

/** The clear glass level, over dark media: light text in both colour schemes. */
export const ClearLevel: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassActivityViewPreview);
    const frames = ['sheet', 'menu'].map(
      (presentation): DialogFrame => ({ name: presentation, attributes: { ...TRIP, presentation, 'glass-level': 'clear' }, content: ACTIONS, prepare: setIcons }),
    );
    return dialogFrames('glass-activity-view-preview', frames, true);
  },
};

/** iOS and macOS sizes of every presentation. */
export const Sizes = story(
  ['ios', 'macos'].flatMap((platform): DialogFrame[] =>
    ['sheet', 'popover', 'menu'].map((presentation) => ({ name: `${platform} ${presentation}`, attributes: { ...TRIP, platform, presentation }, content: ACTIONS })),
  ),
);

/** The real thing: the first button shares with the browser (else the library's sheet), the second always opens the library's sheet. */
export const Live: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassActivityView, GlassButton);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px; display: flex; gap: 16px; align-items: center;');
    root.innerHTML = `<glass-button>Share</glass-button><glass-button>Share (library)</glass-button><output>Not shared yet</output>
      <glass-activity-view heading="${TRIP.heading}" url="${TRIP.url}">${ACTIONS}</glass-activity-view>`;
    setIcons(root);
    const view = root.querySelector('glass-activity-view') as GlassActivityView;
    const [web, own] = root.querySelectorAll('glass-button');
    web!.addEventListener('click', () => {
      view.removeAttribute('share');
      void view.show(web);
    });
    own!.addEventListener('click', () => {
      view.setAttribute('share', 'apple');
      void view.show(own);
    });
    view.addEventListener('close', () => {
      root.querySelector('output')!.textContent = `Result: ${view.returnValue || 'cancelled'}`;
    });
    return root;
  },
};

/** `glass-backdrop` declares what is behind the glass, so the sheet can draw with real WebGL (without one it uses CSS). */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassBackdrop, GlassActivityViewPreview);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}');
    const frames = dialogFrames('glass-activity-view-preview', [
      { name: 'sheet over a backdrop', attributes: { ...TRIP, presentation: 'sheet' }, content: ACTIONS, prepare: setIcons },
    ]);
    frames.style.background = 'none';
    backdrop.append(frames);
    return backdrop;
  },
};

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  const base = story([
    { name: 'sheet', attributes: { ...TRIP, presentation: 'sheet' }, content: ACTIONS },
    { name: 'menu', attributes: { ...TRIP, presentation: 'menu' }, content: ACTIONS },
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

/** Increase Contrast: a border around the sheet and stronger text. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
