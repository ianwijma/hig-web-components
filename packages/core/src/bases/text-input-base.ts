import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ref } from 'lit/directives/ref.js';
import { GlassLabelController, syncAriaInvalid } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassElement } from '../glass-element';
import { FocusRingController } from '../interaction/focus-ring';
import { FormAssociatedMixin, type GlassNativeControl } from '../mixins/form-associated';
import { textInputStyles } from './text-input-base.styles';

/**
 * Attributes that go to the native control as they are (no property: `inputMode`, `enterKeyHint`, `spellcheck` and
 * `autocapitalize` already exist on every element and reflect their attribute). They are read from the host when it renders.
 */
const PASSTHROUGH_ATTRIBUTES = ['inputmode', 'enterkeyhint', 'spellcheck', 'autocapitalize', 'autocorrect'] as const;

/** One value of {@link GlassTextInputBase.controlAttributes}: a string sets the attribute, `undefined` or `null` removes it. */
export type GlassControlAttributes = Record<string, string | null | undefined>;

/**
 * Base class of the text inputs (B5): the text field, secure field, number field and text view now, the search field and the
 * token field later.
 *
 * It is abstract and has no tag. It owns what every text input shares, and a subclass adds its control and its extras:
 *
 * - Structure: a `field` box (the fill and the ring) that holds a leading slot area, the control, and a trailing area (the
 *   `trailing` slot, then whatever {@link renderTrailing} returns: the clear or reveal button).
 * - Form: the value model of {@link FormAssociatedMixin} (`value` property, `value` attribute as the default, reset, restore,
 *   validity from the native control) and the attributes below, forwarded to the native control.
 * - Name: the host's `aria-label`, `aria-labelledby` and `<label for>` name the native control (G2).
 * - States: `focused`, `has-value`, `readonly`, `invalid` (after the user touched the field, like `:user-invalid`) and
 *   `disabled` (from the mixin).
 * - Look: filled, not glass (iOS capsule field, macOS 24 high field), tokens only, see `text-input-base.styles.ts`.
 * - Events: native only (`input`, `change`, `invalid`). Nothing is dispatched twice.
 * - IME and autofill: the native control keeps its own value while the user types or composes; the mixin writes it only
 *   when it differs from `value`, and {@link composing} tells a subclass that a composition is running.
 *
 * To extend it, override {@link renderControl} (return {@link renderInput} or {@link renderTextarea}) and, for a trailing
 * button, {@link renderTrailing}. {@link controlAttributes} adds attributes (`min`, `max`, `step`, `rows`, ...) that are set on
 * the native control before validity is read. Use `class="accessory"` on a trailing `<button type="button">` for the shared look.
 *
 * @cssstate focused - The native control has the focus.
 * @cssstate has-value - The value is not empty.
 * @cssstate readonly - The control is read-only.
 * @cssstate invalid - The user touched the field (it lost focus, changed, or a form check ran) and its value is not valid.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on.
 *
 * @csspart field - The visible box: fill, ring and focus ring.
 * @csspart leading - The area before the control (the `leading` slot).
 * @csspart trailing - The area after the control (the `trailing` slot and the buttons of a subclass).
 * @csspart input - The wrapped native control.
 *
 * @slot leading - An accessory before the control (for example an icon).
 * @slot trailing - An accessory after the control, before the buttons of the component.
 *
 * @attr {string} placeholder - Hint shown while the field is empty.
 * @attr {boolean} required - The field must have a value for the form to be valid.
 * @attr {boolean} readonly - The user cannot change the value. A read-only field is left out of validation, like a native input.
 * @attr {number} minlength - Fewest characters that are valid.
 * @attr {number} maxlength - Most characters the user can type.
 * @attr {string} pattern - Regular expression the value must match. Ignored by a text view.
 * @attr {string} autocomplete - What the browser may fill in (`email`, `one-time-code`, `off`, ...).
 * @attr {string} inputmode - The on-screen keyboard to show (`numeric`, `email`, ...).
 * @attr {string} enterkeyhint - The label of the Enter key of the on-screen keyboard.
 * @attr {string} spellcheck - `true` or `false`: whether the browser checks spelling.
 * @attr {string} autocapitalize - How the on-screen keyboard capitalizes (`none`, `sentences`, `words`, `characters`).
 * @attr {string} autocorrect - `on` or `off`: whether the on-screen keyboard corrects the text, where the browser has it.
 *
 * @fires input - The user changed the value. Native event, composed, so it reaches outside listeners itself.
 * @fires change - The user committed the value (the field lost focus after a change). Native event, dispatched again on the host.
 * @fires invalid - The field failed validation during a check or a form submit. Native event, fired on the host by the browser.
 */
export abstract class GlassTextInputBase extends FormAssociatedMixin(GlassElement) {
  static override styles: CSSResultGroup = textInputStyles;

  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, ...PASSTHROUGH_ATTRIBUTES];
  }

  /** Hint shown while the field is empty. */
  @property()
  accessor placeholder = '';

  /** The field must have a value for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The user cannot change the value. A read-only field is left out of validation. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' })
  accessor readOnly = false;

  /** Fewest characters that are valid. `-1` (default) means no limit. */
  @property({ type: Number, attribute: 'minlength' })
  accessor minLength = -1;

  /** Most characters the user can type. `-1` (default) means no limit. */
  @property({ type: Number, attribute: 'maxlength' })
  accessor maxLength = -1;

  /** Regular expression the value must match. Ignored by a text view. */
  @property()
  accessor pattern = '';

  /** What the browser may fill in. Empty means the control's own default. */
  @property()
  accessor autocomplete = '';

  #focused = false;
  #interacted = false;
  #composing = false;
  #applied = new Set<string>();
  readonly #preferences = new GlassPreferencesController(this);

  constructor() {
    super();
    // The controllers register themselves with the host.
    new GlassLabelController(this, () => this.nativeControl, { ownInvalid: () => this.#ownInvalid() });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // A failed check or a submit fires `invalid` on the host: from then on the field shows it, like `:user-invalid`.
    this.addEventListener('invalid', this.#onInvalid);
  }

  /** The wrapped native control, or `null` before the first render. */
  protected override get nativeControl(): GlassNativeControl | null {
    // Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller) before it sets that flag.
    return (this.renderRoot as ParentNode | undefined)?.querySelector<GlassNativeControl>('.control') ?? null;
  }

  /** True while an IME composition runs in the control. A subclass must not rewrite the control's value then. */
  protected get composing(): boolean {
    return this.#composing;
  }

  /** The selection start of the control, or `null` where the control has none (email, number). */
  get selectionStart(): number | null {
    return this.#selection((control) => control.selectionStart);
  }

  /** The selection end of the control, or `null` where the control has none (email, number). */
  get selectionEnd(): number | null {
    return this.#selection((control) => control.selectionEnd);
  }

  /** Selects all the text of the control. */
  select(): void {
    this.#textControl?.select();
  }

  /** Selects a range of the text. Does nothing where the control has no selection (email, number). */
  setSelectionRange(start: number | null, end: number | null, direction?: 'forward' | 'backward' | 'none'): void {
    try {
      this.#textControl?.setSelectionRange(start, end, direction);
    } catch {
      // Input types without a selection throw `InvalidStateError`.
    }
  }

  /** Called by the browser on `form.reset()`: back to the default value, and the field is untouched again. */
  override formResetCallback(): void {
    this.#interacted = false;
    super.formResetCallback();
    this.#syncInvalid();
  }

  /** The native control for the subclass template: return {@link renderInput} or {@link renderTextarea}. */
  protected abstract renderControl(): TemplateResult;

  /** The buttons after the control (clear, reveal). Default: nothing. */
  protected renderTrailing(): TemplateResult | typeof nothing {
    return nothing;
  }

  /** Attributes to set on the native control besides the shared ones (`min`, `max`, `step`, `rows`, `wrap`). Default: none. */
  protected controlAttributes(): GlassControlAttributes {
    return {};
  }

  /** The `autocomplete` value used when the author set none. Default: the browser decides. */
  protected get defaultAutocomplete(): string | undefined {
    return undefined;
  }

  /** A native `<input>` of the given `type` with the shared attributes. Call it from {@link renderControl}. */
  protected renderInput(type: string): TemplateResult {
    return html`<input
      class="control"
      part="input"
      type=${type}
      placeholder=${ifDefined(this.placeholder || undefined)}
      ?required=${this.required}
      ?readonly=${this.readOnly}
      ?disabled=${this.formDisabled}
      minlength=${ifDefined(this.minLength >= 0 ? this.minLength : undefined)}
      maxlength=${ifDefined(this.maxLength >= 0 ? this.maxLength : undefined)}
      pattern=${ifDefined(this.pattern || undefined)}
      autocomplete=${ifDefined(this.autocomplete || this.defaultAutocomplete)}
      inputmode=${ifDefined(this.getAttribute('inputmode') ?? undefined)}
      enterkeyhint=${ifDefined(this.getAttribute('enterkeyhint') ?? undefined)}
      spellcheck=${ifDefined(this.getAttribute('spellcheck') ?? undefined)}
      autocapitalize=${ifDefined(this.getAttribute('autocapitalize') ?? undefined)}
      autocorrect=${ifDefined(this.getAttribute('autocorrect') ?? undefined)}
      @focus=${this.#onFocus}
      @blur=${this.#onBlur}
      @compositionstart=${this.#onCompositionStart}
      @compositionend=${this.#onCompositionEnd}
      ${ref(this.#onControlRef)}
    />`;
  }

  /** A native `<textarea>` with the shared attributes (no `pattern`, no `type`). Call it from {@link renderControl}. */
  protected renderTextarea(): TemplateResult {
    return html`<textarea
      class="control"
      part="input"
      placeholder=${ifDefined(this.placeholder || undefined)}
      ?required=${this.required}
      ?readonly=${this.readOnly}
      ?disabled=${this.formDisabled}
      minlength=${ifDefined(this.minLength >= 0 ? this.minLength : undefined)}
      maxlength=${ifDefined(this.maxLength >= 0 ? this.maxLength : undefined)}
      autocomplete=${ifDefined(this.autocomplete || this.defaultAutocomplete)}
      inputmode=${ifDefined(this.getAttribute('inputmode') ?? undefined)}
      enterkeyhint=${ifDefined(this.getAttribute('enterkeyhint') ?? undefined)}
      spellcheck=${ifDefined(this.getAttribute('spellcheck') ?? undefined)}
      autocapitalize=${ifDefined(this.getAttribute('autocapitalize') ?? undefined)}
      autocorrect=${ifDefined(this.getAttribute('autocorrect') ?? undefined)}
      @focus=${this.#onFocus}
      @blur=${this.#onBlur}
      @compositionstart=${this.#onCompositionStart}
      @compositionend=${this.#onCompositionEnd}
      ${ref(this.#onControlRef)}
    ></textarea>`;
  }

  protected override render(): TemplateResult {
    return html`<div class="field" part="field">
      <span class="leading" part="leading"><slot name="leading"></slot></span>
      ${this.renderControl()}
      <span class="trailing" part="trailing"><slot name="trailing"></slot>${this.renderTrailing()}</span>
    </div>`;
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    // The pass-through attributes are read in `render()`: a change renders again.
    if (old !== value && (PASSTHROUGH_ATTRIBUTES as readonly string[]).includes(name)) this.requestUpdate();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('has-value', this.value !== '');
    this.setCustomState('readonly', this.readOnly);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    // The control exists after the first render; the first render sets the attributes through the ref. Set before the
    // update runs, so validity (read in `updated`) sees `min`, `max` and the like.
    const control = this.nativeControl;
    if (control) this.#applyControlAttributes(control);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncInvalid();
  }

  /** Called when the control is created: sets the extra attributes before the form value and validity are read. */
  readonly #onControlRef = (element?: Element): void => {
    if (element) this.#applyControlAttributes(element as GlassNativeControl);
  };

  #applyControlAttributes(control: GlassNativeControl): void {
    const wanted = this.controlAttributes();
    for (const name of this.#applied) if (!(name in wanted)) control.removeAttribute(name);
    this.#applied = new Set(Object.keys(wanted));
    for (const [name, value] of Object.entries(wanted)) {
      if (value === undefined || value === null) control.removeAttribute(name);
      else if (control.getAttribute(name) !== value) control.setAttribute(name, value);
    }
  }

  #selection(read: (control: HTMLInputElement | HTMLTextAreaElement) => number | null): number | null {
    const control = this.#textControl;
    if (!control) return null;
    try {
      return read(control);
    } catch {
      return null;
    }
  }

  /** The native control as an input or textarea (a select has no text selection). */
  get #textControl(): HTMLInputElement | HTMLTextAreaElement | null {
    const control = this.nativeControl;
    return control instanceof HTMLSelectElement ? null : control;
  }

  readonly #onFocus = (): void => {
    this.#focused = true;
    this.setCustomState('focused', true);
  };

  readonly #onBlur = (): void => {
    this.#focused = false;
    this.setCustomState('focused', false);
    this.#interacted = true;
    this.#syncInvalid();
  };

  readonly #onCompositionStart = (): void => {
    this.#composing = true;
  };

  readonly #onCompositionEnd = (): void => {
    this.#composing = false;
  };

  /** `setCustomValidity()` changes validity outside an update: show or clear the invalid look at once. */
  protected override validityChanged(): void {
    this.#syncInvalid();
  }

  readonly #onInvalid = (): void => {
    this.#interacted = true;
    this.#syncInvalid();
  };

  /** Invalid by validity, once the user has touched the field: it left the field, or a check or submit failed. */
  #ownInvalid(): boolean {
    const control = this.nativeControl;
    return this.#interacted && !!control && control.willValidate && !control.validity.valid;
  }

  #syncInvalid(): void {
    const control = this.nativeControl;
    const invalid = this.#ownInvalid();
    this.setCustomState('invalid', invalid);
    if (control) syncAriaInvalid(this, control, invalid);
  }

  /** True while the control has the focus. For a subclass. */
  protected get focused(): boolean {
    return this.#focused;
  }
}
