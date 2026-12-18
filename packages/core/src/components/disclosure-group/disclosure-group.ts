import { html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassDisclosureBase } from '../../bases/disclosure-base';
import { devWarn } from '../../config/dev';
import { GlassDisclosureTriangle } from '../disclosure-triangle/disclosure-triangle';
import { disclosureGroupStyles } from './disclosure-group.styles';

/** Elements that are controls on their own. */
const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable]:not([contenteditable="false"])';

/**
 * A group that shows or hides its content with a disclosure triangle (C3-11, like SwiftUI's `DisclosureGroup` and the
 * macOS disclosure triangle). It wraps a real `<details>` (see {@link GlassDisclosureBase}): the summary is the
 * triangle and the label, Enter and Space toggle it, and the browser reports `aria-expanded`.
 *
 * The label is the `label` attribute, or the `label` slot (the slot wins). The triangle sits before the label on both
 * platforms (S18-c) and points to the inline end when closed (mirrored in right-to-left text) and down when open. The
 * content is indented to start where the label starts. The height and a fade animate (Reduce Motion: a fade, `motion="none"`:
 * instant). A `name` groups several disclosures like `<details name>`: one open at most (see `glass-accordion`).
 *
 * @example
 * // <glass-disclosure-group label="Advanced options">Content</glass-disclosure-group>
 * // <glass-disclosure-group open><span slot="label">Details <b>(3)</b></span>Content</glass-disclosure-group>
 *
 * @tagname glass-disclosure-group
 *
 * Links, buttons and other controls do not belong in the `label` slot: the summary is a button, and a control inside
 * it is flattened by screen readers (axe `nested-interactive`). Put them in the `accessory` slot (S18-r): it sits beside the
 * summary at the trailing edge (mirrored in right-to-left text), outside it, and a click on it never toggles the group.
 * A development warning names an interactive element found in the `label` slot.
 *
 * @slot label - The label, when it is more than plain text (text and inline formatting only). It replaces the `label` attribute.
 * @slot accessory - Interactive content (links, buttons) beside the summary, at the trailing edge, outside the summary.
 * @csspart accessory - The `accessory` slot.
 *
 * @attr {string} label - The label text, shown beside the triangle.
 */
export class GlassDisclosureGroup extends GlassDisclosureBase {
  static tagName = 'glass-disclosure-group';

  /** @internal */
  static dependencies = [GlassDisclosureTriangle];

  static override styles: CSSResultGroup = disclosureGroupStyles;

  /** The label text. The `label` slot replaces it. */
  @property()
  accessor label = '';

  #warned = false;
  #resize: ResizeObserver | undefined;

  protected override renderSummary(): TemplateResult {
    return html`<glass-disclosure-triangle ?open=${this.open}></glass-disclosure-triangle>
      <span class="label"><slot name="label" @slotchange=${this.#checkLabelSlot}>${this.label ?? ''}</slot></span>`;
  }

  /** The `accessory` slot sits beside the summary, outside it, so controls in it keep their own role and name. */
  protected override renderAccessory(): TemplateResult {
    return html`<slot name="accessory" part="accessory"></slot>`;
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#observeAccessory();
  }

  /** The summary keeps room for the accessory: its width (px, no unit) is measured, because the slot is positioned over the row. */
  #observeAccessory(): void {
    const slot = this.renderRoot?.querySelector<HTMLElement>('slot[name="accessory"]');
    if (!slot || this.#resize || typeof ResizeObserver === 'undefined') return;
    this.#resize = new ResizeObserver(() => this.style.setProperty('--_glass-disclosure-accessory-inline', String(slot.offsetWidth)));
    this.#resize.observe(slot);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#resize?.disconnect();
    this.#resize = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#observeAccessory();
  }

  /** Interactive content in the `label` slot is not supported (it sits inside the summary button): warn in development builds. */
  readonly #checkLabelSlot = (event: Event): void => {
    if (this.#warned) return;
    const nodes = (event.target as HTMLSlotElement).assignedElements();
    // The library's own controls (glass-button, glass-link, glass-switch, ...) have no tabindex: their shadow root delegates focus.
    const isControl = (element: Element): boolean => element.matches(INTERACTIVE) || element.shadowRoot?.delegatesFocus === true;
    const found = nodes.some((node) => isControl(node) || [...node.querySelectorAll('*')].some(isControl));
    if (!found) return;
    this.#warned = true;
    devWarn('<glass-disclosure-group> has an interactive element (link, button, field) in the "label" slot. The summary is a button, so assistive technology flattens it. Move it to the "accessory" slot.');
  };
}
