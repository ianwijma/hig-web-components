import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import { tablerCheck, tablerDots } from '../../icons/tabler';
import { FocusRingController } from '../../interaction/focus-ring';
import type { MotionKey } from '../../motion/motion-map';
import type { MotionMode } from '../../motion/motion-controller';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassMenu } from '../menu/menu';
import { GlassMenuItem } from '../menu-item/menu-item';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { collectionItemStyles } from './collection-item.styles';

/** The ways the menu of an item can move it. */
export type GlassCollectionMoveCommand = 'earlier' | 'later' | 'start' | 'end';

/** When the "more" button of a reorderable collection shows: on hover or keyboard focus (and always on touch), always, or never. */
export type GlassCollectionMoreButton = 'automatic' | 'always' | 'none';

/** What the collection tells an item about its reorder menu. `null` for a collection that cannot be reordered. */
export interface GlassCollectionReorder {
  /** When the "more" button shows. */
  readonly moreButton: GlassCollectionMoreButton;
  /** The accessible name of the button and of the menu. */
  readonly moreLabel: string;
  /** The menu entries, in order. `shortcut` is a `glass-kbd` key string, `disabled` is true at the ends. */
  readonly entries: readonly { readonly command: GlassCollectionMoveCommand; readonly label: string; readonly shortcut: string; readonly disabled: boolean }[];
}

/** What an item asks of the collection that owns it. */
export interface GlassCollectionOwner extends Element {
  /** The reorder menu of an item, or `null` when the collection is not reorderable. */
  itemReorder(item: GlassCollectionItem): GlassCollectionReorder | null;
  /** A menu entry of an item was activated: the collection moves the item. `keyboard` is true for a keyboard activation. */
  itemMove(item: GlassCollectionItem, command: GlassCollectionMoveCommand, keyboard: boolean): void;
  /** True when items can be selected: the collection has `selection="single"` or `"multiple"`. */
  readonly itemsSelectable: boolean;
  /** The platform the collection draws: items without an own `platform` follow it. */
  readonly resolvedPlatform: GlassPlatform;
  /** The focus ring style of the collection. Items follow it, because they are slotted and cannot see its attributes. */
  readonly itemsFocusRing: 'browser' | 'apple';
  /** The motion level of a key for the collection (its `motion` and `motion-<key>` settings). */
  itemMotionMode(key: MotionKey): MotionMode;
  /** An item changed `selected` from code or markup. The collection keeps the selection in step. */
  itemSelectedChanged(item: GlassCollectionItem): void;
  /** An item connected (or was upgraded). The collection looks for its items again. */
  itemConnected(item: GlassCollectionItem): void;
}

// Created on first use: nothing runs when the module is imported (D: Q24).
let owners: WeakSet<Element> | undefined;

/** Marks an element as an owner of collection items (the collection does it in its constructor). */
export function registerCollectionOwner(owner: Element): void {
  (owners ??= new WeakSet()).add(owner);
}

/** The nearest ancestor that owns collection items, or `null`. Items are light DOM children, so the walk is plain. */
export function findCollectionOwner(from: Element): GlassCollectionOwner | null {
  if (!owners) return null;
  for (let node = from.parentElement; node; node = node.parentElement) {
    if (owners.has(node)) return node as unknown as GlassCollectionOwner;
  }
  return null;
}

/**
 * One item of a collection (C3-05): a box for anything, an image, a card or text. Put items in a `glass-collection`.
 *
 * Native wrapping (D: Q18) is not possible: the item is a light DOM child of the collection and holds arbitrary content,
 * so it cannot be a `<td>` of a real `<table>`. The role comes from `ElementInternals`: `gridcell`, with `aria-selected` when
 * the collection is selectable, `aria-disabled`, and `aria-rowindex` and `aria-colindex` that the collection keeps (S15, OC-1).
 *
 * The item is the focus target: the collection moves focus between items with the arrow keys. Enter or F2 moves focus into
 * the first control inside the item (a button, a link), Escape comes back to the item. A click on such a control is the
 * control's own and does not select the item (S13-m).
 *
 * `value` is what the item contributes to the form data and to the `value` of the collection. Without it the text of the
 * item is used, trimmed.
 *
 * The selected look follows the platform (S15, OC-6, provisional): iOS a round accent checkmark badge in the bottom
 * trailing corner (Photos), macOS an accent rounded highlight behind the item (Finder). Forced colours: `Highlight`.
 *
 * @example
 * // <glass-collection label="Photos" selection="multiple">
 * //   <glass-collection-item value="sunset"><img src="sunset.jpg" alt="Sunset"></glass-collection-item>
 * // </glass-collection>
 *
 * @tagname glass-collection-item
 *
 * @slot - The content of the item.
 *
 * @csspart base - The box round the content. On macOS it carries the selection highlight.
 * @csspart selection - The selection badge (iOS), a round accent circle with a checkmark.
 * @csspart more - The "more" button of a reorderable collection (a `glass-icon-button`, top trailing corner). It opens the move menu.
 * @csspart menu - The move menu of the "more" button. It is made on the first press.
 *
 * @cssstate lifted - The item is picked up by a drag.
 * @cssstate menu-open - The move menu of the item is open.
 * @cssstate more-always - The "more" button is always shown (`more-button="always"`).
 * @cssstate selected - The item is selected (only in a selectable collection).
 * @cssstate selectable - The item is in a selectable collection.
 * @cssstate disabled - The item is disabled.
 * @cssstate focus-visible - The item itself has keyboard focus.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting of the collection).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 */
export class GlassCollectionItem extends GlassElement {
  static tagName = 'glass-collection-item';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon, GlassIconButton, GlassMenu, GlassMenuItem];

  static override styles = [collectionItemStyles];

  /** The item itself is the focus target; nothing in the shadow tree should take its focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** What the item contributes to the form data and to the `value` of the collection. Without it: the trimmed text of the item. */
  @property()
  accessor value = '';

  /** The item is selected. In a selectable collection the collection keeps it in step with the user's choice. */
  @property({ type: Boolean, reflect: true })
  accessor selected = false;

  /** The item is dimmed, cannot be selected and is skipped by the keyboard. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  readonly #ring = new FocusRingController(this);
  #owner: GlassCollectionOwner | null = null;
  #defaultSelected: boolean | undefined;

  /** The platform in use. An item without its own `platform` takes the one of its collection. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return findCollectionOwner(this)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** The value of the item: `value`, else the trimmed text of the item. */
  get itemValue(): string {
    // A removed `value` attribute can leave `null` (a framework does it too): that is no value.
    if (this.value) return this.value;
    return (this.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  /** The selection the item had when it first connected: what a form reset goes back to. */
  get defaultSelected(): boolean {
    return this.#defaultSelected ?? this.selected;
  }

  /** @internal Called by the collection when its state changed: the role and the looks follow. */
  _ownerChanged(): void {
    this.requestUpdate();
  }

  /** @internal Called by the collection: the place of the item in the grid, 1-based, or `null` for an item that is not laid out. */
  _setPosition(row: number | null, column: number | null): void {
    this.internals.ariaRowIndex = row === null ? null : String(row);
    this.internals.ariaColIndex = column === null ? null : String(column);
  }

  /** @internal Called by the collection while a drag holds the item: the lifted look (scale and shadow) follows the state. */
  _setLifted(on: boolean): void {
    this.setCustomState('lifted', on);
  }

  /** @internal Moves focus to the "more" button. Returns false when the item has none. */
  _focusMore(): boolean {
    const button = this.renderRoot.querySelector<HTMLElement>('.more-button');
    if (!button) return false;
    button.focus();
    return true;
  }

  /** @internal Puts the "more" button in the Tab order of the item (focus is in its controls) or takes it out again. */
  _setMoreTabbable(on: boolean): void {
    const button = this.renderRoot.querySelector<HTMLElement>('.more-button');
    if (button) button.tabIndex = on ? 0 : -1;
  }

  /** True once the menu was asked for: it is made then, not before (a long collection has no menu per item until one is used). */
  #menuWanted = false;
  /** True when the press that is ending was on an open menu's button: light dismiss closed the menu, the click must not open it again. */
  #wasOpen = false;

  readonly #onMorePointerDown = (): void => {
    this.#wasOpen = this.#menu()?.matches(':popover-open') ?? false;
  };

  readonly #onMoreClick = async (): Promise<void> => {
    if (this.#wasOpen) {
      this.#wasOpen = false;
      return;
    }
    this.#menuWanted = true;
    // The entries are made again, so the disabled ends follow the place the item has now.
    this.requestUpdate();
    await this.updateComplete;
    const button = this.renderRoot.querySelector<HTMLElement>('.more-button');
    const menu = this.#menu();
    // `showPopover({ source })` is newer than some TypeScript DOM libs the wrappers build with.
    if (menu && button && !menu.matches(':popover-open')) (menu as unknown as { showPopover(options?: { source?: HTMLElement }): void }).showPopover({ source: button });
  };

  readonly #onMenuToggle = (event: Event): void => {
    this.setCustomState('menu-open', (event as ToggleEvent).newState === 'open');
  };

  #menu(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.more-menu');
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#owner = findCollectionOwner(this);
    this.#defaultSelected ??= this.selected;
    this.internals.role = 'gridcell';
    this.addEventListener('focusin', this.#onFocusChange);
    this.addEventListener('focusout', this.#onFocusChange);
    // Asked after the role is set: the collection looks for its items in the same task.
    this.#owner?.itemConnected(this);
  }

  /**
   * The collection moves the item with `moveBefore`: the browser calls this instead of the disconnect and connect callbacks, so focus,
   * `:state(focus-visible)`, the open menu and the owner stay as they are.
   */
  connectedMoveCallback(): void {}

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('focusin', this.#onFocusChange);
    this.removeEventListener('focusout', this.#onFocusChange);
    this.setCustomState('focus-visible', false);
    this.#owner = null;
  }

  readonly #onFocusChange = (event: FocusEvent): void => {
    // Only focus on the item itself: a control inside it has its own ring.
    this.setCustomState('focus-visible', event.type === 'focusin' && event.target === this && this.matches(':focus-visible'));
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const owner = (this.#owner ??= findCollectionOwner(this));
    const selectable = owner?.itemsSelectable === true;
    this.setCustomState('selectable', selectable);
    this.setCustomState('selected', this.selected && selectable);
    this.setCustomState('disabled', this.disabled);
    this.setCustomState('focus-ring-apple', (owner ? owner.itemsFocusRing : this.#ring.style) === 'apple');
    // The item cannot see the `motion` setting of its collection (it is slotted), so the collection says when state changes are instant.
    this.setCustomState('state-motion-off', owner?.itemMotionMode('state') === 'none');
    this.setCustomState('more-always', owner?.itemReorder(this)?.moreButton === 'always');
    this.internals.ariaSelected = selectable ? String(this.selected) : null;
    this.internals.ariaDisabled = this.disabled ? 'true' : null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('selected')) this.#owner?.itemSelectedChanged(this);
  }

  protected override render(): TemplateResult {
    return html`<div class="base" part="base"><slot></slot></div><div class="selection" part="selection" aria-hidden="true"><glass-tabler-icon text-style="footnote" .icon=${tablerCheck}></glass-tabler-icon></div>${this.#renderMore()}`;
  }

  /**
   * The "more" button in the top trailing corner (S15 reorder), and its menu once it was used. The button is no Tab stop of its
   * own (the collection has one): F2 on the item or a pointer reaches it.
   */
  #renderMore(): TemplateResult | typeof nothing {
    const reorder = (this.#owner ??= findCollectionOwner(this))?.itemReorder(this) ?? null;
    if (!reorder || reorder.moreButton === 'none') return nothing;
    const menu = this.#menuWanted
      ? html`<glass-menu class="more-menu" part="menu" popover label=${reorder.moreLabel} @toggle=${this.#onMenuToggle}
          >${reorder.entries.map(
            (entry) =>
              html`<glass-menu-item shortcut=${entry.shortcut} ?disabled=${entry.disabled} @click=${(event: MouseEvent) => this.#owner?.itemMove(this, entry.command, event.detail === 0)}>${entry.label}</glass-menu-item>`,
          )}</glass-menu
        >`
      : nothing;
    return html`<div class="more"><glass-icon-button class="more-button" part="more" variant="glass" control-size="small" tabindex="-1" label=${reorder.moreLabel} .icon=${tablerDots} @pointerdown=${this.#onMorePointerDown} @click=${this.#onMoreClick}></glass-icon-button>${menu}</div>`;
  }
}
