// Bundled and loaded in a real browser by the menu tests (menu.test.ts, menu-item.test.ts, menu-section.test.ts, menu-browser.test.ts).
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassButton, resetConfig } from '../../packages/core/src/index';
import { GlassMenu } from '../../packages/core/src/components/menu/menu';
import { GlassMenuItem } from '../../packages/core/src/components/menu-item/menu-item';
import { GlassMenuSection } from '../../packages/core/src/components/menu-section/menu-section';

const api = {
  configure,
  resetConfig,
  /** The menu registers its items and sections first (G26-e); the button is the invoker. */
  defineAll: () => define(GlassMenu, GlassButton),
  GlassMenu,
  GlassMenuItem,
  GlassMenuSection,
};

declare global {
  interface Window {
    glassMenuComponent: typeof api;
  }
}

window.glassMenuComponent = api;
