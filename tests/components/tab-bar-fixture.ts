// Bundled and loaded in a real browser by tab-bar.test.ts, tab-bar-item.test.ts and tab-accessory.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassTabAccessory } from '../../packages/core/src/components/tab-accessory/tab-accessory';
import { GlassTabBar } from '../../packages/core/src/components/tab-bar/tab-bar';
import { GlassTabBarItem } from '../../packages/core/src/components/tab-bar-item/tab-bar-item';
import { tablerCheck, tablerHome } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTabBar, GlassTabBarItem, GlassTabAccessory),
  defineBar: () => define(GlassTabBar),
  defineItem: () => define(GlassTabBarItem),
  GlassTabBar,
  GlassTabBarItem,
  GlassTabAccessory,
  icons: { tablerCheck, tablerHome },
};

declare global {
  interface Window {
    glassTabs: typeof api;
  }
}

window.glassTabs = api;
