// Bundled and loaded in a real browser by progress-base.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import { GlassProgressBase } from '../../packages/core/src/bases/progress-base';
import { configure, define, resetConfig } from '../../packages/core/src/index';

/** The smallest subclass: a `.base` box that holds the native progress. */
export class GlassProgressTest extends GlassProgressBase {
  static tagName = 'glass-progress-test';

  protected override render(): TemplateResult {
    return html`<div class="base" part="base">${this.renderProgress()}</div>`;
  }
}

const api = {
  configure,
  resetConfig,
  define: () => define(GlassProgressTest),
};

declare global {
  interface Window {
    glassProgress: typeof api;
  }
}

window.glassProgress = api;
