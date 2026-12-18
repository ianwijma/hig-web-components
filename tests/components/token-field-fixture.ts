// Bundled and loaded in a real browser by token-field.test.ts.
import { configure, define, GlassTokenField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTokenField),
};

declare global {
  interface Window {
    glassTokenField: typeof api;
  }
}

window.glassTokenField = api;
