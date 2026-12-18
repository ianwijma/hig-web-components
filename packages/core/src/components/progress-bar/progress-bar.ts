import { html, type PropertyValues, type TemplateResult } from 'lit';
import { GlassProgressBase } from '../../bases/progress-base';
import { MotionController, type MotionMode } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { progressBarStyles } from './progress-bar.styles';

/** The sweep of the indeterminate segment across the track, 0 (before the track) to 1 (behind it). A motion channel on `.base`. */
const SWEEP = '--glass-progress-sweep';

/**
 * A horizontal progress bar (S41, C6-01). It wraps a native `<progress>`, so it is a `progressbar` with `aria-valuenow` and
 * `aria-valuemax` while it has a `value`, and without `aria-valuenow` while it has none. Name, `value`, `max` and `value-text` come from
 * {@link GlassProgressBase}.
 *
 * Determinate: a capsule track with an accent fill from the inline start (from the right in right-to-left text). A value change
 * animates, and jumps under Reduce Motion or `motion="none"`.
 *
 * Indeterminate (no `value`): an accent segment slides across the track in a loop, the same on iOS and macOS (S41-a, S41-b). In
 * right-to-left text it moves the other way. Under Reduce Motion the segment stands still, centred and 40 % wide (S41-x), and its
 * opacity pulses (Q12). With `motion="none"` (or `motion-loop="none"`) it stands still the same way.
 *
 * Thickness: iOS 4 px, one size, so `control-size` is ignored there. macOS: small 6 px, medium 10 px (default), large the medium
 * value. The bar fills the inline size of its container.
 *
 * @example
 * // <glass-progress-bar label="Upload" value="0.4"></glass-progress-bar>
 *
 * @tagname glass-progress-bar
 *
 * @csspart base - The box that holds the drawing and the native progress.
 * @csspart track - The capsule track.
 * @csspart fill - The accent fill of a determinate bar.
 * @csspart segment - The accent segment of an indeterminate bar.
 * @csspart progress - The native `<progress>` element (not drawn).
 * @cssstate indeterminate - There is no value.
 * @cssstate indeterminate-still - Indeterminate, and the segment does not slide (Reduce Motion, `motion="none"`, `motion-loop="none"`).
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The track has a stronger edge.
 * @cssstate platform-ios - The resolved platform is iOS. The bar is 4 px thick.
 * @cssstate platform-macos - The resolved platform is macOS. The bar is 6 px (small) or 10 px (medium, large) thick.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {number} value - Current value, 0 to `max`. Leave it out for an indeterminate bar.
 * @attr {number} [max=1] - Largest value.
 * @attr {string} label - Accessible name, used when the host has no `aria-label`, `aria-labelledby` or label element.
 * @attr {string} value-text - Human readable value (`aria-valuetext`).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'small' | 'medium' | 'large'} control-size - Thickness step (setting). Ignored on iOS.
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `none`: no animation, an indeterminate bar stands still.
 * @attr {string} motion-state - Motion override of the value change (setting).
 * @attr {string} motion-loop - Motion override of the indeterminate loop (setting). `none` stands still.
 *
 * @cssprop [--glass-color-accent] - Colour of the fill and the segment.
 */
export class GlassProgressBar extends GlassProgressBase {
  static tagName = 'glass-progress-bar';

  static override styles = [progressBarStyles];

  /** `state` moves the fill (base). `loop` slides the segment: the sweep is movement, so Reduce Motion keeps it still and the opacity pulse runs instead. */
  static override motion: MotionMap = {
    ...GlassProgressBase.motion,
    loop: { token: 'loop.spinner', movement: [SWEEP] },
  };

  readonly #motion = new MotionController(this);

  /** What the indeterminate loop is set up for: `off` (determinate), or the loop mode. `undefined` before the first sync and after a disconnect. */
  #looping: MotionMode | 'off' | undefined;

  protected override render(): TemplateResult {
    return html`<div class="base" part="base">
      <div class="track" part="track">
        <div class="fill" part="fill"></div>
        <div class="segment" part="segment"></div>
      </div>
      ${this.renderProgress()}
    </div>`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The loop was stopped on disconnect: render again, so `updated` starts it.
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The controller has stopped the loop.
    this.#looping = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('indeterminate-still', this.indeterminate && this.#motion.modeFor('loop') !== 'full');
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncLoop();
  }

  /** Starts, changes or stops the indeterminate loop. It runs again only when the loop mode changes. */
  #syncLoop(): void {
    const base = this.progressBase;
    const segment = this.renderRoot.querySelector<HTMLElement>('.segment');
    if (!base || !segment) return;
    const next: MotionMode | 'off' = this.indeterminate ? this.#motion.modeFor('loop') : 'off';
    if (next === this.#looping) return;
    this.#looping = next;
    // Whatever ran stops, and both channels go back to their resting value.
    this.#motion.track({ [SWEEP]: 0 }, { target: base });
    this.#motion.track({ opacity: 1 }, { target: segment });
    if (next === 'full') {
      void this.#motion.run('loop', { [SWEEP]: 1 }, { target: base, from: { [SWEEP]: 0 } });
    } else if (next === 'reduced') {
      // Reduce Motion: the segment stands still and fades in and out (opacity is not movement, so the loop runs).
      void this.#motion.run('loop', { opacity: 0.35 }, { target: segment, from: { opacity: 1 }, loop: { alternate: true } });
    }
  }
}
