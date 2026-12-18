import { html, nothing, type TemplateResult } from 'lit';
import { GlassProgressBase } from '../../bases/progress-base';
import { GlassSpinner } from '../spinner/spinner';
import { progressCircleStyles } from './progress-circle.styles';

/**
 * A circular progress indicator (S41, C6-02). It wraps a native `<progress>` (hidden visually), so it is a `progressbar` with
 * `aria-valuenow` and `aria-valuemax` while it has a `value`, and without `aria-valuenow` while it has none. Name, `value`, `max` and
 * `value-text` come from {@link GlassProgressBase}. The drawing is `aria-hidden`.
 *
 * Determinate: a gray ring with an accent arc that has round ends. It starts at 12 o'clock and runs clockwise, also in right-to-left
 * text (S41-j). A value change animates, and jumps under Reduce Motion or `motion="none"`.
 *
 * Indeterminate (no `value`): the spokes of {@link GlassSpinner}, drawn by an inner `glass-spinner` that is hidden from assistive
 * technology (S41-l). It follows the `motion` settings of the circle: it is the same under Reduce Motion, and stands still with
 * `motion="none"`. Define `GlassSpinner` for it: `define(GlassProgressCircle, GlassSpinner)` (G25-g).
 *
 * Size: the spinner box, set by `control-size` and the platform: iOS 14 / 20 / 35 px, macOS 16 / 24 / 32 px (small / medium / large).
 * The ring stroke is 2 to 4 px (our own choice, S41-k).
 *
 * @example
 * // <glass-progress-circle label="Download" value="0.6"></glass-progress-circle>
 *
 * @tagname glass-progress-circle
 *
 * @csspart base - The box that holds the drawing and the native progress.
 * @csspart ring - The SVG of a determinate circle.
 * @csspart track - The gray ring.
 * @csspart arc - The accent arc.
 * @csspart spinner - The inner spinner of an indeterminate circle.
 * @csspart progress - The native `<progress>` element (not drawn).
 * @cssstate indeterminate - There is no value.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The track uses the secondary label colour.
 * @cssstate platform-ios - The resolved platform is iOS. The circle is 14 / 20 / 35 px.
 * @cssstate platform-macos - The resolved platform is macOS. The circle is 16 / 24 / 32 px.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {number} value - Current value, 0 to `max`. Leave it out for an indeterminate circle.
 * @attr {number} [max=1] - Largest value.
 * @attr {string} label - Accessible name, used when the host has no `aria-label`, `aria-labelledby` or label element.
 * @attr {string} value-text - Human readable value (`aria-valuetext`).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the circle (setting). Default: the resolved control size.
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `none`: no animation, the spinner stands still.
 * @attr {string} motion-state - Motion override of the value change (setting).
 * @attr {string} motion-loop - Motion override of the indeterminate spinner (setting). `none` stands still.
 *
 * @cssprop [--glass-color-accent] - Colour of the arc.
 */
export class GlassProgressCircle extends GlassProgressBase {
  static tagName = 'glass-progress-circle';

  static override styles = [progressCircleStyles];

  /** @internal The elements the template uses. `define(GlassProgressCircle)` registers them first (G26-e). */
  static dependencies = [GlassSpinner];

  protected override render(): TemplateResult {
    return html`<div class="base" part="base">
      <svg class="ring" part="ring" aria-hidden="true" focusable="false">
        <circle class="track" part="track" pathLength="100"></circle>
        <circle class="arc" part="arc" pathLength="100"></circle>
      </svg>
      ${this.indeterminate ? html`<glass-spinner class="spinner" part="spinner" aria-hidden="true"></glass-spinner>` : nothing}
      ${this.renderProgress()}
    </div>`;
  }
}
