// Bundled and loaded in a real browser by accent.test.ts.
import { css, html } from 'lit';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';

export class GlassTokenTestElement extends GlassElement {
  static tagName = 'glass-token-test-element';

  protected override render() {
    return html`<span id="swatch" style="color: var(--glass-color-accent)"></span
      ><span id="label" style="color: var(--glass-color-label)"></span
      ><span id="accent-text" style="color: var(--glass-color-accent-text)"></span
      ><span id="red-text" style="color: var(--glass-color-red-text)"></span>`;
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

/** Reads the button, switch and spinner tokens (G24b, G6) through real properties. */
export class GlassControlMetricTestElement extends GlassElement {
  static tagName = 'glass-control-metric-test-element';

  static override styles = css`
    #button {
      padding-inline: var(--glass-space-button-inline);
      gap: var(--glass-space-button-gap);
      font-size: var(--glass-font-button-label-size);
      line-height: var(--glass-font-button-label-line-height);
      font-weight: var(--glass-font-button-label-weight);
      letter-spacing: var(--glass-font-button-label-tracking);
    }
    #track {
      width: var(--glass-size-switch-track-width);
      height: var(--glass-size-switch-track-height);
    }
    #knob {
      width: var(--glass-size-switch-knob-width);
      height: var(--glass-size-switch-knob-height);
    }
    #knob-pressed {
      width: var(--glass-size-switch-knob-pressed-width);
      height: var(--glass-size-switch-knob-pressed-height);
    }
    #spinner {
      width: var(--glass-size-spinner);
      height: var(--glass-size-spinner);
    }
    #tick {
      width: calc(var(--glass-size-spinner) * var(--glass-size-spinner-tick-width-ratio));
      height: calc(var(--glass-size-spinner) * var(--glass-size-spinner-tick-length-ratio));
    }
    #disabled {
      opacity: var(--glass-opacity-disabled);
    }
  `;

  protected override render() {
    return html`<div id="button"></div><div id="track"></div><div id="knob"></div><div id="knob-pressed"></div>
      <div id="spinner"></div><div id="tick"></div><div id="disabled"></div>`;
  }
}

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassConfig, GlassTokenTestElement, GlassMetricTestElement, GlassControlMetricTestElement),
};

declare global {
  interface Window {
    glassTokens: typeof api;
  }
}

window.glassTokens = api;
