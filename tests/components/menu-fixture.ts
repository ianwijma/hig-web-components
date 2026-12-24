// Bundled and loaded in a real browser by the menu tests (menu.test.ts, menu-item.test.ts, menu-section.test.ts, menu-browser.test.ts).
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassButton, resetConfig } from '../../packages/core/src/index';
import { GlassMenu } from '../../packages/core/src/components/menu/menu';
import { GlassMenuItem } from '../../packages/core/src/components/menu-item/menu-item';
import { GlassMenuSection } from '../../packages/core/src/components/menu-section/menu-section';

/**
 * A menu subclass that sets the two class options of S19 (what the context menu does). It takes the tag of the context menu because the
 * items find their owner by `MENU_OWNER_SELECTOR`. Test only: this page never defines the real context menu.
 */
class GlassHidingMenuTest extends GlassMenu {
  static override tagName = 'glass-context-menu';
  protected static override hideDisabledItems = true;
  protected static override hideShortcuts = true;
}

const api = {
  configure,
  resetConfig,
  /** The menu registers its items and sections first (G26-e); the button is the invoker. */
  defineAll: () => define(GlassMenu, GlassButton, GlassHidingMenuTest),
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
