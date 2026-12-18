// Bundled and loaded in a real browser by stepper.test.ts.
import {
  configure,
  define,
  GlassStepper,
  GlassSurface,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassStepper, GlassSurface),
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
};

declare global {
  interface Window {
    glassStepper: typeof api;
  }
}

window.glassStepper = api;
