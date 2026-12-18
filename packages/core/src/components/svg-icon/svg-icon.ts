import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassIconBase } from '../../bases/icon-base';
import { parseSvgString } from '../../icons/sanitize-svg';

/**
 * An app's own SVG icon, drawn in the same icon box as the Tabler icon. This is an "extra" (D: P18): not part of the
 * HIG component list. It has two sources. The app puts its own `<svg>` in the default slot (G5-6), or sets SVG markup
 * as a string with the `svg` property (D: S02-a). When both are set the string wins; an `svg` that is empty or not
 * valid shows the slot. The drawing fills the icon box and keeps its own fill and stroke, so `currentColor` works as in
 * any inline SVG.
 *
 * The string is never put in the page as HTML. It is parsed as `image/svg+xml` and cleaned with an allow-list of
 * elements and attributes: `<script>`, `<foreignObject>`, `<style>`, `on*` handlers, `style` and links that leave the
 * document are removed, so no script runs. Only `href="#id"` and `url(#id)` stay. `xmlns` is optional: without it the markup is also read leniently as HTML (an
 * undeclared `xlink:` prefix or an unclosed element still draws), and cleaned the same way; with `xmlns` it must be
 * well-formed XML. A drawing without `viewBox` gets one from a plain numeric `width` and `height`. At most 32 `<use>`
 * elements stay, and a `<use>` inside an element with an `id` is removed (no "use bomb").
 * A string icon keeps its own `stroke-width`: it does not follow `--glass-icon-stroke-width` or the bolder stroke under
 * Increase Contrast. A slotted `<svg>` is the app's own markup and is not cleaned.
 *
 * Size, scale, label and `flip-rtl` come from {@link GlassIconBase}. The icon does not mirror by default; set
 * `flip-rtl` to mirror it in right-to-left text. No custom events.
 *
 * @tagname glass-svg-icon
 * @slot - The app's own `<svg>` element. Used when `svg` is not set or not valid.
 * @example
 * ```html
 * <glass-svg-icon label="Ring" text-style="headline"></glass-svg-icon>
 * <script type="module">
 *   document.querySelector('glass-svg-icon').svg =
 *     '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>';
 * </script>
 * ```
 */
export class GlassSvgIcon extends GlassIconBase {
  static tagName = 'glass-svg-icon';

  static override styles = [
    GlassIconBase.styles,
    css`
      ::slotted(svg),
      .base > svg {
        display: block;
        inline-size: 100%;
        block-size: 100%;
      }
    `,
  ];

  /**
   * The icon as SVG markup (a string with an `<svg>` root, `xmlns` optional). Property only, no
   * attribute. It is parsed and cleaned with an allow-list when it changes (D: S02-a). Invalid markup, a non-SVG root,
   * an empty string, `null` or `undefined` draw nothing, and the slotted `<svg>` shows instead. When both are set the
   * string wins.
   */
  @property({ attribute: false })
  accessor svg: string | undefined;

  /** The cleaned drawing of the current `svg`, parsed once per change. */
  #drawing: SVGSVGElement | undefined;

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('svg')) this.#drawing = parseSvgString(this.svg);
  }

  protected override renderIcon(): TemplateResult | typeof nothing {
    return this.#drawing ? html`${this.#drawing}` : html`<slot></slot>`;
  }
}
