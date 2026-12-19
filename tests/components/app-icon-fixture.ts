// Bundled and loaded in a real browser by app-icon.test.ts.
import { configure, define, GlassAppIcon, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassAppIcon),
};

declare global {
  interface Window {
    glassAppIcon: typeof api;
  }
}

window.glassAppIcon = api;
