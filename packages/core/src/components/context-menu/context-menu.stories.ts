import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerCopy, tablerPencil, tablerShare, tablerTrash } from '../../icons/tabler.generated';
import { glassPage } from '../../../../../stories/glass-page';
import { buildMenu, type Entry } from '../../../../../stories/menu-cell';
import { wrapper } from '../../../../../stories/template';
import { GlassContextMenu } from './context-menu';

const meta: Meta = {
  title: 'Components/Context menu',
  component: 'glass-context-menu',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassContextMenu);

/** What a note offers. The disabled item is hidden and the shortcuts are not shown: a context menu shows only what is available. */
const NOTE: Entry[] = [
  { label: 'Copy', icon: tablerCopy, shortcut: 'Cmd+C' },
  { label: 'Rename', icon: tablerPencil },
  { label: 'Share', icon: tablerShare },
  { label: 'Archive', disabled: true },
  { section: [{ label: 'Delete', icon: tablerTrash, destructive: true }] },
];

/** Builds a `glass-context-menu` from item data (the cells of the menu stories, with the tag swapped). */
function contextMenu(entries: Entry[], target: string, attributes: Record<string, string | boolean> = {}): HTMLElement {
  register();
  const menu = buildMenu(entries, { label: 'Note', ...attributes });
  const real = document.createElement('glass-context-menu');
  for (const { name, value } of [...menu.attributes]) real.setAttribute(name, value);
  real.setAttribute('for', target);
  real.append(...menu.childNodes);
  return real;
}

/** A labelled area to act on, with its instructions. `tabindex` gives the keyboard a stop. */
function area(id: string, text: string, size = 'inline-size: 320px; block-size: 160px;'): HTMLElement {
  const box = document.createElement('div');
  box.id = id;
  box.tabIndex = 0;
  box.setAttribute(
    'style',
    `${size} box-sizing: border-box; display: grid; place-items: center; padding: var(--glass-space-content); text-align: center; border: 1px dashed currentColor; border-radius: 12px;`,
  );
  box.textContent = text;
  return box;
}

/** A cell: a label above a stage with the target and its context menu. `open` shows the menu open (a manual popover, for the screenshot). */
function cell(label: string, options: { id: string; platform?: 'ios' | 'macos'; open?: boolean; attributes?: Record<string, string | boolean>; entries?: Entry[] }): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('style', 'display: flex; flex-direction: column; inline-size: 380px; block-size: 420px; flex: none;');
  const title = document.createElement('div');
  title.className = 'glass-story-label';
  title.setAttribute('style', 'inline-size: auto;');
  title.textContent = label;
  const stage = glassPage();
  stage.setAttribute('style', 'position: relative; flex: 1;');
  const inner = document.createElement('div');
  inner.setAttribute('style', 'position: relative; block-size: 100%;');
  const target = area(options.id, 'A note', 'position: absolute; inset-block-start: 20px; inset-inline-start: 24px; inline-size: 200px; block-size: 80px;');
  const menu = contextMenu(options.entries ?? NOTE, options.id, {
    ...(options.platform ? { platform: options.platform } : {}),
    ...(options.open ? { popover: 'manual' } : {}),
    ...options.attributes,
  });
  inner.append(target, menu);
  stage.append(inner);
  root.append(title, stage);
  if (options.open) {
    const open = menu as HTMLElement & { updateComplete: Promise<unknown>; showPopoverAt(at: { x: number; y: number }, o: { source: HTMLElement }): void };
    void open.updateComplete.then(() =>
      requestAnimationFrame(() => {
        const box = target.getBoundingClientRect();
        open.showPopoverAt({ x: box.x + 60, y: box.y + 50 }, { source: target });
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
 * Right-click the area (or Control-click on a Mac). With the keyboard, focus the area and press Shift+F10 or the ContextMenu key. The
 * menu opens at the pointer and flips at the window edges; the first item takes focus and Esc returns it to the area. The disabled
 * item is hidden and the shortcut is not shown.
 */
export const Default: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 360px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const target = area('story-note', 'Right-click here, or focus it and press Shift+F10');
    target.style.position = 'relative';
    root.append(stage, target, contextMenu(NOTE, 'story-note'));
    return root;
  },
};

/** The menu open at a point of the area, with a hidden disabled item (Archive) and no shortcut (Copy has one in the markup). */
export const States: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => page([cell('open at the pointer', { id: 'state-open', platform: 'ios', open: true })]),
};

/** The width on iOS (250, the kit) and on macOS (as wide as its items, at least 184). */
export const Sizes: StoryObj = {
  // An open popover takes Tab with it (as the open menu stories do); the `Default` story and the browser test cover the keyboard.
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('ios', { id: 'size-ios', platform: 'ios', open: true }),
      cell('macos', { id: 'size-macos', platform: 'macos', open: true }),
    ]),
};

/** Right-to-left: the menu opens from the pointer toward the inline start and the icons swap sides. */
export const Rtl: StoryObj = {
  name: 'RTL',
  tags: ['keyboard-exempt'],
  render: () => {
    const root = page([
      cell('ios', { id: 'rtl-ios', platform: 'ios', open: true }),
      cell('macos', { id: 'rtl-macos', platform: 'macos', open: true }),
    ]);
    root.dir = 'rtl';
    return root;
  },
};

/** The open menu at every glass level. Without the destructive item, as the menu's own glass level story. */
export const GlassLevels: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    const entries = NOTE.filter((entry) => !('section' in entry));
    const root = page(GLASS_LEVELS.map((level) => cell(level, { id: `level-${level}`, platform: 'ios', open: true, attributes: { 'glass-level': level }, entries })));
    root.style.gridTemplateColumns = 'repeat(3, max-content)';
    return root;
  },
};

/** Increase Contrast. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    configure({ contrast: 'more' });
    return page([cell('ios', { id: 'ic-ios', platform: 'ios', open: true }), cell('macos', { id: 'ic-macos', platform: 'macos', open: true })]);
  },
};

/** Reduce Transparency: the menu glass is near-solid. */
export const AccessibilityReduceTransparency: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    configure({ transparency: 'reduced' });
    return page([cell('ios', { id: 'rt-ios', platform: 'ios', open: true }), cell('macos', { id: 'rt-macos', platform: 'macos', open: true })]);
  },
};

/**
 * `context-menu="apple"`: a press and hold opens the menu too (iOS Safari fires no `contextmenu`), and the area blocks the system
 * callout and text selection. Press and hold the area with a finger or the mouse. With a `preview` child the pressed element lifts
 * (see `ApplePreview`); without one the page behind is dimmed and blurred.
 */
export const Apple: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 360px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const target = area('story-apple', 'Press and hold here');
    target.style.position = 'relative';
    root.append(stage, target, contextMenu(NOTE, 'story-apple', { 'context-menu': 'apple' }));
    return root;
  },
};

/**
 * `context-menu="apple"` with a `preview` child, open: the page behind is dimmed (black at 0.23) and blurred, the pressed note is
 * drawn lifted above it (radius 30, shadow, 1.05 scale) and the menu sits below it. Reduce Motion fades the preview without scale,
 * Reduce Transparency keeps the dim and drops the blur. In your own page the app puts a copy of the pressed element in the slot.
 */
export const ApplePreview: StoryObj = {
  // The menu is open (a popover takes Tab with it, as the other open menu stories); `Apple` covers the keyboard.
  tags: ['keyboard-exempt'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 420px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const target = area('story-preview', 'A note', 'position: relative; inline-size: 240px; block-size: 90px; background: Canvas; color: CanvasText;');
    const menu = contextMenu(NOTE, 'story-preview', { 'context-menu': 'apple', platform: 'ios' });
    const copy = document.createElement('div');
    copy.slot = 'preview';
    copy.setAttribute('style', 'display: grid; place-items: center; block-size: 100%; background: Canvas; color: CanvasText;');
    copy.textContent = 'A note';
    menu.append(copy);
    root.append(stage, target, menu);
    const open = menu as HTMLElement & { updateComplete: Promise<unknown> };
    void open.updateComplete.then(() =>
      requestAnimationFrame(() => {
        // The same path as a long press: anchored to the target, the dim and the preview follow.
        const box = target.getBoundingClientRect();
        target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: box.x + 20, clientY: box.y + 20, button: 2 }));
      }),
    );
    return root;
  },
};

/** One menu for many rows with `targets=".row"`: the row that was hit is the trigger (`beforetoggle.source`), here shown in the menu label. */
export const List: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 360px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const list = document.createElement('ul');
    list.id = 'story-list';
    list.setAttribute('style', 'position: relative; margin: 0; padding: 0; list-style: none; inline-size: 320px;');
    for (const name of ['Groceries', 'Trip plan', 'Recipes']) {
      const row = document.createElement('li');
      row.className = 'row';
      row.tabIndex = 0;
      row.setAttribute('style', 'padding: 12px 16px; border-block-end: 1px solid currentColor;');
      row.textContent = name;
      list.append(row);
    }
    const menu = contextMenu(NOTE, 'story-list', { targets: '.row' });
    menu.addEventListener('beforetoggle', (event) => {
      const toggle = event as Event & { newState: string; source?: Element | null };
      if (toggle.newState === 'open' && toggle.source) menu.setAttribute('label', toggle.source.textContent ?? 'Note');
    });
    root.append(stage, list, menu);
    return root;
  },
};
