// Bundled and loaded in a real browser by number-field.test.ts.
import { configure, define, GlassConfig, GlassNumberField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassNumberField, GlassConfig),
};

declare global {
  interface Window {
    glassNumberField: typeof api;
  }
}

window.glassNumberField = api;
