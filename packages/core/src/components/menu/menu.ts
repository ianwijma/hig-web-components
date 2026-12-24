import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { setAriaElements } from '../../a11y/aria';
import { GlassPopoverBase, popoverBaseStyles, type GlassPopoverPlacement } from '../../bases/popover-base';
import type { GlassLevel } from '../../config/settings';
import type { GlassPlatform } from '../../glass-element';
import { isComposing, isTypeaheadKey, navigationAction } from '../../interaction/key-map';
import { RovingFocusController } from '../../interaction/roving-focus';
import { Typeahead } from '../../interaction/typeahead';
import { resolveDirection } from '../../locale/resolve';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import type { MotionMap } from '../../motion/motion-map';
import { GlassButton } from '../button/button';
import { GlassMenuItem, SUBMENU_HOVER_DELAY_MS } from '../menu-item/menu-item';
import { GlassMenuSection } from '../menu-section/menu-section';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { menuStyles } from './menu.styles';

/** The `beforetoggle` event with its newer `source`. The TypeScript DOM lib does not have it yet. */
interface ToggleEventLike extends Event {
  readonly newState: string;
  readonly source?: Element | null;
}

/**
 * A menu (C4-02): a glass panel with menu items, sections and submenus. It extends `GlassPopoverBase` (B5, the base of
 * `glass-popover`) with no arrow and opens next to the control that invoked it, like a popover. There is no native menu element
 * to wrap (Q18): the panel is a `popover` with `role="menu"` content, and the items are `glass-menu-item` (see there). Pull-down, pop-up, context and edit menus build on it (S19).
 *
 * It is the native `popover` API on the host, so it works with no script: write
 * `<glass-button commandfor="m" command="toggle-popover">` and `<glass-menu id="m">`, or call `showPopover({ source })`.
 * Light dismiss, Esc (it closes this level only) and the invoker's `aria-expanded` are the browser's. The events are the
 * native ones (`beforetoggle`, `toggle`, and `click` on the items); the menu has no event of its own.
 *
 * Keyboard (APG Menu button): on open the first enabled item takes focus. ArrowDown and ArrowUp move with wrap, Home and End
 * go to the ends, typing a letter jumps to the next item that starts with it (a search ends after one second), Enter and
 * Space activate, Esc closes this level and returns focus to the invoker (or to the submenu's parent item), Tab closes the
 * whole chain and focus moves on. In a submenu the inline-start arrow closes it (the inline-end arrow opens it on the item,
 * and the two swap in right-to-left text). Disabled items are skipped and stay visible, dimmed.
 *
 * Items in the `small` or `medium` layout of a section sit in a row: the Left and Right arrows move through the row too.
 *
 * The menu never becomes a sheet, in a narrow window too (Apple's menus stay popovers, S10-b). The glass level is `regular`
 * by default (the kit's "Liquid Glass - Regular - Medium", S10-a). Set `glass-level` on the menu, on an area, or with
 * `configure()` to change it, in that order of priority. `placement` (default `bottom`, the browser flips it) has no effect on a
 * submenu: it opens at the `end` side of its item (macOS) or over its parent menu with its top edge at its item (iOS) (S10-d).
 *
 * Motion map: `enter` and `exit` are the layer's scale and fade from the anchor (`spring.snappy`, Reduce Motion: fade only) and
 * `state` is the highlight of an item (`fade`). The `morph` key has no engine yet: a menu that morphs from its source falls
 * back to the enter and exit motion (S10-i).
 *
 * @example
 * // <glass-button commandfor="m" command="toggle-popover">Actions</glass-button>
 * // <glass-menu id="m" popover label="Actions"><glass-menu-item>Copy</glass-menu-item></glass-menu>
 *
 * @tagname glass-menu
 *
 * @slot - The items and sections of the menu.
 * @csspart surface - The glass surface behind the items.
 * @csspart body - The padded content box.
 * @csspart menu - The `role="menu"` box that holds the items.
 * @csspart panel - The box round the surface and the body.
 * @cssstate submenu - The menu is the submenu of an item.
 * @cssstate covered - A submenu of this menu is open (iOS dims this menu behind it).
 * @cssstate has-toggle - A checkbox or radio item is in the menu (a macOS menu keeps the checkmark column in every row).
 * @cssprop {<length>} [--glass-popover-padding=var(--glass-space-menu-block) var(--glass-space-menu-inline)] - Padding of the body.
 * @cssprop {<length>} [--glass-popover-max-inline-size=100vw less two gaps] - Maximum width of the menu.
 * @fires beforetoggle - Before it opens or closes. Only an open (`newState` `open`) is cancelable. Native `ToggleEvent`.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`.
 *
 * @attr {string} label - The accessible name of the menu. Without it the invoker names the menu (`aria-labelledby`), or the parent item for a submenu.
 * @attr {'auto' | 'manual'} [popover=auto] Native popover mode. `auto` (default) has light dismiss and Esc.
 * @attr {string} glass-level - Glass level (setting). Default `regular`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassMenu extends GlassPopoverBase {
  static tagName = 'glass-menu';

  /** @internal The elements the template uses, and the items it holds. `define(GlassMenu)` registers them first (G26-e). */
  static override dependencies = [GlassSurface, GlassButton, GlassTablerIcon, GlassMenuItem, GlassMenuSection];

  /** Apple's menus are never sheets (S10-b). */
  static override sheetInCompact = false;

  static override arrow = false;

  static override defaultGlassLevel: GlassLevel = 'regular';

  /**
   * A subclass sets it to `true` to hide its disabled items (a context menu shows only what is available, HIG, P19, S19). A hidden
   * item takes no room and is not in the accessibility tree, so the arrow keys and the type-ahead skip it. Not public API: it is a
   * decision of the class, not of the page.
   */
  protected static hideDisabledItems = false;

  /** A subclass sets it to `true` to show no keyboard shortcuts in its items (a context menu, HIG, P19, S19). Not public API. */
  protected static hideShortcuts = false;

  static override styles = [...popoverBaseStyles, menuStyles];

  static override motion: MotionMap = {
    ...GlassPopoverBase.motion,
    enter: { token: 'spring.snappy' },
    exit: { token: 'spring.snappy' },
    state: { token: 'fade' },
  };

  /** The accessible name of the menu. */
  @property({ reflect: true })
  accessor label = '';

  /** Roving focus over the items of this menu (not the ones of its submenus), in document order, with wrap. */
  readonly #roving = new RovingFocusController(this, {
    items: () => this.#items(),
    orientation: () => this.menuOrientation,
    wrap: true,
    isDisabled: (item) => item.hasAttribute('disabled') || (item as Partial<GlassMenuItem>).disabled === true || item.getAttribute('aria-disabled') === 'true',
    onSync: () => this.#syncToggle(),
  });

  readonly #typeahead = new Typeahead();

  /** The item this menu is the submenu of, or `null`. */
  #parentItem: HTMLElement | null = null;
  /** The element that opened the menu: it names the menu and gets the focus back. */
  #invoker: Element | null = null;
  #hoverTimer: ReturnType<typeof setTimeout> | undefined;
  /** The last key of the root menu was Esc: the close that follows returns focus to the invoker. */
  #escaped = false;
  readonly #slotWatcher = new MutationObserver(() => {
    this.#syncParent();
    // The parent item shows the chevron and `aria-haspopup` from its submenu.
    const parent = this.parentElement as (HTMLElement & { requestUpdate?: () => void }) | null;
    if (parent?.localName === 'glass-menu-item') parent.requestUpdate?.();
  });

  constructor() {
    super();
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /** The platform in use. A submenu without its own `platform` follows its parent menu. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return this.#parentMenu()?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** @internal The items read it: the class hides its disabled items (see `hideDisabledItems`). */
  get _hideDisabledItems(): boolean {
    return (this.constructor as typeof GlassMenu).hideDisabledItems;
  }

  /** @internal The items read it: the class shows no shortcuts (see `hideShortcuts`). */
  get _hideShortcuts(): boolean {
    return (this.constructor as typeof GlassMenu).hideShortcuts;
  }

  /**
   * Which arrow keys move through the items and the `aria-orientation` of the menu box. A subclass whose items sit in a row (the iOS
   * edit menu bar, S19) answers `horizontal`; call `requestUpdate()` when the answer changes. Not public API.
   */
  protected get menuOrientation(): 'vertical' | 'horizontal' {
    return 'vertical';
  }

  /** @internal True while a typeahead search is running: a Space belongs to the search. */
  get _typeaheadActive(): boolean {
    return this.#typeahead.active;
  }

  /** A submenu always opens at the `end` side of its item. */
  protected override effectivePlacement(): GlassPopoverPlacement {
    return this.#parentItem ? 'end' : this.placement;
  }

  protected override surfaceRadius(): 'menu' {
    return 'menu';
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['label']);
    super.connectedCallback();
    this.#syncParent();
    // `slot="submenu"` set or removed after the menu is in its item: it becomes (or stops being) that item's submenu.
    this.#slotWatcher.observe(this, { attributes: true, attributeFilter: ['slot'] });
    this.addEventListener('beforetoggle', this.#onBeforeToggle);
    this.addEventListener('toggle', this.#onToggle);
    // Static markup: the items upgraded before this menu and could not tell it (the roving focus also syncs on connect).
    this.#syncToggle();
    // The same for the items that rendered before this menu knew it hides disabled items or shortcuts.
    if (this._hideDisabledItems || this._hideShortcuts) this.#tellDescendants();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#slotWatcher.disconnect();
    this.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.removeEventListener('toggle', this.#onToggle);
    clearTimeout(this.#hoverTimer);
    this.#invoker = null;
  }

  /** The items of this menu, in document order, in sections or not. The items of a submenu belong to that submenu. */
  #items(): GlassMenuItem[] {
    return [...this.querySelectorAll<GlassMenuItem>('glass-menu-item')].filter((item) => item.closest(MENU_OWNER_SELECTOR) === this);
  }

  #parentMenu(): GlassMenu | null {
    const parent = this.#parentItem?.closest(MENU_OWNER_SELECTOR);
    return parent instanceof GlassMenu ? parent : null;
  }

  #rootMenu(): GlassMenu {
    let root: GlassMenu = this;
    for (let parent = root.#parentMenu(); parent; parent = root.#parentMenu()) root = parent;
    return root;
  }

  /** A menu that is the child of an item in the `submenu` slot is that item's submenu: it anchors to the item. */
  #syncParent(): void {
    const parent = this.parentElement;
    const item = parent && parent.localName === 'glass-menu-item' && this.getAttribute('slot') === 'submenu' ? parent : null;
    this.#parentItem = item;
    this.setCustomState('submenu', item !== null);
    this.setAnchor(item);
    this.refreshPlacement();
  }

  /** The macOS checkmark column is in every row while a toggle item is in the menu. A section followed by a loose item draws a line below. */
  #syncToggle(): void {
    for (const child of this.children) {
      if (child.localName === 'glass-menu-section') {
        // A `hidden` sibling draws nothing, so it does not count as what follows.
        let next = child.nextElementSibling;
        while (next instanceof HTMLElement && next.hidden) next = next.nextElementSibling;
        (child as HTMLElement & { _beforeItemChanged?: (before: boolean) => void })._beforeItemChanged?.(next?.localName === 'glass-menu-item');
      }
    }
    this.setCustomState('has-toggle', this.#items().some((item) => item.type === 'checkbox' || item.type === 'radio'));
  }

  /** @internal An item changed its `type` or `checked`. */
  _itemsChanged(): void {
    this.#syncToggle();
  }

  /** @internal A submenu of an item opened or closed. */
  _coverChanged(): void {
    this.setCustomState('covered', this.#items().some((item) => item._submenuOpen));
  }

  /** @internal The pointer entered an item (macOS): its submenu opens, and an open submenu of another item closes, after the hover delay. */
  _pointerEntered(item: GlassMenuItem): void {
    clearTimeout(this.#hoverTimer);
    const open = this.#items().find((other) => other !== item && other._submenuOpen);
    const opens = item._submenu !== null && !item._submenuOpen && !item.disabled;
    if (!open && !opens) return;
    this.#hoverTimer = setTimeout(() => {
      open?._closeSubmenu();
      // A hover open leaves focus on the item (macOS): the keyboard or a click moves it into the submenu.
      if (opens) item._openSubmenu(false);
    }, SUBMENU_HOVER_DELAY_MS);
  }

  /** @internal The pointer left an item: a submenu that was about to open does not. */
  _pointerLeft(_item: GlassMenuItem): void {
    clearTimeout(this.#hoverTimer);
  }

  /**
   * @internal An item was activated: closes the whole chain of menus (this menu and the ones above it) and puts focus
   * back on the invoker of the root menu.
   */
  _dismiss(): void {
    const root = this.#rootMenu();
    if (root.matches(':popover-open')) root.hidePopover();
    root.#restoreInvoker();
  }

  /** @internal Moves focus to the first enabled item (a submenu that is open already, from a hover). */
  _focusFirst(): void {
    this.#roving.move('first');
  }

  /**
   * The browser returns focus to the invoker when focus was inside, but not in every engine (WebKit after a pointer open),
   * and not when a flash timer ran after focus left. When focus is on the body, or still on an item of this closing menu
   * (it is drawn for its exit motion), it goes back to the invoker. A focus that moved on stays.
   */
  #restoreInvoker(): void {
    const invoker = this.#invoker;
    const active = document.activeElement;
    if (invoker instanceof HTMLElement && invoker.isConnected && (!active || active === document.body || this.contains(active))) invoker.focus();
  }

  readonly #onBeforeToggle = (event: Event): void => {
    const toggle = event as ToggleEventLike;
    if (toggle.newState !== 'open') return;
    // The invoker names the menu, and gets the focus back. A submenu is named by its parent item. The layer has resolved the
    // invoker by now (this listener runs after its own): the event's `source`, the `source` of a `showPopover({ source })` call
    // (where `ToggleEvent.source` is missing), or the button of a `command` that opens. A `command` that does not open
    // (`hide-popover`, `--x`, a cancelled one) leaves no invoker behind, so a later script call has none.
    this.#invoker = this.#parentItem ?? this.layerAnchor;
    // Take the hover flag for this open now: `toggle` fires later, and a cancelled open fires none, which would leave the flag
    // set for a later open that does not come through `_openSubmenu` (a script `showPopover()`).
    this.#focusThisOpen = this._focusOnOpen;
    this._focusOnOpen = true;
    this.requestUpdate();
  };

  /** @internal The submenu focuses its first item when it opens. An item sets it to false for a hover open (macOS), which leaves focus where it is. */
  _focusOnOpen = true;

  /** Whether the open that is under way focuses the first item: `_focusOnOpen` as it was at `beforetoggle`. */
  #focusThisOpen = true;

  readonly #onToggle = (event: Event): void => {
    const toggle = event as ToggleEventLike;
    if (toggle.newState === 'open') {
      const focus = this.#focusThisOpen;
      this.#focusThisOpen = true;
      if (focus && this.matches(':popover-open')) this.#roving.move('first');
    } else {
      this._focusOnOpen = true;
      this.#typeahead.reset();
      clearTimeout(this.#hoverTimer);
      this.setCustomState('covered', false);
      // Esc on the root menu: WebKit does not restore focus after a pointer open, so the invoker gets it here. Only for Esc:
      // Tab and a click elsewhere move focus on their own.
      const escaped = this.#escaped;
      this.#escaped = false;
      if (escaped && !this.#parentItem) this.#restoreInvoker();
      // Esc closed a submenu while its parent menu stays open: the browser does not return focus to the parent item (it is not
      // the invoker of a button), so it goes back here. The closing menu is still drawn for its exit motion, so focus may still
      // be on one of its items. A focus that moved on (a click, another item of the parent) stays.
      const parent = this.#parentItem;
      const active = document.activeElement;
      if (parent && this.#parentMenu()?.matches(':popover-open') && (!active || active === document.body || this.contains(active))) {
        parent.focus({ preventScroll: true });
      }
    }
  };

  /** The inline-start arrow closes a submenu and returns to its item. Tab closes the chain. Left and Right move through a tile row. A letter searches. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isComposing(event)) return;
    // A key from inside a nested submenu bubbles through its parent item: the submenu has handled it, this menu ignores it.
    const innermost = event.composedPath().find((node) => node instanceof HTMLElement && node.matches(MENU_OWNER_SELECTOR));
    if (innermost !== this) return;
    const current = this.#roving.itemFromEvent(event) as GlassMenuItem | null;
    // Not an item of this menu.
    if (!current) return;
    // Esc on the root with a submenu open (a hover open leaves focus here) closes only that submenu.
    this.#escaped = event.key === 'Escape' && !this.#parentItem && !this.#items().some((item) => item._submenuOpen);
    if (event.key === 'Tab') {
      // No preventDefault: focus moves on from the invoker, where the browser put it back.
      const root = this.#rootMenu();
      if (root.matches(':popover-open')) root.hidePopover();
      return;
    }
    const direction = resolveDirection(this);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const section = current.closest('glass-menu-section') as (HTMLElement & { _effectiveLayout?: string }) | null;
      const row = section && section.closest(MENU_OWNER_SELECTOR) === this && section._effectiveLayout !== 'list' && section._effectiveLayout !== undefined;
      if (row) {
        const action = navigationAction(event, 'horizontal', direction);
        if (action) {
          event.preventDefault();
          this.#roving.move(action);
        }
        return;
      }
      const back = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
      if (event.key === back && this.#parentItem) {
        event.preventDefault();
        const parent = this.#parentItem;
        if (this.matches(':popover-open')) this.hidePopover();
        parent.focus({ preventScroll: true });
      }
      return;
    }
    // Space is an activation unless a search is running (the item has already handled it when it was not).
    if (isTypeaheadKey(event) && (event.key !== ' ' || this.#typeahead.active)) {
      const found = this.#typeahead.match(event.key, event.timeStamp, this.#items(), current, (item) => this.#roving.isDisabled(item));
      if (found) {
        event.preventDefault();
        this.#roving.setActive(found, { focus: true });
      }
    }
  };

  /** Asks the items, sections and submenus of this menu (also the ones in a submenu) to render again with the new platform. */
  #tellDescendants(): void {
    for (const child of this.querySelectorAll<HTMLElement & { requestUpdate?: () => void }>('glass-menu-item, glass-menu-section, glass-menu')) child.requestUpdate?.();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Items, sections and submenus read the platform from the closest menu: tell them when it changes after render.
    if (changed.has('platform')) this.#tellDescendants();
    const menu = this.renderRoot?.querySelector<HTMLElement>('.menu');
    // Without a `label` the invoker (or the parent item) names the menu. The reference may cross into the outer tree.
    if (menu) setAriaElements(menu, 'ariaLabelledByElements', !this.label && this.#invoker ? [this.#invoker] : null);
  }

  protected override render(): TemplateResult {
    return this.renderPanel(
      html`<div class="menu" part="menu" role="menu" aria-orientation=${this.menuOrientation} aria-label=${this.label ? this.label : nothing}>
        <slot></slot>
      </div>`,
    );
  }
}
