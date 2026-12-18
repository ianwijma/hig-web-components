import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { ref } from 'lit/directives/ref.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { GROUP_OPT_OUT } from '../../glass/group-link';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { resolveDirection } from '../../locale/resolve';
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
 * Define `GlassSurface` too: `define(GlassSlider, GlassSurface)`. On release the lens settles back with the `drag` motion. Under
 * Reduce Motion the thumb changes size at once and the lens fades; the position still follows the pointer.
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
 * @attr {string} step - Step of the value, and of the arrow keys. A number, or `any`. Default `1`.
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
    const min = parseFloat(this.min ?? '') || 0;
    const max = Number.isNaN(parseFloat(this.max ?? '')) ? 100 : parseFloat(this.max);
    const value = parseFloat(this.value);
    if (!(max > min) || Number.isNaN(value)) return 0;
    return Math.min(1, Math.max(0, (value - min) / (max - min)));
  }

  protected override render(): TemplateResult {
    return html`<span class="base" part="base">
      <slot name="leading"></slot>
      <span class="field" style=${`--_fraction:${this.#fraction()}`}>
        <span class="track" part="track"><span class="fill" part="fill"></span></span>
        <span class="thumb" part="thumb"
          ><span class="knob"></span
          >${this.#lens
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
    // A disabled slider (own attribute or fieldset) lets go of a press in progress.
    if (this.formDisabled) this.#endPress();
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
    this.#lens = false;
    const base = this.#base;
    if (base) this.#motion.track({ [GROW]: 0, [FADE]: 0 }, { target: base });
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
    if (!OWN_KEYS.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const control = this.nativeControl as HTMLInputElement | null;
    if (!control || this.formDisabled || control.disabled) return;
    event.preventDefault();
    const min = parseFloat(control.min) || 0;
    const max = Number.isNaN(parseFloat(control.max)) ? 100 : parseFloat(control.max);
    const current = parseFloat(control.value);
    const step = control.step === 'any' ? 0 : parseFloat(control.step) || 1;
    // A tenth of the range, rounded to the step, and never less than one step. With step `any` the tenth stays as it is.
    const tenth = (max - min) / 10;
    const page = step ? Math.max(step, Math.round(tenth / step) * step) : tenth;
    // Left and Right flip in right-to-left text. WebKit does not do it natively, so every engine is done here.
    const toward = (resolveDirection(this) === 'rtl' ? -1 : 1) * (step || 1);
    const next = {
      Home: min,
      End: max,
      PageUp: current + page,
      PageDown: current - page,
      ArrowRight: current + toward,
      ArrowLeft: current - toward,
    }[event.key]!;
    const before = control.value;
    control.value = String(Math.min(max, Math.max(min, next)));
    if (control.value === before) return;
    // The same two native events a drag fires. The mixin reads the value at the first one.
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
}
