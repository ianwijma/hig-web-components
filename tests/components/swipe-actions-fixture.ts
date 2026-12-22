// Bundled and loaded in a real browser by swipe-actions.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassListRow } from '../../packages/core/src/components/list-row/list-row';
import { GlassSwipeActions } from '../../packages/core/src/components/swipe-actions/swipe-actions';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassList, GlassListRow, GlassSwipeActions),
  GlassSwipeActions,
};

declare global {
  interface Window {
    glassSwipe: typeof api;
  }
}

window.glassSwipe = api;
