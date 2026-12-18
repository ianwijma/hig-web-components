import { html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassDisclosureBase } from '../../bases/disclosure-base';
import { devWarn } from '../../config/dev';
import { PressController } from '../../interaction/press';
import type { MotionMap } from '../../motion/motion-map';
import { GlassDisclosureChevron } from '../disclosure-chevron/disclosure-chevron';
import { disclosureButtonStyles } from './disclosure-button.styles';

/**
 * A chevron button that reveals the content next to it (C3-12, the macOS disclosure button, by rule P19 and the
 * shared disclosure base B5). It wraps a real `<details>` (see {@link GlassDisclosureBase}): the summary is a 24 by 24
 * button with rounded corners that holds a `glass-disclosure-chevron` (down when closed, up when open), and the default
 * slot is the revealed area below it. Enter and Space toggle it, and the browser reports `aria-expanded`. The Apple guide
 * allows one disclosure button per view, near what it reveals; nothing here enforces that.
 *
 * The button has no visible text. Its accessible name is the `label` attribute, or `aria-label` / `aria-labelledby` on the
 * host (these win over `label`). With no name it warns in development builds. While pressed the square scales like the
 * other buttons (Reduce Motion: it jumps) and its fill gets darker; a mouse over it also darkens the fill.
 *
 * @example
 * // <glass-disclosure-button label="Show details">More text</glass-disclosure-button>
 *
 * @tagname glass-disclosure-button
 *
 * @cssstate pressed - The button is pressed (pointer, Enter or Space on the summary).
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The button gets a border.
 *
 * @attr {string} label - The accessible name of the button (it has no visible text).
 */
export class GlassDisclosureButton extends GlassDisclosureBase {
  static tagName = 'glass-disclosure-button';

  /** @internal The elements the template uses. `define(GlassDisclosureButton)` registers them first (G26-e). */
  static dependencies = [GlassDisclosureChevron];

  static override styles: CSSResultGroup = disclosureButtonStyles;

  /** `state` is the height and fade of the content (base), `press` the scale of the button. */
  static override motion: MotionMap = { ...GlassDisclosureBase.motion, press: { token: 'spring.snappy' } };

  readonly #preferences = new GlassPreferencesController(this);

  /** True while the last pointer or key event of the host started on the summary: only the button presses, not the content. */
  #onSummary = false;
  #warned = false;

  /** The accessible name of the button. It has no visible text. */
  @property()
  accessor label = '';

  constructor() {
    super();
    // Remembers where the press started. It is added before the press controller connects, so it runs first (capture, same target).
    for (const type of ['pointerdown', 'keydown'] as const) {
      this.addEventListener(type, (event) => (this.#onSummary = event.composedPath().includes(this.#summary() ?? this)), true);
    }
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => !this.#onSummary,
      motion: this.motionController,
      motionTarget: () => this.#summary(),
    });
  }

  #summary(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('summary') ?? null;
  }

  protected override get ownLabel(): string | null {
    // `label` is null when the attribute was removed (Lit).
    return (this.label ?? '').trim() || null;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // After the label wiring and a late `label` had their turn.
    queueMicrotask(() => this.#warnWithoutName());
  }

  #warnWithoutName(): void {
    if (this.#warned || !this.isConnected) return;
    if (this.ownLabel !== null || this.getAttribute('aria-label')?.trim() || this.hasAttribute('aria-labelledby')) return;
    this.#warned = true;
    devWarn('<glass-disclosure-button> has no accessible name. Set the "label" attribute, or aria-label or aria-labelledby on the host.');
  }

  protected override renderSummary(): TemplateResult {
    return html`<glass-disclosure-chevron text-style="footnote" ?open=${this.open}></glass-disclosure-chevron>`;
  }
}
