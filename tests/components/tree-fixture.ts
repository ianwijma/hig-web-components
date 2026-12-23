// Bundled and loaded in a real browser by tree.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';
import { GlassTree } from '../../packages/core/src/components/tree/tree';
import { GlassTreeItem } from '../../packages/core/src/components/tree-item/tree-item';

const api = { configure, resetConfig, defineTree: () => define(GlassTree, GlassTreeItem), defineConfig: () => define(GlassConfig),GlassTree, GlassTreeItem };

declare global {
  interface Window {
    glassTree: typeof api;
  }
}

window.glassTree = api;
