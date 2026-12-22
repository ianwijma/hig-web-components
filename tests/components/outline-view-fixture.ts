// Bundled and loaded in a real browser by outline-view.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassOutlineView } from '../../packages/core/src/components/outline-view/outline-view';

const api = {
  configure,
  resetConfig,
  defineOutline: () => define(GlassOutlineView),
  GlassOutlineView,
};

declare global {
  interface Window {
    glassOutline: typeof api;
  }
}

window.glassOutline = api;
