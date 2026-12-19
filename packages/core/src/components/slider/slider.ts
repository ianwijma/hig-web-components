import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { ref } from 'lit/directives/ref.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { GROUP_OPT_OUT } from '../../glass/group-link';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { FormAssociatedMixin, type GlassNativeControl } from '../../mixins/form-associated';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSurface } from '../surface/surface';
import { sliderStyles } from './slider.styles';

/** How far the thumb has grown from its rest size to its pressed size (0 to 1). A motion channel on `.base`. */
const GROW = '--glass-slider-grow';

/** How far the white thumb has turned into the glass lens (0 to 1). A fade channel on `.base`, so Reduce Motion fades it. */
const FADE = '--glass-slider-fade';

let probe: HTMLInputElement | undefined;

/** A valid floating-point number, as the HTML parsing rules read it. Anything else (`10px`, `Infinity`, `5.`) is not one. */
const VALID_NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?$/;

function parseValid(text: string | null | undefined): number | undefined {
  // No trim: Blink and Gecko reject a number with white space around it, so thumb and native input agree.
  if (text == null || !VALID_NUMBER.test(text)) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

/** How many decimals a number is written with (`0.25` is 2, `1e-7` is 7, `1734567890123` is 0). */
function decimalsOf(number: number): number {
  const [mantissa = '', exponent = '0'] = String(number).split('e');
  return Math.min(100, Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent)));
}

/**
 * The range as a native `<input type="range">` reads it: an invalid `min` is 0, an invalid `max` is 100, a `max` below `min`
 * is `min`, and a `step` that is not a number above 0 is 1 (`any` stays `any`).
 */
function readRange(min: string | null | undefined, max: string | null | undefined, step: string | null | undefined) {
  const low = parseValid(min) ?? 0;
  const high = Math.max(low, parseValid(max) ?? 100);
  const parsed = parseValid(step);
  const size = step?.toLowerCase() === 'any' ? ('any' as const) : parsed !== undefined && parsed > 0 ? parsed : 1;
  return { min: low, max: high, step: size };
}

/** The keys the slider handles itself, so every engine agrees (S23-c). Arrow keys are native. */
const OWN_KEYS: readonly string[] = ['Home', 'End', 'PageUp', 'PageDown', 'ArrowLeft', 'ArrowRight'];

/**
 * A slider that works in a plain `<form>`, like a native `<input type="range">` (C2-01).
 *
 * It wraps `<input type="range">` (decision Q18): the native input is the hit area and carries the `slider` role, the value,
 * the keys and the touch handling, but it is drawn transparent. The slider draws its own track (6 high, grey), the accent fill
 * from the minimum side to the value (S23-a) and its own thumb. The thumb follows the input 1:1, with no animation.
 *
 * The thumb is solid white at rest. While it is pressed or dragged it grows into a glass lens (S23-b): the embedded
 * `glass-surface` follows the `renderer` and `glass-level` of the slider; with `webgl` the lens is given the track as its `under`.
 * `define(GlassSlider)` registers the `glass-surface` it needs. On release the lens settles back with the `drag` motion (no
 * bounce under Reduce Motion). Under Reduce Motion the thumb grows at once on press and the lens fades; the position still follows
 * the pointer.
 *
 * Pointer: a press on the track moves the thumb there, then it follows the pointer (native, S23-c). Keys: arrows step (Left and
 * Right flip in right-to-left text; the slider does it itself, because WebKit does not), Home and End go to the minimum and the maximum, PageUp and PageDown move by one
 * tenth of the range, rounded to the step and at least one step.
 *
 * `value` is the default value as an attribute and the current value as a property, like the switch's `checked`. Without a
 * value the slider sits in the middle, like a native range. A range input cannot be empty, so `required` has no effect.
 * Name the slider with `aria-label`, `aria-labelledby` or a `<label for>`; the slots `leading` and `trailing` hold the symbols
 * for the minimum and the maximum, and are not part of the name.
 *
 * @example
 * // <label for="v">Volume</label>
 * // <glass-slider id="v" name="volume" min="0" max="10" step="0.5" value="4"></glass-slider>
 *
 * @tagname glass-slider
 *
 * @csspart base - The row that holds the symbols and the field.
 * @csspart track - The grey track.
 * @csspart fill - The accent fill, from the minimum side to the thumb.
 * @csspart thumb - The thumb. It grows while pressed or dragged.
 * @csspart surface - The glass lens inside the thumb. It exists only while the thumb is pressed or dragged.
 * @csspart input - The wrapped native `<input type="range">`. It is transparent and covers the field.
 * @slot leading - Symbol before the track (the minimum), for example an icon.
 * @slot trailing - Symbol after the track (the maximum), for example an icon.
 * @cssstate pressed - The thumb is pressed or dragged by a pointer.
 * @cssstate disabled - The slider is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate platform-ios - The resolved platform is iOS. The thumb is 38x24, the lens 58x38.
 * @cssstate platform-macos - The resolved platform is macOS. The thumb is 25x20, the lens 38x32.
 *
 * @attr {string} min - Smallest value. Default `0`.
 * @attr {string} max - Largest value. Default `100`.
 * @attr {string} step - Step of the value, and of the arrow keys. A number above 0, or `any` (an arrow then moves a hundredth of the range). Anything else is `1`, as in a native range. Default `1`.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the thumb growing (setting).
 * @attr {string} motion-drag - Motion override of the release (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the lens (setting).
 *
 * @cssprop [--glass-color-accent] - Fill colour.
 *
 * @fires input - The user moved the thumb. Native event, composed.
 * @fires change - The user committed the move. Native event, dispatched again on the host because the inner one is not composed.
 */
export class GlassSlider extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-slider';

  /** @internal The elements the template uses. `define(GlassSlider)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [focusRingStyles, sliderStyles];

  /** `press` grows the thumb, `drag` is the release. The size is movement (Reduce Motion makes it jump); the fade of the lens is not. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true, movement: [GROW] },
    drag: { token: 'spring.bouncy', movement: [GROW] },
  };

  /** Smallest value. */
  @property()
  accessor min = '0';

  /** Largest value. */
  @property()
  accessor max = '100';

  /** Step of the value. A number, or `any`. */
  @property()
  accessor step = '1';

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** The pointer that is down on the input, or `undefined`. */
  #pointerId: number | undefined;
  /** True while the thumb is grown, so the animation runs only when that changes. */
  #grown = false;
  /** True while the glass lens is rendered: from the start of the grow until the thumb is back at rest size. */
  #lens = false;

  /** True once `value` was set from code or by the user, and not reset since (the mixin's dirty flag, which is private). */
  #valueSet = false;
  /** True between `formResetCallback()` and the update it causes, so that update does not count as a set. */
  #resetting = false;

  constructor() {
    super();
    // Names the wrapped input from `aria-label`, `aria-labelledby` and the `<label>` elements of the host (G2).
    new GlassLabelController(this, () => this.nativeControl);
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The wrapped `<input type="range">`, or `null` before the first render. */
  protected override get nativeControl(): GlassNativeControl | null {
    // Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller) before it sets that flag.
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('input[part="input"]') ?? null;
  }

  /** The value, sanitized like a native range: clamped to `min` and `max`, snapped to `step`, the middle when empty. */
  protected override sanitizeValue(raw: string): string {
    if (typeof document === 'undefined') return raw;
    probe ??= Object.assign(document.createElement('input'), { type: 'range' });
    probe.min = this.min ?? '';
    probe.max = this.max ?? '';
    probe.step = this.step ?? '';
    probe.value = raw;
    return probe.value;
  }

  /** The track behind the lens. The WebGL renderer cannot see it, so the lens is told about it (`GlassSurface.under`). */
  get #track(): Element | null {
    return this.hasUpdated ? this.renderRoot.querySelector('.track') : null;
  }

  /** The element that carries the motion channels: `.base`, so the thumb reads them. */
  get #base(): HTMLElement | null {
    return this.hasUpdated ? (this.renderRoot.querySelector('.base') as HTMLElement | null) : null;
  }

  /** Opts the thumb lens out of any glass-effect-group: a lens over its own track is never a group shape (S01). */
  readonly #optOutLens = (surface: Element | undefined): void => {
    if (surface) (surface as GlassSurface)[GROUP_OPT_OUT] = true;
  };

  /** Where the value is between the minimum (0) and the maximum (1). */
  #fraction(): number {
    const { min, max } = readRange(this.min, this.max, this.step);
    const value = parseFloat(this.value);
    if (!(max > min) || Number.isNaN(value)) return 0;
    return Math.min(1, Math.max(0, (value - min) / (max - min)));
  }

  protected override render(): TemplateResult {
    // The position is not written here: a `style` attribute (also from `styleMap`, on its first render) is blocked by a strict
    // `style-src-attr` CSP. `updated()` sets the custom property through the CSSOM.
    return html`<span class="base" part="base">
      <slot name="leading"></slot>
      <span class="field">
        <span class="track" part="track"><span class="fill" part="fill"></span></span>
        <span class="thumb" part="thumb"
          ><span class="knob"></span
          >${this.#lens && !this.#preferences.value.forcedColors
            ? html`<glass-surface class="lens" part="surface" radius="capsule" .under=${this.#track} ${ref(this.#optOutLens)}></glass-surface>`
            : nothing}</span
        >
        <input
          id="control"
          class="control"
          part="input"
          type="range"
          min=${this.min}
          max=${this.max}
          step=${this.step}
          .value=${live(this.value)}
          @keydown=${this.#onKeyDown}
        />
      </span>
      <slot name="trailing"></slot>
    </span>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    // The mixin keeps the raw value and clamps on every read. A native range clamps what it stores, so a value cut by a smaller
    // `max` stays cut when `max` grows again. Only a value that was set (not the default) is stored; the default follows the attribute.
    if (changed.has('value')) this.#valueSet = !this.#resetting;
    this.#resetting = false;
    if (this.#valueSet && this.hasUpdated && (changed.has('min') || changed.has('max') || changed.has('step'))) this.value = this.value;
    // A disabled slider (own attribute or fieldset) lets go of a press in progress.
    if (this.formDisabled) this.#endPress();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Through the CSSOM, which a strict `style-src` CSP allows. The thumb and the fill read it, so they follow `value` 1:1.
    this.renderRoot.querySelector<HTMLElement>('.field')?.style.setProperty('--_fraction', String(this.#fraction()));
    // Until now the thumb and the fill are hidden: a server render cannot carry the position (no style attribute, CSP), so they
    // would draw at the minimum and then jump.
    this.setCustomState('ready', true);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('pointerdown', this.#onPointerDown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('pointerdown', this.#onPointerDown);
    this.#stopListening();
    // The grow ends without a callback that reaches us in time.
    this.setCustomState('pressed', false);
    this.#grown = false;
    // The lens is gone from the state but not from the DOM: the render that `GlassElement.connectedCallback` requests (through
    // `configChanged()`) removes it when the slider is put back (tested, so a change there is noticed).
    this.#lens = false;
    const base = this.#base;
    if (base) this.#motion.track({ [GROW]: 0, [FADE]: 0 }, { target: base });
  }

  override formResetCallback(): void {
    this.#resetting = true;
    this.#valueSet = false;
    super.formResetCallback();
    // A reset that changes nothing causes no update: do not leave the flag for a later set to meet.
    void this.updateComplete.then(() => {
      this.#resetting = false;
    });
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#endPress();
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0 || this.formDisabled || this.#pointerId !== undefined) return;
    // Only a press on the input (the hit area) grows the thumb, not one on a symbol.
    const control = this.nativeControl;
    if (!control || !event.composedPath().includes(control)) return;
    this.#pointerId = event.pointerId;
    const doc = this.ownerDocument;
    doc.addEventListener('pointerup', this.#onPointerEnd, true);
    doc.addEventListener('pointercancel', this.#onPointerEnd, true);
    control.addEventListener('lostpointercapture', this.#onPointerEnd);
    this.setCustomState('pressed', true);
    this.#syncGrow(true);
  };

  readonly #onPointerEnd = (event: Event): void => {
    // `lostpointercapture` carries the pointer id too.
    if ((event as PointerEvent).pointerId !== this.#pointerId) return;
    this.#endPress();
  };

  #stopListening(): void {
    if (this.#pointerId === undefined) return;
    this.#pointerId = undefined;
    const doc = this.ownerDocument;
    doc.removeEventListener('pointerup', this.#onPointerEnd, true);
    doc.removeEventListener('pointercancel', this.#onPointerEnd, true);
    this.nativeControl?.removeEventListener('lostpointercapture', this.#onPointerEnd);
  }

  #endPress(): void {
    if (this.#pointerId === undefined) return;
    this.#stopListening();
    this.setCustomState('pressed', false);
    this.#syncGrow(false);
  }

  /** Grows the thumb while it is pressed, and settles it back on release. The glass lens lives as long as the thumb is grown. */
  #syncGrow(grown: boolean): void {
    if (grown === this.#grown) return;
    this.#grown = grown;
    if (grown) {
      this.#lens = true;
      this.requestUpdate();
    }
    const base = this.#base;
    if (!base) return;
    const to = { [GROW]: grown ? 1 : 0, [FADE]: grown ? 1 : 0 };
    // The release is the `drag` motion, the press is the `press` motion.
    const run = grown ? this.#motion.run('press', to, { target: base }) : this.#motion.release(to, undefined, { target: base });
    const key = grown ? 'press' : 'drag';
    // Nothing runs (motion `none`): the size changed at once, so the lens goes at once too.
    if (!grown && !this.#motion.isRunning(key)) return this.#dropLens();
    // Back at rest size and still at rest: the lens is not needed any more.
    void run.then((finished) => {
      if (finished && !this.#grown) this.#dropLens();
    });
  }

  #dropLens(): void {
    if (!this.#lens) return;
    this.#lens = false;
    this.requestUpdate();
  }

  /** Home, End, PageUp, PageDown, ArrowLeft and ArrowRight (S23-c). ArrowUp and ArrowDown are the native ones, which every engine does the same. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (!OWN_KEYS.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    // Shift is not a larger step (no decision asks for one): Shift+arrows move like the plain arrows, so the direction still flips.
    // Shift with Home, End and the page keys is left to the browser.
    if (event.shiftKey && !event.key.startsWith('Arrow')) return;
    const control = this.nativeControl as HTMLInputElement | null;
    if (!control || this.formDisabled || control.disabled) return;
    event.preventDefault();
    const { min, max, step: size } = readRange(control.min, control.max, control.step);
    const current = parseFloat(control.value);
    const step = size === 'any' ? 0 : size;
    // A tenth of the range, rounded to the step, and never less than one step. With step `any` the tenth stays as it is.
    const tenth = (max - min) / 10;
    const page = step ? Math.max(step, Math.round(tenth / step) * step) : tenth;
    // Left and Right flip with the direction the track is drawn in (CSS `direction`, which the native drag follows too), not
    // with the locale: `lang="ar"` without `dir` lays the track out left to right. WebKit does not flip natively, so it is done here.
    // With step `any` an arrow moves a hundredth of the range, like the native ArrowUp.
    const toward = (getComputedStyle(control).direction === 'rtl' ? -1 : 1) * (step || (max - min) / 100);
    const next = {
      Home: min,
      End: max,
      PageUp: current + page,
      PageDown: current - page,
      ArrowRight: current + toward,
      ArrowLeft: current - toward,
    }[event.key]!;
    const before = control.value;
    // Round to the decimals of the step, the minimum and the value: that drops the float noise of a fractional step (0.1 + 0.2)
    // and leaves a large value (epoch milliseconds) alone. With step `any` the noise is cut at 12 decimals.
    const decimals = Math.min(20, step ? Math.max(decimalsOf(step), decimalsOf(min), decimalsOf(current)) : 12);
    control.value = String(Number(Math.min(max, Math.max(min, next)).toFixed(decimals)));
    if (control.value === before) return;
    // The same two native events a drag fires. The mixin reads the value at the first one.
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
}
