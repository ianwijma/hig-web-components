// Bundled and loaded in a real browser by color-image-harness.ts.
import { configure, define, GlassColorPicker, GlassColorWell, GlassConfig, GlassImageWell, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassColorPicker, GlassColorWell, GlassImageWell, GlassConfig),
};

declare global {
  interface Window {
    glassColorImage: typeof api;
  }
}

window.glassColorImage = api;
