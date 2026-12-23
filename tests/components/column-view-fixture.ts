// Bundled and loaded in a real browser by column-view.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';
import { GlassColumnView } from '../../packages/core/src/components/column-view/column-view';

const api = { configure, resetConfig, defineView: () => define(GlassColumnView), defineConfig: () => define(GlassConfig),GlassColumnView };

declare global {
  interface Window {
    glassColumns: typeof api;
  }
}

window.glassColumns = api;
