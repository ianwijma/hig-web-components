// Bundled and loaded in a real browser by accent.test.ts.
import { html } from 'lit';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';

export class GlassTokenTestElement extends GlassElement {
  static tagName = 'glass-token-test-element';

  protected override render() {
    return html`<span id="swatch" style="color: var(--glass-color-accent)"></span
      ><span id="label" style="color: var(--glass-color-label)"></span>`;
  }
}

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassConfig, GlassTokenTestElement),
};

declare global {
  interface Window {
    glassTokens: typeof api;
  }
}

window.glassTokens = api;
