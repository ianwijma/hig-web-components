// Bundled and loaded in a real browser by switch.test.ts.
import { configure, define, GlassSurface, GlassSwitch, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSwitch, GlassSurface),
};

declare global {
  interface Window {
    glassSwitch: typeof api;
  }
}

window.glassSwitch = api;
