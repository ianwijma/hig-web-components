import { html, type CSSResultGroup, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassDisclosureBase } from '../../bases/disclosure-base';
import { GlassDisclosureTriangle } from '../disclosure-triangle/disclosure-triangle';
import { disclosureGroupStyles } from './disclosure-group.styles';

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
 * @slot label - The label, when it is more than plain text. It replaces the `label` attribute.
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

  protected override renderSummary(): TemplateResult {
    return html`<glass-disclosure-triangle ?open=${this.open}></glass-disclosure-triangle>
      <span class="label"><slot name="label">${this.label}</slot></span>`;
  }
}
