import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { setAriaElements } from '../../a11y/aria';
import { findRowOwner } from '../../bases/row-base';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import type { MotionMap } from '../../motion/motion-map';
import { listSectionStyles } from './list-section.styles';

/**
 * A group of rows in a list (C3-02), with an optional header and footer. In a plain list the header is a bold headline
 * that sticks to the top of the scroller while the section is on screen. In a grouped list the rows sit in a box
 * (rounded and inset on iOS inset grouped and on macOS) and the header is small, secondary and uppercase on iOS. The
 * `--glass-list-header-text-transform` custom property overrides the transform.
 *
 * Roles follow ARIA 1.2 (a `list` owns only `listitem`s, a `listbox` owns `option`s and `group`s). In a list without
 * selection the section is a `listitem` and the box round the rows is a `list` named by the header (the APG nested list
 * pattern). In a selectable list the section is a `group` named by the header. Native wrapping (D: Q18) is not possible:
 * the section is a light DOM child of the list, so it cannot be a real `<li>` with a nested `<ul>`; the role comes from
 * `ElementInternals`. The section follows the platform and the list style of its list.
 *
 * @example
 * // <glass-list-section><h3 slot="header">Fruit</h3><glass-list-row>Apple</glass-list-row><p slot="footer">Fresh</p></glass-list-section>
 *
 * @tagname glass-list-section
 *
 * @slot header - The heading of the section. An element (it names the group).
 * @slot - The rows of the section.
 * @slot footer - A note under the rows.
 *
 * @csspart header - The wrapper of the header slot. It is sticky in a plain list.
 * @csspart rows - The box round the rows (fill, radius and border of grouped lists).
 * @csspart footer - The wrapper of the footer slot.
 *
 * @cssstate filtered-out - The search of a command palette left out every row of the section: it takes no room.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @cssprop {<text-transform>} [--glass-list-header-text-transform=uppercase] - Text transform of the header in a grouped list on iOS.
 */
export class GlassListSection extends GlassElement {
  static tagName = 'glass-list-section';

  static override styles = [listSectionStyles];

  /** Nothing in the shadow tree takes focus; the rows are light DOM children with their own focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** A section does not move. The rows animate themselves when they are added. */
  static motion: MotionMap = {};

  /** The platform in use. A section without its own `platform` takes the one of its list. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return findRowOwner(this)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /**
   * True when the section is a `listitem` that holds a list (the APG nested list pattern). ARIA 1.2 lets a `list` own only
   * `listitem`s, so in a list without selection a `group` is not allowed; a `listbox` may own groups.
   */
  get #nested(): boolean {
    const owner = findRowOwner(this);
    return owner !== null && !owner.rowsSelectable;
  }

  /** @internal Called by an owner that filters its rows (S31): no row of the section is left, so it takes no room. */
  _setFilteredOut(out: boolean): void {
    this.setCustomState('filtered-out', out);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.role = this.#nested ? 'listitem' : 'group';
    this.#nameFromHeader();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The inner list (nested) or the group (the host) is named by the element in the header slot.
    const rows = this.shadowRoot?.querySelector<HTMLElement>('.rows');
    if (rows) setAriaElements(rows, 'ariaLabelledByElements', this.#nested ? this.#header() : null);
  }

  #header(): Element[] | null {
    const header = [...this.children].find((child) => child.getAttribute('slot') === 'header');
    return header ? [header] : null;
  }

  /** In a listbox the group is named by the element in the header slot. */
  #nameFromHeader(): void {
    setAriaElements(this.internals, 'ariaLabelledByElements', this.#nested ? null : this.#header());
  }

  protected override render(): TemplateResult {
    return html`<div class="header" part="header"><slot name="header" @slotchange=${() => this.requestUpdate()}></slot></div><div class="rows" part="rows" role=${this.#nested ? 'list' : nothing}><slot></slot></div><div class="footer" part="footer"><slot name="footer"></slot></div>`;
  }
}
