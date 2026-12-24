import { css, html, nothing, type CSSResultGroup, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassMenu } from '../components/menu/menu';
import { GlassSpinner } from '../components/spinner/spinner';
import { GlassSurface } from '../components/surface/surface';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import type { TablerIconData } from '../icons/types';
import { setInvoker } from '../interaction/invoker';
import { isComposing } from '../interaction/key-map';
import { MENU_OWNER_SELECTOR } from '../interaction/menu-owner';
import type { GlassPopoverPlacement } from './popover-base';
import { GlassButtonLookBase, type GlassButtonVariant } from './button-look-base';

/**
 * Structure of the menu buttons (pull-down, pop-up): content in a row (icon, spinner, label, indicator), the size of the
 * platform and control size, the icon-only square and the highlight while the menu is open. The subclass says how large
 * the button is with `--_menu-button-width` and `--_menu-button-height` (the minimum box of its platform, from its tokens).
 * Looks, fills and colours come from `buttonLookStyles`.
 */
export const menuButtonBaseStyles = css`
  :host {
    --_radius: var(--glass-radius-menu-button);
    --_pad-block: var(--glass-space-menu-button-block);
    --_pad-start: var(--glass-space-menu-button-start);
    --_pad-end: var(--glass-space-menu-button-end);
    --_menu-button-height: var(--glass-size-control-height);
  }
  /* A filled button (every look but borderless) is padded like a text button: the kit's zero inline padding is for plain text on iOS. */
  :host(:state(platform-ios):not(:state(variant-borderless))) {
    --_pad-start: var(--glass-space-button-inline);
    --_pad-end: var(--glass-space-button-inline);
  }
  [part='base'] {
    gap: var(--glass-space-menu-button-gap);
    min-inline-size: var(--_menu-button-width, 0px);
    min-block-size: var(--_menu-button-height);
    /* The kit's block padding (iOS 13) plus the line must not make the button taller than its minimum height (44). */
    padding-block: min(var(--_pad-block), calc((var(--_menu-button-height) - var(--glass-font-button-label-line-height)) / 2));
    padding-inline: var(--_pad-start) var(--_pad-end);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-menu-button-font-size);
    line-height: var(--glass-font-button-label-line-height);
    font-weight: var(--glass-menu-button-font-weight);
    letter-spacing: var(--glass-font-button-label-tracking);
    white-space: nowrap;
  }
  /* The labelled button grows from its minimum with its label; the label sits at the start, the indicator at the end. */
  [part='base']:has(.label:not([hidden])) {
    justify-content: space-between;
  }
  [hidden] {
    display: none !important;
  }

  .icon,
  .spinner,
  .label,
  .indicator {
    position: relative;
  }
  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
  }
  ::slotted([slot='icon']) {
    --glass-icon-text-size: var(--glass-menu-button-font-size);
  }
  .spinner {
    flex: none;
    color: inherit;
    --glass-size-spinner: var(--glass-menu-button-font-size);
  }
  .label {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .indicator {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    --glass-icon-text-size: var(--glass-menu-button-font-size);
  }
  /* macOS: the indicator sits in a square the size of the icon-only button (the kit's end padding is 0). */
  :host(:state(platform-macos)) .indicator {
    inline-size: var(--glass-size-menu-button-icon-only);
  }
  /* A vertical glyph: nothing to mirror in right-to-left text. */

  /* Icon-only: a round button of the icon-only size (hig/10:292), the label is the accessible name only. */
  :host(:state(icon-only)) [part='base'] {
    --glass-menu-button-icon-side: max(var(--glass-size-menu-button-icon-only), var(--glass-font-button-label-line-height));
    flex: none;
    inline-size: var(--glass-menu-button-icon-side);
    min-inline-size: 0;
    block-size: var(--glass-menu-button-icon-side);
    min-block-size: 0;
    padding: 0;
    border-radius: var(--glass-radius-menu-button-icon-only);
  }
  :host(:state(icon-only)) .fill {
    border-radius: var(--glass-radius-menu-button-icon-only);
  }

  /* While the menu is open the button keeps its pressed highlight (HIG 05:98). */
  :host(:state(open)) .fill {
    background: var(--_fill-pressed);
  }
  :host(:state(open):state(variant-bordered-tinted)) {
    --_color: color-mix(in srgb, var(--_text) 78%, var(--glass-color-label));
  }
`;

/** Where the user wants the focus to start in a menu that has just opened by key: the first item (default) or the last. */
export type GlassMenuOpenIntent = 'first' | 'last';

/** The part of a `toggle` event the code reads. The TypeScript DOM lib has `ToggleEvent`, but not in every target. */
interface ToggleEventLike extends Event {
  readonly newState: string;
}

/**
 * Base class of the menu buttons (S19, B5 "Menu button base"): `glass-pull-down-button` and, later, `glass-pop-up-button`.
 * It extends {@link GlassButtonLookBase} (the looks, roles, press, hover, focus ring, loading and disabled rules) and adds the
 * menu wiring, the open state, the indicator and the keyboard of the APG Menu button pattern. The subclass says what the label
 * shows, which indicator it has and where the focus starts (the protected hooks below).
 *
 * The menu is a `glass-menu` child with `slot="menu"` (S19-2). The inner `<button part="base">` invokes it through the native
 * `commandForElement` and `command="toggle-popover"` (it works across the shadow boundary, the menu being in the light DOM), so
 * the browser's own light dismiss, Esc and focus return apply and a click on the open button closes the menu. The base keeps
 * `aria-haspopup="menu"` and `aria-expanded` of the inner button in step with the `toggle` event of the menu. The menu is anchored to
 * the host (the `source` of the event is the host, seen from the light DOM), never to the inner button, because anchor names are
 * scoped to one tree. A button is never a submit button: `type` is always `button`.
 *
 * Keyboard: Enter, Space and a click toggle (the menu core puts focus on the first item), ArrowDown opens and focuses the first
 * item, ArrowUp opens and focuses the last item. Everything inside the open menu is the menu core's (arrows, Home and End,
 * typeahead, Esc returns focus to the button, Tab closes the chain).
 *
 * While the menu is open the button has the custom state `open` and keeps its pressed highlight. A disabled or loading button does
 * not open, and closes a menu that is open when it becomes disabled or loading. A click that comes from an item of the slotted menu
 * passes through the host and is neither forwarded nor does it toggle the button (the base's click capture forwards only clicks
 * aimed at the host itself).
 *
 * The default look follows the platform when no `variant` is set (S19-10): `bordered` on macOS, `borderless` on iOS. A `variant`
 * set as attribute or as property (before or after the element connects), also to `bordered`, always wins.
 *
 * Fires no events of its own (P6). `click` is the button's; `beforetoggle` and `toggle` fire on the menu, `click` and `command` on its items.
 *
 * @slot - The label.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading. The only content of an icon-only button.
 * @slot menu - The one `glass-menu` this button opens.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart indicator - The glyph after the label that shows there is a menu (not drawn when the button is icon-only).
 * @csspart spinner - The spinner shown while loading.
 * @cssstate open - The menu is open.
 * @cssstate icon-only - There is no label text, only an icon.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 */
export abstract class GlassMenuButtonBase extends GlassButtonLookBase {
  /** @internal The elements the template uses, and the menu it opens. `define()` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSpinner, GlassTablerIcon, GlassMenu];

  static override styles: CSSResultGroup = [GlassButtonLookBase.styles, menuButtonBaseStyles];

  /**
   * The accessible name when the button is icon-only (no label text), like `glass-icon-button`. `aria-label` and `aria-labelledby`
   * on the host win over it. A button with a label text is named by that text.
   */
  @property({ reflect: true })
  accessor label = '';

  /**
   * Side of the button the menu opens on: `top`, `bottom`, `start` or `end`. Unset (the default): the menu keeps its own
   * `placement` (`bottom`). The browser flips a side that does not fit.
   */
  @property({ reflect: true })
  accessor placement: GlassPopoverPlacement | null = null;

  /** True after the user (or the app) chose a `variant` (see {@link defaultVariant}). */
  #variantSet = false;
  #hasLabel = false;
  #hasIcon = false;
  #menu: HTMLElement | null = null;
  #intent: GlassMenuOpenIntent = 'first';

  constructor() {
    super();
    // Never a submit button (and no `commandfor` string either: the invoker is the menu element, set below).
    this.type = 'button';
    this.addEventListener('keydown', this.#onKeyDown);
    this.addEventListener('pointerdown', this.#onPointerDown, true);
    this.addEventListener('pointercancel', this.#onPointerCancel);
    this.addEventListener('click', this.#onClick);
  }

  /**
   * The look when no `variant` is set (S19-10, Apple's kit, rule P19): `bordered` on macOS, `borderless` on iOS (plain accent text).
   * Open question S19-10: this is the only place to change if the answer is different.
   */
  protected defaultVariant(): GlassButtonVariant {
    return this.resolvedPlatform === 'ios' ? 'borderless' : 'bordered';
  }

  protected override get look(): GlassButtonVariant {
    if (this.#variantSet) return super.look;
    const variant = this.defaultVariant();
    if (this.buttonRole !== 'primary') return variant;
    return variant.startsWith('glass') ? 'glass-prominent' : 'bordered-prominent';
  }

  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    // The first value is the field initializer (old value undefined). Any later change, attribute or property, is a choice.
    const choose = name === 'variant' && oldValue !== undefined && !this.#variantSet;
    if (choose) this.#variantSet = true;
    super.requestUpdate(name, oldValue, options);
    // `button.variant = 'bordered'` equals the default value of the property: Lit may see no change, but the drawn look changes on iOS.
    if (choose) super.requestUpdate();
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    // Lit reflects the default value into the attribute during the first update: that is not a choice. Markup is seen in connectedCallback.
    const chosen = name === 'variant' && this.hasUpdated && value !== null && !this.#variantSet;
    if (chosen) this.#variantSet = true;
    super.attributeChangedCallback(name, old, value);
    // `variant="bordered"` equals the default value of the property: no change, so no update, but the drawn look changes on iOS.
    if (chosen) this.requestUpdate();
  }

  /** The menu this button opens: the `glass-menu` with `slot="menu"` (S19-2). `null` when there is none. */
  get menu(): GlassMenu | null {
    return this.findMenu() as GlassMenu | null;
  }

  /**
   * Finds the menu in the light DOM. Open question S19-2 (where the menu goes in the markup): this is the only place that
   * knows the structure, so another answer changes this one function (and the `menu` slot of the template).
   */
  protected findMenu(): HTMLElement | null {
    return this.querySelector<HTMLElement>(':scope > glass-menu[slot="menu"]');
  }

  /** True while the menu is open (`:popover-open`). Read only: it mirrors the menu. */
  get open(): boolean {
    return this.#menu?.matches(':popover-open') ?? false;
  }

  /** Opens the menu next to the button. Does nothing when the button is disabled or loading, or when there is no menu. */
  showMenu(): void {
    const menu = this.menu;
    if (!menu || this.blocked || menu.matches(':popover-open')) return;
    this.openMenu(menu as GlassMenu);
  }

  /** How the menu is opened (hook). The default is next to the button. The pop-up button on macOS opens it at a point. */
  protected openMenu(menu: GlassMenu): void {
    (menu as unknown as { showPopover(options?: { source?: HTMLElement }): void }).showPopover({ source: this });
  }

  /** Closes the menu. */
  hideMenu(): void {
    const menu = this.menu;
    if (menu?.matches(':popover-open')) menu.hidePopover();
  }

  /** Opens the menu when it is closed and closes it when it is open. */
  toggleMenu(): void {
    if (this.open) this.hideMenu();
    else this.showMenu();
  }

  // The hooks of a subclass.

  /** The `menu` slot changed: a menu was added, replaced or removed after the first render. */
  protected menuChanged(): void {}

  /** The menu is about to open (its `beforetoggle`). */
  protected menuWillOpen(_menu: HTMLElement): void {}

  /**
   * True (the default): the inner button opens the menu through the native `commandfor` and `command="toggle-popover"`. A subclass
   * that opens the menu its own way (the pop-up button on macOS opens it at a point, with `showMenu()`) returns false: the base then
   * leaves the button without an invoker and calls `toggleMenu()` on a click of the button instead. It is read on every update.
   */
  protected get nativeInvoker(): boolean {
    return true;
  }

  /** The glyph after the label, or `null` for none. Not drawn while the button is icon-only. The pull-down button has `chevron-down` (S19-11). */
  protected get indicatorIcon(): TablerIconData | null {
    return null;
  }

  /** Content of the label wrapper. The default is the default slot (the label); a pop-up button shows the checked item instead. */
  protected renderLabel(onSlotChange: () => void): TemplateResult {
    return html`<slot @slotchange=${onSlotChange}></slot>`;
  }

  /** True when there is no label text, only an icon. */
  protected get iconOnly(): boolean {
    return !this.#hasLabel;
  }

  /**
   * The item that takes focus after a key opened the menu, or `null` to leave the menu core's choice (the first enabled item).
   * The base answers the last enabled item for `last`. A pop-up button returns its checked item for both.
   */
  protected itemToFocus(intent: GlassMenuOpenIntent): HTMLElement | null {
    if (intent !== 'last') return null;
    return this.enabledItems().at(-1) ?? null;
  }

  /** The enabled, visible items of the menu itself (not of a submenu), in document order. */
  protected enabledItems(): HTMLElement[] {
    const menu = this.#menu;
    if (!menu) return [];
    return [...menu.querySelectorAll<HTMLElement>('glass-menu-item')].filter(
      (item) =>
        item.closest(MENU_OWNER_SELECTOR) === menu &&
        !item.hasAttribute('disabled') &&
        item.getAttribute('aria-disabled') !== 'true' &&
        !item.hidden &&
        !item.matches(':state(menu-hidden)'),
    );
  }

  protected override get ownLabel(): string | null {
    // A visible label names the button; `label` is the name of an icon-only one.
    return this.iconOnly ? this.label.trim() || null : null;
  }

  override connectedCallback(): void {
    // Markup with `variant` is a choice. After the first update the attribute may just be the reflected default.
    if (!this.hasUpdated && this.hasAttribute('variant')) this.#variantSet = true;
    super.connectedCallback();
    // Moved in the page: the menu was let go on disconnect.
    if (this.hasUpdated) this.#bindMenu();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unbindMenu();
  }

  protected override willUpdate(changed: PropertyValues): void {
    // `type` is fixed: a `type="submit"` attribute is ignored.
    if (this.type !== 'button') this.type = 'button';
    super.willUpdate(changed);
    this.#hasLabel = this.#readHasLabel();
    this.setCustomState('icon-only', this.iconOnly);
    this.#syncPlacement();
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#bindMenu();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#bindMenu();
    this.#syncAria();
    // A button that stops being usable closes its menu.
    if (this.blocked) this.hideMenu();
  }

  // The menu.

  /** Finds the menu again (after a slot change or an update) and wires it: invoker, listeners, open state. */
  #bindMenu(): void {
    const menu = this.findMenu();
    if (menu !== this.#menu) {
      this.#unbindMenu();
      this.#menu = menu;
      menu?.addEventListener('toggle', this.#onToggle);
      menu?.addEventListener('beforetoggle', this.#onBeforeToggle);
    }
    const button = this.nativeButton;
    const invoked = menu !== null && this.nativeInvoker;
    if (button) setInvoker(button, invoked ? menu : null, invoked ? 'toggle-popover' : '');
    if (!invoked) button?.removeAttribute('command');
    this.#syncPlacement();
    this.#syncOpen();
  }

  #unbindMenu(): void {
    this.#menu?.removeEventListener('toggle', this.#onToggle);
    this.#menu?.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.#menu = null;
    this.setCustomState('open', false);
  }

  /** The `placement` of this button goes to the menu. An unset one leaves the menu's own. */
  #syncPlacement(): void {
    const menu = this.#menu;
    if (menu && this.placement) (menu as GlassMenu).placement = this.placement;
  }

  /** `open` state and the `aria-expanded` of the inner button follow the menu. */
  #syncOpen(): void {
    const open = this.open;
    this.setCustomState('open', open);
    this.nativeButton?.setAttribute('aria-expanded', String(open));
  }

  #syncAria(): void {
    this.nativeButton?.setAttribute('aria-haspopup', 'menu');
    this.#syncOpen();
  }

  /**
   * Puts our `toggle` listener behind the menu's own on every open. A button made form-associated renders at connect, before a
   * menu child of static markup has connected, so our listener would be first and the menu core would take the focus back to the
   * first item after us. `beforetoggle` runs before `toggle`, when the menu's listener exists: adding ours again puts it last.
   */
  readonly #onBeforeToggle = (event: Event): void => {
    if ((event as ToggleEventLike).newState !== 'open') return;
    const menu = this.#menu;
    if (!menu) return;
    menu.removeEventListener('toggle', this.#onToggle);
    menu.addEventListener('toggle', this.#onToggle);
    this.menuWillOpen(menu);
  };

  readonly #onToggle = (event: Event): void => {
    this.#syncOpen();
    if ((event as ToggleEventLike).newState !== 'open') return;
    // The menu core has put focus on the first item (its own `toggle` listener ran first: `define()` registers the menu before the button).
    const intent = this.#intent;
    this.#intent = 'first';
    this.itemToFocus(intent)?.focus({ preventScroll: true });
  };

  readonly #onMenuSlot = (): void => {
    this.#bindMenu();
    this.menuChanged();
  };

  /** True when the menu was open at the last press of the button: the light dismiss closes it before the click, which must not open it again. */
  #openAtPress = false;

  readonly #onPointerDown = (event: Event): void => {
    this.#openAtPress = !this.nativeInvoker && this.open && this.#isButtonEvent(event);
  };

  /** A cancelled press brings no click: what it saw must not reach a later one. */
  readonly #onPointerCancel = (): void => {
    this.#openAtPress = false;
  };

  /** A click of the button, for a subclass without the native invoker. A click of an item of the slotted menu is not the button's. */
  readonly #onClick = (event: Event): void => {
    if (this.nativeInvoker || event.defaultPrevented || !this.#isButtonEvent(event) || this.blocked) return;
    // Only a pointer click (`detail` above 0) belongs to the last press. A press released elsewhere leaves a stale answer behind,
    // which a later key or script click must not use.
    const wasOpen = this.#openAtPress && (event as MouseEvent).detail > 0;
    this.#openAtPress = false;
    if (wasOpen) this.hideMenu();
    else this.toggleMenu();
  };

  #isButtonEvent(event: Event): boolean {
    const button = this.nativeButton;
    return button !== null && event.composedPath().includes(button);
  }

  /** APG Menu button: ArrowDown opens on the first item, ArrowUp on the last. Enter, Space and a click are the invoker's. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    // A key of the menu bubbles through the host (it is a child): only the key of the button itself counts.
    if (event.composedPath()[0] !== this.nativeButton || this.blocked) return;
    event.preventDefault();
    if (this.open) return;
    this.#intent = event.key === 'ArrowUp' ? 'last' : 'first';
    this.showMenu();
    // The open may have been cancelled (a `beforetoggle` listener): no `toggle` comes, the intent must not outlive it.
    if (!this.open) this.#intent = 'first';
  };

  /** True when the default slot has text or an element. Read from the children, so the first render already knows. */
  #readHasLabel(): boolean {
    return [...this.childNodes].some((node) => {
      if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent?.trim());
      return node instanceof Element && !node.hasAttribute('slot');
    });
  }

  /** The label changed (text or elements in the default slot): draw again. */
  readonly #onLabelSlot = (): void => this.requestUpdate();

  #onIconSlot = (event: Event): void => {
    const has = (event.target as HTMLSlotElement).assignedNodes().length > 0;
    if (has === this.#hasIcon) return;
    this.#hasIcon = has;
    this.requestUpdate();
  };

  /** Content of the inner button: look layers, icon, spinner, label, indicator. Then the slot of the menu, outside the button. */
  protected override render(): TemplateResult {
    const indicator = this.indicatorIcon;
    return html`${this.renderButton(html`
      ${this.renderLookLayers()}
      <span class="icon" part="icon" ?hidden=${this.loading || !this.#hasIcon}
        ><slot name="icon" @slotchange=${this.#onIconSlot}></slot
      ></span>
      ${this.loading ? html`<glass-spinner class="spinner" part="spinner" aria-hidden="true"></glass-spinner>` : nothing}
      <span class="label" part="label" ?hidden=${this.iconOnly}>${this.renderLabel(this.#onLabelSlot)}</span>
      ${indicator && !this.iconOnly
        ? html`<glass-tabler-icon class="indicator" part="indicator" aria-hidden="true" .icon=${indicator}></glass-tabler-icon>`
        : nothing}
    `)}<slot name="menu" @slotchange=${this.#onMenuSlot}></slot>`;
  }
}
