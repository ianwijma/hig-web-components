import { css, html, type TemplateResult } from 'lit';
import { GlassIconBase } from '../../bases/icon-base';

/**
 * An app's own SVG icon, drawn in the same icon box as the Tabler icon (G5-6). This is an
 * "extra" (D: P18): not part of the HIG component list. The app puts its own `<svg>` in the
 * default slot. It fills the icon box and keeps its own fill and stroke, so `currentColor`
 * works as in any inline SVG.
 *
 * Size, scale, label and `flip-rtl` come from {@link GlassIconBase}. The icon does not
 * mirror by default; set `flip-rtl` to mirror it in right-to-left text.
 *
 * @tagname glass-svg-icon
 * @slot - The app's own `<svg>` element.
 */
export class GlassSvgIcon extends GlassIconBase {
  static tagName = 'glass-svg-icon';

  static override styles = [
    GlassIconBase.styles,
    css`
      ::slotted(svg) {
        display: block;
        inline-size: 100%;
        block-size: 100%;
      }
    `,
  ];

  protected override renderIcon(): TemplateResult {
    return html`<slot></slot>`;
  }
}
