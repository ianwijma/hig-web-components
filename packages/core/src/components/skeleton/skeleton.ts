import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { skeletonStyles } from './skeleton.styles';

/** The shape of the placeholder: `text` (default), `rect` or `circle`. */
export type GlassSkeletonShape = 'text' | 'rect' | 'circle';

const SHAPES: readonly GlassSkeletonShape[] = ['text', 'rect', 'circle'];

/** Most text lines a skeleton draws. A larger `lines` is capped (own choice, so a typo cannot build thousands of bars). */
const MAX_LINES = 20;

/** The dimmest opacity of the pulse. The brightest is 1. */
const PULSE_LOW = 0.4;

/**
 * A skeleton (extra component, D: P18, S41-d): a gray placeholder shown while content loads. Apple has no skeleton
 * component (SwiftUI has `.redacted(reason: .placeholder)`), so this one is built from the Apple secondary system fill (S41-v).
 * One tag, used two ways:
 *
 * - Standalone shape: with nothing in the default slot the skeleton shows its placeholder, a `text` bar (or `lines` bars),
 *   a `rect` or a `circle`. The app places and sizes it like any block.
 * - Wrapper: `<glass-skeleton loading>content</glass-skeleton>` shows the placeholder instead of the content while
 *   `loading` is set. The content is hidden and `inert` meanwhile (no focus, no clicks, not read aloud). When `loading` is
 *   removed the content fades in. Content that arrives later in the default slot does the same.
 *
 * The placeholder is `slot="placeholder"` content when the app gives some (for example a card layout built from standalone
 * shapes), else bars built from `shape` and `lines`. The base has `aria-busy="true"` while the placeholder shows and none
 * otherwise, so a screen reader waits for the content. The bars are `aria-hidden`.
 *
 * The placeholder pulses softly in opacity (S41-e). Only opacity changes, so the pulse keeps running under Reduce Motion
 * (G24b-p); `motion="none"` (or `motion-loop="none"`) shows it standing still. Text bars follow `--glass-text-scale`.
 * Forced colours: the shapes get a `CanvasText` outline.
 *
 * @example
 * // <glass-skeleton lines="3"></glass-skeleton>
 * // <glass-skeleton shape="circle" style="inline-size: 48px"></glass-skeleton>
 * // <glass-skeleton loading><p>Loaded text</p></glass-skeleton>
 *
 * @tagname glass-skeleton
 *
 * @slot - The content. Shown when `loading` is not set. A skeleton with no content in this slot is a standalone shape.
 * @slot placeholder - Your own placeholder, shown instead of the built-in bars while the placeholder shows.
 * @csspart base - The box that holds the placeholder and the content. Has `aria-busy`.
 * @csspart placeholder - The wrapper of the placeholder. It is the element that pulses.
 * @csspart bar - One text bar of the built-in placeholder.
 * @csspart shape - The rect or circle of the built-in placeholder.
 * @csspart content - The wrapper of the default slot.
 * @cssstate placeholder - The placeholder shows (`loading` is set, or there is no content).
 * @cssstate shape-text - The shape is `text`.
 * @cssstate shape-rect - The shape is `rect`.
 * @cssstate shape-circle - The shape is `circle`.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The fill is stronger.
 * @cssstate platform-ios - The resolved platform is iOS. The text bar is 14 px high.
 * @cssstate platform-macos - The resolved platform is macOS. The text bar is 10 px high.
 *
 * @attr {boolean} loading - Shows the placeholder instead of the content.
 * @attr {'text' | 'rect' | 'circle'} shape - Shape of the built-in placeholder. Default `text`.
 * @attr {number} lines - Number of text lines (1 to 20). Default 1 for a standalone shape, 3 as the placeholder of content. The last of several lines is shorter. Only for `text`.
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `none` stops the pulse.
 * @attr {string} motion-loop - Motion override of the pulse (setting). `none` stops it.
 *
 * @cssprop [--glass-color-fill-secondary] - Fill colour of the shapes.
 */
export class GlassSkeleton extends GlassElement {
  static tagName = 'glass-skeleton';

  static override styles = [skeletonStyles];

  /** `loop` is the pulse (opacity only), `enter` the fade-in of the content. */
  static motion: MotionMap = { loop: { token: 'loop.spinner' }, enter: { token: 'fade' } };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** `off`: no placeholder, no pulse. `still`: the placeholder shows, the pulse does not run. `running`: it pulses. */
  #pulse: 'off' | 'still' | 'running' | undefined;

  /** Whether the placeholder showed after the last update, to find the change to content. */
  #wasPlaceholder: boolean | undefined;

  /** Shows the placeholder instead of the content. */
  @property({ type: Boolean, reflect: true })
  accessor loading = false;

  /** Shape of the built-in placeholder: `text` (default), `rect` or `circle`. Anything else is `text`. */
  @property({ reflect: true })
  accessor shape: GlassSkeletonShape = 'text';

  /** Number of text lines. Default: 1 for a standalone shape, 3 as the placeholder of content. Anything that is not a number of 1 or more is the default. */
  @property({ type: Number })
  accessor lines: number | null = null;

  /** True when the default slot has something to show: an element, or text that is not only white space. */
  #hasContent(): boolean {
    for (const node of this.childNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const slot = (node as Element).getAttribute('slot');
        if (!slot) return true;
      } else if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '') {
        return true;
      }
    }
    return false;
  }

  #resolvedShape(): GlassSkeletonShape {
    return SHAPES.includes(this.shape) ? this.shape : 'text';
  }

  #resolvedLines(hasContent: boolean): number {
    const given = this.lines;
    if (typeof given === 'number' && Number.isFinite(given) && given >= 1) return Math.min(Math.floor(given), MAX_LINES);
    return hasContent ? 3 : 1;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The controller stopped the pulse on disconnect: start it again.
    this.#pulse = undefined;
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#pulse = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const shape = this.#resolvedShape();
    for (const name of SHAPES) this.setCustomState(`shape-${name}`, name === shape);
    this.setCustomState('placeholder', this.loading || !this.#hasContent());
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const shown = this.loading || !this.#hasContent();
    this.#syncPulse(shown);
    if (this.#wasPlaceholder === true && !shown) {
      // The content comes in: it fades in (enter). Under Reduce Motion this is a fade too, under `none` it jumps.
      const content = this.renderRoot.querySelector<HTMLElement>('.content');
      if (content) void this.#motion.run('enter', { opacity: 1 }, { target: content, from: { opacity: 0 } });
    }
    this.#wasPlaceholder = shown;
  }

  /** Starts, restarts or stops the pulse. Runs again only when the mode changes. */
  #syncPulse(shown: boolean): void {
    const next = !shown ? 'off' : this.#motion.modeFor('loop') === 'none' ? 'still' : 'running';
    if (next === this.#pulse) return;
    this.#pulse = next;
    if (next === 'off') {
      this.#motion.stop();
      return;
    }
    const placeholder = this.renderRoot.querySelector<HTMLElement>('.placeholder');
    if (!placeholder) return;
    // `alternate`: bright to dim and back within one period. Opacity is not movement, so Reduce Motion keeps it running.
    void this.#motion.run('loop', { opacity: PULSE_LOW }, { target: placeholder, from: { opacity: 1 }, loop: { alternate: true } });
  }

  #onSlotChange = (): void => {
    this.requestUpdate();
  };

  #bars(shape: GlassSkeletonShape, lines: number): TemplateResult {
    if (shape === 'text') {
      return html`<div class="bars" aria-hidden="true">${Array.from(
        { length: lines },
        (_, index) => html`<span class="bar${lines > 1 && index === lines - 1 ? ' last' : ''}" part="bar"></span>`,
      )}</div>`;
    }
    return html`<span class="shape ${shape}" part="shape" aria-hidden="true"></span>`;
  }

  protected override render(): TemplateResult {
    const hasContent = this.#hasContent();
    const shown = this.loading || !hasContent;
    return html`<div class="base" part="base" aria-busy=${shown ? 'true' : nothing}>
      <div class="placeholder" part="placeholder" ?hidden=${!shown}>
        <slot name="placeholder">${this.#bars(this.#resolvedShape(), this.#resolvedLines(hasContent))}</slot>
      </div>
      <div class="content" part="content" ?hidden=${shown} ?inert=${shown}>
        <slot @slotchange=${this.#onSlotChange}></slot>
      </div>
    </div>`;
  }
}
