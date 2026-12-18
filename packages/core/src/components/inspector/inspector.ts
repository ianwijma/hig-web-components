import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPaneBase, type GlassPaneEdge, type GlassPaneMetrics } from '../../bases/pane-base';
import type { MotionMap } from '../../motion/motion-map';
import { inspectorStyles } from './inspector.styles';

/** The motion channel that holds how far the column is opened (0 to 1). It is movement: Reduce Motion makes it jump. */
const REVEAL = '--glass-inspector-reveal';

/**
 * The trailing detail pane of a `glass-split-view` (C5-15), like SwiftUI's `inspector`. It wraps a real
 * `<aside part="base">` in its shadow root, named by `label`. It is closed until `open` is set. Its width, the divider
 * on its leading edge and the keys are the ones of {@link GlassPaneBase}; dragging the divider to the left widens it.
 * Defaults: 320 px wide, between 240 and 420 (provisional, S36-d).
 *
 * - Open: the column slides in from the trailing edge, fades in, and the row makes room for it. Closed: the same the
 *   other way, then it is `display: none` and `inert`. Under Reduce Motion the column fades and the room appears at once.
 *   An inspector that is open when it first renders does not animate.
 * - `toggle`: every change of `open` (the attribute, the property or Escape) fires the native `ToggleEvent`, like
 *   `<details>` and a popover, with `oldState` and `newState` (`closed` or `open`).
 * - Compact width (S36-b, like SwiftUI): an open inspector is a sheet-like overlay from the bottom edge, over the rest,
 *   full width, up to the height of a large sheet. It slides up and down (Reduce Motion: it fades) and Escape closes it.
 *
 * It is not form-associated.
 *
 * Server rendering: before the tag is defined the content of a closed inspector is plain text on the page. Hide it until then
 * with `glass-inspector:not(:defined):not([open]) { display: none; }` in the page's CSS.
 *
 * @example
 * // <glass-split-view>
 * //   <glass-split-pane label="Files">…</glass-split-pane>
 * //   <glass-split-pane label="Preview">…</glass-split-pane>
 * //   <glass-inspector label="Details" open>…</glass-inspector>
 * // </glass-split-view>
 *
 * @tagname glass-inspector
 *
 * @cssstate closed - The inspector is closed and its exit motion has ended: it is not rendered.
 * @cssstate revealing - The open or close motion runs.
 *
 * @attr {boolean} open - The inspector is shown.
 *
 * @fires toggle - The inspector opened or closed (every change of `open`). `ToggleEvent` with `oldState` and `newState`. Native event, like `<details>`; it does not bubble.
 */
export class GlassInspector extends GlassPaneBase {
  static tagName = 'glass-inspector';

  static override styles = [GlassPaneBase.styles, inspectorStyles];

  /** `enter` and `exit` slide, fade and open the column (`x`, `y` and the reveal channel are movement). */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth', movement: [REVEAL] },
    exit: { token: 'spring.smooth', movement: [REVEAL] },
  };

  /** The inspector is shown. Every change fires `toggle`. */
  @property({ type: Boolean, reflect: true })
  accessor open = false;

  /** Whether the first update has run (that one does not animate and fires nothing). */
  #started = false;
  /** True from the end of the exit motion until the next open: the inspector is not rendered. */
  #closed = true;
  /** Counts the open and close runs: a run that ended after a newer one began does nothing more. */
  #run = 0;

  protected override get edge(): GlassPaneEdge {
    return 'leading';
  }

  protected override get metrics(): GlassPaneMetrics {
    return { width: '--glass-size-inspector-width', min: '--glass-size-inspector-min-width', max: '--glass-size-inspector-max-width' };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('keydown', this.#onEscape);
  }

  override disconnectedCallback(): void {
    document.removeEventListener('keydown', this.#onEscape);
    super.disconnectedCallback();
  }

  /** Escape closes the overlay in compact width. Listens on the document, so it works wherever the focus is. */
  readonly #onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.open || !this.hasCustomState('size-class-horizontal-compact')) return;
    event.preventDefault();
    this.open = false;
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.#started) this.#closed = !this.open;
    else if (this.open) this.#closed = false;
    this.setCustomState('closed', this.#closed);
    this.inert = this.#closed;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const first = !this.#started;
    this.#started = true;
    if (first || !changed.has('open')) return;
    const was = changed.get('open') as boolean | undefined;
    if (was === undefined || was === this.open) return;
    this.dispatchEvent(new ToggleEvent('toggle', { oldState: was ? 'open' : 'closed', newState: this.open ? 'open' : 'closed' }));
    void (this.open ? this.#enter() : this.#exit());
  }

  /** The distance the column or the overlay travels, and the axis. */
  #travel(): { channel: 'x' | 'y'; distance: number } {
    if (this.hasCustomState('size-class-horizontal-compact')) {
      return { channel: 'y', distance: Math.max(this.getBoundingClientRect().height, this.offsetHeight, 1) };
    }
    const rtl = getComputedStyle(this).direction === 'rtl';
    return { channel: 'x', distance: (rtl ? -1 : 1) * this.resolvedWidth };
  }

  /** Puts the channels of the other size class back to rest, so a run in one never leaves the inspector shifted by the other. */
  #resetOtherAxis(channel: 'x' | 'y'): void {
    if (channel === 'y') this.motionController.track({ x: 0, [REVEAL]: 1 });
    else this.motionController.track({ y: 0 });
  }

  async #enter(): Promise<void> {
    const run = ++this.#run;
    const { channel, distance } = this.#travel();
    this.#resetOtherAxis(channel);
    this.setCustomState('revealing', true);
    const from = { [channel]: distance, opacity: 0, ...(channel === 'x' ? { [REVEAL]: 0 } : {}) };
    const to = { [channel]: 0, opacity: 1, ...(channel === 'x' ? { [REVEAL]: 1 } : {}) };
    await this.motionController.run('enter', to, { from });
    if (run === this.#run) this.setCustomState('revealing', false);
  }

  async #exit(): Promise<void> {
    const run = ++this.#run;
    const { channel, distance } = this.#travel();
    this.#resetOtherAxis(channel);
    this.setCustomState('revealing', true);
    const to = { [channel]: distance, opacity: 0, ...(channel === 'x' ? { [REVEAL]: 0 } : {}) };
    await this.motionController.run('exit', to);
    // A newer run (opened again, or closed and opened) owns the state now.
    if (run !== this.#run || this.open) return;
    this.#closed = true;
    this.setCustomState('revealing', false);
    this.setCustomState('closed', true);
    this.inert = true;
  }

  protected override renderPane(content: TemplateResult): TemplateResult {
    return html`<aside part="base">${content}</aside>`;
  }
}
