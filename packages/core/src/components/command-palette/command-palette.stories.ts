import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { dialogFrames, type DialogFrame } from '../../../../../stories/overlay/anchored-dialog-preview';
import { GlassCommandPalettePreview } from '../../../../../stories/overlay/command-palette-preview';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { registerRenderer } from '../../glass/registry';
import { webglRenderer } from '../../glass/renderer-webgl';
import { tablerFilePlus, tablerFolderOpen, tablerLayoutSidebar, tablerPrinter, tablerZoomIn } from '../../icons/tabler';
import type { TablerIconData } from '../../icons/types';
import { GlassBackdrop } from '../backdrop/backdrop';
import { GlassButton } from '../button/button';
import { GlassKbd } from '../kbd/kbd';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassCommandPalette } from './command-palette';

const meta: Meta = {
  title: 'Components/Command palette (extra)',
  component: 'glass-command-palette',
  tags: ['autodocs'],
};
export default meta;

const TAG = 'glass-command-palette-preview';
const NAME = { 'aria-label': 'Commands' };

const ICONS: Readonly<Record<string, TablerIconData>> = { new: tablerFilePlus, open: tablerFolderOpen, print: tablerPrinter, zoom: tablerZoomIn, sidebar: tablerLayoutSidebar };
const icon = (name: string): string => `<glass-tabler-icon slot="leading" data-icon="${name}"></glass-tabler-icon>`;
const keys = (shortcut: string): string => `<glass-kbd slot="trailing" keys="${shortcut}"></glass-kbd>`;

const COMMANDS = `
  <glass-list-section>
    <span slot="header">File</span>
    <glass-list-row value="new" keywords="create add">${icon('new')}New document${keys('mod+n')}</glass-list-row>
    <glass-list-row value="open">${icon('open')}Open…<span slot="subtitle">From this device or a server</span>${keys('mod+o')}</glass-list-row>
    <glass-list-row value="print" disabled>${icon('print')}Print${keys('mod+p')}</glass-list-row>
  </glass-list-section>
  <glass-list-section>
    <span slot="header">View</span>
    <glass-list-row value="zoom">${icon('zoom')}Zoom in${keys('mod+plus')}</glass-list-row>
    <glass-list-row value="sidebar">${icon('sidebar')}Show sidebar</glass-list-row>
  </glass-list-section>`;
const PLAIN = '<glass-list-row>New document</glass-list-row><glass-list-row>Open…</glass-list-row><glass-list-row>Print</glass-list-row>';
const MANY = Array.from({ length: 30 }, (_, index) => `<glass-list-row value="${index}">Go to chapter ${index + 1}</glass-list-row>`).join('');

/** The icons are data, so they are set as a property. */
function setIcons(root: Element): void {
  for (const element of root.querySelectorAll<GlassTablerIcon>('[data-icon]')) element.icon = ICONS[element.dataset.icon!]!;
}

function prepare(root: Element): void {
  setIcons(root);
  // A row off screen is not drawn, and a picture of a page higher than the window would miss it.
  for (const row of root.querySelectorAll<HTMLElement>('glass-list-row')) row.style.contentVisibility = 'visible';
}

const register = (): void => define(GlassCommandPalettePreview, GlassKbd, GlassTablerIcon);

type Frame = Omit<DialogFrame, 'content'> & { content?: string };
const frames = (list: readonly Frame[], media = false): HTMLElement =>
  dialogFrames(TAG, list.map((item) => ({ content: COMMANDS, ...item, attributes: { ...NAME, ...item.attributes }, prepare })), media);

function story(list: readonly Frame[]): StoryObj {
  return {
    // The search field is a Tab stop.
    tags: ['focusable'],
    render: () => {
      register();
      return frames(list);
    },
  };
}

/** One command palette. Change the query and the texts in the controls. */
export const Default: StoryObj = {
  tags: ['focusable'],
  args: { query: '', placeholder: '', 'empty-label': '', filter: 'contains' },
  render: (args) => {
    register();
    const attributes = Object.fromEntries(Object.entries(args as Record<string, unknown>).filter(([, value]) => value !== '' && value !== undefined)) as Record<string, string>;
    return frames([{ name: 'command palette', attributes }]);
  },
};

/** The command palette in its states: a query, no match, plain commands, more than fits, right to left and the glass levels. */
export const States = story([
  { name: 'query="zoom"', attributes: { query: 'zoom' } },
  { name: 'query with no match', attributes: { query: 'teleport' } },
  { name: 'own placeholder and empty-label', attributes: { query: 'xyz', placeholder: 'Zoek een opdracht', 'empty-label': 'Niets gevonden' } },
  { name: 'no sections, own placeholder', attributes: { placeholder: 'What do you want to do?' }, content: PLAIN },
  { name: 'more than fits (scrolls)', content: MANY },
  { name: 'no commands yet', content: '' },
  { name: 'RTL', attributes: { dir: 'rtl' } },
  ...GLASS_LEVELS.filter((level) => level !== 'clear').map((level): Frame => ({ name: `glass level ${level}`, attributes: { 'glass-level': level } })),
]);

/** iOS and macOS: the search row (56 and 52), the commands (48 and 36) and the type. macOS does not dim the page. */
export const Sizes = story(['ios', 'macos'].map((platform): Frame => ({ name: platform, attributes: { platform } })));

/** The clear glass level, over dark media: light text in both colour schemes. */
export const ClearLevel: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    return frames([{ name: 'clear', attributes: { 'glass-level': 'clear' } }], true);
  },
};

/** The real thing: the button or Control+K (Command+K on Apple devices) opens the modal palette. */
export const Live: StoryObj = {
  tags: ['focusable'],
  render: () => {
    define(GlassCommandPalette, GlassButton, GlassKbd, GlassTablerIcon);
    const root = document.createElement('div');
    root.setAttribute('style', 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 160px; display: flex; gap: 16px; align-items: center;');
    root.innerHTML = `<glass-button commandfor="live-palette" command="--show">Commands</glass-button><output>No command yet</output>
      <glass-command-palette id="live-palette" shortcut="mod+k" aria-label="Commands">${COMMANDS}</glass-command-palette>`;
    setIcons(root);
    const palette = root.querySelector('glass-command-palette') as GlassCommandPalette;
    palette.addEventListener('close', () => {
      root.querySelector('output')!.textContent = palette.returnValue ? `Command: ${palette.returnValue}` : 'Cancelled';
    });
    return root;
  },
};

/** `glass-backdrop` declares what is behind the glass, so the palette can draw with real WebGL (without one it uses CSS). */
export const WebglBackdrop: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    define(GlassBackdrop);
    // The WebGL renderer registers when the app asks for it, never on import.
    registerRenderer(webglRenderer);
    const backdrop = document.createElement('glass-backdrop');
    backdrop.setAttribute('gradient', '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}');
    const page = frames([{ name: 'over a backdrop' }]);
    page.style.background = 'none';
    backdrop.append(page);
    return backdrop;
  },
};

function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  const base = story([{ name: 'commands' }, { name: 'query="zoom"', attributes: { query: 'zoom' } }]);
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

/** Increase Contrast: a border round the palette and bolder text. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });
