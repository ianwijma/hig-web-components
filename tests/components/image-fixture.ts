// Bundled and loaded in a real browser by image.test.ts.
import { configure, define, GlassImage, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassImage),
};

declare global {
  interface Window {
    glassImage: typeof api;
  }
}

window.glassImage = api;
