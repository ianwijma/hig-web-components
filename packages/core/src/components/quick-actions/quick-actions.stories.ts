import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { tablerCamera, tablerChecklist, tablerNote, tablerPencil, tablerShare } from '../../icons/tabler.generated';
import type { TablerIconData } from '../../icons/types';
import { glassPage } from '../../../../../stories/glass-page';
import { renderComponent, wrapper } from '../../../../../stories/template';
import { GlassAppIcon } from '../app-icon/app-icon';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassQuickActions } from './quick-actions';

const meta: Meta = {
  title: 'Components/Quick actions',
  component: 'glass-quick-actions',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassQuickActions, GlassAppIcon, GlassTablerIcon);

/** A small picture drawn in the story, so no file is needed: a coloured tile with a bold glyph. */
function picture(background: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${background}"/>` +
    `<path d="M30 70 L50 25 L70 70 Z" fill="#ffffff"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

interface Action {
  label: string;
  subtitle?: string;
  icon?: TablerIconData;
  destructive?: boolean;
}

/** The quick actions of a notes app. */
const NOTES: Action[] = [
  { label: 'New note', icon: tablerNote },
  { label: 'New checklist', subtitle: 'In Reminders', icon: tablerChecklist },
  { label: 'Scan a document', icon: tablerCamera },
  { label: 'Share last note', icon: tablerShare },
];

/** Six actions: only the first four show. */
const TOO_MANY: Action[] = [...NOTES, { label: 'Fifth', icon: tablerPencil }, { label: 'Sixth', icon: tablerPencil }];

/** Builds a `glass-quick-actions` for the trigger `for`. `attributes` go on the element. */
function build(actions: Action[], trigger: string, attributes: Record<string, string | boolean> = {}): HTMLElement {
  const menu = renderComponent('glass-quick-actions', { for: trigger, label: 'Notes', ...attributes });
  for (const action of actions) {
    const item = renderComponent('glass-menu-item', action.destructive ? { destructive: true } : {});
    item.append(action.label);
    if (action.subtitle) {
      const subtitle = document.createElement('span');
      subtitle.slot = 'subtitle';
      subtitle.textContent = action.subtitle;
      item.append(subtitle);
    }
    if (action.icon) {
      const icon = document.createElement('glass-tabler-icon') as HTMLElement & { icon?: TablerIconData };
      icon.slot = 'icon';
      icon.icon = action.icon;
      item.append(icon);
    }
    menu.append(item);
  }
  return menu;
}

/** The app icon with its label, inside a link: the trigger of the quick actions. */
function launcher(id: string, appearance = 'default'): HTMLElement {
  const link = document.createElement('a');
  link.id = id;
  link.href = '#notes';
  link.setAttribute('style', 'display: inline-block; text-decoration: none; color: inherit;');
  link.append(renderComponent('glass-app-icon', { src: picture('#f5a623'), 'dark-src': picture('#7a4a05'), 'tinted-src': picture('#000000'), label: 'Notes', appearance }));
  return link;
}

/** Opens a menu on its trigger once it has rendered. The stories use a `manual` popover, so the open menu stays for the screenshot. */
function openOn(menu: HTMLElement & { updateComplete: Promise<unknown> }, trigger: HTMLElement): void {
  void menu.updateComplete.then(() =>
    requestAnimationFrame(() => (menu as unknown as { showPopover(options?: object): void }).showPopover({ source: trigger })),
  );
}

/** A cell: a label above a stage with the launcher and its quick actions, open or closed. */
function cell(label: string, actions: Action[], options: { platform?: 'ios' | 'macos'; open?: boolean; id: string; appearance?: string }): HTMLElement {
  register();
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
  const trigger = launcher(options.id, options.appearance);
  trigger.style.position = 'absolute';
  trigger.style.insetBlockStart = '24px';
  trigger.style.insetInlineStart = '100px';
  const menu = build(actions, options.id, { ...(options.platform ? { platform: options.platform } : {}), ...(options.open ? { popover: 'manual' } : {}) });
  inner.append(trigger, menu);
  stage.append(inner);
  root.append(title, stage);
  if (options.open) openOn(menu as HTMLElement & { updateComplete: Promise<unknown> }, trigger);
  return root;
}

function page(cells: HTMLElement[]): HTMLElement {
  const root = wrapper();
  root.setAttribute('style', 'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box;');
  root.append(...cells);
  return root;
}

/**
 * The composed Home Screen case: an app icon with its label inside a link, and the quick actions for that link. Press and hold the
 * icon, right-click it, or focus the link and press Shift+F10 or the ContextMenu key. A plain click or Enter follows the link.
 */
export const Default: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = document.createElement('div');
    root.setAttribute('style', 'position: relative; padding: var(--glass-space-content); min-block-size: 360px;');
    const stage = glassPage();
    stage.setAttribute('style', 'position: absolute; inset: 0;');
    const trigger = launcher('story-notes');
    trigger.style.position = 'relative';
    trigger.style.insetBlockStart = '24px';
    trigger.style.insetInlineStart = '24px';
    root.append(stage, trigger, build(NOTES, 'story-notes'));
    return root;
  },
};

/** The menu open on the app icon, on iOS and on macOS. Four items, with icons and a subtitle. */
export const Sizes: StoryObj = {
  // An open popover takes Tab with it (as the open menu stories do); the `Default` story and the browser test cover the keyboard.
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('ios', NOTES, { platform: 'ios', open: true, id: 'open-ios' }),
      cell('macos', NOTES, { platform: 'macos', open: true, id: 'open-macos' }),
    ]),
};

/** The menu open on a clear and a tinted icon, and with more than four items (only the first four show, the console warns, like iOS). */
export const States: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () =>
    page([
      cell('clear icon', NOTES, { platform: 'ios', open: true, id: 'clear', appearance: 'clear' }),
      cell('tinted icon', NOTES, { platform: 'ios', open: true, id: 'tinted', appearance: 'tinted' }),
      cell('six items, four shown', TOO_MANY, { platform: 'ios', open: true, id: 'many' }),
    ]),
};

/** Right-to-left: the icons and the menu flip. */
export const Rtl: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    const root = page([cell('rtl', NOTES, { platform: 'ios', open: true, id: 'rtl' })]);
    root.dir = 'rtl';
    return root;
  },
};
