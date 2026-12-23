import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { getPreferences } from '../../a11y/preferences';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import { tablerCheck, tablerChevronRight } from '../../icons/tabler';
import { setInvoker } from '../../interaction/invoker';
import { resolveDirection } from '../../locale/resolve';
import type { MotionMap } from '../../motion/motion-map';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { GlassKbd } from '../kbd/kbd';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { menuItemStyles } from './menu-item.styles';

/** The kind of a menu item: a plain action, a toggle (`checkbox`) or one choice of a group (`radio`). */
export type GlassMenuItemType = 'action' | 'checkbox' | 'radio';

/** Hover time before a submenu opens (or an open sibling submenu closes) on macOS (S10-g). Apple's menus wait about this long. */
export const SUBMENU_HOVER_DELAY_MS = 200;

/** How long the macOS selection flash shows before the menu closes (S10-j). Skipped under Reduce Motion. */
export const SELECTION_FLASH_MS = 80;

/**
 * What an item asks of the menu around it. The menu implements it (it is not imported here: the menu imports the item).
 * Every member is optional: with static markup the items are upgraded before the menu (`define(GlassMenu)` registers them
 * first), so the menu element has none of them yet.
 */
interface MenuOwner extends HTMLElement {
  /** Closes the whole chain of menus and puts focus back on the invoker. */
  _dismiss?(): void;
  /** True while a typeahead search is running (a Space then belongs to the search). */
  readonly _typeaheadActive?: boolean;
  /** The pointer entered an item: opens its submenu or closes an open sibling submenu after the hover delay. */
  _pointerEntered?(item: GlassMenuItem): void;
  /** The pointer left an item before the delay ended. */
  _pointerLeft?(item: GlassMenuItem): void;
  /** An item changed its `type` or `checked`: the checkmark column may change. */
  _itemsChanged?(): void;
  /** The submenu of an item opened or closed. */
  _coverChanged?(): void;
  /** The menu hides its disabled items (a context menu, S19). */
  readonly _hideDisabledItems?: boolean;
  /** The menu shows no shortcuts (a context menu, S19). */
  readonly _hideShortcuts?: boolean;
}

/** What an item reads from its section. */
interface SectionOwner extends HTMLElement {
  /** `list`, or `small` and `medium` where the layout applies (iOS). */
  readonly _effectiveLayout: 'list' | 'small' | 'medium';
}

/** `showPopover()` with the `source` option. The TypeScript DOM lib does not have it yet. */
interface OpenCalls {
  showPopover(options?: { source?: HTMLElement }): void;
}

/** Inner `<button>` with the invoker properties. The TypeScript DOM lib does not have them yet. */
interface InvokerButton extends HTMLButtonElement {
  commandForElement: Element | null;
}

/**
 * One row of a menu (C4-03): an action, a toggle (`checkbox`) or one choice of a group (`radio`), with an optional icon,
 * subtitle, keyboard shortcut and submenu. Put items in a `glass-menu`, directly or inside a `glass-menu-section`.
 *
 * Native wrapping (D: Q18) is not possible: there is no native menu item element. `<menu>` and `<li>` give no `menuitem`
 * semantics, and `<option>` belongs to a `<select>`. The role comes from `ElementInternals`: `menuitem`, `menuitemcheckbox`
 * or `menuitemradio`, picked by `type`. The item itself is the focus target (roving tabindex, set by the menu).
 *
 * Activation (Enter, Space or a click; Space while a typeahead search runs belongs to the search): a disabled item does
 * nothing. A `checkbox` toggles `checked`, a `radio` becomes checked and unchecks the other radio items of its group (the
 * `glass-menu-section`, or the menu when the item is not in a section). The state changes before the native `click` reaches
 * any listener of the app, so a listener reads the new `checked`. Then the whole menu closes (Apple's menus also close on a
 * toggle, S10-k) and focus returns to the invoker of the menu. A keyboard activation calls `click()`, so a keyboard and a
 * pointer activation are the same native event.
 *
 * `commandfor` and `command` work like the native attributes (and like `glass-button`): the activation sends the native
 * `command` event to the target, so `command="show-popover"` and `command="--name"` work. A native `<button>` is the only
 * element that can invoke, so the item holds a hidden one and clicks it.
 *
 * Submenu: a `glass-menu` in the `submenu` slot. The item then has `aria-haspopup="menu"` and `aria-expanded`, shows a
 * chevron (mirrored in right-to-left text) and opens it on Enter, Space, the inline-end arrow and a click, and on macOS also
 * after the pointer rested on it. The submenu closes with the inline-start arrow or Esc, and focus returns to this item.
 *
 * The leading checkmark of a toggle item: on macOS every row of a menu that has a toggle item keeps the column; on iOS only
 * the checked rows show the checkmark (S10-c). The `icon` slot is trailing on iOS and leading on macOS (the kit).
 *
 * @example
 * // <glass-menu id="m"><glass-menu-item><glass-menu-item shortcut="mod+c">Copy</glass-menu-item></glass-menu>
 *
 * @tagname glass-menu-item
 *
 * @slot - The label.
 * @slot subtitle - A second line under the label (the row is 60 high on iOS).
 * @slot icon - An icon: trailing on iOS, leading on macOS.
 * @slot submenu - A `glass-menu` that opens from this item.
 *
 * @csspart row - The box of the row: the highlight and the press fill.
 * @csspart check - The wrapper of the checkmark of a toggle item.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart content - The wrapper of the label and the subtitle.
 * @csspart label - The wrapper of the default slot.
 * @csspart subtitle - The wrapper of the subtitle slot.
 * @csspart shortcut - The `glass-kbd` of the shortcut.
 * @csspart chevron - The chevron of a submenu item.
 *
 * @cssstate checked - A toggle item is checked.
 * @cssstate disabled - The item is disabled.
 * @cssstate menu-hidden - The item is disabled and its menu hides disabled items (a context menu): it takes no room.
 * @cssstate destructive - The item is destructive (red label).
 * @cssstate expanded - The submenu is open.
 * @cssstate submenu - The item has a submenu.
 * @cssstate has-icon - The icon slot has content.
 * @cssstate has-subtitle - The subtitle slot has content.
 * @cssstate pressed - A pointer is down on this item itself (not on an item of its submenu): the press fill.
 * @cssstate flash -The macOS selection flash before the menu closes.
 * @cssstate tile-small - The item is in a `small` layout section (icon only).
 * @cssstate tile-medium - The item is in a `medium` layout section (icon and label tile).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @attr {'action' | 'checkbox' | 'radio'} [type=action] - The kind of item.
 * @attr {boolean} checked - A `checkbox` or `radio` item is checked (reflected; `aria-checked`).
 * @attr {boolean} disabled - The item is dimmed, skipped by the arrow keys and does nothing (`aria-disabled`).
 * @attr {boolean} destructive - The label is red (the system red).
 * @attr {string} shortcut - A keyboard shortcut such as `mod+shift+k`, shown with `glass-kbd` at the inline end.
 * @attr {string} value - A free string for the app.
 * @attr {string} commandfor - Id of the element to invoke, found in the item's own tree.
 * @attr {string} command - What to ask the target, for example `show-popover` or `--name`. The `source` of the `command` event is this item.
 *
 * @fires click - The native `click`, from a pointer or from the keyboard. `checked` already has its new value. The item has no event of its own.
 * @fires command - The native `command` event, sent to the element named by `commandfor`.
 *
 * @cssprop {<color>} [--glass-color-red-text] - Label colour of a `destructive` item (the system red). Set it on an ancestor to change it.
 */
export class GlassMenuItem extends GlassElement {
  static tagName = 'glass-menu-item';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon, GlassKbd];

  static override styles = [menuItemStyles];

  /** The item itself is the focus target; nothing in the shadow tree takes focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** The highlight and the press fill are plain CSS transitions on the `fade` token. Opening and closing belong to the menu. */
  static motion: MotionMap = {
    press: { token: 'fade' },
    state: { token: 'fade' },
  };

  /** The kind of item: `action` (default), `checkbox` or `radio`. */
  @property({ reflect: true })
  accessor type: GlassMenuItemType = 'action';

  /** A `checkbox` or `radio` item is checked. */
  @property({ type: Boolean, reflect: true })
  accessor checked = false;

  /** The item is dimmed, skipped by the arrow keys and does nothing. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** The label is red. */
  @property({ type: Boolean, reflect: true })
  accessor destructive = false;

  /** A keyboard shortcut such as `mod+shift+k`, shown at the inline end. */
  @property({ reflect: true })
  accessor shortcut = '';

  /** A free string for the app. The attribute is there only for a value that was given, also `''` (a pop-up button reads that). */
  @property({ reflect: true, useDefault: true })
  accessor value = '';

  /** Id of the element this item invokes, like the native `commandfor`. */
  @property({ attribute: 'commandfor' })
  accessor commandFor = '';

  /** What the item asks its target to do, like the native `command`. */
  @property()
  accessor command = '';

  /** The submenu that has listeners from this item. */
  #watched: HTMLElement | null = null;
  /** The macOS selection flash is running: a second activation does nothing. */
  #flashing = false;
  #flashTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    // The first click listener of the host: the state changes before any listener of the app reads it.
    this.addEventListener('click', this.#onClick);
    this.addEventListener('keydown', this.#onKeyDown);
    this.addEventListener('pointerenter', this.#onPointerEnter);
    this.addEventListener('pointerleave', this.#onPointerLeave);
    this.addEventListener('pointerdown', this.#onPointerDown);
    this.addEventListener('pointercancel', this.#release);
  }

  /**
   * The press fill follows the item's own pointer events: `:active` also matches this item while a pointer is down on an item
   * of its submenu, which is a DOM descendant. A press that started inside the submenu does not count.
   */
  readonly #onPointerDown = (event: PointerEvent): void => {
    const submenu = this._submenu;
    if (submenu && event.composedPath().includes(submenu)) return;
    this.setCustomState('pressed', true);
    window.addEventListener('pointerup', this.#release, true);
    window.addEventListener('pointercancel', this.#release, true);
  };

  readonly #release = (): void => {
    this.setCustomState('pressed', false);
    window.removeEventListener('pointerup', this.#release, true);
    window.removeEventListener('pointercancel', this.#release, true);
  };

  /** The platform in use. An item without its own `platform` follows its menu. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return (this.closest(MENU_OWNER_SELECTOR) as (HTMLElement & { resolvedPlatform?: GlassPlatform }) | null)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** @internal The submenu of this item: a `glass-menu` child in the `submenu` slot, or `null`. */
  get _submenu(): HTMLElement | null {
    for (const child of this.children) if (child.getAttribute('slot') === 'submenu') return child as HTMLElement;
    return null;
  }

  /** @internal True while the submenu is open. */
  get _submenuOpen(): boolean {
    return this._submenu?.matches(':popover-open') ?? false;
  }

  /**
   * @internal Opens the submenu. A keyboard or click open (`focus` true, the default) focuses its first item, also when it is
   * open already (from a hover). A hover open (`focus` false, macOS) leaves focus on this item. Does nothing without a submenu or when disabled.
   */
  _openSubmenu(focus = true): void {
    const submenu = this._submenu as (HTMLElement & { _focusFirst?: () => void; _focusOnOpen?: boolean }) | null;
    if (!submenu || this.disabled) return;
    if (submenu.matches(':popover-open')) {
      if (focus) submenu._focusFirst?.();
      return;
    }
    // The item is the invoker: the submenu anchors to it and, as a DOM descendant of the menu, keeps the menu open.
    submenu._focusOnOpen = focus;
    try {
      (submenu as unknown as OpenCalls).showPopover({ source: this });
    } catch {
      // Not connected or not a popover: nothing to open.
    }
  }

  /** @internal Closes the submenu (and the ones inside it). Focus stays where it is. */
  _closeSubmenu(): void {
    const submenu = this._submenu;
    if (submenu?.matches(':popover-open')) submenu.hidePopover();
  }

  /** @internal A section changed its layout: the item draws as a row or as a tile. */
  _layoutChanged(): void {
    this.requestUpdate();
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['type', 'checked', 'disabled', 'destructive', 'shortcut', 'value', 'commandFor', 'command']);
    super.connectedCallback();
    // `define(GlassMenu)` registers the items first: with static markup the menu is not upgraded yet and has no `_itemsChanged`.
    // The menu reads its items when it upgrades (its roving focus syncs on connect).
    this.#owner()?._itemsChanged?.();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.#flashTimer);
    this.#flashing = false;
    this.#release();
    this.#unwatch();
  }

  #owner(): MenuOwner | null {
    return this.closest(MENU_OWNER_SELECTOR) as MenuOwner | null;
  }

  /** The menu a submenu belongs to in the end: it decides what is hidden, also in its submenus (S19-n). */
  #rootOwner(): MenuOwner | null {
    let owner = this.#owner();
    for (let outer = owner; outer; outer = outer.parentElement?.closest(MENU_OWNER_SELECTOR) as MenuOwner | null) owner = outer;
    return owner;
  }

  #section(): SectionOwner | null {
    const section = this.closest('glass-menu-section') as SectionOwner | null;
    // A section of an outer menu (this item is in a submenu inside it) is not this item's section.
    return section && section.closest(MENU_OWNER_SELECTOR) === this.closest(MENU_OWNER_SELECTOR) ? section : null;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const submenu = this._submenu;
    const toggle = this.type === 'checkbox' || this.type === 'radio';
    this.internals.role = this.type === 'checkbox' ? 'menuitemcheckbox' : this.type === 'radio' ? 'menuitemradio' : 'menuitem';
    this.internals.ariaChecked = toggle ? String(this.checked) : null;
    this.internals.ariaDisabled = this.disabled ? 'true' : null;
    this.internals.ariaHasPopup = submenu ? 'menu' : null;
    this.internals.ariaExpanded = submenu ? String(this._submenuOpen) : null;
    this.setCustomState('checked', toggle && this.checked);
    this.setCustomState('disabled', this.disabled);
    // A menu that hides unavailable items (S19) takes a disabled item out of the layout, so the accessibility tree and the arrow keys skip it.
    this.setCustomState('menu-hidden', this.disabled && this.#rootOwner()?._hideDisabledItems === true);
    this.setCustomState('destructive', this.destructive);
    this.setCustomState('submenu', submenu !== null);
    this.setCustomState('expanded', submenu !== null && this._submenuOpen);
    const layout = this.#section()?._effectiveLayout ?? 'list';
    this.setCustomState('tile-small', layout === 'small');
    this.setCustomState('tile-medium', layout === 'medium');
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#watch(this._submenu);
    this.#resolveInvoker();
    // A disabled item cannot hold a submenu open.
    if (changed.has('disabled') && this.disabled) this._closeSubmenu();
    if (changed.has('type') || changed.has('checked')) this.#owner()?._itemsChanged?.();
  }

  /** Follows the open and close of the submenu: `aria-expanded` and the open row highlight. `toggle` does not bubble, so the listeners sit on the submenu. */
  #watch(submenu: HTMLElement | null): void {
    if (submenu === this.#watched) return;
    this.#unwatch();
    this.#watched = submenu;
    submenu?.addEventListener('toggle', this.#onSubmenuToggle);
  }

  #unwatch(): void {
    this.#watched?.removeEventListener('toggle', this.#onSubmenuToggle);
    this.#watched = null;
  }

  readonly #onSubmenuToggle = (event: Event): void => {
    // A toggle of a menu inside the submenu does not bubble, but be sure it is the submenu itself.
    if (event.target !== this.#watched) return;
    this.requestUpdate();
    this.#owner()?._coverChanged?.();
  };

  /** Points the hidden inner button at the element `commandfor` names, or clears it. */
  #resolveInvoker(): void {
    const button = this.renderRoot?.querySelector<HTMLButtonElement>('.invoker');
    if (!button) return;
    const root = this.getRootNode() as Document | ShadowRoot | Element;
    const target = this.commandFor && 'getElementById' in root ? root.getElementById(this.commandFor) : null;
    setInvoker(button, target, target ? (this.command ?? '') : '');
    if (!target) button.removeAttribute('command');
  }

  /** Sends the command to the target of `commandfor`, looked up again now (the target may have been added or renamed since the last render). */
  #invoke(): void {
    this.#resolveInvoker();
    const button = this.renderRoot?.querySelector<InvokerButton>('.invoker');
    if (button?.commandForElement) button.click();
  }

  /**
   * The toggle: a checkbox flips, a radio becomes checked and the others of its group are unchecked. The group is the section
   * of the item, or the menu when it is not in a section. Items of a submenu belong to the submenu.
   */
  #toggle(): void {
    if (this.type === 'checkbox') {
      this.checked = !this.checked;
    } else if (this.type === 'radio') {
      this.checked = true;
      const group = this.#section() ?? this.#owner();
      if (!group) return;
      for (const peer of group.querySelectorAll<GlassMenuItem>('glass-menu-item')) {
        if (peer === this || peer.type !== 'radio') continue;
        if ((peer.#section() ?? peer.#owner()) !== group) continue;
        peer.checked = false;
      }
    }
  }

  /** A click from the pointer, or from the keyboard through `click()`. */
  readonly #onClick = (event: MouseEvent): void => {
    const submenu = this._submenu;
    // A click inside the open submenu bubbles up through this item: it is not a click on this item.
    if (submenu && event.composedPath().includes(submenu)) return;
    if (this.disabled || this.#flashing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (submenu) {
      // A submenu item only opens its menu. The menu stays open.
      this._openSubmenu();
      return;
    }
    this.#toggle();
    const owner = this.#owner();
    if (!owner) {
      this.#invoke();
      return;
    }
    if (this.resolvedPlatform === 'macos' && getPreferences(this).motion === 'full') {
      // macOS flashes the chosen row before the menu closes.
      this.#flashing = true;
      this.setCustomState('flash', true);
      this.#flashTimer = setTimeout(() => {
        this.#flashing = false;
        this.setCustomState('flash', false);
        // The menu closes first: a popover the command shows must not become a child of the open menu (it would close with it).
        owner._dismiss?.();
        this.#invoke();
      }, SELECTION_FLASH_MS);
    } else {
      owner._dismiss?.();
      this.#invoke();
    }
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.target !== this || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const submenuKey = resolveDirection(this) === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    if (event.key === 'Enter' || (event.key === ' ' && !this.#owner()?._typeaheadActive)) {
      event.preventDefault();
      if (!this.disabled) this.click();
    } else if (event.key === submenuKey && this._submenu) {
      event.preventDefault();
      this._openSubmenu();
    }
  };

  /** macOS: the pointer highlights and focuses the item; a submenu opens (and an open sibling closes) after the hover delay. */
  readonly #onPointerEnter = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || this.resolvedPlatform !== 'macos') return;
    if (!this.disabled) this.focus({ preventScroll: true });
    this.#owner()?._pointerEntered?.(this);
  };

  readonly #onPointerLeave = (event: PointerEvent): void => {
    // Touch has no hover: the finger leaving the item ends the press too (the browser cancels it).
    this.#release();
    if (event.pointerType === 'touch') return;
    this.#owner()?._pointerLeft?.(this);
  };

  readonly #onIconSlot = (event: Event): void => {
    this.setCustomState('has-icon', (event.target as HTMLSlotElement).assignedNodes({ flatten: true }).length > 0);
  };

  readonly #onSubtitleSlot = (event: Event): void => {
    this.setCustomState('has-subtitle', (event.target as HTMLSlotElement).assignedNodes({ flatten: true }).length > 0);
  };

  /** A submenu was added or removed: the chevron, `aria-haspopup` and the listeners follow. */
  readonly #onSubmenuSlot = (): void => {
    this.requestUpdate();
  };

  readonly #stop = (event: Event): void => {
    // The click on the hidden button is only for the browser's invoker steps: it must not reach the host as a second click.
    event.stopPropagation();
  };

  protected override render(): TemplateResult {
    const toggle = this.type === 'checkbox' || this.type === 'radio';
    return html`<div class="row" part="row"
      ><span class="check" part="check" aria-hidden="true"
        >${toggle && this.checked ? html`<glass-tabler-icon text-style="body" .icon=${tablerCheck}></glass-tabler-icon>` : nothing}</span
      ><span class="icon" part="icon"><slot name="icon" @slotchange=${this.#onIconSlot}></slot></span
      ><span class="content" part="content"
        ><span class="label" part="label"><slot></slot></span
        ><span class="subtitle" part="subtitle"><slot name="subtitle" @slotchange=${this.#onSubtitleSlot}></slot></span></span
      >${this.shortcut && this.#rootOwner()?._hideShortcuts !== true ? html`<glass-kbd class="shortcut" part="shortcut" keys=${this.shortcut}></glass-kbd>` : nothing}${this._submenu
        ? html`<glass-tabler-icon class="chevron" part="chevron" text-style="footnote" aria-hidden="true" .icon=${tablerChevronRight}></glass-tabler-icon>`
        : nothing}</div
    ><slot name="submenu" @slotchange=${this.#onSubmenuSlot}></slot
    ><button class="invoker" type="button" tabindex="-1" aria-hidden="true" hidden @click=${this.#stop}></button>`;
  }
}
