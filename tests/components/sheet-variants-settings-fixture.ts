// Bundled and loaded in a real browser by sheet-variants-settings.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassConfig,
  GlassFormSheet,
  GlassFullScreenCover,
  GlassPageSheet,
  resetConfig,
  resolveSetting,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  resolveSetting,
  defineAll: () => define(GlassConfig, GlassPageSheet, GlassFormSheet, GlassFullScreenCover),
};

declare global {
  interface Window {
    glassSheetVariantsSettings: typeof api;
  }
}

window.glassSheetVariantsSettings = api;
