// Bundled and loaded in a real browser by quick-actions-browser.test.ts. Test only, never part of the library.
import { configure, define, GlassAppIcon, GlassQuickActions, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** The quick actions register the menu and its items first (G26-e); the icon is the trigger content. */
  defineAll: () => define(GlassQuickActions, GlassAppIcon),
};

declare global {
  interface Window {
    glassQuickActions: typeof api;
  }
}

window.glassQuickActions = api;
