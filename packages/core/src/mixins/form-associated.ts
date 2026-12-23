import type { PropertyDeclaration, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement } from '../glass-element';

/** The native control a form-associated element may wrap in its shadow root (D: Q18). */
export type GlassNativeControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** What a form value can be: the same set `ElementInternals.setFormValue` takes. */
export type GlassFormValue = string | File | FormData | null;

/**
 * Public and protected surface of {@link FormOwnerMixin}.
 *
 * This is an ambient class (it emits no code). It exists so the declaration build can
 * describe the mixin's protected members, which a class expression cannot do (TS4094).
 *
 * @attr {string} name - Name of the control in the form data. Read from the host attribute.
 * @attr {boolean} disabled - Disables the control and leaves it out of the form data.
 */
export declare abstract class GlassFormOwner extends GlassElement {
  static formAssociated: boolean;
  /** Name of the control in the form data. */
  name: string;
  /** True when the `disabled` attribute is set. A disabled `<fieldset>` is covered by {@link formDisabled}. */
  disabled: boolean;
  /** The form this control belongs to. */
  readonly form: HTMLFormElement | null;
  /** The `<label>` elements that point at this control. */
  readonly labels: NodeList;
  /** Called by the browser when the disabled state of the control or its fieldset changes. */
  formDisabledCallback(disabled: boolean): void;
  /** True when the control is disabled by its own attribute or by a disabled `<fieldset>`. Also the custom state `disabled`. */
  protected get formDisabled(): boolean;
}

/** The mixin result of {@link FormOwnerMixin}: the base class plus the form owner surface. */
export type FormOwnerConstructor<T extends abstract new (...args: any[]) => GlassElement> = T &
  (abstract new (...args: any[]) => GlassFormOwner);

/**
 * Makes an element belong to a plain `<form>`, with `ElementInternals`, and contributes no value.
 *
 * It covers `form`, `labels`, `name`, `disabled` (own and fieldset) and the custom state `disabled`.
 * It never calls `setFormValue`, so the element adds nothing to `new FormData(form)`. A button builds
 * on this: it sends nothing unless it is the submitter. A value control uses {@link FormAssociatedMixin}.
 * It uses `this.internals` from {@link GlassElement}, never a second `attachInternals()`.
 * Using it registers nothing, so it is safe in an `extends` clause (D: Q24).
 *
 * @attr {string} name - Name of the control in the form data.
 * @attr {boolean} disabled - Disables the control and leaves it out of the form data.
 */
export function FormOwnerMixin<T extends abstract new (...args: any[]) => GlassElement>(Base: T): FormOwnerConstructor<T> {
  // Already below (a button base is a form owner, and a value control may be built on it): apply it once, so `name`, `disabled`
  // and the fieldset state have one owner and `FormAssociatedMixin(GlassButtonBase)` does not stack a second copy.
  if (FORM_OWNER in Base.prototype) return Base as unknown as FormOwnerConstructor<T>;
  abstract class FormOwnerElement extends Base {
    static formAssociated = true;

    #formDisabled = false;

    /** Name of the control in the form data. */
    @property({ reflect: true })
    accessor name = '';

    /** Disables the control and leaves it out of the form data. Present means true. */
    @property({ type: Boolean, reflect: true })
    accessor disabled = false;

    /** The form this control belongs to. */
    get form(): HTMLFormElement | null {
      return this.internals.form;
    }

    /** The `<label>` elements that point at this control. */
    get labels(): NodeList {
      return this.internals.labels;
    }

    /** Called by the browser when the disabled state of the control or its fieldset changes. */
    formDisabledCallback(disabled: boolean): void {
      this.#formDisabled = disabled;
      this.setCustomState('disabled', this.formDisabled);
      this.requestUpdate();
    }

    /** True when the control is disabled by its own attribute or by a disabled `<fieldset>`. Also the custom state `disabled`. */
    protected get formDisabled(): boolean {
      return this.#formDisabled || this.disabled;
    }

    protected override updated(changed: PropertyValues): void {
      super.updated(changed);
      this.setCustomState('disabled', this.formDisabled);
    }
  }
  Object.defineProperty(FormOwnerElement.prototype, FORM_OWNER, { value: true });
  return FormOwnerElement as unknown as FormOwnerConstructor<T>;
}

/** Marks a prototype that already has the form owner part (see {@link FormOwnerMixin}). */
const FORM_OWNER = Symbol('glass.formOwner');

/**
 * Public and protected surface of {@link FormAssociatedMixin}.
 *
 * This is an ambient class (it emits no code). It exists so the declaration build can
 * describe the mixin's protected members, which a class expression cannot do (TS4094).
 *
 * @attr {string} value - Default value. The `value` property is the current value (D: Q19).
 */
export declare abstract class GlassFormAssociated extends GlassFormOwner {
  /** Default value, set by the `value` attribute. Used until `value` is set, and again after a form reset. */
  defaultValue: string;
  /** Current value. The default value until it is set or the user types. */
  value: string;
  /** Validity state of the control. */
  readonly validity: ValidityState;
  /** The message the browser shows for the current validity. */
  readonly validationMessage: string;
  /** False when the control is disabled or barred from validation. */
  readonly willValidate: boolean;
  /** True when valid. When not, the host fires a native `invalid` event. */
  checkValidity(): boolean;
  /** Like `checkValidity()`, and shows the browser's message. */
  reportValidity(): boolean;
  /** Sets a custom error message. An empty string clears it. */
  setCustomValidity(message: string): void;
  /** Called by the browser on `form.reset()`. */
  formResetCallback(): void;
  /** Called by the browser when it restores the value (history navigation, autofill). */
  formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void;
  /** The raw value set from code or by the user, `undefined` while the default applies. It tells a set `''` from "not set". */
  protected get assignedValue(): string | undefined;
  /** The native control wrapped in the shadow root. `null` when there is none. A subclass overrides this. */
  protected get nativeControl(): GlassNativeControl | null;
  /**
   * Hook: runs after the user changed the wrapped control (native `input` or `change`), after `value`
   * was read from it and before the form value is sent. A subclass reads more state here, for example
   * `checked` of a checkbox. Default: nothing.
   */
  protected readNativeControl(control: GlassNativeControl): void;
  /** Hook: turns a raw value (property, attribute or user input) into the value to use. Default: unchanged. A number control overrides it. */
  protected sanitizeValue(raw: string): string;
  /** The value sent with the form. Default: `value`. A toggle control overrides it. */
  protected formValue(): GlassFormValue;
  /** The value the browser restores later. Default: `value`. */
  protected formState(): GlassFormValue;
  /** Sends form value and validity now, without waiting for the next update. Call it after changing the native control or the state `formValue()` reads. */
  protected syncFormState(): void;
  /** Hook: the validity changed outside an update (`setCustomValidity()`). A control that shows validity re-reads it here. Default: nothing. */
  protected validityChanged(): void;
}

/** The mixin result: the base class plus the form-associated surface. */
export type FormAssociatedConstructor<T extends abstract new (...args: any[]) => GlassElement> = T &
  (abstract new (...args: any[]) => GlassFormAssociated);

/**
 * Makes a value control work in a plain `<form>` (D: Q19), with `ElementInternals`.
 *
 * It covers value, name, disabled (own and fieldset), `form`, `labels`, validity, reset and
 * restore. It uses `this.internals` from {@link GlassElement}, never a second `attachInternals()`.
 * Using it registers nothing, so it is safe in an `extends` clause (D: Q24).
 *
 * To wrap a native control (D: Q18), render an `<input>`, `<textarea>` or `<select>` in the shadow
 * root and return it from `nativeControl`. The mixin keeps its value, `disabled` and validity
 * in step with the host.
 *
 * Events are native only (D: P6):
 * - `input` is composed, so the browser already delivers it to outside listeners, retargeted to
 *   the host. It is not dispatched again. The mixin only updates `value` first.
 * - `change` is not composed, so it stops at the shadow root. The mixin dispatches a new `change` on the host.
 * - `invalid` is fired on the host by the browser when `checkValidity()`, `reportValidity()` or a form
 *   submit runs. The inner control's `invalid` never reaches outside, so there is one per check.
 *
 * @attr {string} name - Name of the control in the form data.
 * @attr {boolean} disabled - Disables the control and leaves it out of the form data.
 * @attr {string} value - Default value, like the `value` attribute of a native input.
 *
 * @fires input - The user changed the value of the wrapped control. Native event, composed, so it reaches outside listeners itself.
 * @fires change - The user committed a value change on the wrapped control. Native event, dispatched again on the host because the inner one is not composed.
 * @fires invalid - The control failed validation during a check or a form submit. Native event, fired on the host by the browser.
 */
export function FormAssociatedMixin<T extends abstract new (...args: any[]) => GlassElement>(
  Base: T,
): FormAssociatedConstructor<T> {
  abstract class FormAssociatedElement extends FormOwnerMixin(Base) {
    #value = '';
    #dirty = false;
    #customMessage = '';
    #listening = false;
    #flushing = false;

    /** Default value, set by the `value` attribute. Used until `value` is set, and again after a form reset. */
    // The `value` attribute is the default and is not written back from `value`.
    @property({ attribute: 'value' })
    accessor defaultValue = '';

    /** Current value. The default value until it is set or the user types. */
    get value(): string {
      // Removing the `value` attribute sets `defaultValue` to null: the default is then the empty text.
      return this.sanitizeValue(this.#dirty ? this.#value : (this.defaultValue ?? ''));
    }

    /** Hook: turns a raw value (property, attribute or user input) into the value to use. Default: unchanged. A number control overrides it. */
    protected sanitizeValue(raw: string): string {
      return raw;
    }

    /** The raw value set from code or by the user, `undefined` while the default applies. */
    protected get assignedValue(): string | undefined {
      return this.#dirty ? this.#value : undefined;
    }

    set value(next: string) {
      const old = this.value;
      this.#value = next == null ? '' : String(next);
      this.#dirty = true;
      this.#syncValueNow();
      this.requestUpdate('value', old);
    }

    constructor(...args: any[]) {
      super(...args);
      // A `value` set on the element before `define()` (a framework that renders before the
      // upgrade) is an own property that hides this accessor. Move it into our state. The form
      // value is sent on connect, not here: a subclass's fields (read by `formValue()`) do not exist yet.
      if (Object.hasOwn(this, 'value')) {
        const early = (this as { value?: unknown }).value;
        delete (this as { value?: unknown }).value;
        this.#value = early == null ? '' : String(early);
        this.#dirty = true;
      }
    }

    override connectedCallback(): void {
      super.connectedCallback();
      // Validity comes from the wrapped native control, which only exists after a render. Render the
      // first time now, so `form.checkValidity()` and a submit in the task that inserted the control
      // see `required` and the like, like a native control. Later updates stay batched.
      this.#flushUpdate();
      // Send the form value now, so `new FormData(form)` sees the control before the first render.
      this.#syncForm();
    }

    /** Runs a pending update now, so the wrapped control has the current state. Only for a connected control. */
    #flushUpdate(): void {
      // `isUpdatePending` stays true until the render step, so a `checkValidity()` inside `willUpdate` would run the
      // update again, without end. While one runs from here, a nested call does nothing.
      if (this.#flushing || !this.isConnected || !this.isUpdatePending) return;
      this.#flushing = true;
      try {
        this.performUpdate();
      } finally {
        this.#flushing = false;
      }
    }

    /**
     * `disabled` set from code reaches the native control and the validity now, like `required` of a toggle:
     * `el.disabled = true; form.checkValidity()` in one task. Lit calls this for every property change.
     */
    override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
      super.requestUpdate(name, oldValue, options);
      // Not before the first render: the private fields and the native control do not exist yet.
      if (name === 'disabled' && this.hasUpdated) {
        const control = this.#renderedControl();
        if (control) control.disabled = this.formDisabled;
        this.#syncForm();
      }
    }

    /** Validity state of the control. */
    get validity(): ValidityState {
      return this.internals.validity;
    }

    /** The message the browser shows for the current validity. */
    get validationMessage(): string {
      return this.internals.validationMessage;
    }

    /** False when the control is disabled or barred from validation. */
    get willValidate(): boolean {
      return this.internals.willValidate;
    }

    /** True when valid. When not, the host fires a native `invalid` event. */
    checkValidity(): boolean {
      // A property set in this task (`required`, ...) reaches the native control in the update.
      this.#flushUpdate();
      return this.internals.checkValidity();
    }

    /** Like `checkValidity()`, and shows the browser's message. */
    reportValidity(): boolean {
      this.#flushUpdate();
      return this.internals.reportValidity();
    }

    /** Sets a custom error message. An empty string clears it. */
    setCustomValidity(message: string): void {
      this.#customMessage = message;
      this.#renderedControl()?.setCustomValidity(message);
      this.#syncValidity();
      this.validityChanged();
    }

    /** Hook: the validity changed outside an update (`setCustomValidity()`). A control that shows validity re-reads it here. Default: nothing. */
    protected validityChanged(): void {}

    /** Called by the browser on `form.reset()`. */
    formResetCallback(): void {
      const old = this.value;
      this.#dirty = false;
      this.#value = '';
      this.#syncValueNow();
      this.requestUpdate('value', old);
    }

    /** Called by the browser when it restores the value (history navigation, autofill). */
    formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
      if (typeof state === 'string') this.value = state;
    }

    /** The native control wrapped in the shadow root. `null` when there is none. A subclass overrides this. */
    protected get nativeControl(): GlassNativeControl | null {
      return null;
    }

    /** Hook: read more state from the wrapped control after the user changed it. Default: nothing. */
    protected readNativeControl(_control: GlassNativeControl): void {}

    /** The value sent with the form. Default: `value`. A toggle control overrides it. */
    protected formValue(): GlassFormValue {
      return this.value;
    }

    /** The value the browser restores later. Default: `value`. */
    protected formState(): GlassFormValue {
      return this.value;
    }

    protected override firstUpdated(changed: PropertyValues): void {
      super.firstUpdated(changed);
      if (this.#listening) return;
      this.#listening = true;
      // One delegated listener per event on the shadow root, for the wrapped control only.
      // The inner control's `invalid` is not listened to: it neither bubbles nor is composed,
      // and the host's own `invalid` comes from ElementInternals.
      this.renderRoot.addEventListener('input', this.#onInput);
      this.renderRoot.addEventListener('change', this.#onChange);
    }

    protected override updated(changed: PropertyValues): void {
      super.updated(changed);
      const control = this.nativeControl;
      if (control) {
        if (control.value !== this.value) control.value = this.value;
        control.disabled = this.formDisabled;
        // A message set before the first render, or a re-created control, must still carry it.
        control.setCustomValidity(this.#customMessage);
      }
      this.#syncForm();
    }

    readonly #onInput = (event: Event): void => {
      const control = this.nativeControl;
      if (!control || event.target !== control) return;
      // Update the value before outside `input` listeners run. The native `input` event is
      // composed and already reaches them, so it is not dispatched again (that would double it).
      this.#readControl(control);
    };

    readonly #onChange = (event: Event): void => {
      const control = this.nativeControl;
      if (!control || event.target !== control) return;
      this.#readControl(control);
      // The native `change` is not composed, so it stops at the shadow root. Dispatch it on the host.
      this.dispatchEvent(new Event('change', { bubbles: true }));
    };

    #readControl(control: GlassNativeControl): void {
      const old = this.value;
      this.#value = control.value;
      this.#dirty = true;
      this.readNativeControl(control);
      this.#syncForm();
      // A subclass that renders from `value` must render again (and sees `changed.has('value')`).
      this.requestUpdate('value', old);
    }

    /** Sends form value and validity now. A subclass calls it after it changed the native control or the state `formValue()` reads. */
    protected syncFormState(): void {
      this.#syncForm();
    }

    #syncForm(): void {
      this.#syncValidity();
      this.internals.setFormValue(this.formValue(), this.formState());
    }

    /**
     * Pushes `value` into the rendered control and sends form value and validity straight away,
     * so `new FormData(form)`, `checkValidity()` and a submit right after a set, reset or restore
     * see the new value without waiting for the next update. `updated()` syncs again later.
     */
    #syncValueNow(): void {
      const control = this.#renderedControl();
      // A control with a bad input (a number field with "1e") reports `value` as '' while it still shows the text, so
      // equal values do not mean equal display: set, reset and clear must always clear that text.
      if (control && (control.value !== this.value || control.validity.badInput)) control.value = this.value;
      this.#syncForm();
    }

    /** The wrapped control, or `null` before the first render (the shadow root may not exist yet). */
    #renderedControl(): GlassNativeControl | null {
      return this.hasUpdated ? this.nativeControl : null;
    }

    #syncValidity(): void {
      const control = this.#renderedControl();
      // A disabled control is barred from validation: it can keep `customError` with an empty
      // `validationMessage`, which `setValidity` rejects. Then only our own custom message counts.
      if (control?.willValidate) {
        if (control.validity.valid) this.internals.setValidity({});
        else this.internals.setValidity(control.validity, control.validationMessage, control);
      } else if (this.#customMessage) {
        this.internals.setValidity({ customError: true }, this.#customMessage);
      } else {
        this.internals.setValidity({});
      }
    }
  }
  return FormAssociatedElement as unknown as FormAssociatedConstructor<T>;
}
