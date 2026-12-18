// Bundled and loaded in a real browser by box.test.ts and card.test.ts.
import { configure, define, GlassBox, GlassCard, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassBox, GlassCard),
};

declare global {
  interface Window {
    glassBox: typeof api;
  }
}

window.glassBox = api;
