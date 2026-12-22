// Bundled and loaded in a real browser by table.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';
import { GlassTable } from '../../packages/core/src/components/table/table';

const api = {
  configure,
  resetConfig,
  defineTable: () => define(GlassTable, GlassConfig),
  GlassTable,
};

declare global {
  interface Window {
    glassTable: typeof api;
  }
}

window.glassTable = api;
