// Bundled and loaded in a real browser by nav-bar.test.ts and nav-stack.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';
import { GlassNavBar } from '../../packages/core/src/components/nav-bar/nav-bar';
import { GlassNavStack } from '../../packages/core/src/components/nav-stack/nav-stack';
import { GlassScrollView } from '../../packages/core/src/components/scroll-view/scroll-view';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassNavBar, GlassNavStack, GlassScrollView, GlassConfig),
};

declare global {
  interface Window {
    glassNavigation: typeof api;
  }
}

window.glassNavigation = api;
