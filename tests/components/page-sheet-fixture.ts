// Bundled and loaded in a real browser by page-sheet.test.ts and form-sheet.test.ts. Test only, never part of the library.
import { configure, define, GlassFormSheet, GlassPageSheet, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** Defines both sheets and the elements they use (the surface). */
  defineAll: () => define(GlassPageSheet, GlassFormSheet),
};

declare global {
  interface Window {
    glassCardSheet: typeof api;
  }
}

window.glassCardSheet = api;
