// Bundled and loaded in a real browser by sheet-variants-settings.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassConfig,
  GlassFormSheet,
  GlassFullScreenCover,
  GlassPageSheet,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassConfig, GlassPageSheet, GlassFormSheet, GlassFullScreenCover),
  /** Registers the WebGL renderer and declares a one-colour page backdrop, so that `webgl` can be drawn. */
  useWebgl: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(255, 150, 20)';
    context.fillRect(0, 0, 8, 8);
    setGlassBackdrop(canvas);
  },
};

declare global {
  interface Window {
    glassSheetVariantsSettings: typeof api;
  }
}

window.glassSheetVariantsSettings = api;
