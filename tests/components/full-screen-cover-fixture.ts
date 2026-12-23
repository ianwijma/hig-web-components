// Bundled and loaded in a real browser by full-screen-cover.test.ts. Test only, never part of the library.
import { configure, define, GlassButton, GlassFullScreenCover, GlassSheet, GlassTextField, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** Defines the cover and the controls with a shadow root that the focus tests put in it. */
  defineAll: () => define(GlassFullScreenCover, GlassSheet, GlassButton, GlassTextField),
};

declare global {
  interface Window {
    glassCover: typeof api;
  }
}

window.glassCover = api;
