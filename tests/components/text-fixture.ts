// Bundled and loaded in a real browser by text.test.ts.
import { configure, define, GlassText, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassText),
};

declare global {
  interface Window {
    glassText: typeof api;
  }
}

window.glassText = api;
