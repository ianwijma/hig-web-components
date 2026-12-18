// Bundled and loaded in a real browser by text-field.test.ts.
import { configure, define, GlassTextField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTextField),
};

declare global {
  interface Window {
    glassTextField: typeof api;
  }
}

window.glassTextField = api;
