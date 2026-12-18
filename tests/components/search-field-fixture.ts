// Bundled and loaded in a real browser by search-field.test.ts.
import { configure, define, GlassChip, GlassSearchField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSearchField, GlassChip),
};

declare global {
  interface Window {
    glassSearchField: typeof api;
  }
}

window.glassSearchField = api;
