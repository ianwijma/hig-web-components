import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import type { MotionMap } from '../../motion/motion-map';
import { separatorStyles } from './separator.styles';

/**
 * A thin line that divides content, horizontal by default (C0-06). It wraps a native `<hr>`, so assistive technology
 * finds a `separator`. The line is a border, so forced colours keep it.
 *
 * `inset` leaves space on the leading side, the trailing side or both (inline start and end, so right-to-left text
 * flips it; the block sides when vertical). The amount is the content space of the platform (16 px iOS, 20 px macOS).
 * Under Increase Contrast or Reduce Transparency the line uses the tertiary label colour. It is not glass, so it looks
 * the same in every renderer.
 *
 * @example
 * // <glass-separator inset="leading"></glass-separator>
 *
 * @tagname glass-separator
 *
 * @csspart base - The `<hr>` that draws the line.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The line uses the tertiary label colour.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The line uses the tertiary label colour.
 *
 * @cssprop {<length>} [--glass-separator-inset=var(--glass-space-content)] - Space on the inset sides (16 px iOS, 20 px macOS).
 * @cssprop {<color>} [--glass-separator-color=var(--glass-color-separator)] - Colour of the line.
 */
export class GlassSeparator extends GlassElement {
  static tagName = 'glass-separator';

  static override styles = [separatorStyles];

  /** A separator does not move. */
  static motion: MotionMap = {};

  readonly #preferences = new GlassPreferencesController(this);

  /** Direction of the line. A vertical separator fills the height of a flex row. */
  @property({ reflect: true })
  accessor orientation: 'horizontal' | 'vertical' = 'horizontal';

  /** Space left on a side: `none`, `leading` (inline start), `trailing` (inline end) or `both`. */
  @property({ reflect: true })
  accessor inset: 'none' | 'leading' | 'trailing' | 'both' = 'none';

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
  }

  protected override render(): TemplateResult {
    return this.orientation === 'vertical'
      ? html`<hr part="base" aria-orientation="vertical" />`
      : html`<hr part="base" />`;
  }
}