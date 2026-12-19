// Bundled and loaded in a real browser by tab-view.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassTabView } from '../../packages/core/src/components/tab-view/tab-view';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTabView),
  GlassTabView,
};

declare global {
  interface Window {
    glassTabView: typeof api;
  }
}

window.glassTabView = api;
