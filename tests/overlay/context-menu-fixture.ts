// Bundled and loaded in a real browser by context-menu-browser.test.ts. Test only, never part of the library.
// It never loads tests/components/menu-fixture.ts: that one defines a test subclass under the same tag.
// The class is imported from its file, so the test does not wait for the `index.ts` export (B5).
import { GlassContextMenu } from '../../packages/core/src/components/context-menu/context-menu';
import { GlassMenu } from '../../packages/core/src/components/menu/menu';
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** The context menu registers the menu and its items first (G26-e); the config area is for the area resolution step. */
  defineAll: () => define(GlassContextMenu, GlassConfig),
  /** For a submenu: an app defines `glass-menu` itself. */
  defineMenu: () => define(GlassMenu),
};

declare global {
  interface Window {
    glassContextMenu: typeof api;
  }
}

window.glassContextMenu = api;
