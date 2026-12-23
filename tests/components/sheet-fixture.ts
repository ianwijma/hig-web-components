// Bundled and loaded in a real browser by sheet.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassButton,
  GlassSheet,
  GlassSurface,
  GlassTextField,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { getWebglSurfaceCanvas, getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSheet, GlassSurface, GlassButton, GlassTextField),
  /** Registers the WebGL renderer and declares a one-colour page backdrop (`setGlassBackdrop` with a canvas). */
  useWebgl: (color: string) => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const context = canvas.getContext('2d')!;
    context.fillStyle = color;
    context.fillRect(0, 0, 8, 8);
    setGlassBackdrop(canvas);
  },
  getWebglSurfaceMode,
  getWebglSurfaceCanvas,
};

declare global {
  interface Window {
    glassSheet: typeof api;
  }
}

window.glassSheet = api;
