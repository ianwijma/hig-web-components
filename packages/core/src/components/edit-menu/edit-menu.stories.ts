import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { glassPage } from '../../../../../stories/glass-page';
import { wrapper } from '../../../../../stories/template';
import { GlassEditMenu } from './edit-menu';

const meta: Meta = {
  title: 'Components/Edit menu',
  component: 'glass-edit-menu',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassEditMenu);

const TEXT = 'The quick brown fox jumps over the lazy dog.';

/** A text area with a selection (`from`, `to`), and the menu for it. */
function field(id: string): HTMLTextAreaElement {
  const area = document.createElement('textarea');
  area.id = id;
  area.value = TEXT;
  area.setAttribute('aria-label', 'Note');
  area.setAttribute('style', 'position: absolute; inset-inline-start: 24px; inset-block-start: 90px; inline-size: 260px; block-size: 70px; box-sizing: border-box; font: inherit;');
  return area;
}

function menu(target: string, platform?: 'ios' | 'macos'): HTMLElement {
  register();
  const real = document.createElement('glass-edit-menu');
  real.setAttribute('for', target);
  real.setAttribute('label', 'Edit');
  real.setAttribute('popover', 'manual');
  if (platform) real.setAttribute('platform', platform);
  const own = document.createElement('glass-menu-item');
  own.textContent = 'Look Up';
  real.append(own);
  return real;
}

/**
 * A cell: a label above a stage with a text area (selection `[from, to]`) and its edit menu opened by script, the way the stories of the
 * other menus are (a manual popover, for the screenshot). The iOS bar sits above the selection, the macOS menu at a point of the area.
 */
function cell(label: string, options: { id: string; platform: 'ios' | 'macos'; range: [number, number]; open?: boolean }): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('style', 'display: flex; flex-direction: column; inline-size: 380px; block-size: 300px; flex: none;');
  const title = document.createElement('div');
  title.className = 'glass-story-label';
  title.setAttribute('style', 'inline-size: auto;');
  title.textContent = label;
  const stage = glassPage();
  stage.setAttribute('style', 'position: relative; flex: 1;');
  const inner = document.createElement('div');
  inner.setAttribute('style', 'position: relative; block-size: 100%;');
  const area = field(options.id);
  const edit = menu(options.id, options.platform);
  inner.append(area, edit);
  stage.append(inner);
  root.append(title, stage);
  area.setSelectionRange(...options.range);
  if (options.open !== false) {
    const open = edit as HTMLElement & { updateComplete: Promise<unknown>; showPopoverAt(at: DOMRect | { x: number; y: number }, o: { source: HTMLElement }): void };
    void open.updateComplete.then(() =>
      requestAnimationFrame(() => {
        const box = area.getBoundingClientRect();
        open.showPopoverAt(options.platform === 'ios' ? new DOMRect(box.x + 40, box.y + 6, 90, 20) : { x: box.x + 60, y: box.y + 30 }, { source: area });
      }),
    );
  }
  return root;
}

function page(cells: HTMLElement[]): HTMLElement {
  const root = wrapper();
  root.setAttribute('style', 'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box;');
  root.append(...cells);
  return root;
}

/**
 * By default the edit menu is inert (`editMenu: 'browser'`): the browser's own selection menu shows, and this element adds no listener.
 * Turn ours on with `configure({ editMenu: 'apple' })` (global only). Select text in the area below, then right-click it (macOS look) or
 * press Shift+F10. On a touch device with the iOS look a selection opens the bar above it.
 */
export const Default: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 300px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const note = document.createElement('p');
    note.setAttribute('style', 'position: relative; margin: 0 0 8px;');
    note.textContent = 'editMenu is "browser": the browser menu shows. Click the button to switch to "apple".';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'configure({ editMenu: "apple" })';
    button.setAttribute('style', 'position: relative; margin-block-end: 12px; color: var(--glass-color-label); background: var(--glass-color-background-secondary); border: 1px solid var(--glass-color-label-tertiary); border-radius: 6px; padding: 4px 10px; font: inherit;');
    button.addEventListener('click', () => {
      configure({ editMenu: 'apple' });
      note.textContent = 'editMenu is "apple": select text and right-click, or press Shift+F10.';
    });
    const area = field('story-edit');
    area.style.position = 'relative';
    area.style.insetInlineStart = '0';
    area.style.insetBlockStart = '0';
    root.append(stage, note, button, document.createElement('br'), area, menu('story-edit', 'macos'));
    return root;
  },
};

/** What applies changes the items: a selection (all four), a caret (Paste and Select All), everything selected (no Select All). */
export const States: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('selection', { id: 'state-selection', platform: 'macos', range: [4, 9] }),
      cell('caret', { id: 'state-caret', platform: 'macos', range: [4, 4] }),
      cell('everything selected', { id: 'state-all', platform: 'macos', range: [0, TEXT.length] }),
    ]),
};

/** The bar of iOS (232 x 44 at least, a capsule) and the menu of macOS (at least 184 wide). */
export const Sizes: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('ios', { id: 'size-ios', platform: 'ios', range: [4, 9] }),
      cell('macos', { id: 'size-macos', platform: 'macos', range: [4, 9] }),
    ]),
};

/** `editMenu: "apple"` on iOS: the horizontal capsule above the selection, with the chevron that expands it to a list. */
export const AppleIosBar: StoryObj = {
  name: 'Apple iOS bar',
  tags: ['keyboard-exempt'],
  render: () => page([cell('ios bar', { id: 'bar-ios', platform: 'ios', range: [4, 9] })]),
};

/** `editMenu: "apple"` on macOS: the vertical menu at the pointer after a right click on a selection. */
export const AppleMacosMenu: StoryObj = {
  name: 'Apple macOS menu',
  tags: ['keyboard-exempt'],
  render: () => page([cell('macos menu', { id: 'menu-macos', platform: 'macos', range: [4, 9] })]),
};
