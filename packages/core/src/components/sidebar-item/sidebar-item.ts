import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassRowBase } from '../../bases/row-base';
import type { GlassControlSize } from '../../glass-element';
import { sidebarItemStyles } from './sidebar-item.styles';

/** What a sidebar item asks of the sidebar that owns it. */
export interface GlassSidebarItemOwner {
  /** True when an item has `href`: the items render native links and mark the current one with `aria-current="page"`. */
  readonly sidebarLinkMode: boolean;
  /** An item changed `drop-target`, `href` or `disabled`. The owner registers or unregisters it with its `DragAndDrop`. */
  sidebarItemChanged?(item: GlassSidebarItem): void;
}

/**
 * One row of a `glass-sidebar` (C5-12): an icon, a label, a badge and the selected look. It extends the Row base (B5) and is a
 * light DOM child of a sidebar, or of a `glass-disclosure-group` inside it.
 *
 * - Slots: `icon` (before the label; it follows the accent colour unless the author gives it a colour), the default slot (the
 *   label) and `badge` (after the label, for a `glass-badge`).
 * - In a sidebar of items (the default) `ElementInternals` gives the host the role `treeitem` with `aria-level` and
 *   `aria-selected`; the sidebar owns the selection and the keyboard. When an item has `href` the sidebar is a `<nav>` of links:
 *   this item renders a native `<a part="link">` with `target` and `rel`, `selected` shows as `aria-current="page"`, and the
 *   host has no role. An item without `href` in such a sidebar renders a native `<button>`.
 * - `drop-target`: the item takes native drag and drop. `dragenter` and `dragover` call `preventDefault()` and show the
 *   `drop-active` look (an accent ring, a stronger one with Increase Contrast); `dragleave` and `drop` end it. The native `drop`
 *   event bubbles to the app untouched (not cancelled), also when the sidebar has a `dragAndDrop`: the helper is registered
 *   for the keyboard path only. The keyboard alternative is the `dragAndDrop` property of the sidebar.
 *
 * Not form-associated, fires no event. The size follows the `control-size` setting of the sidebar (S37).
 *
 * @example
 * // <glass-sidebar label="Mail">
 * //   <glass-sidebar-item value="inbox"><glass-tabler-icon slot="icon" ...></glass-tabler-icon>Inbox<glass-badge slot="badge" count="3"></glass-badge></glass-sidebar-item>
 * // </glass-sidebar>
 *
 * @tagname glass-sidebar-item
 *
 * @csspart row - The box of the row: the selected, pressed and drop looks. The native `<a>` or `<button>` in a sidebar of links.
 * @csspart link - The native link (or button) of an item in a sidebar of links. Also named `row`.
 * @csspart leading - The wrapper of the icon slot. Also named `icon`.
 * @csspart icon - The wrapper of the icon slot. Also named `leading`.
 * @csspart content - The wrapper of the label. Also named `title`.
 * @csspart trailing - The wrapper of the badge slot. Also named `badge`.
 * @csspart badge - The wrapper of the badge slot. Also named `trailing`.
 *
 * @slot icon - An icon before the label. It takes the accent colour unless it has its own.
 * @slot - The label.
 * @slot badge - A `glass-badge` after the label.
 *
 * @cssstate selected - The item is selected (a tree) or the current page (links).
 * @cssstate link - The sidebar is a `<nav>` of links.
 * @cssstate drop-active - A native drag that the item accepts is over it.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The drop ring is stronger.
 * @cssstate dimmed - The sidebar glass is the clear level (a dark dim under the content): the label takes the light colours.
 *
 * @attr {string} href - Makes the sidebar a `<nav>` of links: the item renders a native `<a>` with this address.
 * @attr {string} target - Where the link opens (the native `target` of `<a>`).
 * @attr {string} rel - The relationship of the link (the native `rel` of `<a>`).
 * @attr {boolean} drop-target - The item accepts native drops.
 */
export class GlassSidebarItem extends GlassRowBase {
  static tagName = 'glass-sidebar-item';

  static override styles = [sidebarItemStyles];

  /** The address of the item: makes the sidebar a `<nav>` of links. */
  @property({ reflect: true })
  accessor href = '';

  /** Where the link opens (the native `target` of `<a>`). */
  @property({ reflect: true })
  accessor target = '';

  /** The relationship of the link (the native `rel` of `<a>`). */
  @property({ reflect: true })
  accessor rel = '';

  /** The item accepts native drops (`dragenter` and `dragover` are accepted, and it shows the drop look). */
  @property({ type: Boolean, reflect: true, attribute: 'drop-target' })
  accessor dropTarget = false;

  readonly #preferences = new GlassPreferencesController(this);
  /** How many `dragenter` events have no `dragleave` yet: the children of the item send their own. */
  #depth = 0;

  constructor() {
    super();
    this.addEventListener('dragenter', this.#onDragEnter);
    this.addEventListener('dragover', this.#onDragOver);
    this.addEventListener('dragleave', this.#onDragLeave);
    this.addEventListener('drop', this.#onDrop);
  }

  /** The sidebar the item is in, as far as the item needs to know it. */
  get #sidebar(): GlassSidebarItemOwner | null {
    return this.owner as unknown as GlassSidebarItemOwner | null;
  }

  /** True when the item is a link (or a button) in a sidebar of links. */
  get #linkMode(): boolean {
    return this.#sidebar?.sidebarLinkMode === true;
  }

  /** The size step in use. An item without its own `control-size` takes the one of its sidebar (a setting on the sidebar reaches its items). */
  override get resolvedControlSize(): GlassControlSize {
    const own = this.controlSize;
    if (own === 'small' || own === 'medium' || own === 'large') return own;
    return (this.owner as unknown as { resolvedControlSize?: GlassControlSize } | null)?.resolvedControlSize ?? super.resolvedControlSize;
  }

  /**
   * Called by the sidebar: the glass is the dark clear level, so the label takes the light colours of that level. Not part of the API.
   *
   * @internal
   */
  _setDimmed(dimmed: boolean): void {
    this.setCustomState('dimmed', dimmed);
  }

  protected override rowRole(_selectable: boolean): string | null {
    const sidebar = this.#sidebar;
    if (!sidebar) return 'listitem';
    // The native link inside is the control in a sidebar of links; the host only sits in the `<nav>`.
    return sidebar.sidebarLinkMode ? 'none' : 'treeitem';
  }

  protected override get pressable(): boolean {
    return this.#linkMode ? !!this.href && !this.disabled : super.pressable;
  }

  /**
   * Called by the sidebar: the level of the item in the tree (1 for a top item), or `null` in a sidebar of links. Not part of the API.
   *
   * @internal
   */
  _setTreeLevel(level: number | null): void {
    this.internals.ariaLevel = level === null ? null : String(level);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#depth = 0;
    this.setCustomState('drop-active', false);
  }

  readonly #onDragEnter = (event: DragEvent): void => {
    if (!this.dropTarget || this.disabled) return;
    event.preventDefault();
    this.#depth++;
    this.setCustomState('drop-active', true);
  };

  readonly #onDragOver = (event: DragEvent): void => {
    if (!this.dropTarget || this.disabled) return;
    event.preventDefault();
  };

  readonly #onDragLeave = (): void => {
    if (this.#depth === 0) return;
    this.#depth--;
    if (this.#depth === 0) this.setCustomState('drop-active', false);
  };

  /** The drop ends the look. The event itself is not touched: it bubbles to the app. */
  readonly #onDrop = (): void => {
    this.#depth = 0;
    this.setCustomState('drop-active', false);
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const link = this.#linkMode;
    this.setCustomState('link', link);
    // In a sidebar of links the item is not an option, so the row base does not show `selected`: the current page does.
    if (link) {
      this.setCustomState('selected', this.selected);
      this.internals.ariaDisabled = null;
    }
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    if (!this.dropTarget || this.disabled) {
      this.#depth = 0;
      this.setCustomState('drop-active', false);
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('href') || changed.has('disabled') || changed.has('dropTarget')) this.#sidebar?.sidebarItemChanged?.(this);
  }

  protected override render(): TemplateResult {
    // No white space between the tags: a stray text node would be one more thing to lay out in the row.
    const inner = html`<span class="leading" part="leading icon"><slot name="icon"></slot></span><span class="content" part="content title"><slot></slot></span><span class="trailing" part="trailing badge"><slot name="badge"></slot></span>`;
    if (!this.#linkMode) return html`<div class="row" part="row">${inner}</div>`;
    if (!this.href) {
      // An action in a sidebar of links: a native button.
      return html`<button class="row" part="row link" type="button" ?disabled=${this.disabled}>${inner}</button>`;
    }
    if (this.disabled) {
      // A disabled link is drawn without `href`: not focusable and not followed. It is announced as disabled.
      return html`<a class="row" part="row link" role="link" aria-disabled="true">${inner}</a>`;
    }
    return html`<a
      class="row"
      part="row link"
      href=${this.href}
      target=${ifDefined(this.target || undefined)}
      rel=${ifDefined(this.rel || undefined)}
      aria-current=${ifDefined(this.selected ? 'page' : undefined)}
      >${inner}</a
    >`;
  }
}
