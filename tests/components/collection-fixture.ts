// Bundled and loaded in a real browser by collection.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassCollection } from '../../packages/core/src/components/collection/collection';
import { GlassCollectionItem } from '../../packages/core/src/components/collection-item/collection-item';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassCollection, GlassCollectionItem),
  GlassCollection,
  GlassCollectionItem,
};

declare global {
  interface Window {
    glassCollection: typeof api;
  }
}

window.glassCollection = api;
