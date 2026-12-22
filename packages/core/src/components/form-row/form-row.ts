import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassRowBase, registerRowKind, type GlassRowOwner } from '../../bases/row-base';
import { devWarn } from '../../config/dev';
import type { MotionMap } from '../../motion/motion-map';
import { listRowStyles } from '../list-row/list-row.styles';
import { formRowStyles } from './form-row.styles';

/** The native elements a `<label>` can name (the labelable elements of HTML, without `<input type="hidden">`). */
const LABELABLE = 'input:not([type="hidden"]), select, textarea, button, meter, progress, output';

/** Counter of the ids the rows give to elements that have none. */
let nextId = 0;

/** Ids given by a row. An element keeps its id, so a rewire does not change it. */
let givenIds: WeakMap<Element, string> | undefined;

/** The lists that were warned about a form row in a selectable list. Created on first use: nothing runs on import (D: Q24). */
let warnedOwners: WeakSet<Element> | undefined;

/** True when a `<label>` can name the element: a labelable native element, or a form-associated custom element. */
function isLabelable(element: Element): boolean {
  if (element.matches(LABELABLE)) return true;
  return (element.constructor as { formAssociated?: boolean }).formAssociated === true;
}

/** What a row wrote into the light DOM of the app, to take it back out on a rewire. */
interface Written {
  /** Tokens the row added to `aria-labelledby` or `aria-describedby`. */
  tokens: { element: Element; attribute: string; token: string }[];
  /** The `<label>` whose `for` the row set. */
  labelFor: HTMLLabelElement | null;
  /** The control that got `aria-invalid="true"` from the row. */
  ariaInvalid: Element | null;
  /** The control that the row disabled because the row is disabled. */
  disabled: Element | null;
}

/**
 * A row of a form (C3-18): a label at the inline start, a control at the inline end, and help text and an error message under
 * them. Put it in a `glass-list`, like iOS Settings or a Form in SwiftUI. It extends the Row base (B5).
 *
 * ```html
 * <glass-list>
 *   <glass-form-row>
 *     <label slot="label">Name</label>
 *     <input name="name" required>
 *     <span slot="help">As shown on your passport.</span>
 *     <span slot="error">Enter your name.</span>
 *   </glass-form-row>
 * </glass-list>
 * ```
 *
 * **The control** is the first element in the default slot. If that element is a wrapper (it is not a labelable native element,
 * a form-associated custom element or an element with a `role`), the first labelable descendant, or else the first one with a
 * `role`, is the control. The row does not draw the control: the app's element (a native `<input>`, a `glass-switch`) is slotted.
 *
 * **Links for assistive technology.** The ids of the shadow tree cannot be referenced from the light DOM, so the row links the
 * light DOM elements of the app with each other, and gives an id to those that have none (`glass-form-row-<n>-control`, `-label`,
 * `-help`, `-error`). It writes only attributes of the slotted elements, never their content.
 *
 * - A `<label>` with a labelable control (native, or a form-associated glass control): the row sets `for` of the label to the
 *   id of the control (if the label has no `for`). A click on the label focuses the control, natively.
 * - Any other pair (a control that cannot be labelled, such as a `<div role="slider">`, or a label that is not a `<label>`):
 *   the label gets an id that the row adds to `aria-labelledby` of the control. The row focuses the control on a click on the label.
 * - The help elements, and the error elements while the row is invalid, are added to `aria-describedby` of the control. While
 *   invalid the control also gets `aria-invalid="true"` (if it has no own `aria-invalid`). The row removes only the tokens it
 *   added: ids that the app put in the attribute stay. The row links again on `slotchange`, when the control changes, when
 *   `invalid` changes and when a glass control is defined late.
 *
 * **Validation.** `invalid` is set by the app (for example for an error from the server) and forces the invalid look. The
 * row is also invalid by itself: after the user has used the control (`input`, `change`, `blur`) or the control fired a native
 * `invalid` event (a form submit, `reportValidity()`), the row is invalid while `control.validity.valid` is `false`. That works
 * for native controls and for glass form-associated controls. The `error` slot is shown only while the row is invalid. The row
 * does not write the browser's `validationMessage` into the page: without an `error` element only the colour of the separator
 * and `aria-invalid` show the state. A `reset` of the form of the control clears the automatic state (not `invalid`). The error fades in and out.
 *
 * **In a list.** The list does not import the form row (S14-u). The row registers its tag with the row base when it connects, and
 * the lists find it from then on: it gets the platform, the `last-visible` state and the box of a section like a list row, but it is
 * not in `rows` of the list, not in its value or selection, and the keyboard of a selectable list skips it.
 *
 * `disabled` of the row dims it and disables the control (the row removes it again when the row is enabled, if it was the one that set it).
 *
 * **Role.** In a list without selection: `listitem`. On its own, outside a list: no role. In a selectable list a form row is not
 * an option (an option holds no controls, APG): it has no role, is not pressable, and the row warns once in development.
 * A form row never has a press highlight.
 *
 * **Events:** none of its own. The native events of the control (`input`, `change`, `invalid`) bubble through the row.
 * Not form-associated: the form takes the value of the control.
 *
 * @example
 * // <glass-list>
 * //   <glass-form-row><label slot="label">Notifications</label><glass-switch></glass-switch></glass-form-row>
 * // </glass-list>
 *
 * @tagname glass-form-row
 *
 * @csspart row - The box of the row.
 * @csspart leading - The wrapper of the leading slot.
 * @csspart label - The wrapper of the label slot.
 * @csspart control - The wrapper of the control (the default slot).
 * @csspart help - The wrapper of the help slot.
 * @csspart error - The wrapper of the error slot.
 *
 * @slot label - The label: a `<label>` element.
 * @slot - The control: a native input or a glass form control.
 * @slot help - Help text under the row.
 * @slot error - The validation message under the row. It is shown only while the row is invalid.
 * @slot leading - An optional icon before the label.
 *
 * @cssstate invalid - The row is invalid: `invalid` is set, or the user has used the control and it is not valid.
 * @cssstate has-help - A `help` element is slotted.
 * @cssstate has-error - An `error` element is slotted.
 */
export class GlassFormRow extends GlassRowBase {
  static tagName = 'glass-form-row';

  static override styles = [listRowStyles, formRowStyles];

  /** The error message fades in and out (Reduce Motion keeps the fade). The rest is the motion of the row base. */
  static override motion: MotionMap = { ...GlassRowBase.motion, state: { token: 'fade' } };

  /** The row is invalid because the app says so (a server error). Reflected. The row is also invalid by itself, see the class description. */
  @property({ type: Boolean, reflect: true })
  accessor invalid = false;

  /** The control is not valid, as of the last check after the user used it (or it fired `invalid`). Before that the row is not invalid by itself. */
  #auto = false;
  /** The control that the row linked. */
  #control: HTMLElement | null = null;
  #written: Written = { tokens: [], labelFor: null, ariaInvalid: null, disabled: null };
  /** The form of the control, whose `reset` clears the automatic invalid state. */
  #form: HTMLFormElement | null = null;

  constructor() {
    super();
    // Capture: `invalid` does not bubble. The controls are light DOM children, so one listener on the host sees them all.
    for (const type of ['invalid', 'input', 'change', 'focusout']) this.addEventListener(type, this.#onControlEvent, true);
  }

  protected override rowRole(selectable: boolean): string | null {
    if (selectable) {
      const owner = this.owner;
      if (owner) this.#warnSelectable(owner);
      return null;
    }
    return this.owner ? 'listitem' : null;
  }

  /** A form row has no press highlight and is no option. */
  protected override get pressable(): boolean {
    return false;
  }

  #warnSelectable(owner: GlassRowOwner): void {
    warnedOwners ??= new WeakSet();
    if (warnedOwners.has(owner)) return;
    warnedOwners.add(owner);
    devWarn(`<${this.localName}> is not an option: a selectable <${owner.localName}> may not hold form rows (an option holds no controls). The row has no role. Use it in a list without selection.`);
  }

  override connectedCallback(): void {
    // Before the list is told about this row: it finds the row by this tag (S14-u). Nothing runs when the module is imported.
    registerRowKind(GlassFormRow.tagName);
    super.connectedCallback();
    this.#wire();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unwire();
    this.#bindForm(null);
    this.#control = null;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('invalid', this.#isInvalid);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('invalid') || changed.has('disabled')) this.#wire();
  }

  get #isInvalid(): boolean {
    return this.invalid || this.#auto;
  }

  /** The label element: the first child in the `label` slot. */
  get #label(): HTMLElement | null {
    return this.querySelector<HTMLElement>(':scope > [slot="label"]');
  }

  /** The control: see the class description. */
  #findControl(): HTMLElement | null {
    const first = [...this.children].find((child) => !child.hasAttribute('slot')) as HTMLElement | undefined;
    if (!first) return null;
    if (isLabelable(first) || first.hasAttribute('role')) return first;
    const inside = [...first.querySelectorAll<HTMLElement>('*')];
    return inside.find(isLabelable) ?? inside.find((element) => element.hasAttribute('role')) ?? first;
  }

  /** Gives the element an id if it has none, and returns the id. The row's ids stay on the element. */
  #ensureId(element: Element, kind: string): string {
    if (element.id) return element.id;
    givenIds ??= new WeakMap();
    let id = givenIds.get(element);
    if (!id) {
      id = `glass-form-row-${++nextId}-${kind}`;
      givenIds.set(element, id);
    }
    element.id = id;
    return id;
  }

  /** Adds a token to an id list attribute, and remembers it when the row was the one that added it. */
  #addToken(element: Element, attribute: string, token: string): void {
    const tokens = (element.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);
    if (tokens.includes(token)) return;
    element.setAttribute(attribute, [...tokens, token].join(' '));
    this.#written.tokens.push({ element, attribute, token });
  }

  /** Takes back everything that the row wrote. */
  #unwire(): void {
    const written = this.#written;
    for (const { element, attribute, token } of written.tokens) {
      const rest = (element.getAttribute(attribute) ?? '').split(/\s+/).filter((entry) => entry && entry !== token);
      if (rest.length > 0) element.setAttribute(attribute, rest.join(' '));
      else element.removeAttribute(attribute);
    }
    written.labelFor?.removeAttribute('for');
    written.ariaInvalid?.removeAttribute('aria-invalid');
    written.disabled?.removeAttribute('disabled');
    this.#written = { tokens: [], labelFor: null, ariaInvalid: null, disabled: null };
  }

  /** Links the label, the help and the error with the control. Runs again on every change that can matter. */
  readonly #wire = (): void => {
    this.#unwire();
    const control = this.#findControl();
    this.#control = control;
    this.#bindForm(control);
    const helps = [...this.querySelectorAll<HTMLElement>(':scope > [slot="help"]')];
    const errors = [...this.querySelectorAll<HTMLElement>(':scope > [slot="error"]')];
    this.setCustomState('has-help', helps.length > 0);
    this.setCustomState('has-error', errors.length > 0);
    this.setCustomState('invalid', this.#isInvalid);
    if (!control) return;
    // A glass control that is not defined yet is not form-associated yet: link again when it is.
    // The same for the wrapper of the control: a custom element inside it (`<div><glass-text-field>`) may be defined later.
    const first = [...this.children].find((child) => !child.hasAttribute('slot'));
    const undefinedTags = new Set<string>();
    for (const element of [control, ...(first ? [first, ...first.querySelectorAll('*')] : [])]) {
      if (element.localName.includes('-') && !customElements.get(element.localName)) undefinedTags.add(element.localName);
    }
    for (const tag of undefinedTags) {
      void customElements.whenDefined(tag).then(() => (this.isConnected ? this.#wire() : undefined));
    }
    const label = this.#label;
    if (label) {
      if (label instanceof HTMLLabelElement && isLabelable(control)) {
        const id = this.#ensureId(control, 'control');
        if (!label.hasAttribute('for')) {
          label.htmlFor = id;
          this.#written.labelFor = label;
        }
      } else {
        this.#addToken(control, 'aria-labelledby', this.#ensureId(label, 'label'));
      }
    }
    for (const help of helps) this.#addToken(control, 'aria-describedby', this.#ensureId(help, 'help'));
    const invalid = this.#isInvalid;
    if (invalid) {
      for (const error of errors) this.#addToken(control, 'aria-describedby', this.#ensureId(error, 'error'));
      if (!control.hasAttribute('aria-invalid')) {
        control.setAttribute('aria-invalid', 'true');
        this.#written.ariaInvalid = control;
      }
    }
    if (this.disabled && !control.hasAttribute('disabled')) {
      control.setAttribute('disabled', '');
      this.#written.disabled = control;
    }
  };

  /** Listens for `reset` on the form of the control (or stops listening: `null`). */
  #bindForm(control: HTMLElement | null): void {
    const form = control ? ((control as { form?: HTMLFormElement | null }).form ?? control.closest('form')) : null;
    if (form === this.#form) return;
    this.#form?.removeEventListener('reset', this.#onReset);
    this.#form = form;
    form?.addEventListener('reset', this.#onReset);
  }

  /** A form reset: the user has not used the control any more, so the automatic invalid state goes. `invalid` of the app stays. */
  readonly #onReset = (): void => {
    if (!this.#auto) return;
    this.#auto = false;
    this.#wire();
  };

  /** A click on the label of a control that a `<label for>` cannot reach: the row moves focus to the control. */
  readonly #onLabelClick = (event: MouseEvent): void => {
    const control = this.#control;
    const label = this.#label;
    if (!control || !label || !event.composedPath().includes(label)) return;
    if (label instanceof HTMLLabelElement && isLabelable(control)) return;
    control.focus();
  };

  /** `invalid`, `input`, `change` and `focusout` of the control: the user has used it, so its validity decides. */
  readonly #onControlEvent = (event: Event): void => {
    const control = this.#control;
    if (!control || !event.composedPath().includes(control)) return;
    const check = (): void => {
      const valid = (control as { validity?: ValidityState }).validity?.valid;
      const auto = valid === false;
      if (auto === this.#auto) return;
      this.#auto = auto;
      this.#wire();
    };
    if (event.type === 'invalid') {
      check();
      return;
    }
    // A glass control updates its validity with its next update.
    void Promise.resolve((control as { updateComplete?: Promise<unknown> }).updateComplete).then(check);
  };

  protected override render(): TemplateResult {
    // No white space between the tags: the rows are many, and every text node would be one more node to lay out.
    return html`<div class="row" part="row"><div class="leading" part="leading"><slot name="leading"></slot></div><div class="main"><div class="fields"><div class="label" part="label" @click=${this.#onLabelClick}><slot name="label" @slotchange=${this.#wire}></slot></div><div class="control" part="control"><slot @slotchange=${this.#wire}></slot></div></div><div class="help" part="help"><slot name="help" @slotchange=${this.#wire}></slot></div><div class="error" part="error"><slot name="error" @slotchange=${this.#wire}></slot></div></div></div>`;
  }
}
