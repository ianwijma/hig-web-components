import { GlassDisclosureGlyphBase } from '../../bases/disclosure-glyph-base';

/**
 * The disclosure chevron (S05-b): the glyph of a menu, a picker or a collapsible block that opens up or down. Closed
 * it points down, open it points up: it flips by turning half a circle. Closing turns back the same way.
 *
 * It is a drawing only: not interactive, hidden from assistive technology. The control that owns it carries
 * `aria-expanded`. Size, stroke, mirroring and motion come from {@link GlassDisclosureGlyphBase}.
 *
 * @example
 * // <button aria-expanded="false">Sort <glass-disclosure-chevron></glass-disclosure-chevron></button>
 *
 * @tagname glass-disclosure-chevron
 */
export class GlassDisclosureChevron extends GlassDisclosureGlyphBase {
  static tagName = 'glass-disclosure-chevron';

  protected override get closedAngle(): number {
    return 90;
  }

  protected override get openAngle(): number {
    return -90;
  }
}
