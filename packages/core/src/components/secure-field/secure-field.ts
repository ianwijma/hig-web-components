import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassTextInputBase } from '../../bases/text-input-base';
import { devWarn } from '../../config/dev';
import type { GlassFormValue } from '../../mixins/form-associated';
import { tablerEye, tablerEyeOff } from '../../icons/tabler.generated';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';

/** When the reveal button shows. */
export type GlassSecureFieldRevealButton = 'auto' | 'never';

/**
 * A single-line password field that works in a plain `<form>` (C1-12). It wraps a native `<input type="password">` and is
 * filled, not glass, like the text field. It is its own tag (decision P14), not a `type` of the text field.
 *
 * `autocomplete` is `current-password` unless the author set one (use `new-password` on a sign-up form).
 *
 * While the field has a value and is not disabled, a reveal button shows on the inline-end. It is a real `<button>` with
 * `aria-pressed` in the tab order: it switches the input between `password` and `text`, and keeps the value, the caret and
 * the focus. It has no English name: set `reveal-label` (a development build warns once when it shows without one).
 * `reveal-button="never"` turns it off. The `reveal` attribute is on while the text is shown, and it can be set from
 * outside; a form reset hides the text again. There is no clear button.
 *
 * The value, form reset and restore, `required`, `minlength`, `maxlength`, `pattern`, autofill and IME input work like a
 * native input. Name the field with `aria-label`, `aria-labelledby` or a `<label for>`. See {@link GlassTextInputBase} for the
 * shared attributes, states and parts.
 *
 * @example
 * // <label for="p">Password</label>
 * // <glass-secure-field id="p" name="password" reveal-label="Show password"></glass-secure-field>
 *
 * @tagname glass-secure-field
 *
 * @csspart reveal-button - The reveal button.
 * @csspart reveal-icon - The icon in the reveal button.
 */
export class GlassSecureField extends GlassTextInputBase {
  static tagName = 'glass-secure-field';

  /** @internal The elements the template uses. `define(GlassSecureField)` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon];

  /** The text is shown instead of dots. Reflects, and a form reset turns it off. */
  @property({ type: Boolean, reflect: true })
  accessor reveal = false;

  /** `auto` (default) shows the reveal button while the field has a value and is not disabled; `never` never shows it. */
  @property({ attribute: 'reveal-button', reflect: true })
  accessor revealButton: GlassSecureFieldRevealButton = 'auto';

  /** Accessible name of the reveal button. A development build warns once when the button shows without one. */
  @property({ attribute: 'reveal-label' })
  accessor revealLabel = '';

  #warnedLabel = false;

  /** True while the reveal button shows. */
  get #revealShown(): boolean {
    return this.revealButton !== 'never' && this.value !== '' && !this.formDisabled;
  }

  protected override get defaultAutocomplete(): string {
    return 'current-password';
  }

  protected override renderControl(): TemplateResult {
    return this.renderInput(this.reveal ? 'text' : 'password');
  }

  protected override renderTrailing(): TemplateResult | typeof nothing {
    return html`<button
      type="button"
      class="accessory reveal"
      part="reveal-button"
      aria-label=${ifDefined(this.revealLabel || undefined)}
      aria-pressed=${this.reveal ? 'true' : 'false'}
      ?hidden=${!this.#revealShown}
      @mousedown=${this.#keepFocus}
      @click=${this.#toggle}
    >
      <glass-tabler-icon part="reveal-icon" .icon=${this.reveal ? tablerEyeOff : tablerEye}></glass-tabler-icon>
    </button>`;
  }

  /** Called by the browser on `form.reset()`: the value goes back to the default and the text is hidden again. */
  override formResetCallback(): void {
    this.reveal = false;
    super.formResetCallback();
  }

  /** The password is not saved for session restore (a native password field is not restored either). */
  protected override formState(): GlassFormValue {
    return null;
  }

  /** A restore does not bring the password back. Autofill (`autocomplete` mode) still sets it. */
  override formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (mode === 'restore') return;
    super.formStateRestoreCallback(state, mode);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.#warnedLabel && this.#revealShown && this.revealLabel === '') {
      this.#warnedLabel = true;
      devWarn('<glass-secure-field> shows a reveal button without a name. Set reveal-label="..." (for example "Show password"), or reveal-button="never".');
    }
  }

  /** A press on the button must not take the focus from the input: it would end a composition and flash the focus ring. */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  /** Switches between dots and text. The native control keeps its value, and the browser keeps the caret when `type` changes. */
  readonly #toggle = (): void => {
    this.reveal = !this.reveal;
  };
}
