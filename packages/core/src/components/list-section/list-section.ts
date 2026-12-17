import { html, type PropertyValues, type TemplateResult } from 'lit';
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
 * The section is a `group` named by its header (`aria-labelledby` points at the element in the `header` slot). Native
 * wrapping (D: Q18) is not possible: the section is a light DOM child of the list, so it cannot be a real `<li role="group">`
 * with a nested `<ul>`; the role comes from `ElementInternals`. The section follows the platform and the list style of
 * its list.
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

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.role = 'group';
    this.#nameFromHeader();
  }

  /** The group is named by the element in the header slot. */
  #nameFromHeader(): void {
    const header = [...this.children].find((child) => child.getAttribute('slot') === 'header');
    setAriaElements(this.internals, 'ariaLabelledByElements', header ? [header] : null);
  }

  protected override render(): TemplateResult {
    return html`<div class="header" part="header"><slot name="header" @slotchange=${() => this.requestUpdate()}></slot></div><div class="rows" part="rows"><slot></slot></div><div class="footer" part="footer"><slot name="footer"></slot></div>`;
  }
}
