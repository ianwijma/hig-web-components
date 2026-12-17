import { GlassDisclosureGlyphBase } from '../../bases/disclosure-glyph-base';

/**
 * The disclosure triangle (S05-a): the glyph of an expandable row or section. It is drawn as a chevron, like Apple's
 * kit, not as a filled triangle. Closed it points to the inline end (right; left in right-to-left text), open it points
 * down: a quarter turn, clockwise in left-to-right text and counter-clockwise in right-to-left text.
 *
 * It is a drawing only: not interactive, hidden from assistive technology. The control that owns it carries
 * `aria-expanded`. Size, stroke, mirroring and motion come from {@link GlassDisclosureGlyphBase}.
 *
 * @example
 * // <button aria-expanded="false">Details <glass-disclosure-triangle></glass-disclosure-triangle></button>
 *
 * @tagname glass-disclosure-triangle
 */
export class GlassDisclosureTriangle extends GlassDisclosureGlyphBase {
  static tagName = 'glass-disclosure-triangle';

  protected override get closedAngle(): number {
    return 0;
  }

  protected override get openAngle(): number {
    return 90;
  }
}
