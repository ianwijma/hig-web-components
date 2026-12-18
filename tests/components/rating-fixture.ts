// Bundled and loaded in a real browser by rating.test.ts.
import { configure, define, GlassRating, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassRating),
};

declare global {
  interface Window {
    glassRating: typeof api;
  }
}

window.glassRating = api;
