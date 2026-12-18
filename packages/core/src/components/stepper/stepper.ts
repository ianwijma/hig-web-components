import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { tablerChevronDown, tablerChevronUp, tablerMinus, tablerPlus } from '../../icons/tabler.generated';
import type { TablerIconData } from '../../icons/types';
import { FocusRingController } from '../../interaction/focus-ring';
import { DEFAULT_DECREASE_LABEL, DEFAULT_INCREASE_LABEL } from '../../locale/strings';
import { FormAssociatedMixin } from '../../mixins/form-associated';
import type { MotionMap } from '../../motion/motion-map';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassSurface } from '../surface/surface';
import { stepperStyles } from './stepper.styles';

/** The looks of a stepper: `flat` (default, the kit fill) or `glass` (the capsule is a glass surface). */
export type GlassStepperVariant = 'flat' | 'glass';

/** Delay before a held button repeats, and the time between repeats (S23-f, our own values approximating UIStepper autorepeat). */
const REPEAT_DELAY_MS = 500;
const REPEAT_INTERVAL_MS = 100;

/** PageUp and PageDown move this many steps (S23-e). */
const PAGE_STEPS = 10;

/** Two scratch inputs, made on first use (D: Q24: nothing runs at load). */
let sanitizeProbe: HTMLInputElement | undefined;
let stepProbe: HTMLInputElement | undefined;

/** What a native `<input type="number">` makes of the text: the text when it is a valid number, else `''`. */
function sanitizeNumber(text: string): string {
  if (text === '' || typeof document === 'undefined') return text;
  sanitizeProbe ??= Object.assign(document.createElement('input'), { type: 'number' });
  sanitizeProbe.value = text;
  return sanitizeProbe.value;
}

/**
 * Steps a number input by `count` steps, the native way (`stepUp()`, `stepDown()`: min, max and the step base are
 * respected, a result past a bound clamps to it). `step="any"` has no native step and throws, so it steps by 1 then.
 */
function stepInput(input: HTMLInputElement, direction: 1 | -1, count: number): void {
  try {
    if (direction > 0) input.stepUp(count);
    else input.stepDown(count);
  } catch {
    const current = input.valueAsNumber;
    let next = (Number.isFinite(current) ? current : 0) + direction * count;
    const min = boundOf(input.min);
    const max = boundOf(input.max);
    if (Number.isFinite(max)) next = Math.min(next, max);
    if (Number.isFinite(min)) next = Math.max(next, min);
    // Like the native `stepUp()`, never move against the direction (a value past a bound is not pulled back by a step).
    if (Number.isFinite(current) && (next - current) * direction <= 0) return;
    input.value = String(next);
  }
}

/** A `min` or `max` as a number, or `NaN` when a native number input would not take it (`abc`, `Infinity`, `0x10`). */
function boundOf(text: string): number {
  const clean = sanitizeNumber(text);
  return clean === '' ? NaN : Number(clean);
}

/** Whether a step in `direction` would change the value, asked of a scratch input with the same constraints. */
function canStep(direction: 1 | -1, value: string, min: string, max: string, step: string): boolean {
  if (typeof document === 'undefined') return true;
  stepProbe ??= Object.assign(document.createElement('input'), { type: 'number' });
  const probe = stepProbe;
  for (const [name, attribute] of [['min', min], ['max', max], ['step', step]] as const) {
    if (attribute === '') probe.removeAttribute(name);
    else probe.setAttribute(name, attribute);
  }
  probe.value = value;
  const before = probe.value;
  stepInput(probe, direction, 1);
  return probe.value !== before;
}

/**
 * A stepper (C2-02): two buttons that make a number smaller or larger, in a plain `<form>` (D: Q19). It wraps a native
 * `<input type="number">` (Q18), so `min`, `max`, `step` and the validity (`rangeUnderflow`, `rangeOverflow`,
 * `stepMismatch`, `valueMissing`) are the browser's.
 *
 * It shows no value (S23-d, by rule P19): the HIG shows the value in a field next to the stepper, so the app does that
 * (for example a `glass-number-field`). The stepper follows the Spin Button pattern: the wrapped input is the one Tab stop,
 * has the `spinbutton` role and the value, and is visually hidden; the capsule shows its focus ring. Typing into it is
 * blocked. The two buttons are for the pointer: they are out of the tab order and a press on them does not move the focus.
 * Their accessible names are "Increase" and "Decrease"; set `increase-label` and `decrease-label` to localise them. Name the
 * stepper itself with `aria-label`, `aria-labelledby` or a `<label for>` (it names the spin button).
 *
 * Keys on the spin button (S23-e): ArrowUp and ArrowRight add one step, ArrowDown and ArrowLeft take one (Left and Right
 * flip in right-to-left text), PageUp and PageDown move ten steps, Home and End go to `min` and `max` when they are set.
 * A step that would pass `min` or `max` stops at it, and at a bound the matching button is disabled. There is no wrapping.
 *
 * A button held down repeats (S23-f): the first repeat comes after 500 ms, then one every 100 ms. Set `no-autorepeat` to
 * turn it off. The repeat is not motion, so it also runs under Reduce Motion. Every step fires the native `input` then
 * `change` on the host, like the native number spinner. A touch press steps when the finger lifts (or at the first repeat), not
 * when it lands, so a scroll that starts on the stepper changes nothing.
 *
 * Looks (S23-g): iOS is a 92x32 capsule with minus and plus; macOS is a 20x24 control with a chevron up and down. It is
 * flat (the kit fill) by default; `variant="glass"` draws the capsule as a glass surface (`define(GlassStepper)` registers
 * the `glass-surface` it needs).
 *
 * @example
 * // <glass-stepper name="qty" aria-label="Quantity" min="0" max="10" value="1"></glass-stepper>
 *
 * @tagname glass-stepper
 *
 * @csspart base - The capsule that holds the buttons and the separator.
 * @csspart surface - The glass surface of `variant="glass"`.
 * @csspart decrease - The decrease button.
 * @csspart increase - The increase button.
 * @csspart separator - The line between the buttons.
 * @csspart input - The wrapped native input. It is visually hidden.
 * @cssstate platform-ios - The resolved platform is iOS: a horizontal capsule with minus and plus.
 * @cssstate platform-macos - The resolved platform is macOS: a vertical control with chevrons.
 * @cssstate disabled - The stepper is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 *
 * @attr {string} name - Name of the stepper in the form data.
 * @attr {boolean} disabled - Disables the stepper and leaves it out of the form data.
 * @attr {string} value - Default value. The `value` property is the current value.
 * @attr {string} min - Smallest valid number. Empty means no limit.
 * @attr {string} max - Largest valid number. Empty means no limit.
 * @attr {string} step - Size of one step (default 1), or `any` (then a step is 1).
 * @attr {boolean} required - The stepper must have a value for the form to be valid.
 * @attr {'flat' | 'glass'} variant - The look. Default `flat`.
 * @attr {string} increase-label - Accessible name of the increase button. Default "Increase".
 * @attr {string} decrease-label - Accessible name of the decrease button. Default "Decrease".
 * @attr {boolean} no-autorepeat - A held button does not repeat.
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of `variant="glass"` (setting).
 * @attr {string} glass-level - Glass level of `variant="glass"` (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @fires input - A step changed the value. Native event, composed.
 * @fires change - A step changed the value. Native event, dispatched again on the host.
 * @fires invalid - The stepper failed validation during a check or a form submit. Native event, fired on the host by the browser.
 */
export class GlassStepper extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-stepper';

  /** @internal The elements the template uses. `define(GlassStepper)` registers them first (G26-e). */
  static dependencies = [GlassIconButton, GlassSurface];

  static override styles = stepperStyles;

  /** The stepper itself does not move; the press of a button belongs to `glass-icon-button`. */
  static motion: MotionMap = {};

  /** Smallest valid number. Empty means no limit. */
  @property()
  accessor min = '';

  /** Largest valid number. Empty means no limit. */
  @property()
  accessor max = '';

  /** Size of one step. A number, or `any` (a step is then 1). Empty means the browser default (1). */
  @property()
  accessor step = '';

  /** The stepper must have a value for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The look: `flat` (default) or `glass`. */
  @property({ reflect: true })
  accessor variant: GlassStepperVariant = 'flat';

  /** Accessible name of the increase button. Empty means "Increase". */
  @property({ attribute: 'increase-label' })
  accessor increaseLabel = '';

  /** Accessible name of the decrease button. Empty means "Decrease". */
  @property({ attribute: 'decrease-label' })
  accessor decreaseLabel = '';

  /** A held button does not repeat (S23-f: repeat is on by default, so the attribute turns it off). */
  @property({ type: Boolean, reflect: true, attribute: 'no-autorepeat' })
  accessor noAutorepeat = false;

  readonly #preferences = new GlassPreferencesController(this);
  #canIncrease = true;
  #canDecrease = true;
  #holdTimer: ReturnType<typeof setTimeout> | undefined;
  /** The direction of a touch press that has not stepped yet (it steps on lift or at the first repeat), or `undefined`. */
  #touchStep: 1 | -1 | undefined;
  /** The pointer of the press in progress, and the half it pressed. */
  #pressId: number | undefined;
  #pressedHalf: Element | undefined;
  /** What `formDisabled` was when the template last rendered. */
  #renderedDisabled = false;

  constructor() {
    super();
    // The controllers register themselves with the host.
    // Names the wrapped input (the spin button) from `aria-label`, `aria-labelledby` and the `<label>` elements of the host (G2).
    new GlassLabelController(this, () => this.nativeControl);
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The wrapped `<input type="number">`, or `null` before the first render. */
  protected override get nativeControl(): HTMLInputElement | null {
    // Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller) before it sets that flag.
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('input[part="input"]') ?? null;
  }

  /** The value, sanitized like a native `<input type="number">`: what the control accepts, `''` for anything else. */
  protected override sanitizeValue(raw: string): string {
    return sanitizeNumber(raw);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopHold();
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#stopHold();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    const value = this.value;
    this.#canIncrease = canStep(1, value, this.min, this.max, this.step);
    this.#canDecrease = canStep(-1, value, this.min, this.max, this.step);
    // A disabled stepper steps nothing: a hold in progress ends.
    if (this.formDisabled) this.#stopHold();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The browser may tell a disabled `<fieldset>` while the first update is still being finished (inside `connectedCallback`),
    // and the update it asks for is then dropped. The halves read `formDisabled`, so draw again.
    if (this.formDisabled !== this.#renderedDisabled) queueMicrotask(() => this.requestUpdate());
  }

  protected override render(): TemplateResult {
    this.#renderedDisabled = this.formDisabled;
    const ios = this.resolvedPlatform === 'ios';
    const glass = this.variant === 'glass';
    const decrease = this.#renderButton(-1, ios ? tablerMinus : tablerChevronDown);
    const increase = this.#renderButton(1, ios ? tablerPlus : tablerChevronUp);
    // The input comes first: focusing the host (`delegatesFocus`, a `<label for>`) goes to the first focusable part, and the
    // buttons are focusable by script (`tabindex="-1"`).
    return html`<span class="base" part="base">
      <input
        class="control"
        part="input"
        type="number"
        min=${ifDefined(this.min || undefined)}
        max=${ifDefined(this.max || undefined)}
        step=${ifDefined(this.step || undefined)}
        ?required=${this.required}
        ?disabled=${this.formDisabled}
        inputmode="none"
        autocomplete="off"
        @keydown=${this.#onKeyDown}
        @beforeinput=${this.#onBeforeInput}
      />
      ${glass ? html`<glass-surface class="surface" part="surface" radius="control"></glass-surface>` : nothing}
      ${ios ? decrease : increase}
      <span class="separator" part="separator" aria-hidden="true"></span>
      ${ios ? increase : decrease}
    </span>`;
  }

  /** One of the two buttons: a pointer target, out of the tab order, with its own name. */
  #renderButton(direction: 1 | -1, icon: TablerIconData): TemplateResult {
    const increase = direction > 0;
    const enabled = increase ? this.#canIncrease : this.#canDecrease;
    return html`<glass-icon-button
      class=${increase ? 'half increase' : 'half decrease'}
      part=${increase ? 'increase' : 'decrease'}
      type="button"
      tabindex="-1"
      variant=${this.variant === 'glass' ? 'borderless' : 'bordered'}
      label=${(increase ? this.increaseLabel || DEFAULT_INCREASE_LABEL : this.decreaseLabel || DEFAULT_DECREASE_LABEL)}
      ?disabled=${this.formDisabled || !enabled}
      .icon=${icon}
      @pointerdown=${(event: PointerEvent) => this.#onPointerDown(event, direction)}
      @pointerleave=${this.#stopHold}
      @mousedown=${this.#keepFocus}
      @click=${(event: MouseEvent) => this.#onClick(event, direction)}
    ></glass-icon-button>`;
  }

  /** A press on a button must not take the focus from the spin button (S23-d). */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  /**
   * A mouse or pen press steps at once and starts the repeat. A touch press waits: it steps when the finger lifts, or at the
   * first repeat when held, so a scroll that starts on the stepper (the browser then sends `pointercancel`) changes nothing,
   * like a native button (S23-j: our own choice; UIStepper steps on touch-down and only a scroll view delays it). The primary button only.
   */
  #onPointerDown(event: PointerEvent, direction: 1 | -1): void {
    if (event.button !== 0 || !event.isPrimary || this.formDisabled) return;
    this.#stopHold();
    const touch = event.pointerType === 'touch';
    if (!touch && (!this.#step(direction) || this.noAutorepeat)) return;
    // The end of the press, wherever the pointer is then: the button may be disabled by the step (a bound), which hides its events.
    window.addEventListener('pointerup', this.#onPointerUp);
    window.addEventListener('pointercancel', this.#onPointerCancel);
    window.addEventListener('blur', this.#stopHold);
    this.#pressId = event.pointerId;
    this.#pressedHalf = event.currentTarget as Element;
    if (touch) this.#touchStep = direction;
    if (touch && this.noAutorepeat) return;
    this.#holdTimer = setTimeout(() => this.#repeat(direction), REPEAT_DELAY_MS);
  }

  #repeat(direction: 1 | -1): void {
    // The first repeat of a touch is its first step.
    this.#touchStep = undefined;
    if (!this.#step(direction)) return this.#stopHold();
    this.#holdTimer = setTimeout(() => this.#repeat(direction), REPEAT_INTERVAL_MS);
  }

  /**
   * The finger lifted before the first repeat: a touch press steps now, but only when that same finger lifts over the half it
   * pressed. Touch has implicit pointer capture, so a slide off the half sends no `pointerleave`; the lift point decides. The
   * lift of another finger changes nothing.
   */
  readonly #onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pressId) return;
    const direction = this.#touchStep;
    const half = this.#pressedHalf;
    this.#stopHold();
    if (!direction) return;
    const over = (this.renderRoot as ShadowRoot).elementFromPoint(event.clientX, event.clientY);
    if (half && over === half) this.#step(direction);
  };

  /** Only the pointer that pressed ends the press: a second finger that scrolls or is cancelled leaves it alone. */
  readonly #onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pressId) return;
    this.#stopHold();
  };

  readonly #stopHold = (): void => {
    if (this.#holdTimer !== undefined) clearTimeout(this.#holdTimer);
    this.#holdTimer = undefined;
    this.#touchStep = undefined;
    this.#pressId = undefined;
    this.#pressedHalf = undefined;
    window.removeEventListener('pointerup', this.#onPointerUp);
    window.removeEventListener('pointercancel', this.#onPointerCancel);
    window.removeEventListener('blur', this.#stopHold);
  };

  /**
   * A click with no pointer behind it (`detail` 0: assistive technology, `button.click()`) steps once. A pointer click
   * is the end of a press that stepped already, so it does nothing.
   */
  #onClick(event: MouseEvent, direction: 1 | -1): void {
    if (event.detail === 0) this.#step(direction);
  }

  /** Steps the value, then fires `input` and `change` like the native spinner. Returns true when the value changed. */
  #step(direction: 1 | -1, count = 1): boolean {
    const control = this.nativeControl;
    if (!control || this.formDisabled) return false;
    const before = control.value;
    stepInput(control, direction, count);
    return this.#commit(control, before);
  }

  /** Goes to `min` or `max`, like Home and End. Does nothing when the bound is not set. */
  #toBound(bound: 'min' | 'max'): boolean {
    const control = this.nativeControl;
    // A bound the native input does not take (`min="abc"`) is not set: Home and End do nothing then.
    if (!control || this.formDisabled || !Number.isFinite(boundOf(control[bound]))) return false;
    const before = control.value;
    control.value = control[bound];
    // A `max` off the step grid: the largest value on it below `max`.
    if (control.validity.stepMismatch) control.stepDown();
    return this.#commit(control, before);
  }

  /** Fires the native events of a change the user made. The form mixin reads the value from the first one. */
  #commit(control: HTMLInputElement, before: string): boolean {
    if (control.value === before) return false;
    // A plain `Event`, like the native number spinner fires.
    control.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    // The direction the capsule is laid out in (CSS), so a key goes toward the half it points at. `lang="ar"` without `dir` is ltr.
    const rtl = getComputedStyle(this).direction === 'rtl';
    switch (event.key) {
      case 'ArrowUp':
        return this.#key(event, () => this.#step(1));
      case 'ArrowDown':
        return this.#key(event, () => this.#step(-1));
      case 'ArrowRight':
        return this.#key(event, () => this.#step(rtl ? -1 : 1));
      case 'ArrowLeft':
        return this.#key(event, () => this.#step(rtl ? 1 : -1));
      case 'PageUp':
        return this.#key(event, () => this.#step(1, PAGE_STEPS));
      case 'PageDown':
        return this.#key(event, () => this.#step(-1, PAGE_STEPS));
      case 'Home':
        return this.#key(event, () => this.#toBound('min'));
      case 'End':
        return this.#key(event, () => this.#toBound('max'));
      default:
        // Typing is blocked: the stepper shows no value (S23-d). Tab, Escape and the like are left alone.
        if (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete') event.preventDefault();
    }
  };

  #key(event: KeyboardEvent, act: () => boolean): void {
    event.preventDefault();
    act();
  }

  readonly #onBeforeInput = (event: InputEvent): void => {
    event.preventDefault();
  };
}
