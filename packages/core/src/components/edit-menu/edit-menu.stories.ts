import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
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

/** The selected text: of the focused text control, else of the page. */
function selectedText(): string {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) return active.value.slice(active.selectionStart ?? 0, active.selectionEnd ?? 0);
  return getSelection()?.toString() ?? '';
}

/**
 * The edit menu has no items of its own: the story supplies Cut, Copy and Paste and wires their clicks, as an app does. The menu closes on
 * a click and the selection stays, so `execCommand` still has its range (the story only; a real app picks its own way).
 */
const ACTIONS: Record<string, () => void | Promise<void>> = {
  Cut: () => {
    void navigator.clipboard?.writeText(selectedText());
    document.execCommand('delete');
  },
  Copy: () => void navigator.clipboard?.writeText(selectedText()),
  Paste: async () => {
    const text = await navigator.clipboard?.readText();
    if (text) document.execCommand('insertText', false, text);
  },
  'Look Up': () => undefined,
};

interface ItemSpec {
  readonly label: string;
  readonly disabled?: boolean;
}

const ALL: ItemSpec[] = [{ label: 'Cut' }, { label: 'Copy' }, { label: 'Paste' }, { label: 'Look Up' }];

/** A text area with a selection (`from`, `to`), and the menu for it. */
function field(id: string): HTMLTextAreaElement {
  const area = document.createElement('textarea');
  area.id = id;
  area.value = TEXT;
  area.setAttribute('aria-label', 'Note');
  area.setAttribute('style', 'position: absolute; inset-inline-start: 24px; inset-block-start: 90px; inline-size: 260px; block-size: 70px; box-sizing: border-box; font: inherit;');
  return area;
}

/** An edit menu with items the story supplies. `target` unset: page-wide. */
function menu(target: string | undefined, platform?: 'ios' | 'macos', items: ItemSpec[] = ALL): HTMLElement {
  register();
  const real = document.createElement('glass-edit-menu');
  if (target) real.setAttribute('for', target);
  real.setAttribute('label', 'Edit');
  real.setAttribute('popover', 'manual');
  if (platform) real.setAttribute('platform', platform);
  for (const spec of items) {
    const item = document.createElement('glass-menu-item');
    item.textContent = spec.label;
    if (spec.disabled) item.setAttribute('disabled', '');
    item.addEventListener('click', () => void ACTIONS[spec.label]?.());
    real.append(item);
  }
  return real;
}

/**
 * A cell: a label above a stage with a text area (selection `[from, to]`) and its edit menu opened by script, the way the stories of the
 * other menus are (a manual popover, for the screenshot). The iOS bar sits above the selection, the macOS menu at a point of the area.
 */
function cell(label: string, options: { id: string; platform: 'ios' | 'macos'; range: [number, number]; items?: ItemSpec[]; open?: boolean; level?: string }): HTMLElement {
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
  const edit = menu(options.id, options.platform, options.items);
  if (options.level) edit.setAttribute('glass-level', options.level);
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

/** The note and the button that switch the setting, shared by the two interactive stories. */
function switcher(root: HTMLElement, onNote: string): void {
  const note = document.createElement('p');
  note.setAttribute('style', 'position: relative; margin: 0 0 8px;');
  note.textContent = 'editMenu is "browser": the browser menu shows. Click the button to switch to "apple".';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'configure({ editMenu: "apple" })';
  button.setAttribute('style', 'position: relative; margin-block-end: 12px; color: var(--glass-color-label); background: var(--glass-color-background-secondary); border: 1px solid var(--glass-color-label-tertiary); border-radius: 6px; padding: 4px 10px; font: inherit;');
  button.addEventListener('click', () => {
    configure({ editMenu: 'apple' });
    note.textContent = onNote;
  });
  root.append(note, button, document.createElement('br'));
}

/**
 * By default the edit menu is inert (`editMenu: 'browser'`): the browser's own selection menu shows, and this element adds no listener.
 * Turn ours on with `configure({ editMenu: 'apple' })` (global only). The menu has `for="story-edit"`, so only a selection in that text
 * area opens it: select text there, then right-click it (macOS look) or press Shift+F10. The items (Cut, Copy, Paste, Look Up) are the
 * story's own, with their clicks wired by the story. On a touch device with the iOS look a selection opens the bar above it.
 */
export const Default: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 300px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    root.append(stage);
    switcher(root, 'editMenu is "apple": select text in the area and right-click, or press Shift+F10.');
    const area = field('story-edit');
    area.style.position = 'relative';
    area.style.insetInlineStart = '0';
    area.style.insetBlockStart = '0';
    root.append(area, menu('story-edit', 'macos'));
    return root;
  },
};

/**
 * Without `for` the menu is page-wide: a selection of any text on the page, or of any text field, opens it. Select the paragraph or text
 * in the area, then right-click (macOS look) or press Shift+F10. On a touch device with the iOS look a selection anywhere opens the bar.
 */
export const PageWide: StoryObj = {
  name: 'Page wide',
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 300px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    root.append(stage);
    switcher(root, 'editMenu is "apple": select text anywhere on this page and right-click, or press Shift+F10.');
    const text = document.createElement('p');
    text.setAttribute('style', 'position: relative; margin: 0 0 12px; max-inline-size: 320px;');
    text.textContent = TEXT;
    const area = field('story-page-edit');
    area.style.position = 'relative';
    area.style.insetInlineStart = '0';
    area.style.insetBlockStart = '0';
    root.append(text, area, menu(undefined, 'macos'));
    return root;
  },
};

/** The app decides what shows: all items, a disabled item (hidden, the menu shows only what applies), and a single item. */
export const States: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('all items', { id: 'state-all', platform: 'macos', range: [4, 9] }),
      cell('disabled item (hidden)', { id: 'state-disabled', platform: 'macos', range: [4, 9], items: [{ label: 'Cut' }, { label: 'Copy' }, { label: 'Paste', disabled: true }, { label: 'Look Up' }] }),
      cell('one item', { id: 'state-one', platform: 'macos', range: [4, 9], items: [{ label: 'Copy' }] }),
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

/** The iOS bar and the macOS menu in one page, under a prefix for unique ids. */
function both(prefix: string): HTMLElement {
  return page([
    cell('ios', { id: `${prefix}-ios`, platform: 'ios', range: [4, 9] }),
    cell('macos', { id: `${prefix}-macos`, platform: 'macos', range: [4, 9] }),
  ]);
}

/** Right-to-left: the bar's padding and item order flip, and the macOS menu opens from the point toward the inline start. */
export const Rtl: StoryObj = {
  name: 'RTL',
  tags: ['keyboard-exempt'],
  render: () => {
    const root = both('rtl');
    root.dir = 'rtl';
    return root;
  },
};

/** The iOS bar at every glass level. */
export const GlassLevels: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    const root = page(GLASS_LEVELS.map((level) => cell(level, { id: `level-${level}`, platform: 'ios', range: [4, 9], level })));
    // Three columns keep the second row inside the window, so no bar is pushed up to stay on screen.
    root.style.gridTemplateColumns = 'repeat(3, max-content)';
    return root;
  },
};

/** Increase Contrast. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    configure({ contrast: 'more' });
    return both('ic');
  },
};

/** Reduce Transparency: the glass is near-solid. */
export const AccessibilityReduceTransparency: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    configure({ transparency: 'reduced' });
    return both('rt');
  },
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
