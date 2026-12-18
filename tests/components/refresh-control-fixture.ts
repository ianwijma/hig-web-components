// Bundled and loaded in a real browser by refresh-control.test.ts. Test only, never part of the library.
import { configure, define, GlassScrollView, resetConfig } from '../../packages/core/src/index';
import { GlassRefreshControl } from '../../packages/core/src/components/refresh-control/refresh-control';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassRefreshControl, GlassScrollView),
};

declare global {
  interface Window {
    glassRefresh: typeof api;
  }
}

window.glassRefresh = api;
