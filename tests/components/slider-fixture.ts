// Bundled and loaded in a real browser by slider.test.ts.
import {
  configure,
  define,
  GlassConfig,
  GlassSlider,
  GlassSurface,
  registerRenderer,
  resetConfig,
  resolveSetting,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { getWebglSurfaceCanvas, getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSlider, GlassSurface, GlassConfig),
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
  /** The glass level the config system resolves for an element (the lens inside the slider reads it through the shadow root). */
  resolveLevel: (element: Element) => resolveSetting(element, 'glassLevel') as string,
};

declare global {
  interface Window {
    glassSlider: typeof api;
  }
}

window.glassSlider = api;
