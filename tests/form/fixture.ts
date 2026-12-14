// Bundled and loaded in a real browser by form-associated.test.ts.
import { html } from 'lit';
import { property } from 'lit/decorators.js';
import { define, FormAssociatedMixin, GlassElement } from '../../packages/core/src/index';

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

declare global {
  interface Window {
    GlassTestField: typeof GlassTestField;
    defineTestField: () => void;
  }
}

window.GlassTestField = GlassTestField;
window.defineTestField = () => define(GlassTestField);
