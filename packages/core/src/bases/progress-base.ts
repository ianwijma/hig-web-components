import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** The motion channel (0 to 1) that holds how far the progress has come. Set on `.base`, so the track and the fill read it. */
export const PROGRESS_CHANNEL = '--glass-progress';

/** A finite number, or `null` for anything else (absent, `null`, an empty string, text, NaN). */
function finiteOrNull(input: unknown): number | null {
  if (input === null || input === undefined || typeof input === 'boolean') return null;
  if (typeof input === 'string' && input.trim() === '') return null;
  const number = Number(input);
  return Number.isFinite(number) ? number : null;
}

/** Like {@link finiteOrNull}, but keeps +Infinity and -Infinity (the value clamp turns them into `max` and 0). NaN is `null`. */
function numberOrNull(input: unknown): number | null {
  const number = finiteOrNull(input);
  if (number !== null) return number;
  if (input === null || input === undefined || typeof input === 'boolean') return null;
  if (typeof input === 'string' && input.trim() === '') return null;
  const raw = Number(input);
  return Number.isNaN(raw) ? null : raw;
}

/**
 * Base class of the progress components (B5): the bar and the circle. It is abstract and has no tag.
 *
 * It owns a native `<progress part="progress">` (rendered by the subclass with {@link renderProgress}), which gives the
 * `progressbar` role and the value semantics. Subclasses supply their own `render()` and styles: they put an element
 * with the class `base` around what they draw (it carries the `--glass-progress` channel), and call `renderProgress()` once.
 *
 * - `value` and `max` (default 1, as native). No `value` (absent, `null`, empty or not a number) is indeterminate, as
 *   native: the inner `<progress>` has no `value` attribute, so it has no `aria-valuenow`. A value is clamped to 0 to `max`.
 *   `Infinity` (for example `value="1e400"`) is `max` and `-Infinity` is 0. A `max` that is not a number above zero is 1.
 * - Name: the host `aria-labelledby`, `aria-label` and a `<label>` come first (G2), then the `label` attribute. With no name at
 *   all a development build warns (as the spinner, G24b-r); the progress bar is still exposed.
 * - `value-text` becomes `aria-valuetext`.
 * - `--glass-progress` (0 to 1, 0 while indeterminate) is a `state` motion channel declared as movement: a value change
 *   animates, and jumps under Reduce Motion or `motion="none"`.
 *
 * @cssstate indeterminate - There is no value.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @csspart progress - The native `<progress>` element.
 *
 * @attr {number} value - Current value, 0 to `max`. Leave it out for an indeterminate progress.
 * @attr {number} [max=1] - Largest value.
 * @attr {string} label - Accessible name, used when the host has no `aria-label`, `aria-labelledby` or label element.
 * @attr {string} value-text - Human readable value (`aria-valuetext`), for example "3 of 8 files".
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'small' | 'medium' | 'large'} control-size - Size step (setting).
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export abstract class GlassProgressBase extends GlassElement {
  /**
   * The value change is a `state` animation of `--glass-progress`, movement (Reduce Motion makes it jump). A subclass that adds
   * keys (the bar's `loop`) spreads this: `{ ...GlassProgressBase.motion, loop: ... }`.
   */
  static motion: MotionMap = { state: { token: 'spring.smooth', movement: [PROGRESS_CHANNEL] } };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** The last fraction written to the channel, so it only moves when it changes. */
  #fraction: number | undefined;

  /** Current value, 0 to `max`. `null`, `undefined`, an empty string or anything that is not a number: indeterminate. */
  @property({ attribute: 'value', converter: { fromAttribute: numberOrNull } })
  accessor value: number | null | undefined;

  /** Largest value. Default 1. Anything that is not a number above zero is 1. */
  @property({ attribute: 'max', converter: { fromAttribute: finiteOrNull } })
  accessor max: number | null | undefined = 1;

  /** Accessible name, used when the host has no `aria-label`, `aria-labelledby` or `<label>`. */
  @property()
  accessor label: string | null | undefined = '';

  /** Human readable value (`aria-valuetext`). */
  @property({ attribute: 'value-text' })
  accessor valueText: string | null | undefined;

  constructor() {
    super();
    // Names the inner progress from the host (G2). The `label` attribute is the last source.
    new GlassLabelController(this, () => this.progressElement, { fallbackName: () => this.label ?? null });
  }

  /** The largest value in use: `max`, or 1 when it is not a number above zero. */
  protected get resolvedMax(): number {
    const max = finiteOrNull(this.max);
    return max !== null && max > 0 ? max : 1;
  }

  /** The value in use, clamped to 0 to the largest value, or `null` while indeterminate. */
  protected get resolvedValue(): number | null {
    const value = numberOrNull(this.value);
    return value === null ? null : Math.min(this.resolvedMax, Math.max(0, value));
  }

  /** True when there is no value. */
  get indeterminate(): boolean {
    return this.resolvedValue === null;
  }

  /** How far the progress has come, 0 to 1. `0` while indeterminate. */
  protected get progressFraction(): number {
    const value = this.resolvedValue;
    return value === null ? 0 : value / this.resolvedMax;
  }

  /** The inner `<progress>`, or `null` before the first render. */
  protected get progressElement(): HTMLProgressElement | null {
    // Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller) before it sets that flag.
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLProgressElement>('progress[part="progress"]') ?? null;
  }

  /** The element that carries the `--glass-progress` channel: the `.base` the subclass renders, or `null`. */
  protected get progressBase(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  /**
   * Hook for `render()`: the native `<progress>`. A subclass puts it inside its own markup and hides it as it needs (the circle
   * hides it visually and draws the ring). It has no `aria-label`: the base names it.
   */
  protected renderProgress(): TemplateResult {
    const value = this.resolvedValue;
    return html`<progress
      part="progress"
      max=${this.resolvedMax}
      value=${ifDefined(value === null ? undefined : value)}
      aria-valuetext=${ifDefined(this.valueText || undefined)}
    ></progress>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('indeterminate', this.indeterminate);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    const progress = this.progressElement;
    const named =
      !!progress?.getAttribute('aria-label') ||
      ((progress as (HTMLElement & { ariaLabelledByElements?: readonly Element[] | null }) | null)?.ariaLabelledByElements?.length ?? 0) > 0;
    if (!named && this.getAttribute('aria-hidden') !== 'true') {
      devWarn(
        `<${this.localName}> has no accessible name. Set label="...", aria-label, aria-labelledby or a <label for>, or aria-hidden="true" when its container says it is busy.`,
      );
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncChannel();
  }

  /** Moves `--glass-progress` to the fraction: the first time without animation, later as a `state` animation. */
  #syncChannel(): void {
    const base = this.progressBase;
    if (!base) return;
    const fraction = this.progressFraction;
    if (fraction === this.#fraction) return;
    const first = this.#fraction === undefined;
    this.#fraction = fraction;
    if (first) this.#motion.track({ [PROGRESS_CHANNEL]: fraction }, { target: base });
    else void this.#motion.run('state', { [PROGRESS_CHANNEL]: fraction }, { target: base });
  }
}
