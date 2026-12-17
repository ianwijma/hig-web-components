// Bundled and loaded in a real browser by kbd.test.ts.
import { configure, define, GlassConfig, GlassKbd, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassKbd, GlassConfig),
};

declare global {
  interface Window {
    glassKbd: typeof api;
  }
}

window.glassKbd = api;
