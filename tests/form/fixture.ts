// Bundled and loaded in a real browser by form-associated.test.ts.
import { html } from 'lit';
import { property } from 'lit/decorators.js';
import { define, FormAssociatedMixin, GlassElement } from '../../packages/core/src/index';
import { FormOwnerMixin } from '../../packages/core/src/mixins/form-associated';

export class GlassTestField extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-test-field';

  @property({ type: Boolean, reflect: true })
  accessor required = false;

  protected override get nativeControl() {
    return this.renderRoot.querySelector('input');
  }

  /** How often an update saw `value` in its changed map. */
  valueUpdates = 0;

  protected override updated(changed: Map<PropertyKey, unknown>) {
    super.updated(changed);
    if (changed.has('value')) this.valueUpdates++;
  }

  protected override render() {
    // The echo shows whether a subclass that renders from `value` stays current.
    return html`<input ?required=${this.required} /><span id="echo">${this.value}</span>`;
  }
}

/** A form owner only: no value, so it adds nothing to the form data. */
export class GlassTestOwner extends FormOwnerMixin(GlassElement) {
  static tagName = 'glass-test-owner';

  protected override render() {
    return html`<button type="button"></button>`;
  }
}

/** A value control that reads `checked` from its checkbox through the `readNativeControl` hook. */
export class GlassTestCheck extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-test-check';

  checked = false;
  /** What the hook saw, and what `formValue()` returned last. */
  hookCalls = 0;

  protected override get nativeControl() {
    return this.renderRoot.querySelector('input');
  }

  protected override readNativeControl(control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) {
    this.hookCalls++;
    this.checked = (control as HTMLInputElement).checked;
  }

  protected override formValue() {
    return this.checked ? 'on' : null;
  }

  protected override render() {
    return html`<input type="checkbox" />`;
  }
}

declare global {
  interface Window {
    GlassTestField: typeof GlassTestField;
    defineTestField: () => void;
    GlassTestOwner: typeof GlassTestOwner;
    GlassTestCheck: typeof GlassTestCheck;
    defineTestOwner: () => void;
    defineTestCheck: () => void;
  }
}

window.GlassTestField = GlassTestField;
window.defineTestField = () => define(GlassTestField);
window.GlassTestOwner = GlassTestOwner;
window.GlassTestCheck = GlassTestCheck;
window.defineTestOwner = () => define(GlassTestOwner as unknown as typeof GlassTestField);
window.defineTestCheck = () => define(GlassTestCheck as unknown as typeof GlassTestField);
