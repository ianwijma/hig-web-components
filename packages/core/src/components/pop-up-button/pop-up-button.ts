import { html, type CSSResultGroup, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassMenuButtonBase, type GlassMenuOpenIntent } from '../../bases/menu-button-base';
import { tablerSelector } from '../../icons/tabler.generated';
import type { TablerIconData } from '../../icons/types';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { MotionController } from '../../motion/motion-controller';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { viewportSize } from '../../overlay/popover';
import type { GlassMenu } from '../menu/menu';
import { popUpButtonStyles } from './pop-up-button.styles';

/** The window margin of a menu when the token cannot be read, in px (PROVISIONAL, as in `overlay/popover.ts`). */
const FALLBACK_WINDOW_MARGIN = 8;

let probe: HTMLInputElement | undefined;

/** The message of the browser (in the language of the page) for a required control with no value. */
function missingMessage(): string {
  if (typeof document === 'undefined') return 'Required';
  probe ??= Object.assign(document.createElement('select'), { required: true }) as unknown as HTMLInputElement;
  return probe.validationMessage || 'Required';
}

/** The item of a menu as the pop-up button reads it. Read from properties, with the attribute as the fallback (an item not upgraded yet). */
interface ItemLike extends HTMLElement {
  type?: string;
  checked?: boolean;
  disabled?: boolean;
  value?: string;
}

/** The text of an item: its default slot (text and elements without a `slot`), trimmed. The icon, subtitle and submenu slots are not part of it. */
function itemText(item: Element): string {
  let text = '';
  for (const node of item.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? '';
    else if (node instanceof Element && !node.hasAttribute('slot')) text += node.textContent ?? '';
  }
  return text.replace(/\s+/g, ' ').trim();
}

const isRadio = (item: ItemLike): boolean => (item.type ?? item.getAttribute('type')) === 'radio';
const isChecked = (item: ItemLike): boolean => item.checked ?? item.hasAttribute('checked');
const isDisabled = (item: ItemLike): boolean => (item.disabled ?? item.hasAttribute('disabled')) || item.getAttribute('aria-disabled') === 'true';
/** `value` of an item, also an explicit `''`; without one its trimmed text, like an `<option>`. */
const itemValue = (item: ItemLike): string => item.value || (item.getAttribute('value') === null ? itemText(item) : (item.value ?? item.getAttribute('value')!));

/** What the label part shows: the text of the chosen item and a copy of its icon. */
interface Chosen {
  readonly text: string;
  readonly iconKey: string;
  readonly icon: Element | null;
}

/**
 * A pop-up button (C4-06): a button that shows the current choice of a short list and opens a menu to change it, like
 * `<select>` and Apple's `NSPopUpButton` / `UIButton` with a pop-up menu. It is a value control: it belongs to a plain `<form>`,
 * sends `name=value` and has `required`, reset and restore. It is a {@link GlassMenuButtonBase} (the inner native `<button>`, the
 * looks, press, hover, focus ring, the menu wiring and the open state) made form-associated with `FormAssociatedMixin`. The
 * button base already is a form owner (`FormOwnerMixin`): the mixin applies it once, so `name` and `disabled` have one owner. The
 * inner button stays `type="button"` and never submits.
 *
 * No native element is wrapped (Q18 deviation, S19-1). A native `<select>` would be the usual choice, but its pop-up is the
 * browser's own: `appearance: base-select` (the styleable picker) is missing in Firefox and Safari 26, and even where it exists
 * the picker cannot host the glass menu, its rows, sections and the svg and webgl glass renderers. So the control is a button that
 * opens the glass menu, and the value goes to the form through `ElementInternals.setFormValue`, like the segmented control.
 *
 * The menu is a `glass-menu` child with `slot="menu"` holding `glass-menu-item type="radio"` items. An action item (the default
 * `type`, for example "Custom...") is allowed and never becomes the value. The default slot is a placeholder, shown only when
 * nothing can be selected.
 *
 * ```html
 * <glass-pop-up-button name="fruit">
 *   Fruit
 *   <glass-menu slot="menu" label="Fruit">
 *     <glass-menu-item type="radio" value="apple" checked>Apple</glass-menu-item>
 *     <glass-menu-item type="radio" value="pear">Pear</glass-menu-item>
 *   </glass-menu>
 * </glass-pop-up-button>
 * ```
 *
 * Value: `value` is the `value` of the checked radio item; an item without a `value` attribute gives its trimmed text, and
 * `value=""` is the empty string (like an `<option>`). The `value` attribute is the default value (what a form reset goes back to),
 * the `value` property the current one. With no checked item and no default the first enabled radio item is selected, like a
 * `<select>`. Setting `value` checks the matching item and unchecks the other radio items (S10-k); a value that matches no radio
 * item selects nothing (`value` is the empty text), so `value = ''` selects the item whose value is `''`, or else nothing.
 * `selectedItem` is the item that is selected. Checking an item from code (`item.checked = true`) makes it the current value, also
 * when there is a `value` attribute. The label shows the text of the selected item and a copy of its `icon` slot content (P19).
 *
 * Form: `name`, `disabled` (own and fieldset), `required` (`valueMissing` while the value is empty), `form`, `labels`, reset to the
 * default and restore. With no selection the control adds nothing to the form data; a selected item with the empty value adds `name=`.
 *
 * Events (native only, P6): a choice of the user fires `input` (composed) and then `change` (bubbles) on the host, like a `<select>`,
 * and only when the value changed. A change from code (`value`, `item.checked`, reset, restore) fires nothing. `click` is the button's,
 * `beforetoggle` and `toggle` fire on the menu.
 *
 * Keys (APG Menu button): Enter, Space and ArrowDown open the menu, ArrowUp too. On open the focus is on the selected item, not on the
 * first (like a `<select>`; P19). Letters on the closed button do nothing; typeahead works in the open menu.
 *
 * Accessibility: the inner button has `aria-haspopup="menu"` and `aria-expanded`. Its name is the field name (a `<label for>`,
 * `aria-label`, `aria-labelledby` or the `label` attribute) followed by the selected value (`aria-labelledby` to the field name
 * and the label part), so the name is "Fruit Apple". It has to contain the visible text (WCAG 2.5.3, axe `label-content-name-mismatch`),
 * which a description would not, and a screen reader says the value with the field name. With no field name the value text is the
 * name. The menu items are `menuitemradio`.
 *
 * Position: on iOS the menu opens below the button (anchored, like the pull-down button). On macOS it opens with the selected item
 * over the button (the row centred on it), kept inside the window. The default look is per platform when no `variant` is set (S19-10):
 * `borderless` plain accent text on iOS (kit 65 x 44), `bordered` 24 high on macOS. The indicator is the up-down chevrons on both (S19-11).
 *
 * Motion map (inherited): `press` and `state`. A new choice fades its label in (`state`, `fade`); under Reduce Motion it fades, with
 * `motion="none"` it jumps. The menu has its own `enter` and `exit`. The `morph` from the button is not built yet (S19-3).
 *
 * @example
 * // <glass-pop-up-button name="size">Size<glass-menu slot="menu" label="Size"><glass-menu-item type="radio" value="s">Small</glass-menu-item></glass-menu></glass-pop-up-button>
 *
 * @tagname glass-pop-up-button
 *
 * @slot - The placeholder shown while no item is selected. Leave it empty to show nothing then.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading.
 * @slot menu - The one `glass-menu` with the radio items this button opens.
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label: the text (and icon copy) of the selected item.
 * @csspart indicator - The up-down chevrons after the label.
 * @csspart spinner - The spinner shown while loading.
 * @cssstate open - The menu is open.
 * @cssstate icon-only - There is no label text, only an icon.
 * @cssstate disabled - The button is disabled by its own attribute or by a disabled `<fieldset>`.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @fires input - The user chose another item. Native event, composed. Not fired by a change from code.
 * @fires change - The user chose another item. Native event, bubbles. Fired after `input`, and not by a change from code.
 *
 * @attr {string} value - The default value: the `value` of the item that is selected until the user chooses (and after a form reset).
 * @attr {'borderless' | 'bordered' | 'bordered-tinted' | 'bordered-prominent' | 'glass' | 'glass-prominent'} variant - The look. Default `bordered` on macOS, `borderless` on iOS.
 * @attr {'normal' | 'primary' | 'destructive' | 'cancel'} button-role - The role, a look only. Default `normal`.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 * @attr {string} motion-state - Motion override of the label fade (setting).
 */
export class GlassPopUpButton extends FormAssociatedMixin(GlassMenuButtonBase) {
  static tagName = 'glass-pop-up-button';

  /** @internal The elements the template uses, and the menu. `define(GlassPopUpButton)` registers them first (G26-e). */
  static override dependencies = [...GlassMenuButtonBase.dependencies];

  static override styles: CSSResultGroup = [GlassMenuButtonBase.styles, popUpButtonStyles];

  /** A value is needed for the form to be valid (`valueMissing` while nothing is selected or the value is empty). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  readonly #motion = new MotionController(this);
  #chosen: Chosen | null = null;
  #observer: MutationObserver | undefined;
  #observed: HTMLElement | null = null;
  /** True once the value was set from code or by the user: the markup no longer decides it. */
  #touched = false;
  /** The item value the markup selected at connect (a form reset goes back to it when there is no `value` attribute). */
  #initial: string | null = null;
  #resetting = false;
  #custom = '';
  /**
   * The value before a click on an item reached the item (capture on the host), `null` for no selection: a user choice is a change
   * when it differs from it.
   */
  #before: string | null = null;

  constructor() {
    super();
    // Capture: before the item's own click listener checks the item.
    this.addEventListener('click', this.#onItemClickCapture, true);
    this.addEventListener('click', this.#onItemClick);
  }

  readonly #onItemClickCapture = (): void => {
    this.#before = this.selectedItem ? this.value : null;
  };

  /** Open question S19-11: the up-down chevrons on both platforms. */
  protected override get indicatorIcon(): TablerIconData {
    return tablerSelector;
  }

  /** The radio items of the menu itself (not of a submenu), in document order. */
  #radios(): ItemLike[] {
    const menu = this.findMenu();
    if (!menu) return [];
    return [...menu.querySelectorAll<ItemLike>('glass-menu-item')].filter((item) => item.closest(MENU_OWNER_SELECTOR) === menu && isRadio(item));
  }

  /** The item the markup says: the checked radio item, else the first enabled one. */
  #markupItem(): ItemLike | undefined {
    const radios = this.#radios();
    return radios.find(isChecked) ?? radios.find((candidate) => !isDisabled(candidate));
  }

  /** The value of {@link #markupItem}, `null` when there is no such item. */
  #fromItems(): string | null {
    const item = this.#markupItem();
    return item ? itemValue(item) : null;
  }

  /** The default the app gave (also `value=""`), `null` when there is none. */
  #default(): string | null {
    const value = this.defaultValue ?? '';
    return value !== '' || this.hasAttribute('value') ? value : null;
  }

  /** With nothing set and no default the items decide. A value that matches no radio item selects nothing. */
  protected override sanitizeValue(raw: string): string {
    if (this.#radios().length === 0) return raw;
    const item = this.selectedItem as ItemLike | null;
    return item ? itemValue(item) : '';
  }

  /** The radio item that is selected. `null` when none is. */
  get selectedItem(): HTMLElement | null {
    const wanted = this.assignedValue ?? this.#default();
    if (wanted === null) return this.#markupItem() ?? null;
    return this.#radios().find((item) => itemValue(item) === wanted) ?? null;
  }

  /** The label shows the selected item, so the button never counts as icon-only then. */
  protected override get iconOnly(): boolean {
    return this.#chosen ? false : super.iconOnly;
  }

  /** The `label` attribute names the button when nothing else does. The selected value is the description, not the name. */
  protected override get ownLabel(): string | null {
    return this.label.trim() || null;
  }

  /**
   * The label part is added to the name while the name comes from somewhere else (a `<label>`, `aria-label`, `aria-labelledby` or
   * `label`): "Fruit Pear". The name then contains the visible text (WCAG 2.5.3, axe `label-content-name-mismatch`), and the value is
   * announced with the field name. Without a field name the content, the value text, already is the name.
   */
  protected override get ownNameSuffix(): readonly Element[] {
    const named =
      this.hasAttribute('aria-label') || this.hasAttribute('aria-labelledby') || this.labels.length > 0 || this.label.trim() !== '';
    const part = this.renderRoot?.querySelector('.label');
    return named && part && this.#chosen ? [part] : [];
  }

  /** The checked item takes focus on open, for every key (P19). */
  protected override itemToFocus(_intent: GlassMenuOpenIntent): HTMLElement | null {
    const item = this.selectedItem as ItemLike | null;
    if (item && !isDisabled(item)) return item;
    return this.enabledItems()[0] ?? null;
  }

  /**
   * The button uses the native invoker on iOS (the menu opens below it). On macOS it opens the menu itself, at a point that puts
   * the selected item over the button, which a plain `commandfor` cannot do.
   */
  protected override get nativeInvoker(): boolean {
    return this.resolvedPlatform !== 'macos';
  }

  protected override openMenu(menu: GlassMenu): void {
    const item = this.selectedItem;
    if (this.resolvedPlatform !== 'macos' || !item) {
      super.openMenu(menu);
      return;
    }
    const box = this.getBoundingClientRect();
    // The menu opens at the button (its inline-start edge on the button's, flipped and clamped by the layer), then the row is lined up.
    menu.showPopoverAt(box, { source: this });
    if (menu.matches(':popover-open')) this.#alignOver(menu, item, box);
  }

  /** Moves the open menu up or down until the centre of `item` is the centre of the button, inside the window margin. */
  #alignOver(menu: HTMLElement, item: HTMLElement, box: DOMRect): void {
    const menuBox = menu.getBoundingClientRect();
    const height = menu.offsetHeight || menuBox.height;
    // The open motion scales the menu: measure the row in layout pixels.
    const scale = height > 0 && menuBox.height > 0 ? menuBox.height / height : 1;
    const itemBox = item.getBoundingClientRect();
    const rowCenter = (itemBox.top - menuBox.top + itemBox.height / 2) / scale;
    const parsed = Number.parseFloat(getComputedStyle(menu).getPropertyValue('--glass-space-menu-window-margin'));
    const margin = Number.isFinite(parsed) ? parsed : FALLBACK_WINDOW_MARGIN;
    const buttonCenter = box.top + box.height / 2;
    const room = viewportSize().height - margin - height;
    const top = Math.max(margin, Math.min(buttonCenter - rowCenter, Math.max(margin, room)));
    // The layer wrote `left` and `top` as a pixel position of the point: this moves the same box along the block axis, in pixels like it.
    // glass-allow-value: a viewport position computed from measured rectangles, as the point layer does
    menu.style.setProperty('inset-block-start', `${top}px`);
    const originX = menu.style.transformOrigin.split(' ')[0] || '0px';
    // glass-allow-value: scale origin on the button centre, computed from the same rectangles
    menu.style.setProperty('transform-origin', `${originX} ${buttonCenter - top}px`);
  }

  /** The position `#alignOver` wrote at a macOS open must not move the next open (the platform may have changed). */
  protected override menuWillOpen(menu: HTMLElement): void {
    menu.style.removeProperty('inset-block-start');
  }

  // The value.

  /** A choice of the user: the item has already checked itself (its own click listener runs first). */
  readonly #onItemClick = (event: Event): void => {
    const menu = this.findMenu();
    if (!menu || this.blocked) return;
    const target = event.target as Element | null;
    const item = target?.closest<ItemLike>('glass-menu-item') ?? null;
    if (!item || item.closest(MENU_OWNER_SELECTOR) !== menu || !isRadio(item) || isDisabled(item) || event.defaultPrevented) return;
    if (!isChecked(item)) return;
    const next = itemValue(item);
    // The value of a control the user has not touched follows the items, and the item has just checked itself: compare with the value
    // the capture listener saw before the item's own listener ran.
    const changed = next !== this.#before;
    // An item of another section may still be checked (the item unchecks only its own section): the setter puts it right.
    this.value = next;
    if (!changed) return;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  };

  /** A value from code, a reset or a restore: put the items and the label right. The user's touch is remembered. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    if (name === 'value' && !this.#resetting) this.#touched = true;
    // The `value` attribute (the default) is the selection until the user or the code chooses.
    if ((name === 'value' || name === 'defaultValue') && this.hasUpdated) this.#syncItems();
    if ((name === 'required' || name === 'disabled') && this.hasUpdated) this.syncFormState();
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    // Adding `value=""` does not change the property (`''` before and after), but it selects another item.
    if (name === 'value' && this.hasUpdated && old === null && value === '') {
      this.#syncItems();
      this.requestUpdate();
    }
  }

  /** Checks the selected item and unchecks every other radio item. Writes only what differs, so the observer does not loop. */
  #syncItems(): void {
    const selected = this.selectedItem;
    for (const item of this.#radios()) {
      const want = item === selected;
      if (isChecked(item) !== want) {
        if ('checked' in item) item.checked = want;
        else item.toggleAttribute('checked', want);
      }
    }
    this.syncFormState();
  }

  /** The items changed (an item added, checked or renamed, a value changed). */
  readonly #onItemsMutation = (records: MutationRecord[]): void => {
    const radios = this.#radios();
    // Until a value was chosen and without a default the markup decides: a checked item that is added later (markup that is parsed or
    // appended item by item) wins over the first item that was selected for want of one, and a reset goes back to it.
    if (!this.#touched && this.#default() === null) {
      const nodes = records.flatMap((record) => [...record.addedNodes]);
      const added = radios.filter((item) => isChecked(item) && nodes.some((node) => node.contains(item))).at(-1);
      if (added) {
        for (const item of radios) if (item !== added && isChecked(item)) item.checked = false;
        this.#initial = itemValue(added);
      }
    }
    const selected = this.selectedItem;
    const isNew = (item: ItemLike): boolean => item !== selected && isChecked(item);
    // An item checked from code that is not the selected one is a new value (a checked item wins, like `option.selected = true`),
    // whatever the default. `oldValue === null`: the item was not checked before (markup that reflects again does not count).
    const checked = records
      .filter((record) => record.attributeName === 'checked' && record.oldValue === null)
      .map((record) => record.target as ItemLike)
      .filter((item) => radios.includes(item) && isNew(item))
      .at(-1);
    // An item added as checked counts only once the value was set: before that the default decides.
    const picked = checked ?? (this.#touched ? radios.find(isNew) : undefined);
    if (picked) this.value = itemValue(picked);
    if (!this.#touched && this.#initial === null) this.#initial = this.#fromItems();
    this.#syncItems();
    this.requestUpdate();
  };

  #observe(): void {
    const menu = this.findMenu();
    if (menu === this.#observed) return;
    this.#observer?.disconnect();
    this.#observed = menu;
    if (!menu) return;
    this.#observer ??= new MutationObserver(this.#onItemsMutation);
    this.#observer.observe(menu, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['checked', 'value', 'disabled', 'type', 'hidden', 'slot'],
    });
  }

  /** A menu appended (or replaced) later: watch it, and give the label and the form its selection. */
  protected override menuChanged(): void {
    this.#observe();
    if (this.#initial === null) this.#initial = this.#fromItems();
    this.#syncItems();
    this.requestUpdate();
  }

  /** The item shown in the label: its text and a copy of its icon. */
  #readChosen(): void {
    const item = this.selectedItem;
    if (!item) {
      this.#chosen = null;
      return;
    }
    const source = item.querySelector(':scope > [slot="icon"]');
    const iconKey = source?.outerHTML ?? '';
    const text = itemText(item);
    const old = this.#chosen;
    if (old && old.text === text && old.iconKey === iconKey) return;
    let icon: Element | null = null;
    if (source) {
      icon = source.cloneNode(true) as Element;
      icon.removeAttribute('slot');
      icon.removeAttribute('id');
      icon.classList.add('chosen-icon');
      icon.setAttribute('aria-hidden', 'true');
      // An icon element draws from a property that a clone does not carry.
      const data = (source as Element & { icon?: unknown }).icon;
      if (data !== undefined) (icon as Element & { icon?: unknown }).icon = data;
    }
    this.#chosen = { text, iconKey, icon };
  }

  protected override renderLabel(onSlotChange: () => void): TemplateResult {
    const chosen = this.#chosen;
    if (!chosen) return super.renderLabel(onSlotChange);
    return html`${chosen.icon}${chosen.text}`;
  }

  // The form.

  protected override formValue(): GlassFormValue {
    // The mixin calls this right after its own validity: ours replaces it.
    this.#applyValidity();
    return this.formState();
  }

  /** A selected item with the empty value sends `''`, like an `<option value="">`; no selection sends nothing. */
  protected override formState(): GlassFormValue {
    const value = this.value;
    return value === '' && !this.selectedItem ? null : value;
  }

  /** Called by the browser on `form.reset()`: back to the default (the `value` attribute, else what the markup selected). */
  override formResetCallback(): void {
    this.#touched = false;
    this.#resetting = true;
    try {
      const radios = this.#radios();
      const byValue = (value: string | null) => radios.find((item) => itemValue(item) === value);
      const chosen = byValue(this.#default()) ?? byValue(this.#initial ?? this.#fromItems());
      for (const item of radios) {
        const checked = item === chosen;
        if (isChecked(item) !== checked) item.checked = checked;
      }
      super.formResetCallback();
    } finally {
      this.#resetting = false;
    }
  }

  /** Restores the value (history navigation, autofill). No saved state means nothing was selected. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') this.value = state;
  }

  override setCustomValidity(message: string): void {
    this.#custom = message;
    super.setCustomValidity(message);
  }

  protected override validityChanged(): void {
    this.#applyValidity();
  }

  /** `required` with no selection is `valueMissing`, plus the custom message. A disabled control is barred from validation. */
  #applyValidity(): void {
    const missing = this.required && !this.formDisabled && this.value === '';
    if (missing || this.#custom !== '') {
      const anchor = this.nativeButton ?? undefined;
      this.internals.setValidity({ valueMissing: missing, customError: this.#custom !== '' }, this.#custom || missingMessage(), anchor);
    } else {
      this.internals.setValidity({});
    }
  }

  // The life cycle.

  override connectedCallback(): void {
    // What the markup selected, read before the first render makes the items follow a value that was set before the element connected
    // (a framework sets its props first). It reads the items only, so such a value does not matter.
    if (this.#initial === null) this.#initial = this.#fromItems();
    super.connectedCallback();
    this.#observe();
    this.#syncItems();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observed = null;
  }

  protected override willUpdate(changed: PropertyValues): void {
    this.#readChosen();
    super.willUpdate(changed);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#observe();
    this.#syncItems();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#observe();
    this.#applyValidity();
  }

  /** The label fades in when the choice changes (`state`). The first render and a missing label jump. */
  #shown: string | undefined;

  protected override update(changed: PropertyValues): void {
    super.update(changed);
    const key = this.#chosen ? `${this.#chosen.text}\u0000${this.#chosen.iconKey}` : '';
    const first = this.#shown === undefined;
    const changedChoice = key !== this.#shown;
    this.#shown = key;
    const label = this.renderRoot.querySelector<HTMLElement>('.label');
    if (label && changedChoice && !first && this.#chosen) {
      void this.#motion.run('state', { opacity: 1 }, { target: label, from: { opacity: 0 } });
    }
  }
}
