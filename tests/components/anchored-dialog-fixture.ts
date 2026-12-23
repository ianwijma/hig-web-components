// Bundled and loaded in a real browser by action-sheet.test.ts and activity-view.test.ts. Test only, never part of the library.
import { configure, define, GlassActionSheet, GlassActivityView, GlassSheet, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** Defines the two tags and the elements they use, and the sheet that the nesting test opens them from. */
  defineAll: () => define(GlassActionSheet, GlassActivityView, GlassSheet),
};

declare global {
  interface Window {
    glassDialogs: typeof api;
  }
}

window.glassDialogs = api;
