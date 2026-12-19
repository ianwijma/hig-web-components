// Bundled and loaded in a real browser by search-tab.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassSearchField } from '../../packages/core/src/components/search-field/search-field';
import { GlassSearchTab } from '../../packages/core/src/components/search-tab/search-tab';
import { GlassTabBar } from '../../packages/core/src/components/tab-bar/tab-bar';
import { GlassTabBarItem } from '../../packages/core/src/components/tab-bar-item/tab-bar-item';
import { tablerHome } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTabBar, GlassTabBarItem, GlassSearchTab, GlassSearchField),
  defineSearch: () => define(GlassSearchTab),
  GlassTabBar,
  GlassTabBarItem,
  GlassSearchTab,
  GlassSearchField,
  icons: { tablerHome },
};

declare global {
  interface Window {
    glassSearchTab: typeof api;
  }
}

window.glassSearchTab = api;
