import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassTextInputBase } from '../../bases/text-input-base';
import { devWarn } from '../../config/dev';
import { tablerCircleXFilled, tablerSearch } from '../../icons/tabler.generated';
import { isComposing, navigationAction } from '../../interaction/key-map';
import { resolveDirection } from '../../locale/resolve';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { searchFieldStyles } from './search-field.styles';

/**
 * A search field (C2-04): a single-line text field for a query, with a magnifying glass, a capsule shape and a clear
 * button. It wraps a native `<input type="search" enterkeyhint="search">` and is filled, not glass, like the text field
 * (see {@link GlassTextInputBase} for the shared attributes, states, parts and form behaviour). Autofill is off by default.
 * It works in a plain `<form>`; the value is the text of the query. Name it with `aria-label`, `aria-labelledby` or a
 * `<label for>`; the native input has the `searchbox` role. The field is a control, not a landmark: the app (or the search
 * bar) puts it in a `<search>` element when it needs one.
 *
 * **Clear (S25-e).** While the field has a value and is neither disabled nor read-only, a clear button shows on the
 * inline-end. It is a real `<button>` in the tab order: it empties the field, fires native `input`
 * (`deleteContentBackward`) then `change`, and puts the focus back in the input. Esc does the same from the input, the
 * same in every browser (the native Esc and the native cancel button of `type="search"` are not used), and is not passed on
 * to a dialog around the field. With nothing to clear, Esc is left alone. The button has no English name: set
 * `clear-label` (a development build warns once when it shows without one). There is no Cancel text button (S38 owns the
 * search bar).
 *
 * **Tokens (S25-f).** The app adds `<glass-chip slot="token" removable>` children; they sit before the text. The user
 * removes one with the remove button of the chip or from the keyboard. The chip only fires `glass-remove` (bubbling, not
 * cancelable); the field always takes the chip out of the DOM and fires a native `input` on the host. The app learns which
 * token went from the bubbling `glass-remove`. The tokens are not part of the form value, which is the text only; the app reads them from its own light DOM.
 * The field is one Tab stop: the tokens are left out of the tab order (`tabindex="-1"` is set on them). The arrow keys
 * reach them: ArrowLeft at the start of the text (ArrowRight in right-to-left text) goes to the last token, and the arrows
 * walk between tokens and back into the input. Backspace at the start of the text, with nothing selected, also goes to the
 * last token. Backspace or Delete on a token removes it, and the focus goes to the previous token, or back to the input.
 *
 * @example
 * // <glass-search-field name="q" aria-label="Search" placeholder="Search" clear-label="Clear search"></glass-search-field>
 * // <glass-search-field aria-label="Search" clear-label="Clear search"><glass-chip slot="token" removable>Swift</glass-chip></glass-search-field>
 *
 * @tagname glass-search-field
 *
 * @slot token - A `glass-chip removable` that is a search token. It sits before the text.
 *
 * @csspart search-icon - The magnifying glass.
 * @csspart tokens - The wrapper of the token slot.
 * @csspart clear-button - The clear button.
 * @csspart clear-icon - The icon in the clear button.
 *
 * @cssstate has-tokens - The field has at least one token.
 */
export class GlassSearchField extends GlassTextInputBase {
  static tagName = 'glass-search-field';

  /** @internal The elements the template uses. `define(GlassSearchField)` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassTextInputBase.styles, searchFieldStyles];

  /** Accessible name of the clear button. A development build warns once when the button shows without one. */
  @property({ attribute: 'clear-label' })
  accessor clearLabel = '';

  #warnedLabel = false;

  constructor() {
    super();
    this.addEventListener('keydown', this.#onKeyDown);
    this.addEventListener('glass-remove', this.#onRemove);
    // Capture: a disabled or read-only field stops the request before the app (or the chip's own listeners) hears it.
    this.addEventListener('glass-remove', this.#blockRemove, { capture: true });
  }

  protected override get defaultAutocomplete(): string {
    return 'off';
  }

  /** True while the clear button shows. */
  get #clearShown(): boolean {
    return this.value !== '' && !this.formDisabled && !this.readOnly;
  }

  /** The tokens: the `token` slot children of the host. */
  get #tokens(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(':scope > [slot="token"]')];
  }

  protected override renderControl(): TemplateResult {
    return this.renderInput('search');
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

  protected override render(): TemplateResult {
    return html`<div class="field" part="field" @click=${this.#onFieldClick}>
      <span class="leading" part="leading"
        ><glass-tabler-icon class="search-icon" part="search-icon" .icon=${tablerSearch}></glass-tabler-icon
        ><slot name="leading"></slot
      ></span>
      <span class="tokens" part="tokens"><slot name="token" @slotchange=${this.#onTokenSlot}></slot></span>
      ${this.renderControl()}
      <span class="trailing" part="trailing"><slot name="trailing"></slot>${this.renderTrailing()}</span>
    </div>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The Enter key of the on-screen keyboard says "search" unless the author chose another label. Set after the render,
    // because the render drops the attribute while the host has none.
    const control = this.nativeControl;
    if (control && !this.hasAttribute('enterkeyhint')) control.setAttribute('enterkeyhint', 'search');
    if (!this.#warnedLabel && this.#clearShown && this.clearLabel === '') {
      this.#warnedLabel = true;
      devWarn('<glass-search-field> shows a clear button without a name. Set clear-label="..." (for example "Clear search").');
    }
  }

  /** A press on the button must not take the focus from the input: it would end a composition and flash the focus ring. */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  /** Empties the field the way the user would: the control changes, then it fires native `input` and `change`. Returns true when it did. */
  #empty(): boolean {
    const control = this.nativeControl as HTMLInputElement | null;
    if (!control || this.composing || control.value === '') return false;
    control.value = '';
    // `deleteContentBackward`: Chromium drops `deleteContent` and leaves `inputType` empty.
    control.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  readonly #clear = (): void => {
    if (this.#empty()) this.nativeControl?.focus();
  };

  /** A click on the empty part of the box (the glass, the gaps) puts the focus in the input. */
  readonly #onFieldClick = (event: MouseEvent): void => {
    if (this.formDisabled) return;
    const path = event.composedPath();
    if (path.some((node) => node instanceof HTMLButtonElement || (node instanceof HTMLElement && node.slot === 'token'))) return;
    this.nativeControl?.focus();
  };

  /** The tokens take no Tab stop: the field is one. Programmatic focus (arrow keys) still reaches them. */
  readonly #onTokenSlot = (): void => {
    const tokens = this.#tokens;
    for (const token of tokens) token.tabIndex = -1;
    this.setCustomState('has-tokens', tokens.length > 0);
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    // An app that handled the key (preventDefault) stops the built-in clear and token focus.
    if (event.defaultPrevented || isComposing(event)) return;
    const path = event.composedPath();
    const control = this.nativeControl;
    if (control && path[0] === control) this.#onInputKey(event, control as HTMLInputElement);
    else {
      const token = this.#tokens.find((candidate) => path.includes(candidate));
      if (token) this.#onTokenKey(event, token);
    }
  };

  #onInputKey(event: KeyboardEvent, control: HTMLInputElement): void {
    if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      if (this.formDisabled || this.readOnly || control.value === '') return;
      // Native Esc clears `type="search"` in some engines only, and without `change`: ours is the one clear.
      event.preventDefault();
      event.stopPropagation();
      this.#empty();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const tokens = this.#tokens;
    if (tokens.length === 0 || control.selectionStart !== 0 || control.selectionEnd !== 0) return;
    const back =
      event.key === 'Backspace' ||
      ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && navigationAction(event, 'horizontal', resolveDirection(this)) === 'previous');
    if (!back) return;
    event.preventDefault();
    tokens[tokens.length - 1]!.focus();
  }

  #onTokenKey(event: KeyboardEvent, token: HTMLElement): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const action = navigationAction(event, 'horizontal', resolveDirection(this));
    const tokens = this.#tokens;
    const index = tokens.indexOf(token);
    event.preventDefault();
    if (action === 'previous') tokens[Math.max(0, index - 1)]!.focus();
    else if (index < tokens.length - 1) tokens[index + 1]!.focus();
    else this.#focusInput();
  }

  /** The focus goes back to the input, with the caret before the text. */
  #focusInput(): void {
    const control = this.nativeControl as HTMLInputElement | null;
    control?.focus();
    control?.setSelectionRange(0, 0);
  }

  /** Tokens cannot be removed while the field is disabled or read-only: the request goes no further, so the app never sees it. */
  readonly #blockRemove = (event: Event): void => {
    if (!this.formDisabled && !this.readOnly) return;
    if (!this.#tokens.some((token) => event.composedPath().includes(token))) return;
    event.stopPropagation();
  };

  /** A token asked to be removed (its button, or Delete or Backspace on it): the field takes it out. The chip event is not cancelable. */
  readonly #onRemove = (event: Event): void => {
    const token = this.#tokens.find((candidate) => event.composedPath().includes(candidate));
    if (!token || this.formDisabled || this.readOnly) return;
    const tokens = this.#tokens;
    const hadFocus = token.matches(':focus-within');
    const previous = tokens[tokens.indexOf(token) - 1];
    token.remove();
    if (hadFocus) {
      if (previous) previous.focus();
      else this.#focusInput();
    }
    // `deleteContentBackward`: Chromium drops `deleteContent` and leaves `inputType` empty.
    this.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true, composed: true }));
  };
}
