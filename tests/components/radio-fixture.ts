// Bundled and loaded in a real browser by radio.test.ts.
import { configure, define, GlassRadio, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassRadio),
};

declare global {
  interface Window {
    glassRadio: typeof api;
  }
}

window.glassRadio = api;
