// Storybook only. Never import this from `packages/*/src`.
// Builds the cells of the menu stories (menu, menu item and menu section): a label, a backdrop of flat bands, an anchor button
// and an open menu. A small data description of the menu keeps each story short.
import { define } from '../packages/core/src/define';
import { GlassButton } from '../packages/core/src/components/button/button';
import { GlassMenu } from '../packages/core/src/components/menu/menu';
import type { GlassMenuItem } from '../packages/core/src/components/menu-item/menu-item';
import { GlassTablerIcon } from '../packages/core/src/components/tabler-icon/tabler-icon';
import type { TablerIconData } from '../packages/core/src/icons/types';
import { glassPage } from './glass-page';
import { renderComponent, wrapper } from './template';

/** Registers everything the cells use. The menu registers its items and sections itself (G26-e). */
export const registerMenus = (): void => define(GlassMenu, GlassButton, GlassTablerIcon);

/** One item of a menu. */
export interface ItemSpec {
  label: string;
  type?: 'action' | 'checkbox' | 'radio';
  checked?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  shortcut?: string;
  subtitle?: string;
  icon?: TablerIconData;
  /** The items of a submenu. */
  submenu?: Entry[];
  /** Open the submenu once the menu is open (one per cell). */
  openSubmenu?: boolean;
}

/** A section of items. */
export interface SectionSpec {
  section: Entry[];
  label?: string;
  layout?: 'list' | 'small' | 'medium';
}

export type Entry = ItemSpec | SectionSpec;

function isSection(entry: Entry): entry is SectionSpec {
  return 'section' in entry;
}

function buildItem(spec: ItemSpec): HTMLElement {
  const attributes: Record<string, string | boolean> = {};
  if (spec.type) attributes.type = spec.type;
  if (spec.checked) attributes.checked = true;
  if (spec.disabled) attributes.disabled = true;
  if (spec.destructive) attributes.destructive = true;
  if (spec.shortcut) attributes.shortcut = spec.shortcut;
  const item = renderComponent('glass-menu-item', attributes);
  item.append(spec.label);
  if (spec.subtitle) {
    const subtitle = document.createElement('span');
    subtitle.slot = 'subtitle';
    subtitle.textContent = spec.subtitle;
    item.append(subtitle);
  }
  if (spec.icon) {
    const icon = document.createElement('glass-tabler-icon') as HTMLElement & { icon?: TablerIconData };
    icon.slot = 'icon';
    icon.icon = spec.icon;
    item.append(icon);
  }
  if (spec.submenu) {
    const submenu = buildMenu(spec.submenu, { label: spec.label });
    submenu.slot = 'submenu';
    item.append(submenu);
  }
  return item;
}

/** Builds a `glass-menu` (not yet in the page) from a description. */
export function buildMenu(entries: Entry[], attributes: Record<string, string | boolean> = {}): HTMLElement {
  registerMenus();
  const menu = renderComponent('glass-menu', attributes);
  for (const entry of entries) {
    if (isSection(entry)) {
      const section = renderComponent('glass-menu-section', { ...(entry.label ? { label: entry.label } : {}), ...(entry.layout ? { layout: entry.layout } : {}) });
      section.append(...entry.section.map((inner) => buildItem(inner as ItemSpec)));
      menu.append(section);
    } else menu.append(buildItem(entry));
  }
  return menu;
}

/** One labelled cell: an anchor button and a menu opened on it. */
export interface MenuCell {
  label: string;
  entries: Entry[];
  /** Attributes of the `glass-menu`. */
  attributes?: Record<string, string | boolean>;
  width?: number;
  height?: number;
  dir?: 'rtl';
  /** Where the anchor sits in the cell (CSS inset). */
  at?: string;
  /** Leave the menu closed. */
  closed?: boolean;
}

/** Opens a menu on its anchor once both have rendered, then opens the submenu that asks for it. */
function openOn(menu: HTMLElement & { updateComplete: Promise<unknown> }, anchor: HTMLElement): void {
  void menu.updateComplete.then(() =>
    requestAnimationFrame(() => {
      (menu as unknown as { showPopover(options?: object): void }).showPopover({ source: anchor });
      const item = menu.querySelector<GlassMenuItem & HTMLElement>('glass-menu-item[data-open-submenu]');
      if (item) requestAnimationFrame(() => item._openSubmenu());
    }),
  );
}

/** Marks the item whose submenu opens with the cell. */
function markOpen(menu: HTMLElement, entries: Entry[]): void {
  const flat = entries.flatMap((entry) => (isSection(entry) ? (entry.section as ItemSpec[]) : [entry]));
  const items = [...menu.querySelectorAll('glass-menu-item')].filter((item) => item.parentElement === menu || item.parentElement?.parentElement === menu);
  flat.forEach((spec, position) => {
    if (spec.openSubmenu) items[position]?.setAttribute('data-open-submenu', '');
  });
}

/** Builds a cell: its label above a stage (a backdrop of bands) with its anchor and its open menu. */
export function menuCell(cell: MenuCell): HTMLElement {
  registerMenus();
  const root = document.createElement('div');
  root.setAttribute('style', `display: flex; flex-direction: column; inline-size: ${cell.width ?? 380}px; flex: none; block-size: ${cell.height ?? 420}px;`);
  if (cell.dir) root.dir = cell.dir;
  const label = document.createElement('div');
  label.className = 'glass-story-label';
  label.setAttribute('style', 'inline-size: auto;');
  label.textContent = cell.label;
  const stage = glassPage();
  stage.setAttribute('style', 'position: relative; flex: 1;');
  const anchor = renderComponent('glass-button', { variant: 'glass', type: 'button' }, 'Anchor');
  anchor.setAttribute('style', `position: absolute; ${cell.at ?? 'inset-block-start: 20px; inset-inline-start: 100px;'}`);
  const menu = buildMenu(cell.entries, { popover: 'manual', label: cell.label, ...cell.attributes });
  markOpen(menu, cell.entries);
  // The anchor and the menu go in a plain box inside the backdrop (as in the popover stories: WebKit anchors `start` and `end` there).
  const inner = document.createElement('div');
  inner.setAttribute('style', 'position: relative; block-size: 100%;');
  inner.append(anchor, menu);
  stage.append(inner);
  root.append(label, stage);
  if (!cell.closed) openOn(menu as HTMLElement & { updateComplete: Promise<unknown> }, anchor);
  return root;
}

/** A page of cells. */
export function menuPage(cells: HTMLElement[], columns = 2): HTMLElement {
  const root = wrapper();
  root.setAttribute(
    'style',
    `display: grid; grid-template-columns: repeat(${columns}, max-content); gap: var(--glass-space-content); inline-size: max-content; min-inline-size: 100%; box-sizing: border-box;`,
  );
  root.append(...cells);
  return root;
}
