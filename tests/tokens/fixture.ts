// Bundled and loaded in a real browser by accent.test.ts.
import { css, html } from 'lit';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';

export class GlassTokenTestElement extends GlassElement {
  static tagName = 'glass-token-test-element';

  protected override render() {
    return html`<span id="swatch" style="color: var(--glass-color-accent)"></span
      ><span id="label" style="color: var(--glass-color-label)"></span>`;
  }
}

/** Reads the metric tokens through real properties, so the browser computes them. */
export class GlassMetricTestElement extends GlassElement {
  static tagName = 'glass-metric-test-element';

  static override styles = css`
    #body {
      font-size: var(--glass-font-body-size);
      line-height: var(--glass-font-body-line-height);
      letter-spacing: var(--glass-font-body-tracking);
      font-weight: var(--glass-font-body-weight);
    }
    #control {
      height: var(--glass-size-control-height);
      padding-inline: var(--glass-space-control-inline);
      border-radius: var(--glass-radius-control);
    }
    #sheet {
      border-radius: var(--glass-radius-sheet);
      padding: var(--glass-space-content);
    }
    #sheet-inner {
      border-radius: var(--glass-radius-sheet-inner);
    }
    #menu-inner {
      border-radius: var(--glass-radius-menu-inner);
    }
    #hit {
      width: var(--glass-size-hit-target);
      height: var(--glass-size-hit-target-min);
    }
  `;

  protected override render() {
    return html`<span id="body">a</span><div id="control"></div>
      <div id="sheet"><div id="sheet-inner"></div></div>
      <div id="menu-inner"></div><div id="hit"></div>`;
  }
}

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassConfig, GlassTokenTestElement, GlassMetricTestElement),
};

declare global {
  interface Window {
    glassTokens: typeof api;
  }
}

window.glassTokens = api;
