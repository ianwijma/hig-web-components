import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController, syncAriaInvalid } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { FormAssociatedMixin, type GlassFormValue, type GlassNativeControl } from '../../mixins/form-associated';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { digitEntryStyles } from './digit-entry.styles';

/** What stands for a digit that is hidden (`secure`). */
export type GlassDigitEntryMark = 'dot' | 'asterisk';

/** The number of digits when `length` is missing or not a whole number above 0: the usual length of a PIN (S26-b). */
const DEFAULT_LENGTH = 4;

/** The most cells that are drawn, so a wrong `length` cannot hang the page. */
const MAX_LENGTH = 32;

/** Scale a digit starts from when it appears, and shrinks to when it is deleted. */
const DIGIT_SCALE_FROM = 0.6;

/** The first code point (the zero) of the digit sets a keyboard or a pasted text may hold besides 0 to 9. */
const DIGIT_ZEROS = [
  0x0660, // Arabic-Indic
  0x06f0, // Extended Arabic-Indic (Persian, Urdu)
  0x0966, // Devanagari
  0xff10, // Fullwidth (Japanese and Chinese input methods)
];

/** The asterisk is drawn, like the dot: the character of a font sits high in its line, each font at another height. */
const ASTERISK = (): TemplateResult =>
  html`<svg class="asterisk" viewBox="0 0 12 12"><path d="M6 1v10M1.67 3.5l8.66 5M1.67 8.5l8.66-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path></svg>`;

/** Only the digits of a text, as 0 to 9: spaces, dashes and letters go, so "123-456" is a code too. */
function digitsOf(text: string): string {
  let digits = '';
  for (const char of text) {
    if (char >= '0' && char <= '9') digits += char;
    else {
      const code = char.codePointAt(0)!;
      const zero = DIGIT_ZEROS.find((start) => code >= start && code < start + 10);
      if (zero !== undefined) digits += String(code - zero);
    }
  }
  return digits;
}

/**
 * Entry of a code with a fixed number of digits (C2-16): a one-time code from a text message, or a PIN with `secure`. The HIG
 * calls it a digit entry view. It works in a plain `<form>` and is filled, not glass, like the text field.
 *
 * It wraps one native `<input>` that lies over a row of cells (D: Q18), not one input per digit. So the browser fills in a
 * texted code (`autocomplete="one-time-code"`), a paste fills every cell, and a screen reader meets one field with one name.
 * The cells are drawn only and hidden from assistive technology.
 *
 * Exactly one cell is active while the field has the focus. Typing fills it and moves on, typing in a filled cell replaces its
 * digit, Backspace deletes and moves back, the arrow keys, Home and End move, and a press on a cell moves to it (never past the
 * first empty one). Shift with a move key selects more digits. Digits only: other characters are dropped. The cells run from left to right in right-to-left text too, as
 * numbers do.
 *
 * `value` is the digits typed so far. A code that is not complete is invalid (`patternMismatch`), and with `required` an empty
 * one too (`valueMissing`). `change` fires as soon as the user fills the last cell, so an app can check the code right there
 * (`if (entry.checkValidity()) ...`); any other edit, also one digit corrected in a complete code, is reported on blur or Enter, as
 * on a native input. For a wrong code call
 * `setCustomValidity('Wrong code')`, and clear it on the next `input`.
 *
 * Name it with `<label for>`, `aria-label` or `aria-labelledby`, and say how many digits it takes, for example in a text that
 * `aria-describedby` points at. For a texted code, end the message with `@your-domain #123456`, so browsers fill it in on your
 * site only. The WebOTP API is the app's own choice: set `value` to the code it returns.
 *
 * @example
 * // <label for="code">Verification code</label>
 * // <glass-digit-entry id="code" name="code" length="6" required></glass-digit-entry>
 * // <glass-digit-entry aria-label="PIN" name="pin" secure autocomplete="off"></glass-digit-entry>
 *
 * @tagname glass-digit-entry
 *
 * @csspart base - The row of cells.
 * @csspart input - The wrapped native input. It lies over the cells and its own text is not drawn.
 * @csspart cell - One cell. There are `length` of them.
 * @csspart active-cell - The cell the next digit goes to, while the field has the focus. With a selection of more digits: each of them.
 * @csspart digit - The digit (or its mark, with `secure`) in a cell.
 *
 * @cssstate focused - The native input has the focus.
 * @cssstate complete - Every cell holds a digit.
 * @cssstate readonly - The control is read-only.
 * @cssstate invalid - The user touched the field (it lost focus, was completed, or a form check ran) and its value is not valid.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on.
 *
 * @attr {string} enterkeyhint - The label of the Enter key of the on-screen keyboard.
 *
 * @fires input - The user changed the digits. Native event, composed, so it reaches outside listeners itself.
 * @fires change - The user filled the last cell, or left the field after a change. Native event, dispatched on the host.
 * @fires invalid - The field failed validation during a check or a form submit. Native event, fired on the host by the browser.
 */
export class GlassDigitEntry extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-digit-entry';

  static override styles = digitEntryStyles;

  /** A digit that is typed grows into its cell (`enter`); one that is deleted fades (`exit`). Moving the active cell is not animated. */
  static motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'fade' },
  };

  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'enterkeyhint'];
  }

  /** The number of digits, and so of cells: a whole number from 1 to 32. Anything else is 4. */
  @property({ type: Number, reflect: true })
  accessor length = DEFAULT_LENGTH;

  /** Hides the digits, for a PIN. They are then not kept for session restore either, like a password. */
  @property({ type: Boolean, reflect: true })
  accessor secure = false;

  /** What a `secure` digit looks like: `dot` (default), as in an iPhone passcode, or `asterisk`, as in Apple's digit entry on Apple TV. */
  @property({ attribute: 'secure-mark', reflect: true })
  accessor secureMark: GlassDigitEntryMark = 'dot';

  /** The field must be filled in for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The user cannot change the digits. A read-only field is left out of validation. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' })
  accessor readOnly = false;

  /** What the browser may fill in. Empty means `one-time-code`; use `off` or `current-password` for a PIN. */
  @property()
  accessor autocomplete = '';

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  #focused = false;
  #interacted = false;
  #composing = false;
  /** The user changed the value and no `change` was fired for it yet. */
  #pending = false;
  /** The `change` on the native input is our own. */
  #committing = false;
  /** The last key was Delete: WebKit calls a Delete of a selected digit a backward deletion. */
  #deleteKey = false;
  /** The cell under a pointer that is down: the browser's own caret placement is ignored until the click. */
  #pressed: number | null = null;
  /** The selected digits, as in the native input: one digit in a filled cell, a caret in an empty one. */
  #start = 0;
  #end = 0;
  /** The cell a Shift selection started in, or `null` without one, and the cell it was moved to. */
  #anchor: number | null = null;
  #head = 0;
  /** The value the cells last showed, or `null` before the first render. */
  #shown: string | null = null;
  /** What each cell last held, so a deleted digit can fade out. */
  #last: string[] = [];

  constructor() {
    super();
    // The controllers register themselves with the host.
    new GlassLabelController(this, () => this.nativeControl, { ownInvalid: () => this.#ownInvalid() });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // A failed check or a submit fires `invalid` on the host: from then on the field shows it, like `:user-invalid`.
    this.addEventListener('invalid', () => this.#touch());
    // The same digit typed again changes no value but does move the active cell (see `#onInput`).
    this.addEventListener('input', () => this.requestUpdate());
  }

  /** The wrapped native input, or `null` before the first render. */
  protected override get nativeControl(): HTMLInputElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('.control') ?? null;
  }

  /** The number of cells: `length`, made valid. */
  get #cells(): number {
    const length = this.length;
    return Number.isInteger(length) && length > 0 ? Math.min(length, MAX_LENGTH) : DEFAULT_LENGTH;
  }

  /** Digits only, and no more than there are cells. */
  protected override sanitizeValue(raw: string): string {
    return digitsOf(raw).slice(0, this.#cells);
  }

  /** A PIN is not saved for session restore (a native password field is not restored either). */
  protected override formState(): GlassFormValue {
    return this.secure ? null : this.value;
  }

  /** A restore does not bring a PIN back. Autofill (`autocomplete` mode) still sets it. */
  override formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (this.secure && mode === 'restore') return;
    super.formStateRestoreCallback(state, mode);
  }

  /** Called by the browser on `form.reset()`: back to the default value, and the field is untouched again. */
  override formResetCallback(): void {
    this.#interacted = false;
    this.#pending = false;
    super.formResetCallback();
    if (this.#focused) this.#activate(this.value.length);
    this.#syncInvalid();
  }

  /** `setCustomValidity()` changes validity outside an update: show or clear the invalid look at once. */
  protected override validityChanged(): void {
    this.#syncInvalid();
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    // Read in `render()`: a change renders again.
    if (name === 'enterkeyhint' && old !== value) this.requestUpdate();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('complete', this.value.length === this.#cells);
    this.setCustomState('readonly', this.readOnly);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override render(): TemplateResult {
    const count = this.#cells;
    const value = this.value;
    // A cell that goes takes its last digit with it: one that comes back is empty.
    if (this.#last.length > count) this.#last.length = count;
    return html`<div class="base" part="base">
      ${Array.from({ length: count }, (_, index) => this.#renderCell(index, value))}
      <input
        class="control"
        part="input"
        type=${this.secure ? 'password' : 'text'}
        inputmode="numeric"
        pattern=${`[0-9]{${count}}`}
        autocomplete=${this.autocomplete || 'one-time-code'}
        enterkeyhint=${ifDefined(this.getAttribute('enterkeyhint') ?? undefined)}
        spellcheck="false"
        ?required=${this.required}
        ?readonly=${this.readOnly}
        ?disabled=${this.formDisabled}
        @focus=${this.#onFocus}
        @blur=${this.#onBlur}
        @keydown=${this.#onKeydown}
        @beforeinput=${this.#onBeforeInput}
        @input=${this.#onInput}
        @change=${this.#onChange}
        @paste=${this.#onPaste}
        @compositionstart=${this.#onCompositionStart}
        @compositionend=${this.#onCompositionEnd}
        @select=${this.#onSelection}
        @selectionchange=${this.#onSelection}
        @pointerdown=${this.#onPointerdown}
        @click=${this.#onClick}
      />
    </div>`;
  }

  #renderCell(index: number, value: string): TemplateResult {
    const digit = value[index];
    if (digit !== undefined) this.#last[index] = digit;
    const selected = this.#focused && index >= this.#start && index < Math.max(this.#end, this.#start + 1);
    // A deleted digit stays in its cell while it fades out.
    const text = digit ?? this.#last[index] ?? '';
    const hidden = this.secure && text !== '';
    const dot = hidden && this.secureMark !== 'asterisk';
    return html`<span
      class="cell"
      part=${selected ? 'cell active-cell' : 'cell'}
      aria-hidden="true"
      ?data-active=${selected}
      ?data-filled=${digit !== undefined}
      ><span class=${dot ? 'digit dot' : 'digit'} part="digit">${hidden ? (dot ? nothing : ASTERISK()) : text}</span></span
    >`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncInvalid();
    this.#animate();
  }

  /** Digits that came grow in, digits that went fade out. The first render shows them at once. */
  #animate(): void {
    const value = this.value;
    const before = this.#shown;
    this.#shown = value;
    if (before === null || before.length === value.length) return;
    const digits = this.renderRoot.querySelectorAll<HTMLElement>('.digit');
    for (let index = Math.min(before.length, value.length); index < Math.max(before.length, value.length); index++) {
      const target = digits[index];
      if (!target) continue;
      if (index < value.length) {
        void this.#motion.run('enter', { opacity: 1, scale: 1 }, { target, from: { opacity: 0, scale: DIGIT_SCALE_FROM } });
      } else {
        void this.#motion.run('exit', { opacity: 0, scale: DIGIT_SCALE_FROM }, { target });
      }
    }
  }

  // The active cell

  /**
   * Makes a cell the active one: its digit is selected, so typing replaces it, or the caret stands in it when it is empty. Never
   * past the first empty cell. It reads the native input, which is ahead of `value` while an `input` event is under way.
   */
  #activate(index: number): void {
    this.#mark(...this.#select(index));
  }

  /** Moves the selection of the native input to a cell and returns it. */
  #select(index: number): [start: number, end: number] {
    const control = this.nativeControl;
    if (!control) return [0, 0];
    const filled = control.value.length;
    const start = Math.max(0, Math.min(index, filled, this.#cells - 1));
    const end = Math.min(start + 1, filled);
    if (control.selectionStart !== start || control.selectionEnd !== end) control.setSelectionRange(start, end);
    return [start, end];
  }

  #mark(start: number, end: number): void {
    this.#anchor = null;
    if (this.#start === start && this.#end === end) return;
    this.#start = start;
    this.#end = end;
    this.requestUpdate();
  }

  /** The cell under a point of the page. The gaps belong to the nearest cell. */
  #cellAt(clientX: number): number {
    const cells = [...this.renderRoot.querySelectorAll('.cell')].map((cell) => cell.getBoundingClientRect());
    const index = cells.findIndex((box, at) => {
      const next = cells[at + 1];
      return !next || clientX < (box.right + next.left) / 2;
    });
    return Math.max(0, index);
  }

  /** The selection moved without our keys: a selection command, a cursor gesture of the on-screen keyboard, a script. */
  readonly #onSelection = (): void => {
    const control = this.nativeControl;
    if (!control || !this.#focused || this.#composing || this.#pressed !== null) return;
    const start = control.selectionStart ?? 0;
    const end = control.selectionEnd ?? 0;
    // Our own move, reported back.
    if (start === this.#start && end === this.#end) return;
    // Several digits stay selected (Select All): typing or Backspace replaces them all.
    if (end - start > 1) this.#mark(start, end);
    else this.#activate(start);
  };

  readonly #onFocus = (): void => {
    this.#focused = true;
    this.setCustomState('focused', true);
    this.#activate(this.#pressed ?? this.value.length);
    this.requestUpdate();
    // Tab selects the whole text of an input after this event; typing would then wipe the digits that are there.
    setTimeout(() => {
      if (this.#focused && this.#pressed === null && this.#end - this.#start > 1) this.#activate(this.value.length);
      else if (this.#focused && this.#pressed === null) this.#activate(this.#start);
    });
  };

  readonly #onBlur = (): void => {
    this.#focused = false;
    this.setCustomState('focused', false);
    this.#commit();
    this.#touch();
    this.requestUpdate();
  };

  readonly #onPointerdown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.#pressed = this.#cellAt(event.clientX);
    const release = (): void => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      // After the click, which has its own say. A press that ends elsewhere has no click.
      setTimeout(() => {
        const index = this.#pressed;
        this.#pressed = null;
        if (index !== null && this.#focused) this.#activate(index);
      });
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  };

  readonly #onClick = (event: MouseEvent): void => {
    this.#pressed = null;
    // A click without a pointer (assistive technology) has no place: the active cell stays.
    if (event.detail > 0) this.#activate(this.#cellAt(event.clientX));
  };

  readonly #onKeydown = (event: KeyboardEvent): void => {
    this.#deleteKey = event.key === 'Delete';
    if (this.#composing || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Enter') this.#commit();
    const filled = this.nativeControl?.value.length ?? 0;
    if (event.shiftKey) {
      this.#extend(event, filled);
      return;
    }
    const several = this.#end - this.#start > 1;
    let next: number;
    // Physical keys: the cells run from left to right in every text direction.
    if (event.key === 'ArrowLeft') next = several ? this.#start : this.#start - 1;
    else if (event.key === 'ArrowRight') next = several ? this.#end - 1 : this.#start + 1;
    else if (event.key === 'Home' || event.key === 'ArrowUp') next = 0;
    else if (event.key === 'End' || event.key === 'ArrowDown') next = filled;
    else return;
    event.preventDefault();
    this.#activate(next);
  };

  /**
   * Shift with an arrow, Home or End selects from the cell where it started. The browser cannot do it here: it sees the selected digit
   * of the active cell as a selection of its own, and would grow or shrink that at its end only.
   */
  #extend(event: KeyboardEvent, filled: number): void {
    const anchor = this.#anchor ?? this.#start;
    const head = this.#anchor === null ? this.#start : this.#head;
    // The last digit, or the empty cell when it started there: from it there is nothing to select at the end.
    const last = Math.max(anchor, filled - 1);
    let next: number;
    if (event.key === 'ArrowLeft') next = head - 1;
    else if (event.key === 'ArrowRight') next = head + 1;
    else if (event.key === 'Home' || event.key === 'ArrowUp') next = 0;
    else if (event.key === 'End' || event.key === 'ArrowDown') next = last;
    else return;
    event.preventDefault();
    if (filled === 0) return;
    next = Math.max(0, Math.min(next, last));
    const start = Math.min(anchor, next);
    const end = Math.min(Math.max(anchor, next) + 1, filled);
    this.nativeControl?.setSelectionRange(start, end);
    this.#mark(start, end);
    this.#anchor = anchor;
    this.#head = next;
  }

  // Editing

  /** A letter or a sign never gets in, so nothing changes and no `input` fires. */
  readonly #onBeforeInput = (event: InputEvent): void => {
    if (event.isComposing || !event.inputType.startsWith('insert') || !event.data) return;
    if (digitsOf(event.data) === '') event.preventDefault();
  };

  /**
   * Runs on the native input, before the form mixin reads the value and before outside listeners: cleans the text up and moves
   * the active cell.
   */
  readonly #onInput = (event: Event): void => {
    const control = event.target as HTMLInputElement;
    // The text of an input method is not a value yet. `compositionend` takes it over.
    if (this.#composing) {
      event.stopImmediatePropagation();
      return;
    }
    const { inputType = '', data = null } = event as InputEvent;
    const count = this.#cells;
    const given = digitsOf(data ?? '');
    const deletedAt = this.#start;
    const raw = control.value;
    // The whole code at once (autofill, the suggestion of a keyboard) replaces what was there, wherever the caret stood.
    const next = given.length >= count ? given.slice(0, count) : this.sanitizeValue(raw);
    let index = given.length >= count ? count : digitsOf(raw.slice(0, control.selectionStart ?? raw.length)).length;
    // Backspace goes back a cell. After the last digit it is there already: its cell is empty now.
    if (inputType === 'deleteContentBackward' && !this.#deleteKey && index === deletedAt && index < next.length) index--;
    if (control.value !== next) control.value = next;
    if (next !== this.value) {
      this.#pending = true;
      // The code became complete, or a whole new one came in at once: a `change` once this event has reached everyone, not only when the
      // focus leaves. A digit that is corrected in a complete code waits for blur or Enter: the user may have more to correct.
      if (next.length === count && (this.value.length < count || given.length >= count)) setTimeout(() => this.#commit());
    }
    const [start, end] = this.#select(index);
    // No render from here: for a key of the user it would run before the form mixin's own listener, while `value` is still the
    // old one, and write that back into the input. The host listener below renders once the mixin has read the value.
    this.#anchor = null;
    this.#start = start;
    this.#end = end;
  };

  /** A paste fills the cells from the active one on; a whole code fills them all. */
  readonly #onPaste = (event: ClipboardEvent): void => {
    event.preventDefault();
    const control = this.nativeControl;
    const digits = digitsOf(event.clipboardData?.getData('text') ?? '');
    if (!control || digits === '' || this.readOnly) return;
    const several = this.#end - this.#start > 1;
    const start = digits.length >= this.#cells ? 0 : this.#start;
    const rest = several ? this.#end : start + digits.length;
    const old = control.value;
    control.value = this.sanitizeValue(old.slice(0, start) + digits + old.slice(rest));
    const caret = Math.min(start + digits.length, control.value.length);
    control.setSelectionRange(caret, caret);
    // What the browser would have fired. `#onInput` and the form mixin take it from here.
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: digits }));
  };

  readonly #onCompositionStart = (): void => {
    this.#composing = true;
  };

  readonly #onCompositionEnd = (): void => {
    this.#composing = false;
    const control = this.nativeControl;
    if (!control) return;
    if (this.sanitizeValue(control.value) !== this.value) {
      control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertCompositionText' }));
    } else {
      control.value = this.value;
      this.#activate(this.#start);
    }
  };

  // Committing: one `change` per committed value

  /** Fires `change` when the user changed the value since the last one. The form mixin dispatches it on the host. */
  #commit(): void {
    const control = this.nativeControl;
    if (!this.#pending || !control) return;
    this.#pending = false;
    this.#committing = true;
    control.dispatchEvent(new Event('change', { bubbles: true }));
    this.#committing = false;
    if (this.value.length === this.#cells) this.#touch();
  }

  /**
   * The browser's own `change` is replaced by ours: engines differ on when it fires after a script wrote the value, and it would
   * repeat the one of a completed code.
   */
  readonly #onChange = (event: Event): void => {
    if (this.#committing) return;
    event.stopImmediatePropagation();
    const control = event.target as HTMLInputElement;
    // An autofill that fires `change` only.
    const next = this.sanitizeValue(control.value);
    if (control.value !== next) control.value = next;
    if (next !== this.value) this.#pending = true;
    this.#commit();
  };

  // Validity look, as in the text inputs: only after the user touched the field

  #touch(): void {
    this.#interacted = true;
    this.#syncInvalid();
  }

  #ownInvalid(): boolean {
    const control: GlassNativeControl | null = this.nativeControl;
    return this.#interacted && !!control && control.willValidate && !control.validity.valid;
  }

  #syncInvalid(): void {
    const invalid = this.#ownInvalid();
    this.setCustomState('invalid', invalid);
    const control = this.nativeControl;
    if (control) syncAriaInvalid(this, control, invalid);
  }
}
