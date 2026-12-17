// Bundled and loaded in a real browser by touch.test.ts.
import { define, GlassButton, GlassSpinner, GlassSurface, GlassSwitch } from '../../packages/core/src/index';

const api = {
  defineAll: () => define(GlassSwitch, GlassButton, GlassSurface, GlassSpinner),
};

declare global {
  interface Window {
    glassTouch: typeof api;
  }
}

window.glassTouch = api;
