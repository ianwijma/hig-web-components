// Bundled and loaded in a real browser by spinner.test.ts.
import { configure, define, GlassSpinner, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSpinner),
};

declare global {
  interface Window {
    glassSpinner: typeof api;
  }
}

window.glassSpinner = api;
