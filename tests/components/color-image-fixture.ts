// Bundled and loaded in a real browser by color-image-harness.ts.
import {
  configure,
  define,
  GlassColorPicker,
  GlassColorWell,
  GlassConfig,
  GlassImageWell,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  getWebglSurfaceMode,
  /** Registers the WebGL renderer and declares a page backdrop (a canvas with a red and a blue half). */
  useWebgl: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(220, 30, 30)';
    context.fillRect(0, 0, 32, 48);
    context.fillStyle = 'rgb(30, 30, 220)';
    context.fillRect(32, 0, 32, 48);
    setGlassBackdrop(canvas);
  },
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
