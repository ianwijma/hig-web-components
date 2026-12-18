import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassElement } from '../glass-element';
import { FocusRingController } from '../interaction/focus-ring';
import { HoverController } from '../interaction/hover';
import { PressController, type PressOrigin } from '../interaction/press';
import { FormAssociatedMixin, type GlassFormValue, type GlassNativeControl } from '../mixins/form-associated';

/** What a toggle input submits when no `value` is set, like a native checkbox. */
const DEFAULT_VALUE = 'on';

/** What `renderInput` sets on the wrapped `<input type="checkbox">` or `<input type="radio">`. */
export interface GlassToggleInputOptions {
  /** The native input type. Default `checkbox`. A radio does not uncheck itself on a click (native), siblings are unchecked with {@link GlassToggleInputBase.uncheckQuietly}. */
  type?: 'checkbox' | 'radio';
  /** Sets the native `switch` attribute (a switch look and semantics in browsers that have it). */
  switch?: boolean;
  /** Sets `role` on the input. Chromium and Firefox take `switch` for a plain checkbox, so a switch sets `role="switch"` too. */
  role?: string;
}

/**
 * Base class of the toggle inputs (B5): the switch now, the checkbox and the radio later (G24b).
 *
 * It is abstract and has no tag. It wraps a native `<input type="checkbox">` in the shadow root (the subclass renders
 * it with {@link renderInput}) and works in a plain `<form>` like a native checkbox:
 *
 * - `checked` attribute is the default (`defaultChecked`), the `checked` property is the current state. A form reset
 *   goes back to the default; the user or a script setting the property makes it the current state.
 * - `value` is what the form data holds while it is on (default `"on"`); it is left out of the form data while it is off.
 * - `required` and an unchecked state make it invalid (`valueMissing`). `name`, `disabled` and the `form` of a `<fieldset>` work as for any control.
 * - Native events only: `input` (composed, so it reaches the page by itself) and `change` (dispatched again on the host).
 * - A `<label for>` or a wrapping `<label>` toggles it once, and names the wrapped input (G2).
 * - `renderInput({ type: 'radio' })` wraps a radio; `renderLabel()` adds the trailing label slot of a checkbox or radio (S07-g).
 *   A radio unchecks its group siblings in `userChecked()` with `uncheckQuietly()` (no events).
 *
 * @cssstate checked - The toggle is on.
 * @cssstate has-label - The default slot (the trailing label of a checkbox or radio) holds text or an element.
 * @cssstate hover - A pointer that can hover is over the toggle.
 * @cssstate pressed - The toggle is pressed (pointer or Space).
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on.
 *
 * @attr {boolean} checked - Default state. The `checked` property is the current state.
 * @attr {boolean} required - The toggle must be on for the form to be valid.
 *
 * @fires input - The user turned the toggle on or off. Native event, composed.
 * @fires change - The user committed the change. Native event, dispatched again on the host because the inner one is not composed.
 */
export abstract class GlassToggleInputBase extends FormAssociatedMixin(GlassElement) {
  #checked = false;
  #dirtyChecked = false;
  readonly #preferences = new GlassPreferencesController(this);
  readonly #press = new PressController(this, {
    onChange: (pressed, origin) => {
      this.setCustomState('pressed', pressed);
      this.pressChanged(pressed, origin);
    },
    disabled: () => this.formDisabled,
    // A native checkbox ignores Enter.
    keys: [' '],
  });

  /** Default state, set by the `checked` attribute. Used until `checked` is set or the user toggles, and again after a form reset. */
  // The `checked` attribute is the default and is not written back from `checked`.
  @property({ attribute: 'checked', type: Boolean })
  accessor defaultChecked = false;

  /** The toggle must be on for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** Current state. The default state until it is set or the user toggles. */
  get checked(): boolean {
    return this.#dirtyChecked ? this.#checked : this.defaultChecked;
  }

  set checked(next: boolean) {
    const old = this.checked;
    this.#checked = Boolean(next);
    this.#dirtyChecked = true;
    this.#syncChecked(old);
  }

  constructor() {
    super();
    // A `checked` set before `define()` is an own property that hides the accessor: move it into our state.
    if (Object.hasOwn(this, 'checked')) {
      const early = (this as { checked?: unknown }).checked;
      delete (this as { checked?: unknown }).checked;
      this.#checked = Boolean(early);
      this.#dirtyChecked = true;
    }
    this.defaultValue = DEFAULT_VALUE;
    // The controllers register themselves with the host.
    // Names the wrapped input from `aria-label`, `aria-labelledby` and the `<label>` elements of the host (G2).
    // A trailing label of the host's own (`renderLabel`) names it too, after the outer labels.
    new GlassLabelController(this, () => this.nativeControl, {
      innerLabel: () => (this.renderRoot as ParentNode | undefined)?.querySelector('label[part="label"]'),
    });
    new HoverController(this, { onChange: (hovered) => this.setCustomState('hover', hovered), disabled: () => this.formDisabled });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // A label for the host (not the inner input) clicks the host: forward it once.
    this.addEventListener('click', this.#onHostClick);
  }

  /** The wrapped `<input type="checkbox">`, or `null` before the first render. */
  protected override get nativeControl(): HTMLInputElement | null {
    // Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller) before it sets that flag.
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('input[part="control"]') ?? null;
  }

  /** Reads `checked` from the input after the user toggled it, before outside listeners see the event. */
  protected override readNativeControl(control: GlassNativeControl): void {
    const old = this.checked;
    this.#checked = (control as HTMLInputElement).checked;
    this.#dirtyChecked = true;
    this.#syncChecked(old);
    // After the state is current and before outside `input` / `change` listeners run.
    if (old !== this.checked) this.userChecked(this.checked);
  }

  /**
   * Hook: the user (click, Space, a label) turned this toggle on or off. The state, the form value and the validity are
   * already current, and no outside `input` or `change` listener has run yet. A radio unchecks its group siblings here
   * with {@link uncheckQuietly}. Default: nothing.
   */
  protected userChecked(_checked: boolean): void {}

  /**
   * Turns this toggle off without any event, for a sibling in a radio group. Same as setting `checked = false`: the input,
   * the form value, the validity and the custom state follow at once. Does nothing when it is already off.
   */
  protected uncheckQuietly(): void {
    if (this.checked) this.checked = false;
  }

  /** `value` while on, nothing while off. */
  protected override formValue(): GlassFormValue {
    return this.checked ? String(this.value ?? DEFAULT_VALUE) : null;
  }

  protected override formState(): GlassFormValue {
    return this.checked ? 'on' : 'off';
  }

  /** Called by the browser on `form.reset()`: back to the default state and value. */
  override formResetCallback(): void {
    const old = this.checked;
    this.#dirtyChecked = false;
    this.#checked = false;
    // The input first, so the validity the mixin sends in `super` already sees the default state.
    const control = this.nativeControl;
    if (control) control.checked = this.checked;
    super.formResetCallback();
    this.#syncChecked(old);
  }

  /** Called by the browser when it restores the state (history navigation, autofill). */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write 'on' or 'off' into `value`.
    if (state === 'on' || state === 'off') this.checked = state === 'on';
  }

  /**
   * Sets the state the way the user would, for a gesture that is not a click (a drag): the input changes, then it fires
   * native `input` and `change`, so the form value and the page's listeners see it. It never calls `.click()`: after a drag
   * the tracker swallows the next click, and a click would be swallowed with it. Does nothing when the state is the same
   * or the control is disabled.
   */
  protected setChecked(next: boolean): void {
    const control = this.nativeControl;
    // `formDisabled`, not `control.disabled`: the input follows `disabled` only after the next update.
    if (!control || this.formDisabled || control.disabled || control.checked === next) return;
    control.checked = next;
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * The trailing label of a checkbox or radio (S07-g): `<label part="label"><slot></slot></label>` next to the input
   * (the subclass places it after {@link renderInput}). A click on the text toggles the input once (a native label for
   * it). The input is named by this text plus the outer `<label>` elements of the host, unless `aria-labelledby` or
   * `aria-label` of the host wins (label controller). The switch does not use it (G24b-m).
   */
  protected renderLabel(): TemplateResult {
    return html`<label class="label" part="label" for="control"><slot @slotchange=${this.#onLabelSlotChange}></slot></label>`;
  }

  /** Sets the custom state `has-label` while the default slot holds text or an element, so an empty label takes no gap. */
  readonly #onLabelSlotChange = (event: Event): void => {
    const nodes = (event.target as HTMLSlotElement).assignedNodes({ flatten: true });
    this.setCustomState(
      'has-label',
      nodes.some((node) => node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')),
    );
  };

  /** The wrapped input, for the subclass template. It follows the model: `checked`, `required`. */
  protected renderInput(options: GlassToggleInputOptions = {}): TemplateResult {
    return html`<input
      id="control"
      class="control"
      part="control"
      type=${options.type ?? 'checkbox'}
      ?switch=${options.switch ?? false}
      role=${ifDefined(options.role)}
      .checked=${live(this.checked)}
      ?required=${this.required}
    />`;
  }

  /** True while the toggle is pressed by a pointer or by Space. */
  protected get pressed(): boolean {
    return this.#press.pressed;
  }

  /**
   * `required` set from code reaches the wrapped input and the validity now, like `checked`: `el.required = true;
   * form.checkValidity()` in one task. Lit calls this for every property change, so the decorated property, its
   * attribute and its reflection stay as they are.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not before the first render: there is no input yet, and `renderInput` reads `required`.
    if (name === 'required' && this.hasUpdated) {
      const control = this.nativeControl;
      if (control) control.required = this.required;
      this.syncFormState();
    }
  }

  /** Called when `checked` changed. A subclass animates here. Default: nothing. */
  protected checkedChanged(_checked: boolean, _old: boolean): void {}

  /** Called when the pressed state changed. `origin` is where the pointer went down (px from the host's top-left corner), or `null` for a key. Default: nothing. */
  protected pressChanged(_pressed: boolean, _origin: PressOrigin | null): void {}

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('checked', this.checked);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  /**
   * A click that targets the host itself came from a `<label>` or from `host.click()`: toggle the input once.
   * A click on the input has the input first in its path. The forwarded click reaches the host's listeners as the
   * one click (like a native checkbox, which fires once), so this one goes no further. This listener is the first
   * on the host, so no other host listener has seen it.
   */
  readonly #onHostClick = (event: MouseEvent): void => {
    if (event.composedPath()[0] !== this) return;
    event.stopImmediatePropagation();
    this.nativeControl?.click();
  };

  #syncChecked(old: boolean): void {
    const control = this.nativeControl;
    if (control && control.checked !== this.checked) control.checked = this.checked;
    // Form value and validity follow the state at once (the mixin does the same for `value`).
    this.syncFormState();
    this.requestUpdate('checked', old);
    if (old !== this.checked) this.checkedChanged(this.checked, old);
  }
}
