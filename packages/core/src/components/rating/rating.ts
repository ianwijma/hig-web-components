import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { tablerStar, tablerStarFilled } from '../../icons/tabler.generated';
import { FocusRingController } from '../../interaction/focus-ring';
import { isComposing } from '../../interaction/key-map';
import { PressController } from '../../interaction/press';
import { formatNumber } from '../../locale/format';
import { resolveDirection, resolveLocale } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { ratingStyles } from './rating.styles';

/** The name every inner radio gets, so the browser groups them (one shadow root, one group). */
const RADIO_NAME = 'rating';

/** Default and largest `max`. A bigger one is a mistake, not a rating, and would draw a huge row. */
const DEFAULT_MAX = 5;
const LARGEST_MAX = 100;

/** Whether the rating can be cleared back to 0 by the user (S24-d). */
export type GlassRatingClear = 'auto' | 'never';

/**
 * A star rating that works in a plain `<form>` (S24, C2-17).
 *
 * The rating is a group of native `<input type="radio">`, one per star, all in the shadow root with one inner name, so the
 * browser groups them: one Tab stop on the checked star (the first while none is checked), Space checks the focused star,
 * and `required` counts natively (D: Q18). The box of the stars has the role `radiogroup`. The app names it with `aria-label`
 * or `aria-labelledby` (or a `<label for>`); there is no built-in English text. Each star is named by its number in the page
 * language (`Intl.NumberFormat` with the resolved locale), so `lang="ar-EG"` gives Arabic digits (S24-c).
 *
 * `value` is a whole number from 0 to `max`, as text: the `value` attribute is the default, the `value` property is the
 * current value, a form reset goes back to the default. A number outside the range is clamped, a fraction is rounded.
 * Stars up to the value are filled (the Tabler `star-filled`, in the accent colour), the rest are outline stars, so all
 * `max` positions always show (S24-b). The form value is the number as text, and nothing while the value is 0 (like a native
 * radio group with none checked). `required` and 0 make it invalid (`valueMissing`).
 *
 * Keys (S24-e): Right and Up add one, Left and Down take one off (Left and Right swap in right-to-left text), Home goes to the
 * lowest value and End to `max`. The arrows stop at the ends and do not wrap. The lowest value is 0, or 1 with `clear="never"`.
 * Going down from 1 clears the rating (focus stays on the first star). A click on a star sets it. A click on the current star
 * clears it to 0 (S24-d), unless `clear="never"`. Space on the current star does nothing.
 *
 * A mouse or pen over a star previews the fill up to it; leaving restores. Touch has no preview.
 *
 * `readonly` (P16): the user cannot change the value by key or pointer and there is no hover preview; the rating stays
 * focusable, stays in the Tab order and still submits its value. Like a native read-only input, the browser leaves it out of
 * validation.
 *
 * Each change by the user fires the native `input` (composed) then `change` on the host, once.
 *
 * Stars are 24 high on iOS and 16 on macOS (provisional, Apple gives no number). On a coarse pointer each star is a hit
 * target of at least 44 by 44, centred on the star, and the gap between stars goes (the targets sit side by side).
 *
 * @example
 * // <glass-rating aria-label="Rating" name="score" value="3"></glass-rating>
 *
 * @tagname glass-rating
 *
 * @fires input - The user changed the rating. Native event, composed.
 * @fires change - The user changed the rating. Native event, dispatched on the host.
 *
 * @csspart base - The box of the stars (`role="radiogroup"`).
 * @csspart star - One star: the radio and the two icons.
 * @csspart control - The wrapped native radio. It is transparent and covers its star.
 * @csspart outline - The outline star icon.
 * @csspart filled - The filled star icon. It is shown while the star is on.
 *
 * @cssstate disabled - The rating is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate readonly - The rating is read-only.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS. Stars 24 high.
 * @cssstate platform-macos - The resolved platform is macOS. Stars 16 high.
 *
 * @attr {number} max - Number of stars (whole number, 1 or more, default 5).
 * @attr {string} value - Default value: a whole number from 0 to `max`. The `value` property is the current value.
 * @attr {boolean} readonly - The user cannot change the rating. It stays focusable and is still submitted.
 * @attr {'auto' | 'never'} clear - `auto` (default): the user can clear to 0 (click the current star, or Left or Down from 1). `never`: the lowest value the user can reach is 1.
 * @attr {string} name - Name of the rating in the form data.
 * @attr {boolean} disabled - Disables the rating and leaves it out of the form data.
 * @attr {boolean} required - A rating of at least 1 is needed for the form to be valid.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: no fade of the fill.
 *
 * @cssprop [--glass-accent] - Colour of a filled star.
 */
export class GlassRating extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-rating';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon];

  /** The focus ring is drawn on the star (see the styles), not on the radio, so `focusRingStyles` is not used. */
  static override styles = [ratingStyles];

  /** `press` is the small press scale of the rating, `state` the fade of a star filling. The fill fade itself is a CSS transition on the fade token. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  readonly #press = new PressController(this, {
    motion: this.#motion,
    onChange: (pressed) => this.setCustomState('pressed', pressed),
    disabled: () => this.formDisabled || this.readOnly,
    // A key press is the native radio's.
    keys: [],
  });

  #customMessage = '';
  /** The star a mouse or pen is over, or 0 for none: the fill previews up to it. */
  #hover = 0;

  /** Number of stars: a whole number from 1 to 100. A missing or unreadable `max` is 5. */
  @property({ type: Number, reflect: true })
  accessor max = DEFAULT_MAX;

  /** The user cannot change the rating. It stays focusable and is still submitted. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' })
  accessor readOnly = false;

  /** `auto` (default): the user can clear to 0. `never`: the lowest value the user can reach is 1. */
  @property({ reflect: true })
  accessor clear: GlassRatingClear = 'auto';

  /** A rating of at least 1 is needed for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  constructor() {
    super();
    // Names the box of the stars from `aria-label`, `aria-labelledby` and the labels of the host.
    new GlassLabelController(this, () => this.#baseElement);
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The number of stars, always a whole number from 1 to 100. */
  get #count(): number {
    const max = Number(this.max);
    if (this.max == null || !Number.isFinite(max)) return DEFAULT_MAX;
    return Math.min(LARGEST_MAX, Math.max(1, Math.floor(max)));
  }

  /** The lowest value the user can reach. */
  get #min(): number {
    return this.clear === 'never' ? 1 : 0;
  }

  /** The value as a number (0 to `max`). */
  get #number(): number {
    return Number(this.value);
  }

  /** Whole number from 0 to `max`. Anything else is rounded and clamped; text that is no number is 0. */
  protected override sanitizeValue(raw: string): string {
    const number = Math.round(Number(raw));
    if (!Number.isFinite(number)) return '0';
    return String(Math.min(this.#count, Math.max(0, number)));
  }

  // --- the form ---

  /** The checked star, else the first enabled one (for the validity), else the first one. `null` before the first render. */
  protected override get nativeControl(): HTMLInputElement | null {
    const root = this.renderRoot as ParentNode | undefined;
    if (!root) return null;
    return (
      root.querySelector<HTMLInputElement>('input.control:checked') ??
      root.querySelector<HTMLInputElement>('input.control:not(:disabled)') ??
      root.querySelector<HTMLInputElement>('input.control')
    );
  }

  /** The number as text, nothing while the rating is 0. */
  protected override formValue(): GlassFormValue {
    return this.#number > 0 ? String(this.#number) : null;
  }

  protected override formState(): GlassFormValue {
    return this.formValue();
  }

  /** Called by the browser when it restores the value (history navigation, autofill). No state means no stars. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    this.value = typeof state === 'string' ? state : '0';
    this.#applyRadios();
  }

  /** Called by the browser on `form.reset()`: back to the default, and the stars with it. */
  override formResetCallback(): void {
    super.formResetCallback();
    this.#applyRadios();
  }

  /** Sets a custom error message on every radio, so the validity is the same whichever star stands in for the group. */
  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    for (const radio of this.#radios()) radio.setCustomValidity(message);
  }

  /** `required` set from code reaches every star and the validity in the same task, like a native control. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // `value` too: validity follows a `value` set from code, a reset and a restore in the same task, not at the next render.
    if ((name === 'required' || name === 'disabled' || name === 'value') && this.hasUpdated) this.#applyRadios();
  }

  get #baseElement(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  #radios(): HTMLInputElement[] {
    return Array.from((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLInputElement>('input.control') ?? []);
  }

  /** Puts value, checked, disabled, required and the custom message on every star, then sends the form value and validity. */
  #applyRadios(): void {
    const current = this.#number;
    this.#radios().forEach((radio, index) => {
      const n = index + 1;
      // The mixin writes the value and `disabled` to the one radio it knows; the others stay right here.
      if (radio.value !== String(n)) radio.value = String(n);
      radio.checked = n === current;
      radio.disabled = this.formDisabled;
      radio.required = this.required;
      radio.setCustomValidity(this.#customMessage);
    });
    this.syncFormState();
  }

  // --- render ---

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('readonly', this.readOnly);
    // A smaller `max` lowers the value for good, like a native range input: 5 to 3 to 5 stays at 3.
    const oldMax = changed.get('max') as number | undefined;
    if (this.hasUpdated && oldMax !== undefined && Number(oldMax) > this.#count) this.value = this.value;
  }

  protected override render(): TemplateResult {
    const count = this.#count;
    const current = this.#number;
    const shown = this.#hover > 0 && !this.readOnly && !this.formDisabled ? this.#hover : current;
    const locale = resolveLocale(this);
    const stars = Array.from({ length: count }, (_, index) => index + 1);
    return html`<div
      class="base"
      part="base"
      role="radiogroup"
      aria-readonly=${ifDefined(this.readOnly ? 'true' : undefined)}
      aria-required=${ifDefined(this.required ? 'true' : undefined)}
      @keydown=${this.#onKeyDown}
      @click=${this.#onClick}
      @pointermove=${this.#onPointerMove}
      @pointerleave=${this.#onPointerLeave}
      @pointercancel=${this.#onPointerLeave}
    >
      ${stars.map(
        (n) => html`<label class=${n <= shown ? 'star on' : 'star'} part="star"
          ><input
            class="control"
            part="control"
            type="radio"
            name=${RADIO_NAME}
            .value=${live(String(n))}
            .checked=${live(n === current)}
            .disabled=${live(this.formDisabled)}
            ?required=${this.required}
            tabindex=${ifDefined(current === 0 && n !== 1 ? '-1' : undefined)}
            aria-label=${formatNumber(n, locale)}
          /><glass-tabler-icon class="icon outline" part="outline" aria-hidden="true" .icon=${tablerStar}></glass-tabler-icon
          ><glass-tabler-icon class="icon filled" part="filled" aria-hidden="true" .icon=${tablerStarFilled}></glass-tabler-icon
        ></label>`,
      )}
    </div>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The mixin wrote the value and `disabled` to the one radio it knows: put every star right again, and the form with it.
    this.#applyRadios();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#hover = 0;
  }

  // --- the user ---

  /** The star radio an event came from, or `null`. */
  #radioOf(event: Event): HTMLInputElement | null {
    const target = event.target;
    return target instanceof HTMLInputElement && target.classList.contains('control') ? target : null;
  }

  /**
   * Sets the rating the way the user would, not through a native click: the stars are updated, then native `input` and
   * `change` fire on the host. Does nothing when the value does not change. Focus goes to the star (the first one for 0).
   */
  #commit(next: number, focus: boolean): void {
    if (next === this.#number) return;
    this.value = String(next);
    this.#applyRadios();
    if (focus) this.#radios()[Math.max(1, next) - 1]?.focus();
    // On the host, not on a star: the form mixin reads the star that is checked and would take its value for the new one.
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** The keys of S24-e. The browser would move and wrap the radios itself, so the move is done here. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isComposing(event)) return;
    if (!this.#radioOf(event)) return;
    const rtl = resolveDirection(this) === 'rtl';
    const count = this.#count;
    const current = this.#number;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = current + (rtl ? -1 : 1);
        break;
      case 'ArrowLeft':
        next = current + (rtl ? 1 : -1);
        break;
      case 'ArrowUp':
        next = current + 1;
        break;
      case 'ArrowDown':
        next = current - 1;
        break;
      case 'Home':
        next = this.#min;
        break;
      case 'End':
        next = count;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (this.readOnly || this.formDisabled) return;
    // Going down at or below the lowest value does nothing: with `clear="never"` a rating of 0 is not raised to 1 by Left or Down.
    if (next < current && current <= this.#min) return;
    this.#commit(Math.min(count, Math.max(this.#min, next)), true);
  };

  /** Focus goes to the checked star, else the first one (not just the first radio, whatever the value). */
  override focus(options?: FocusOptions): void {
    const radios = this.#radios();
    const target = radios.find((radio) => radio.checked && !radio.disabled) ?? radios.find((radio) => !radio.disabled);
    if (target) target.focus(options);
    else super.focus(options);
  }

  /** A click on the current star clears it (S24-d). A read-only rating takes no click. A click on another star is the native radio's. */
  readonly #onClick = (event: MouseEvent): void => {
    const radio = this.#radioOf(event);
    if (!radio || this.formDisabled) return;
    if (this.readOnly) {
      // The radio is already checked when the click arrives: cancelling puts the old state back.
      event.preventDefault();
      return;
    }
    // `detail` is 0 for a key (Space) and for `click()`: only a pointer click on the current star clears. The click is not
    // cancelled: the radio was checked already, so it fires nothing, and a cancel would put the check back after this.
    if (event.detail > 0 && Number(radio.value) === this.#number && this.clear !== 'never') {
      // The pointer is still over the star: drop the hover preview, or it keeps the stars filled until the pointer leaves.
      this.#hover = 0;
      this.#commit(0, false);
    }
  };

  /** Hover preview: a mouse or pen over a star fills the stars up to it. */
  readonly #onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const star = (event.target as Element | null)?.closest?.('.star');
    const label = star as HTMLElement | null;
    // Over the gap between two stars: keep the preview, so moving across the row does not flicker. Leaving the row resets it.
    if (!label) return;
    const radio = label.querySelector<HTMLInputElement>('input.control');
    const n = radio ? Number(radio.value) : 0;
    if (n === this.#hover) return;
    this.#hover = n;
    this.requestUpdate();
  };

  readonly #onPointerLeave = (): void => {
    if (this.#hover === 0) return;
    this.#hover = 0;
    this.requestUpdate();
  };
}
