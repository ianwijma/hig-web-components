// Bundled and loaded in a real browser by shortcut-tile.test.ts.
import { configure, define, GlassShortcutTile, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassShortcutTile),
};

declare global {
  interface Window {
    glassShortcutTile: typeof api;
  }
}

window.glassShortcutTile = api;
