// Bundled and loaded in a real browser by digit-entry.test.ts.
import { configure, define, GlassConfig, GlassDigitEntry, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => {
    define(GlassConfig);
    define(GlassDigitEntry);
  },
};

declare global {
  interface Window {
    glassDigitEntry: typeof api;
  }
}

window.glassDigitEntry = api;
