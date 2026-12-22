// Bundled and loaded in a real browser by edit-menu-browser.test.ts. Test only, never part of the library.
// It never loads tests/components/menu-fixture.ts: that one defines a test subclass under the same tag.
// The class is imported from its file, so the test does not wait for the `index.ts` export (B5).
import { GlassEditMenu } from '../../packages/core/src/components/edit-menu/edit-menu';
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** The edit menu registers the menu and its items first (G26-e); the config area is for the global-only rule test. */
  defineAll: () => define(GlassEditMenu, GlassConfig),
};

declare global {
  interface Window {
    glassEditMenu: typeof api;
  }
}

window.glassEditMenu = api;
