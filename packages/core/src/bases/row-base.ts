import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import type { GlassNameTextSource } from '../a11y/name-text';
import { GlassDisclosureChevron } from '../components/disclosure-chevron/disclosure-chevron';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import type { GlassElementClass } from '../define';
import { GlassElement, type GlassPlatform } from '../glass-element';
import { tablerCheck, tablerInfoCircle } from '../icons/tabler';
import { FocusRingController } from '../interaction/focus-ring';
import { PressController } from '../interaction/press';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** The built-in accessory of a row: nothing, the disclosure chevron, a checkmark or the detail (info) button. */
export type GlassRowAccessory = 'none' | 'disclosure' | 'checkmark' | 'detail';

/** The motion channel of the height of a row that enters or exits: 0 is closed, 1 is the full height. */
const REVEAL = '--glass-list-row-reveal';

/** What a row asks of the list (or any other element) that owns it. */
export interface GlassRowOwner extends Element {
  /** True when rows are options of a selectable list: role `option`, a press highlight and a selection look. */
  readonly rowsSelectable: boolean;
  /** True once the owner has shown its first rows. A row that connects later enters with an animation. */
  readonly rowsSettled: boolean;
  /** The platform the owner draws: rows and sections without an own `platform` follow it. */
  readonly resolvedPlatform: GlassPlatform;
  /** A row changed `selected` from code or markup. The owner keeps the selection in step. */
  rowSelectedChanged(row: GlassRowBase): void;
  /** A row connected (or was upgraded). The owner looks for its rows again. */
  rowConnected(row: GlassRowBase): void;
  /** True when the owner has never had this row. A row that is only moved, put back or carried along with its owner is not new. */
  rowIsNew(row: GlassRowBase): boolean;
  /** A row asked for the `detail` accessory in a selectable owner and was refused (S13-j). The owner warns, once. */
  rowDetailRefused(): void;
}

// Created on first use: nothing runs when the module is imported (D: Q24).
let owners: WeakSet<Element> | undefined;

/** Marks an element as an owner of rows (the list base does it in its constructor). */
export function registerRowOwner(owner: Element): void {
  (owners ??= new WeakSet()).add(owner);
}

// Created on first use: nothing runs when the module is imported (D: Q24).
let rowKinds: Set<string> | undefined;

/**
 * Tells the lists that a row tag is a row that is no option (S14-u): the list lays it out (platform, last visible row, the box of a
 * section) but leaves it out of `rows`, the value, the selection and the keyboard. A row such as `glass-form-row` calls it when it
 * connects, so a list does not have to import it (and its code does not end up in an app that has no form rows).
 */
export function registerRowKind(tagName: string): void {
  (rowKinds ??= new Set()).add(tagName);
}

/** The tags of the rows that are no options, registered so far (S14-u). */
export function rowKindTags(): readonly string[] {
  return rowKinds ? [...rowKinds] : [];
}

/** The nearest ancestor that owns rows, or `null`. Rows and sections are light DOM children, so the walk is plain. */
export function findRowOwner(from: Element): GlassRowOwner | null {
  if (!owners) return null;
  for (let node = from.parentElement; node; node = node.parentElement) {
    if (owners.has(node)) return node as unknown as GlassRowOwner;
  }
  return null;
}

/**
 * Base class of the list rows (B5): the layout of a row and its press and selection looks. It is abstract and has no tag.
 *
 * A row is a light DOM child of a list or of a list section, so it cannot be a real `<li>` of a `<ul>`: a custom element
 * cannot be the child of a native list, and a native `<li>` cannot hold a shadow tree with slots that the list lays out.
 * The role comes from `ElementInternals` instead: `listitem` in a plain list, `option` in a selectable one (D: Q18, S13).
 *
 * Parts, left to right in the inline direction: `leading` (icon, image or avatar), `content` (the `title` in the default
 * slot and the `subtitle`), `trailing` (a detail value or a control) and the `accessory`. The built-in accessory is set
 * with `accessory`; the `accessory` slot replaces it. The line under a row starts at the title, like an iOS list.
 *
 * The row follows the list around it: the list style, the platform (a row without its own `platform` takes the list's),
 * the selection look (a trailing checkmark on iOS, an accent highlight on macOS) and the keyboard (the list moves focus
 * between rows). A row fades and grows in when it is added to a list that has already shown rows. {@link exit} removes a
 * row with the reverse.
 *
 * A row with `accessory="disclosure"` in a list without selection drills in, so it is an action (S13-h): its content sits in
 * a native `<button part="action">` (around the leading part, the title and the subtitle), a Tab stop named by that text;
 * Enter and Space click it, and the click reaches the host once. A pointer anywhere on the row activates it, but a control in
 * the trailing slot or the accessory slot sits beside the button, not inside it, and its click is its own. Only rows that can be used (options, and these) show the press highlight; a static row has no
 * press look and no Tab stop. In a selectable list the option itself is the action.
 *
 * `value` is what the row contributes to the form data and to the `value` of the list. Without it the text of the title
 * slot is used, trimmed.
 *
 * @csspart row - The box of the row: the press and selection fill.
 * @csspart leading - The wrapper of the leading slot.
 * @csspart content - The wrapper of the title and the subtitle.
 * @csspart title - The wrapper of the default slot.
 * @csspart subtitle - The wrapper of the subtitle slot.
 * @csspart trailing - The wrapper of the trailing slot.
 * @csspart accessory - The wrapper of the accessory (the built-in one or the slotted one).
 * @csspart action - The native button around the leading part and the content of a row with `accessory="disclosure"` in a list without selection (the row drills in).
 *
 * @slot leading - An icon, an image or an avatar before the title. In right-to-left text it sits on the right.
 * @slot - The title of the row.
 * @slot subtitle - A second line under the title, in the secondary label colour.
 * @slot trailing - A detail value or a control after the title.
 * @slot accessory - Replaces the built-in accessory.
 * @cssstate selected - The row is selected (only in a selectable list).
 * @cssstate pressed - A pointer is pressing the row.
 * @cssstate disabled - The row is disabled.
 * @cssstate selectable - The row is an option of a selectable list.
 * @cssstate revealing - The row is entering or exiting.
 * @cssstate separator-hidden - The line under the row is hidden (the next row is selected on macOS).
 * @cssstate last-visible - The row is the last one without the `hidden` attribute in its list or section: no line under it.
 * @cssstate active - The row is the active option of a command palette: Enter runs it. The focus is in the search field.
 * @cssstate filtered-out - The search of a command palette left the row out: it takes no room.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 */
export abstract class GlassRowBase extends GlassElement {
  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies: readonly GlassElementClass[] = [GlassDisclosureChevron, GlassTablerIcon];

  /** The row itself is the focus target in a selectable list; nothing in the shadow tree should take its focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /**
   * `enter` and `exit` fade the row and open or close its height (the height is movement: Reduce Motion makes it jump
   * and keeps the fade). The press highlight and the selection change are plain CSS transitions on the `fade` token.
   */
  static motion: MotionMap = {
    enter: { token: 'spring.snappy', movement: [REVEAL] },
    exit: { token: 'spring.snappy', movement: [REVEAL] },
    press: { token: 'fade' },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);
  #owner: GlassRowOwner | null = null;
  #defaultSelected: boolean | undefined;

  constructor() {
    super();
    // The controllers register themselves with the host.
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => this.disabled || !this.#pressable,
      ignore: (event) => this.ignorePress(event),
      // The list decides what a key does. A row only shows the pointer press.
      keys: [],
    });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** What the row contributes to the form data and to the `value` of the list. Without it: the trimmed text of the title slot. */
  @property()
  accessor value = '';

  /** The row is selected. In a selectable list the list keeps it in step with the user's choice. */
  @property({ type: Boolean, reflect: true })
  accessor selected = false;

  /** The row is dimmed, cannot be selected and is skipped by the keyboard. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** The built-in accessory: `none`, `disclosure` (a chevron to the inline end), `checkmark` or `detail` (an info button, only in a list without selection: a selectable list leaves it out and warns). The `accessory` slot replaces it. */
  @property({ reflect: true })
  accessor accessory: GlassRowAccessory = 'none';

  /** The accessible name of the `detail` button. */
  @property({ attribute: 'accessory-label' })
  accessor accessoryLabel = 'Details';

  /** The platform in use. A row without its own `platform` takes the one of its list. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return findRowOwner(this)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** The value of the row: `value`, else the trimmed text of the title slot. */
  get itemValue(): string {
    return this.value !== '' ? this.value : this.#slotText('');
  }

  /** The trimmed text of the light children in a slot (`''` is the default slot, which holds the title). */
  #slotText(slot: string): string {
    let text = '';
    for (const node of this.childNodes) {
      const inSlot = node instanceof Element ? (node.getAttribute('slot') ?? '') === slot : node.nodeType === Node.TEXT_NODE && slot === '';
      if (inSlot) text += node.textContent ?? '';
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  #labelObserver: MutationObserver | undefined;

  /**
   * @internal Called by the `glass-swipe-actions` of the row: names the row by all of its own content (leading, title, subtitle,
   * trailing, accessory; not the actions), for a row whose name would otherwise be empty (a focusable `listitem`). The name is on
   * `ElementInternals`, so an `aria-label` of the app wins. It follows the content while it is on.
   */
  _setContentLabel(on: boolean): void {
    if (!on) {
      if (!this.#labelObserver) return;
      this.#labelObserver.disconnect();
      this.#labelObserver = undefined;
      this.internals.ariaLabel = null;
      return;
    }
    if (!this.#labelObserver) {
      this.#labelObserver = new MutationObserver(() => this.#applyContentLabel());
      this.#labelObserver.observe(this, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['slot', 'alt', 'aria-label', 'aria-hidden', 'hidden'] });
    }
    this.#applyContentLabel();
  }

  /** @internal Called by an element in the row whose `name`, `label` or `count` changed: those are not seen by the observer. */
  _nameTextChanged(): void {
    if (this.#labelObserver) this.#applyContentLabel();
  }

  #applyContentLabel(): void {
    // In the order of the slots in the template, which is the order of a name from content. The swipe actions have their own slot.
    const parts: string[] = [];
    for (const slot of ['leading', '', 'subtitle', 'trailing', 'accessory']) {
      for (const node of this.childNodes) {
        if ((node instanceof Element ? (node.getAttribute('slot') ?? '') : '') === slot) parts.push(this.#nameText(node));
      }
    }
    const label = parts.join(' ').replace(/\s+/g, ' ').trim() || null;
    if (this.internals.ariaLabel !== label) this.internals.ariaLabel = label;
  }

  /**
   * What a node adds to a name from content: its text; the `aria-label`, the own name text (avatar, icon, badge) or the `alt` of
   * an element; nothing when it is hidden.
   */
  #nameText(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof Element) || node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return '';
    const label = node.getAttribute('aria-label');
    if (label) return ` ${label} `;
    const content = () => Array.from(node.childNodes, (child) => this.#nameText(child)).join('');
    const source = node as Element & Partial<GlassNameTextSource>;
    if (source._nameText) return ` ${source._nameText(content())} `;
    const alt = node.getAttribute('alt');
    return alt ? ` ${alt} ` : content();
  }

  /** The selection the row had when it first connected: what a form reset goes back to. */
  get defaultSelected(): boolean {
    return this.#defaultSelected ?? this.selected;
  }

  /** @internal Called by the owner when its selectable state changed: the role and the looks follow. */
  _ownerChanged(): void {
    this.#applyRole();
    this.requestUpdate();
  }

  /** @internal Called by the owner: hides the line under the row (macOS: it would sit under the highlight of the next row). */
  _setSeparatorHidden(hidden: boolean): void {
    this.setCustomState('separator-hidden', hidden);
  }

  /** @internal Called by the owner: marks the last row that is not `hidden` in its list or section (it has no line under it). */
  _setLastVisible(last: boolean): void {
    this.setCustomState('last-visible', last);
  }

  /**
   * @internal Called by an owner that keeps the focus in a text field (the command palette, S31): this is the option its
   * `aria-activedescendant` names. The row gets `aria-selected`, as an option of a combobox does.
   */
  _setActive(active: boolean): void {
    this.setCustomState('active', active);
    this.setAttribute('aria-selected', String(active));
  }

  /** @internal Called by an owner that filters its rows (S31): the row takes no room. The `hidden` attribute stays the app's. */
  _setFilteredOut(out: boolean): void {
    this.setCustomState('filtered-out', out);
  }

  /**
   * @internal True for a row that takes `glass-swipe-actions` (S14): it renders the `swipe-actions` slot and can be moved
   * sideways. Only the list row does; every other row built on this base leaves it out.
   */
  get _supportsSwipeActions(): boolean {
    return false;
  }

  /**
   * @internal Called by the `glass-swipe-actions` of the row: moves the row box sideways by `px` along the inline axis, in
   * physical px (positive is to the right). The caller does the right-to-left mirroring. `null` puts the row back.
   */
  _setSwipeOffset(px: number | null): void {
    this.#swipeOffset = px === null || px === 0 ? null : px;
    this.#applySwipeOffset();
  }

  #swipeOffset: number | null = null;

  #applySwipeOffset(): void {
    const row = this.renderRoot?.querySelector<HTMLElement>('.row');
    if (row) row.style.translate = this.#swipeOffset === null ? '' : `${this.#swipeOffset}px 0`;
  }

  readonly #onSwipeSlot = (event: Event): void => {
    this.setCustomState('swipe-actions', (event.target as HTMLSlotElement).assignedElements().length > 0);
  };

  /** Removes the row with the exit animation: it fades and closes its height first (Reduce Motion: only a fade). */
  async exit(): Promise<void> {
    this.setCustomState('revealing', true);
    if (await this.#motion.run('exit', { opacity: 0, [REVEAL]: 0 })) this.remove();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#owner = findRowOwner(this);
    this.#defaultSelected ??= this.selected;
    this.#applyRole();
    // Asked before the owner is told: the owner counts the row as known from then on.
    const isNew = this.#owner?.rowIsNew(this) === true;
    this.#owner?.rowConnected(this);
    // A row added after the list showed its first rows enters. The first rows (and server markup) do not animate, and neither
    // does a row that is only moved, removed and put back, or carried along when its list moves.
    if (isNew && this.#owner?.rowsSettled) queueMicrotask(() => (this.isConnected ? this.#enter() : undefined));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.setCustomState('revealing', false);
    this.#owner = null;
  }

  /** A row with a disclosure indicator in a list without selection drills in, so it is an action: a native button (S13-h). */
  get #actionable(): boolean {
    return this.accessory === 'disclosure' && this.#owner?.rowsSelectable !== true;
  }

  /** The press highlight belongs to interactive rows only: options, and rows that are actions. */
  get #pressable(): boolean {
    return this.pressable;
  }

  /**
   * True when a pointer press shows the press highlight. Default: the row is an option of a selectable list, or an action row. A
   * subclass that is interactive in another way (the sidebar item of a link) says so.
   */
  protected get pressable(): boolean {
    return this.#owner?.rowsSelectable === true || this.#actionable;
  }

  /** True for a pointer press inside the row that is not a press of the row: one on a row nested in it (a tree item). Default: never. */
  protected ignorePress(_event: PointerEvent): boolean {
    return false;
  }

  /** The owner of the row (its list), or `null` when the row is on its own. */
  protected get owner(): GlassRowOwner | null {
    return (this.#owner ??= findRowOwner(this));
  }

  /**
   * The role of the row, set on its `ElementInternals`. Default: `option` in a selectable list, `listitem` otherwise (D: Q18, S13).
   * A subclass that is an item of another widget (a `treeitem`) answers its own. `null` sets no role.
   */
  protected rowRole(selectable: boolean): string | null {
    return selectable ? 'option' : 'listitem';
  }

  #applyRole(): void {
    this.#owner ??= findRowOwner(this);
    this.internals.role = this.rowRole(this.#owner?.rowsSelectable === true);
  }

  #enter(): void {
    this.setCustomState('revealing', true);
    void this.#motion.run('enter', { opacity: 1, [REVEAL]: 1 }, { from: { opacity: 0, [REVEAL]: 0 } }).then((done) => {
      if (done) this.setCustomState('revealing', false);
    });
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const selectable = this.#owner?.rowsSelectable === true;
    this.setCustomState('selectable', selectable);
    this.setCustomState('selected', this.selected && selectable);
    this.setCustomState('disabled', this.disabled);
    this.internals.ariaDisabled = this.disabled ? 'true' : null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The row box can be a new element (an action row has another template): it keeps the swipe offset.
    if (this.#swipeOffset !== null) this.#applySwipeOffset();
    if (changed.has('selected')) this.#owner?.rowSelectedChanged(this);
  }

  /** The built-in accessory, or nothing. */
  #renderAccessory(): TemplateResult | typeof nothing {
    switch (this.accessory) {
      case 'disclosure':
        // The chevron points down when closed; it is turned to point to the inline end (the styles turn it back in right-to-left text).
        return html`<glass-disclosure-chevron class="glyph disclosure" text-style="footnote"></glass-disclosure-chevron>`;
      case 'checkmark':
        return html`<glass-tabler-icon class="glyph checkmark" text-style="body" .icon=${tablerCheck}></glass-tabler-icon>`;
      case 'detail':
        // An option holds no controls (APG), so a selectable list leaves the button out and warns (S13-j).
        if (this.#owner?.rowsSelectable === true) {
          this.#owner.rowDetailRefused();
          return nothing;
        }
        return html`<button class="glyph detail" type="button" aria-label=${this.accessoryLabel} ?disabled=${this.disabled}>
          <glass-tabler-icon text-style="title-3" .icon=${tablerInfoCircle}></glass-tabler-icon>
        </button>`;
      default:
        return nothing;
    }
  }

  protected override render(): TemplateResult {
    // iOS shows a selected option with a trailing accent checkmark.
    const mark =
      this.selected && this.#owner?.rowsSelectable && this.resolvedPlatform === 'ios'
        ? html`<glass-tabler-icon class="mark" text-style="body" .icon=${tablerCheck}></glass-tabler-icon>`
        : nothing;
    // No white space between the tags: the rows are many, and every text node would be one more node to lay out.
    // An action row has one native button around the leading part and the content: a Tab stop named by the text of the row,
    // and Enter and Space click it. The click reaches the host (native, composed), once. The trailing part and the accessory
    // sit beside the button, so a control in them (a switch) is not inside a button. The styles stretch the button over the
    // whole row, so a pointer anywhere on the row (but on such a control) activates it.
    const swipe = this._supportsSwipeActions ? html`<slot name="swipe-actions" @slotchange=${this.#onSwipeSlot}></slot>` : nothing;
    if (this.#actionable) {
      return html`${swipe}<div class="row" part="row"><button class="action" part="action" type="button" ?disabled=${this.disabled}><div class="leading" part="leading"><slot name="leading"></slot></div><div class="content" part="content"><div class="title" part="title"><slot></slot></div><div class="subtitle" part="subtitle"><slot name="subtitle"></slot></div></div></button><div class="tail"><div class="trailing" part="trailing"><slot name="trailing"></slot></div>${mark}<div class="accessory" part="accessory"><slot name="accessory">${this.#renderAccessory()}</slot></div></div></div>`;
    }
    return html`${swipe}<div class="row" part="row"><div class="leading" part="leading"><slot name="leading"></slot></div><div class="main"><div class="content" part="content"><div class="title" part="title"><slot></slot></div><div class="subtitle" part="subtitle"><slot name="subtitle"></slot></div></div><div class="trailing" part="trailing"><slot name="trailing"></slot></div>${mark}<div class="accessory" part="accessory"><slot name="accessory">${this.#renderAccessory()}</slot></div></div></div>`;
  }
}
