import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import type { MotionMap } from '../../motion/motion-map';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { menuSectionStyles } from './menu-section.styles';

/** How the items of a section are laid out: a list of rows, a row of up to four icon-only tiles, or a row of up to three tiles with a label. */
export type GlassMenuSectionLayout = 'list' | 'small' | 'medium';

/** What a section tells its items. The item is not imported here. */
interface LayoutItem extends HTMLElement {
  _layoutChanged(): void;
}

/**
 * A group of items in a menu (C4-04), with an optional title. Put sections in a `glass-menu`, between or next to items.
 *
 * The host is a `group` (`ElementInternals`) named by the `label` attribute, which is also the title shown above the items.
 * Native wrapping (D: Q18) is not possible: a section is a light DOM child of the menu, and a `<fieldset>` or `<optgroup>`
 * cannot hold the items and their shadow trees. A line separates a section from what comes before it: there is none before
 * the first child of the menu and none after the last. A loose item right after a section has a line from it too.
 *
 * `layout` is `list` (default), `small` (a row of up to four icon-only items) or `medium` (a row of up to three tiles with an
 * icon and a label). The two tile layouts are HIG iOS, iPadOS and visionOS only: on macOS they are drawn as `list` (S10-h).
 * The items are still menu items: the arrow keys move through them in order, Left and Right too.
 *
 * Radio items in a section are one group: choosing one unchecks the others of the section.
 *
 * @example
 * // <glass-menu-section label="Sort by"><glass-menu-item type="radio" checked>Name</glass-menu-item><glass-menu-item type="radio">Date</glass-menu-item></glass-menu-section>
 *
 * @tagname glass-menu-section
 *
 * @slot - The items of the section.
 * @slot title - A rich title. Without it the `label` text is the title.
 *
 * @csspart separator - The line above the section.
 * @csspart separator-after - The line below the section, drawn only when a loose item follows it.
 * @csspart title - The title above the items.
 * @csspart items - The box that lays the items out.
 *
 * @cssstate has-title - The section shows a title.
 * @cssstate before-item - A loose item follows the section (set by the menu): the line below it is drawn.
 * @cssstate tile-small - The `small` layout is in use (iOS).
 * @cssstate tile-medium - The `medium` layout is in use (iOS).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @attr {string} label - The title shown above the items and the accessible name of the group.
 * @attr {'list' | 'small' | 'medium'} [layout=list] - Layout of the items. `small` and `medium` are iOS only; macOS draws a list.
 */
export class GlassMenuSection extends GlassElement {
  static tagName = 'glass-menu-section';

  static override styles = [menuSectionStyles];

  /** Nothing in the shadow tree takes focus; the items are light DOM children with their own focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** A section does not move. */
  static motion: MotionMap = {};

  /** The title and the accessible name of the group. */
  @property({ reflect: true })
  accessor label = '';

  /** Layout of the items: `list` (default), `small` or `medium`. */
  @property({ reflect: true })
  accessor layout: GlassMenuSectionLayout = 'list';

  /** True while the `title` slot holds something. */
  #hasTitleSlot = false;
  /** The text of the `title` slot: it names the group when there is no `label`. */
  #titleText = '';

  /** The platform in use. A section without its own `platform` follows its menu. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return (this.closest(MENU_OWNER_SELECTOR) as (HTMLElement & { resolvedPlatform?: GlassPlatform }) | null)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** @internal The layout in use: `small` and `medium` only on iOS, `list` everywhere else (and for a value that is not a layout). */
  get _effectiveLayout(): GlassMenuSectionLayout {
    if (this.layout !== 'small' && this.layout !== 'medium') return 'list';
    return this.resolvedPlatform === 'ios' ? this.layout : 'list';
  }

  /** @internal The menu tells the section whether a loose item follows it: the line below is drawn then. CSS cannot see the next sibling from a shadow tree. */
  _beforeItemChanged(before: boolean): void {
    this.setCustomState('before-item', before);
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['label', 'layout']);
    super.connectedCallback();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.role = 'group';
    // Without a `label` the group is named by the text of the `title` slot.
    this.internals.ariaLabel = this.label || this.#titleText || null;
    const layout = this._effectiveLayout;
    this.setCustomState('tile-small', layout === 'small');
    this.setCustomState('tile-medium', layout === 'medium');
    this.setCustomState('has-title', !!this.label || this.#hasTitleSlot);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The items draw as rows or as tiles by the layout of their section.
    if (changed.has('layout') || changed.has('platform')) this.#tellItems();
  }

  #tellItems(): void {
    for (const item of this.querySelectorAll<LayoutItem>('glass-menu-item')) item._layoutChanged();
  }

  readonly #onItemsSlot = (): void => {
    this.#tellItems();
  };

  readonly #onTitleSlot = (event: Event): void => {
    const nodes = (event.target as HTMLSlotElement).assignedNodes({ flatten: true });
    const has = nodes.length > 0;
    const text = nodes
      .map((node) => node.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (has === this.#hasTitleSlot && text === this.#titleText) return;
    this.#hasTitleSlot = has;
    this.#titleText = text;
    this.requestUpdate();
  };

  protected override render(): TemplateResult {
    return html`<div class="separator" part="separator" aria-hidden="true"></div
      ><div class="title" part="title" aria-hidden=${this.label ? 'true' : nothing}
        ><slot name="title" @slotchange=${this.#onTitleSlot}>${this.label ? this.label : nothing}</slot></div
      ><div class="items" part="items"><slot @slotchange=${this.#onItemsSlot}></slot></div
      ><div class="separator separator-after" part="separator-after" aria-hidden="true"></div>`;
  }
}
