import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { BLACK, formatHex, parseHex } from '../../color/color-value';
import { resolveSetting } from '../../config/resolve';
import { GlassElement } from '../../glass-element';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { PressController } from '../../interaction/press';
import { DEFAULT_COLOR_STRINGS } from '../../locale/strings';
import { FormAssociatedMixin } from '../../mixins/form-associated';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassColorPicker, type GlassColorHexField, type GlassColorStrings } from '../color-picker/color-picker';
import { GlassPopover } from '../popover/popover';
import { colorWellStyles } from './color-well.styles';

/**
 * A colour well (C2-12): a swatch that shows a colour and opens a colour picker. On iOS it is a circle with a rainbow ring, on
 * macOS a bordered rectangle that is highlighted while its picker is open.
 *
 * It holds a native `<button>`, not an `<input type="color">` (S30-d, a Q18 deviation): Safari never lets Tab reach a colour input,
 * and the input opens the picker of the browser and cannot hold an opacity. The accessible name is the name of the field and the colour. A
 * press, Enter or Space opens a `glass-popover` with a `glass-color-picker`, which is a sheet in a narrow window (`sheet-by`).
 * Focus goes into the picker and comes back when it closes (Esc, or a press outside).
 *
 * It works in a plain `<form>`: `value` is `#rrggbb` in lower case, and black when it is empty or not a hex colour, like the
 * native input. With `alpha` the picker has an opacity slider and `value` is `#rrggbbaa`. There is always a colour, so
 * `required` has no meaning. Name it with `<label for>`, `aria-label` or `aria-labelledby`.
 *
 * @example
 * // <label for="c">Tint</label>
 * // <glass-color-well id="c" name="tint" value="#0088ff"></glass-color-well>
 *
 * @tagname glass-color-well
 *
 * @csspart base - The well: the ring or the border.
 * @csspart swatch - The colour inside it.
 * @csspart button - The native `<button>`. It is not drawn and covers the well.
 * @csspart popover - The `glass-popover` that holds the picker.
 * @csspart picker - The `glass-color-picker`.
 *
 * @cssstate open - The picker is open.
 * @cssstate pressed - The well is pressed.
 * @cssstate disabled - The well is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS: a circle with a rainbow ring.
 * @cssstate platform-macos - The resolved platform is macOS: a bordered rectangle.
 *
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the well (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the popover (setting).
 * @attr {string} glass-level - Glass level of the popover (setting). Default `thick`.
 * @attr {'window' | 'container'} sheet-by - Whether the width of the window or of the container makes the popover a sheet (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 *
 * @fires input - The user changed the colour. While dragging it fires for each new colour. Native event, composed.
 * @fires change - The user committed the change in the picker. Native event.
 */
export class GlassColorWell extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-color-well';

  /** @internal The elements the template uses. `define(GlassColorWell)` registers them first (G26-e). */
  static dependencies = [GlassPopover, GlassColorPicker];

  static override styles = [focusRingStyles, colorWellStyles];

  /** `press` scales the well. The popover has its own enter and exit. */
  static motion: MotionMap = { press: { token: 'spring.snappy', interruptible: true } };

  /** Lets the user set the opacity. `value` is then `#rrggbbaa`. */
  @property({ type: Boolean, reflect: true })
  accessor alpha = false;

  /** Where the picker shows its hex field: `always` (default), or `sliders`, only with the sliders, as Apple does. */
  @property({ attribute: 'hex-field' })
  accessor hexField: GlassColorHexField = 'always';

  /** The texts of the picker, all or some, and `title`, the name of the popover. Property only. The defaults are English. */
  @property({ attribute: false })
  accessor strings: GlassColorStrings | null = null;

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** Whether the picker was open when the current press started: that press closes it (light dismiss), so its click must not open it again. */
  #openAtPress = false;

  constructor() {
    super();
    // First of the host's click listeners: see `#onHostClick`.
    this.addEventListener('click', this.#onHostClick);
    // "Tint, #0088ff": the field and its colour, like the pop-up button (S19-s).
    new GlassLabelController(this, () => this.#button, {
      nameSuffix: () => {
        const value = this.#query('.value');
        return value ? [value] : [];
      },
    });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    new PressController(this, {
      motion: this.#motion,
      motionTarget: () => this.#query('.base'),
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => this.formDisabled,
      ignore: (event) => this.#fromPopover(event),
      // Keys inside the open picker reach the host too, so only a pointer shows a press.
      keys: [],
    });
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['alpha', 'hexField', 'strings']);
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The browser hides a removed popover without a `toggle` event.
    this.setCustomState('open', false);
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#close();
  }

  /** A hex colour as the native input writes it; black for anything else. */
  protected override sanitizeValue(raw: string): string {
    return formatHex(parseHex(raw) ?? BLACK, this.alpha);
  }

  #query<T extends HTMLElement>(selector: string): T | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<T>(selector) ?? null;
  }

  get #button(): HTMLButtonElement | null {
    return this.#query<HTMLButtonElement>('.control');
  }

  get #popover(): GlassPopover | null {
    return this.#query<GlassPopover>('.popover');
  }

  get #open(): boolean {
    return this.#popover?.matches(':popover-open') ?? false;
  }

  #fromPopover(event: Event): boolean {
    const popover = this.#popover;
    return popover !== null && event.composedPath().includes(popover);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    if (this.formDisabled) this.#close();
  }

  protected override render(): TemplateResult {
    return html`<span class="base" part="base">
        <span class="swatch" part="swatch"></span>
        <button
          class="control"
          part="button"
          type="button"
          aria-haspopup="dialog"
          aria-expanded=${this.#open ? 'true' : 'false'}
          ?disabled=${this.formDisabled}
          @pointerdown=${this.#onPointerDown}
          @click=${this.#onClick}
        >
          <span class="value">${this.strings?.colorName?.(this.value.slice(0, 7)) ?? this.value}</span>
        </button>
      </span>
      <glass-popover
        class="popover"
        part="popover"
        popover
        role="dialog"
        aria-label=${this.strings?.title || DEFAULT_COLOR_STRINGS.title}
        @beforetoggle=${this.#onBeforeToggle}
        @toggle=${this.#onToggle}
      >
        <glass-color-picker
          class="picker"
          part="picker"
          .value=${live(this.value)}
          .alpha=${this.alpha}
          .hexField=${this.hexField}
          .strings=${this.strings}
          @input=${this.#onPickerInput}
          @change=${this.#onPickerChange}
        ></glass-color-picker>
      </glass-popover>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Through the CSSOM: a strict `style-src` CSP blocks a style attribute.
    this.#query('.base')?.style.setProperty('--_color', this.value);
    this.#syncTextColour();
  }

  #close(): void {
    if (this.hasUpdated && this.#open) this.#popover!.hidePopover();
  }

  #show(): void {
    const popover = this.#popover;
    if (!popover || this.formDisabled || this.#open) return;
    // Not every DOM library knows the options argument yet.
    (popover as { showPopover(options: { source: HTMLElement }): void }).showPopover({ source: this.#button! });
  }

  readonly #onPointerDown = (): void => {
    this.#openAtPress = this.#open;
  };

  /** A click on the host itself comes from a `<label>` or from `click()`: pass it to the button once, so listeners see one click (section 27). */
  readonly #onHostClick = (event: MouseEvent): void => {
    if (event.composedPath()[0] !== this) return;
    event.stopImmediatePropagation();
    this.#button?.click();
  };

  /** Settings of the popover (the glass level) also decide the text colour of the picker. */
  protected override settingAttributeChanged(): void {
    super.settingAttributeChanged();
    this.requestUpdate();
  }

  /**
   * Text on `clear` glass is light in light mode too, because of its dark dim (G24b-t). The parts of the picker set their own colours
   * from the colour scheme, so the picker gets the dark one while the popover is dimmed.
   */
  #syncTextColour(): void {
    const popover = this.#popover;
    if (!popover) return;
    const { reducedTransparency, moreContrast } = this.#preferences.value;
    const dimmed = resolveSetting(popover, 'glassLevel') === 'clear' && !reducedTransparency && !moreContrast;
    const picker = this.#query('.picker')!;
    if (dimmed) picker.setAttribute('color-scheme', 'dark');
    else picker.removeAttribute('color-scheme');
  }

  readonly #onClick = (): void => {
    if (this.#open) this.#close();
    else if (!this.#openAtPress) this.#show();
    this.#openAtPress = false;
  };

  /**
   * Gives the focus back when the picker closes with the focus inside. Browsers do it too, but Chromium leaves it in the picker
   * while that fades out. A press elsewhere has moved the focus already, and is left alone.
   */
  readonly #onBeforeToggle = (event: Event): void => {
    if ((event as ToggleEvent).newState !== 'closed') return;
    if ((this.renderRoot as ShadowRoot).activeElement === this.#query('.picker')) this.#button?.focus({ preventScroll: true });
  };

  readonly #onToggle = (event: Event): void => {
    const open = (event as ToggleEvent).newState === 'open';
    this.setCustomState('open', open);
    // For `aria-expanded`.
    this.requestUpdate();
    // The content is a dialog, so the focus goes into it. The browser gives it back on close.
    if (open) this.#query('.picker')?.focus();
  };

  /** The `input` of the picker is composed and goes on to the page by itself; the value is updated before it gets there. */
  readonly #onPickerInput = (event: Event): void => {
    this.value = (event.currentTarget as GlassColorPicker).value;
  };

  /** `change` is not composed, so it stops at the shadow root. */
  readonly #onPickerChange = (): void => {
    this.dispatchEvent(new Event('change', { bubbles: true }));
  };
}
