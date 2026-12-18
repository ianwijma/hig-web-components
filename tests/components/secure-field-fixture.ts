// Bundled and loaded in a real browser by secure-field.test.ts.
import { configure, define, GlassSecureField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSecureField),
};

declare global {
  interface Window {
    glassSecureField: typeof api;
  }
}

window.glassSecureField = api;
