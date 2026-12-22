// Bundled and loaded in a real browser by alert.test.ts. Test only, never part of the library.
import { alert, configure, define, glassAlert, GlassAlert, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** Defines the alert and the elements it uses (the surface and the button). */
  defineAll: () => define(GlassAlert),
  alert,
  glassAlert,
};

declare global {
  interface Window {
    glassAlert: typeof api;
  }
}

window.glassAlert = api;
