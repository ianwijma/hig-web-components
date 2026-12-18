// Bundled and loaded in a real browser by text-view.test.ts.
import { configure, define, GlassTextView, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTextView),
};

declare global {
  interface Window {
    glassTextView: typeof api;
  }
}

window.glassTextView = api;
