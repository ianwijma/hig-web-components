import { html, type CSSResultGroup, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { setAria } from '../../a11y/aria';
import { GlassLabelController, syncAriaInvalid } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { textInputStyles } from '../../bases/text-input-base.styles';
import { GlassElement } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { isComposing, navigationAction } from '../../interaction/key-map';
import { SuggestionListController, suggestionListStyles, type GlassSuggestion, type GlassSuggestionFilter } from '../../interaction/suggestion-list';
import { resolveDirection } from '../../locale/resolve';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { GlassChip } from '../chip/chip';
import { tokenFieldStyles } from './token-field.styles';

/** How the suggestions are filtered: by the typed prefix (default), or not at all. */
export type GlassTokenFieldFilter = GlassSuggestionFilter;

/** The tokens of a comma separated list: trimmed, without empty ones. */
function parseTokens(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((token) => token.trim())
    .filter((token) => token !== '');
}

let probe: HTMLInputElement | undefined;

/** The message of the browser (in the language of the page) for a required control with no value. */
function missingMessage(): string {
  if (typeof document === 'undefined') return 'Required';
  probe ??= Object.assign(document.createElement('input'), { required: true });
  return probe.validationMessage || 'Required';
}

/**
 * A token field (C2-15): a text field that turns what the user enters into tokens (chips) that sit before the text and wrap
 * to more lines, like NSTokenField. It is custom because no native control makes tokens: it is a `FormAssociatedMixin` element
 * with an inner `<input>` and `glass-chip` tokens in its shadow root (Q18). It is filled, not glass, like the text field.
 *
 * **Tokens.** The `tokens` property is the list (`string[]`). The `value` attribute holds the default tokens, comma
 * separated (`value="Swift, Design"`); `value` is the same list as text. A form reset goes back to them; the browser
 * restores the tokens (as the form state) after a back navigation.
 *
 * **Form value (S25-a).** One form entry per token under `name`, like `<select multiple>` (`new FormData(form).getAll('tags')`).
 * The text that is still in the input is not submitted. `required` is invalid while there are no tokens. Nothing is sent without
 * a `name`.
 *
 * **Making tokens.** Enter or a comma turns the trimmed text into a token (an empty text does nothing). Pasting text with commas
 * makes several tokens. When the field loses the focus, the text that is left becomes a token, as in NSTokenField. Enter on
 * an active suggestion accepts that suggestion as a token.
 *
 * **Suggestions (S25-d).** `<option>` children are the suggestions, as in the combo box, filtered by the typed prefix
 * (`filter="prefix"`, default) or not (`filter="none"`). Their label becomes the token. Children are not drawn in the page.
 *
 * **Removing tokens.** The remove button of a token (its pointer click), or Backspace or Delete on a focused token. Backspace
 * at the start of the text with nothing selected, and the ArrowLeft key there (ArrowRight in right-to-left text), go to the last
 * token; the arrows walk between tokens and back into the input. After a removal the focus goes to the previous token, or
 * back to the input. The field is one Tab stop: the tokens have `tabindex="-1"`.
 *
 * Every token that the user adds or removes fires native `input` then `change` on the host. The `input` and `change` of the
 * text that the user types are not passed on: they are no change of the value. The `glass-remove` of a token chip is handled
 * inside and does not leave the shadow root.
 *
 * The host has `role="group"`: name it with `aria-label`, `aria-labelledby` or a `<label for>`; the name also goes to the input.
 *
 * @example
 * // <label for="t">Tags</label>
 * // <glass-token-field id="t" name="tags" value="Swift, Design" remove-label="Remove"><option>Swift</option><option>Design</option></glass-token-field>
 *
 * @tagname glass-token-field
 *
 * @cssstate focused - The input has the focus.
 * @cssstate readonly - The field is read-only.
 * @cssstate has-tokens - The field has at least one token.
 * @cssstate invalid - The user touched the field (it lost focus, or a check ran) and it is not valid.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on.
 *
 * @csspart field - The visible box: fill, ring and focus ring.
 * @csspart tokens - The wrapper of the tokens.
 * @csspart token - One token (a `glass-chip`).
 * @csspart input - The text input.
 * @csspart suggestions - The popup of the suggestions.
 * @csspart listbox - The listbox inside the popup.
 * @csspart option - One suggestion.
 *
 * @attr {string} placeholder - Hint shown while the field has no tokens and no text.
 * @attr {boolean} required - The form is invalid while there are no tokens.
 * @attr {boolean} readonly - The user cannot add or remove tokens.
 * @attr {'prefix' | 'none'} filter - How the suggestions are filtered.
 * @attr {string} remove-label - Accessible name of the remove button of a token. Default `Remove`.
 */
export class GlassTokenField extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-token-field';

  /** @internal The elements the template uses. `define(GlassTokenField)` registers them first (G26-e). */
  static dependencies = [GlassChip];

  static override styles: CSSResultGroup = [textInputStyles, suggestionListStyles, tokenFieldStyles];

  /** Hint shown while the field has no tokens and no text. */
  @property()
  accessor placeholder = '';

  /** The form is invalid while there are no tokens. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The user cannot add or remove tokens. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' })
  accessor readOnly = false;

  /** `prefix` (default) lists the suggestions that start with the typed text; `none` always lists them all. */
  @property({ reflect: true })
  accessor filter: GlassTokenFieldFilter = 'prefix';

  /** Accessible name of the remove button of a token, before its text. Default `Remove`. */
  @property({ attribute: 'remove-label' })
  accessor removeLabel = '';

  #parsed: { value: string; list: string[] } | null = null;
  #settingTokens = false;
  #focusingChip = false;
  #early: string[] | null = null;
  #custom = '';
  #interacted = false;
  #composing = false;

  readonly #preferences = new GlassPreferencesController(this);

  /** Before the list: the list names its listbox from the input, so the input has to be named first. */
  readonly #label = new GlassLabelController(this, () => this.#input, { ownInvalid: () => this.#ownInvalid() });

  readonly #list = new SuggestionListController(this, {
    input: () => this.#input,
    anchor: () => this.renderRoot?.querySelector('.field') ?? null,
    filter: () => (this.filter === 'none' ? 'none' : 'prefix'),
    enabled: () => !this.formDisabled && !this.readOnly,
    accept: (suggestion) => this.#accept(suggestion),
    clear: () => this.#clearText(),
    inputOn: 'input',
  });

  constructor() {
    super();
    setAria(this.internals, { role: 'group' });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    this.addEventListener('invalid', this.#onInvalid);
    // `tokens` set before `define()` is an own property that hides the accessor: keep it, and apply it on connect (the form
    // value is sent there, like the early `value` of the mixin).
    if (Object.hasOwn(this, 'tokens')) {
      this.#early = (this as { tokens?: string[] }).tokens ?? [];
      delete (this as { tokens?: unknown }).tokens;
    }
  }

  override connectedCallback(): void {
    if (this.#early) {
      const early = this.#early;
      this.#early = null;
      this.tokens = early;
    }
    super.connectedCallback();
  }

  /** The tokens, in order. A new array each time. Setting it replaces them and fires no event. */
  get tokens(): string[] {
    const value = this.value;
    if (this.#parsed?.value !== value) this.#parsed = { value, list: parseTokens(value) };
    return [...this.#parsed.list];
  }

  set tokens(list: string[]) {
    const clean = (list ?? []).map((token) => String(token).trim()).filter((token) => token !== '');
    const value = clean.join(',');
    // The list is the truth; `value` is only its comma joined text. The list is kept as it is (a token may hold a comma),
    // and is only parsed again when something else sets `value` (see `requestUpdate`) or the form resets.
    this.#settingTokens = true;
    try {
      this.value = value;
    } finally {
      this.#settingTokens = false;
    }
    this.#parsed = { value, list: clean };
  }

  /** A `value` set from outside is comma text: drop the kept list so the next read parses it. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    if (name === 'value' && !this.#settingTokens) this.#parsed = null;
    super.requestUpdate(name, oldValue, options);
  }

  /** Puts the focus in the text input. */
  override focus(options?: FocusOptions): void {
    this.#input?.focus(options);
  }

  get #input(): HTMLInputElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('input.control') ?? null;
  }

  get #chips(): HTMLElement[] {
    return [...((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLElement>('.tokens > *') ?? [])];
  }

  /** One entry per token under `name`. Also keeps the validity in step: the mixin calls this right after its own validity. */
  protected override formValue(): GlassFormValue {
    this.#applyValidity();
    // `name` is null after the attribute was removed.
    if (!this.name) return null;
    const data = new FormData();
    for (const token of this.tokens) data.append(this.name, token);
    return data;
  }

  protected override formState(): GlassFormValue {
    const data = new FormData();
    for (const token of this.tokens) data.append(this.name || 'token', token);
    return data;
  }

  override formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (state instanceof FormData) this.tokens = [...state.values()].filter((entry): entry is string => typeof entry === 'string');
    else super.formStateRestoreCallback(state, mode);
  }

  override formResetCallback(): void {
    this.#interacted = false;
    // The default is comma text: parse it, even when it equals the text of the tokens that were there.
    this.#parsed = null;
    super.formResetCallback();
    const input = this.#input;
    if (input) input.value = '';
    this.#syncInvalid();
  }

  override setCustomValidity(message: string): void {
    this.#custom = message;
    super.setCustomValidity(message);
  }

  protected override validityChanged(): void {
    this.#applyValidity();
    this.#syncInvalid();
  }

  /** Validity from the tokens: `required` with none is `valueMissing`, plus the custom message. The text in the input never counts. */
  #applyValidity(): void {
    const missing = this.required && !this.readOnly && !this.formDisabled && this.tokens.length === 0;
    const anchor = this.#input ?? undefined;
    if (missing || this.#custom !== '') {
      this.internals.setValidity({ valueMissing: missing, customError: this.#custom !== '' }, this.#custom || missingMessage(), anchor);
    } else {
      this.internals.setValidity({});
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('has-tokens', this.tokens.length > 0);
    this.setCustomState('readonly', this.readOnly);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#applyValidity();
    this.#syncInvalid();
  }

  protected override render(): TemplateResult {
    const tokens = this.tokens;
    return html`<div
      class="field"
      part="field"
      @click=${this.#onFieldClick}
      @focusin=${this.#onFocusIn}
      @keydown=${this.#onKeyDown}
      @glass-remove=${this.#onRemove}
    >
      <span class="tokens" part="tokens"
        >${tokens.map((token) => {
          const chip = html`<glass-chip
            part="token"
            tabindex="-1"
            ?removable=${!this.readOnly}
            ?disabled=${this.formDisabled}
            remove-label=${ifDefined(this.removeLabel || undefined)}
            >${token}</glass-chip
          >`;
          // A read-only token has no button, so the chip has nothing to focus. The wrapper is the focus target (named by
          // the token text), so the arrow keys still reach the tokens (S25-h).
          return this.readOnly && !this.formDisabled ? html`<span class="token-focus" part="token-focus" tabindex="-1">${chip}</span>` : chip;
        })}</span
      >
      <input
        class="control"
        part="input"
        type="text"
        autocomplete="off"
        placeholder=${ifDefined(tokens.length === 0 && this.placeholder ? this.placeholder : undefined)}
        ?readonly=${this.readOnly}
        ?disabled=${this.formDisabled}
        @input=${this.#onInput}
        @focus=${this.#onFocus}
        @blur=${this.#onBlur}
        @compositionstart=${this.#onCompositionStart}
        @compositionend=${this.#onCompositionEnd}
      />
      ${this.#list.render()}
    </div>`;
  }

  /** Fires what the user did to the tokens: native `input` then `change` on the host. */
  #fire(inputType: string): void {
    this.dispatchEvent(new InputEvent('input', { inputType, bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  #add(texts: string[]): void {
    const clean = texts.map((text) => text.trim()).filter((text) => text !== '');
    if (clean.length === 0) return;
    this.tokens = [...this.tokens, ...clean];
    this.#fire('insertText');
  }

  #clearText(): void {
    const input = this.#input;
    if (input) input.value = '';
  }

  /** The text of the input becomes a token. Returns true when it did. */
  #commit(): boolean {
    const input = this.#input;
    if (!input || input.value.trim() === '') return false;
    const text = input.value;
    input.value = '';
    this.#add([text]);
    return true;
  }

  #accept(suggestion: GlassSuggestion): void {
    this.#clearText();
    this.#add([suggestion.label]);
  }

  /** The `input` of the typed text stays inside. A comma (typed or pasted) closes the tokens before it. */
  readonly #onInput = (event: Event): void => {
    event.stopPropagation();
    const input = this.#input;
    if (!input || this.#composing || !input.value.includes(',')) return;
    const parts = input.value.split(',');
    const rest = parts.pop() ?? '';
    input.value = rest.trimStart();
    this.#add(parts);
  };

  readonly #onCompositionStart = (): void => {
    this.#composing = true;
  };

  readonly #onCompositionEnd = (): void => {
    this.#composing = false;
    // The composed text may hold a comma.
    this.#onInput(new Event('input'));
  };

  readonly #onFocus = (): void => {
    this.setCustomState('focused', true);
  };

  /** Leaving the field makes the text a token. Moving the focus to a token, or leaving the window, does not. */
  readonly #onBlur = (event: FocusEvent): void => {
    this.setCustomState('focused', false);
    const next = event.relatedTarget as Node | null;
    if (next && (this.renderRoot as ParentNode).contains(next)) return;
    if (typeof document !== 'undefined' && !document.hasFocus()) return;
    this.#interacted = true;
    this.#commit();
    this.#syncInvalid();
  };

  readonly #onInvalid = (): void => {
    this.#interacted = true;
    this.#syncInvalid();
  };

  /** Invalid by validity, once the user has touched the field. */
  #ownInvalid(): boolean {
    return this.#interacted && this.willValidate && !this.internals.validity.valid;
  }

  #syncInvalid(): void {
    const invalid = this.#ownInvalid();
    this.setCustomState('invalid', invalid);
    // Like the text field (S08): the input tells assistive technology that the value is not valid.
    const input = this.#input;
    if (input) syncAriaInvalid(this, input, invalid);
  }

  /**
   * The chips come before the input and have `tabindex="-1"`, so `delegatesFocus` (a click on a `<label for>`, `focus()` of
   * an ancestor) would pick the first chip. Focus that comes from outside the field goes to the input instead. Focus that
   * moves from inside (the arrow keys) is left alone.
   */
  readonly #onFocusIn = (event: FocusEvent): void => {
    const target = event.target as Node | null;
    const chips = this.#chips;
    if (!target || !chips.includes(target as HTMLElement)) return;
    const from = event.relatedTarget as Node | null;
    if (this.#focusingChip || (from && (this.renderRoot as ParentNode).contains(from))) return;
    this.#input?.focus();
  };

  /** Our own move to a token (the keys): the focus handler leaves it alone. */
  #focusChip(chip: HTMLElement): void {
    this.#focusingChip = true;
    try {
      chip.focus();
    } finally {
      this.#focusingChip = false;
    }
  }

  /** A click on the empty part of the box puts the focus in the input. */
  readonly #onFieldClick = (event: MouseEvent): void => {
    if (this.formDisabled) return;
    if (event.composedPath().some((node) => node instanceof HTMLButtonElement || (node instanceof HTMLElement && node.localName === 'glass-chip'))) return;
    this.#input?.focus();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isComposing(event) || this.formDisabled) return;
    const path = event.composedPath();
    const input = this.#input;
    if (input && path[0] === input) this.#onInputKey(event, input);
    else {
      const chip = this.#chips.find((candidate) => path.includes(candidate));
      if (chip) this.#onTokenKey(event, chip);
    }
  };

  #onInputKey(event: KeyboardEvent, input: HTMLInputElement): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    // Enter on an active suggestion was taken by the list before this runs. A read-only field makes no tokens, but the
    // arrow keys and Backspace still walk to the tokens (they are not removed there).
    if (event.key === 'Enter') {
      if (!this.readOnly && this.#commit()) event.preventDefault();
      return;
    }
    const chips = this.#chips;
    if (chips.length === 0 || input.selectionStart !== 0 || input.selectionEnd !== 0) return;
    const back =
      event.key === 'Backspace' ||
      ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && navigationAction(event, 'horizontal', resolveDirection(this)) === 'previous');
    if (!back) return;
    event.preventDefault();
    this.#focusChip(chips[chips.length - 1]!);
  }

  #onTokenKey(event: KeyboardEvent, chip: HTMLElement): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const action = navigationAction(event, 'horizontal', resolveDirection(this));
    const chips = this.#chips;
    const index = chips.indexOf(chip);
    event.preventDefault();
    if (action === 'previous') this.#focusChip(chips[Math.max(0, index - 1)]!);
    else if (index < chips.length - 1) this.#focusChip(chips[index + 1]!);
    else {
      const input = this.#input;
      input?.focus();
      input?.setSelectionRange(0, 0);
    }
  }

  /** A token chip asked to be removed (its button, or Delete or Backspace): it is handled here and goes no further. */
  readonly #onRemove = (event: Event): void => {
    event.stopPropagation();
    if (this.readOnly || this.formDisabled) return;
    const chips = this.#chips;
    const chip = chips.find((candidate) => event.composedPath().includes(candidate));
    if (!chip) return;
    const index = chips.indexOf(chip);
    const hadFocus = chip.matches(':focus-within');
    this.tokens = this.tokens.filter((_, position) => position !== index);
    this.#fire('deleteContentBackward');
    if (!hadFocus) return;
    void this.updateComplete.then(() => {
      const previous = this.#chips[index - 1];
      if (previous) this.#focusChip(previous);
      else {
        const input = this.#input;
        input?.focus();
        input?.setSelectionRange(0, 0);
      }
    });
  };
}
