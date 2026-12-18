// Bundled and loaded in a real browser by checkbox.test.ts.
import { configure, define, GlassCheckbox, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassCheckbox),
};

declare global {
  interface Window {
    glassCheckbox: typeof api;
  }
}

window.glassCheckbox = api;
