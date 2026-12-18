import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassTextInputBase } from '../../bases/text-input-base';
import { devWarn } from '../../config/dev';
import { tablerCircleXFilled } from '../../icons/tabler.generated';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';

/** The input types a text field takes (decision P16). Number and password have their own tags. */
export type GlassTextFieldType = 'text' | 'email' | 'url' | 'tel';

/** When the clear button shows. */
export type GlassTextFieldClearButton = 'auto' | 'never';

const TYPES: readonly GlassTextFieldType[] = ['text', 'email', 'url', 'tel'];

/**
 * A single-line text field that works in a plain `<form>` (C1-11). It wraps a native `<input>` and is filled, not glass:
 * an iOS capsule field or a macOS 24 pt field, with the Apple focus ring when the `focusRing` setting asks for it.
 *
 * The `type` attribute is `text` (default), `email`, `url` or `tel`; any other value is used as `text` and warns in a
 * development build. The native control validates it (`typeMismatch` for a bad email or URL). The number and password
 * fields are their own tags.
 *
 * While the field has a value and is neither disabled nor read-only, a clear button shows on the inline-end. It is a real
 * `<button>` in the tab order: it empties the field, fires native `input` (`deleteContentBackward`) then `change`, and puts the focus
 * back in the input. It has no English name: set `clear-label` (a development build warns once when it shows without one).
 * `clear-button="never"` turns it off.
 *
 * The value, form reset and restore, `required`, `minlength`, `maxlength`, `pattern`, autofill (`autocomplete`) and IME
 * input work like a native input. Name the field with `aria-label`, `aria-labelledby` or a `<label for>`. See
 * {@link GlassTextInputBase} for the shared attributes, states and parts.
 *
 * @example
 * // <label for="e">Email</label>
 * // <glass-text-field id="e" name="email" type="email" placeholder="name@example.com" clear-label="Clear text"></glass-text-field>
 *
 * @tagname glass-text-field
 *
 * @csspart clear-button - The clear button.
 * @csspart clear-icon - The icon in the clear button.
 */
export class GlassTextField extends GlassTextInputBase {
  static tagName = 'glass-text-field';

  /** @internal The elements the template uses. `define(GlassTextField)` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon];

  /** The kind of input: `text` (default), `email`, `url` or `tel`. Another value is used as `text`. */
  @property({ reflect: true })
  accessor type: GlassTextFieldType = 'text';

  /** `auto` (default) shows the clear button while the field has a value and can be changed; `never` never shows it. */
  @property({ attribute: 'clear-button', reflect: true })
  accessor clearButton: GlassTextFieldClearButton = 'auto';

  /** Accessible name of the clear button. A development build warns once when the button shows without one. */
  @property({ attribute: 'clear-label' })
  accessor clearLabel = '';

  #warnedLabel = false;

  /** The type that is used: an unknown `type` is `text`. */
  get #type(): GlassTextFieldType {
    return TYPES.includes(this.type) ? this.type : 'text';
  }

  /** True while the clear button shows. */
  get #clearShown(): boolean {
    return this.clearButton !== 'never' && this.value !== '' && !this.formDisabled && !this.readOnly;
  }

  protected override renderControl(): TemplateResult {
    return this.renderInput(this.#type);
  }

  protected override renderTrailing(): TemplateResult | typeof nothing {
    return html`<button
      type="button"
      class="accessory clear"
      part="clear-button"
      aria-label=${ifDefined(this.clearLabel || undefined)}
      ?hidden=${!this.#clearShown}
      @mousedown=${this.#keepFocus}
      @click=${this.#clear}
    >
      <glass-tabler-icon part="clear-icon" .icon=${tablerCircleXFilled}></glass-tabler-icon>
    </button>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // `removeAttribute('type')` sets `null`: that is "no type", the default, not a wrong one.
    if (changed.has('type') && (this.type as string | null) !== null && !TYPES.includes(this.type)) {
      devWarn(`Invalid type "${this.type}" on <glass-text-field>. It is used as "text". Use text, email, url or tel (number and password have their own tags).`);
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.#warnedLabel && this.#clearShown && this.clearLabel === '') {
      this.#warnedLabel = true;
      devWarn('<glass-text-field> shows a clear button without a name. Set clear-label="..." (for example "Clear text"), or clear-button="never".');
    }
  }

  /** A press on the button must not take the focus from the input: it would end a composition and flash the focus ring. */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  /** Empties the field the way the user would: the control changes, then it fires native `input` and `change`. */
  readonly #clear = (): void => {
    const control = this.nativeControl as HTMLInputElement | null;
    if (!control || this.composing || control.value === '') return;
    control.value = '';
    // `deleteContentBackward`: Chromium drops `deleteContent` and leaves `inputType` empty.
    control.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    control.focus();
  };
}
