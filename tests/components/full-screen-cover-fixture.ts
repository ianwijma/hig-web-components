// Bundled and loaded in a real browser by full-screen-cover.test.ts. Test only, never part of the library.
import { configure, define, GlassFullScreenCover, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** Defines the cover. */
  defineAll: () => define(GlassFullScreenCover),
};

declare global {
  interface Window {
    glassCover: typeof api;
  }
}

window.glassCover = api;
