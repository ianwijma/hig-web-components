// Bundled and loaded in a real browser by collection.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, registerRenderer, resetConfig, webglRenderer } from '../../packages/core/src/index';
import { GlassCollection } from '../../packages/core/src/components/collection/collection';
import { GlassCollectionItem } from '../../packages/core/src/components/collection-item/collection-item';

const api = {
  configure,
  resetConfig,
  registerRenderer,
  webglRenderer,
  defineAll: () => define(GlassCollection, GlassCollectionItem, GlassConfig),
  GlassCollection,
  GlassCollectionItem,
};

declare global {
  interface Window {
    glassCollection: typeof api;
  }
}

window.glassCollection = api;
