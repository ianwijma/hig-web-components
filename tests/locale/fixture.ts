// Bundled and loaded in a real browser by locale-browser.test.ts.
import { configure, define, GlassConfig, resetConfig, resolveDirection, resolveLocale } from '../../packages/core/src/index';

/** A plain element with an open shadow root, to test lookups across shadow roots. */
class GlassLocaleHost extends HTMLElement {
  static tagName = 'glass-locale-host';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<span id="inner"></span>';
  }
}

window.glassLocaleTest = {
  configure,
  resetConfig,
  resolveDirection,
  resolveLocale,
  defineAll: () => define(GlassConfig, GlassLocaleHost as unknown as typeof GlassConfig),
};

declare global {
  interface Window {
    glassLocaleTest: {
      configure: typeof configure;
      resetConfig: typeof resetConfig;
      resolveDirection: typeof resolveDirection;
      resolveLocale: typeof resolveLocale;
      defineAll: () => void;
    };
  }
}
