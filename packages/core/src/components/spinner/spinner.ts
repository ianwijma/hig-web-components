import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { spinnerStyles } from './spinner.styles';

/** Number of ticks (spokes). */
const TICKS = 8;

/** Tick opacity: the head and its trail (kit ramp, D10:129). */
const RAMP = [1, 0.87, 0.75, 0.63, 0.51, 0.39, 0.27, 0.15] as const;

/**
 * An indeterminate activity indicator: eight spokes with a fading trail (G24b-o), on both platforms.
 *
 * Only the opacity of the spokes changes: the bright spoke walks clockwise, also in right-to-left text. Nothing
 * rotates, so the spinner is the same under Reduce Motion (G24b-p). `motion="none"` or `motion-loop="none"` shows
 * it standing still, as the static ramp. The colour is `currentColor`: the secondary label colour by default,
 * the primary label colour under Increase Contrast, `CanvasText` in forced colours.
 *
 * With a `label` the spinner is a named progress bar without a value. Without one it is hidden from assistive
 * technology (a development build warns, unless the host has `aria-hidden="true"`). Inside a button the button
 * says it is busy (G24b-r).
 *
 * @example
 * // <glass-spinner label="Loading messages"></glass-spinner>
 *
 * @tagname glass-spinner
 *
 * @csspart base - The box that holds the spokes.
 * @csspart tick - One spoke. There are eight, in clockwise order from the top.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The spokes use the primary label colour.
 * @cssstate platform-ios - The resolved platform is iOS. The spinner box is 14 / 20 / 35.
 * @cssstate platform-macos - The resolved platform is macOS. The spinner box is 16 / 24 / 32.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {string} label - Accessible name. With it the spinner is a progress bar without a value. Without it the spinner is hidden from assistive technology.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the spinner (setting). Default: the resolved control size.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `none` shows the static ramp.
 * @attr {string} motion-loop - Motion override of the loop animation (setting). `none` shows the static ramp.
 *
 * @cssprop [--glass-color-label-secondary] - Spoke colour (set `color` on the host to change it).
 */
export class GlassSpinner extends GlassElement {
  static tagName = 'glass-spinner';

  static override styles = [spinnerStyles];

  /** The loop plays opacity only. Enter and exit are the fade a button uses when it shows or hides the spinner. */
  static motion: MotionMap = { loop: { token: 'loop.spinner' }, enter: { token: 'fade' }, exit: { token: 'fade' } };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** True while the loop is set up for the current motion mode (`none`: static ramp, else running). */
  #started: 'still' | 'running' | 'ticks' | undefined;

  /** Accessible name. With it the spinner is a progress bar without a value; without it, hidden from assistive technology. */
  @property()
  accessor label = '';

  /**
   * Internal channel for a parent (the refresh control, S41-m): shows the spokes filled in while it is not spinning, like
   * UIRefreshControl while it is pulled. `0` to `8`, in clockwise order from the top: spoke `i` has opacity
   * `clamp(ticks - i, 0, 1)`, so `3.5` shows three full spokes and a half one. While it is a number the loop is stopped
   * and the spokes follow it; `null` (the default) is the normal spinner and starts the loop again. Not an attribute and
   * not public API.
   * @internal
   */
  @property({ attribute: false })
  accessor ticks: number | null = null;

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    if (this.label) {
      this.internals.role = 'progressbar';
      this.internals.ariaLabel = this.label;
      this.internals.ariaHidden = null;
    } else {
      this.internals.role = 'none';
      this.internals.ariaLabel = null;
      this.internals.ariaHidden = 'true';
    }
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    if (!this.label && this.getAttribute('aria-hidden') !== 'true') {
      devWarn(
        '<glass-spinner> has no label, so it is hidden from assistive technology. Set label="..." to name it, or aria-hidden="true" when its container says it is busy.',
      );
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncLoop();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The controller has stopped the loop. The next connect starts it again.
    this.#started = undefined;
  }

  /** Starts the loop, or the static ramp. Runs again only when the mode changes between `none` and the rest. */
  #syncLoop(): void {
    const filled = this.ticks;
    if (typeof filled === 'number' && Number.isFinite(filled)) {
      // A parent fills the spokes in (internal `ticks`): no loop, the opacity follows the number.
      this.#started = 'ticks';
      this.renderRoot.querySelectorAll<HTMLElement>('.tick').forEach((tick, index) => {
        this.#motion.track({ opacity: Math.min(1, Math.max(0, filled - index)) }, { target: tick });
      });
      return;
    }
    const next = this.#motion.modeFor('loop') === 'none' ? 'still' : 'running';
    if (next === this.#started) return;
    this.#started = next;
    const ticks = this.renderRoot.querySelectorAll<HTMLElement>('.tick');
    ticks.forEach((tick, index) => {
      // The head moves clockwise, so spoke `index` is `(TICKS - index) % TICKS` steps behind it: that is its step of the ramp
      // and its start in the cycle. A running loop fades from the head (1) to the tail and starts again; the controller keeps
      // the `from` value when it does not run, so a still spinner shows the ramp.
      const step = (TICKS - index) % TICKS;
      void this.#motion.run(
        'loop',
        { opacity: RAMP[TICKS - 1]! },
        { target: tick, from: { opacity: next === 'still' ? RAMP[step]! : RAMP[0] }, loop: { phase: step / TICKS } },
      );
    });
  }

  protected override render(): TemplateResult {
    return html`<div class="base" part="base" aria-hidden="true">${Array.from({ length: TICKS }, () => html`<span class="tick" part="tick"></span>`)}</div>`;
  }
}
