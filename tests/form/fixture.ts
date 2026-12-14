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

  protected override render() {
    return html`<input ?required=${this.required} />`;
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
