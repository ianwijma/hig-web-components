// Bundled and loaded in a real browser by nav-bar.test.ts, nav-stack.test.ts and nav-settings.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import {
  configure,
  define,
  GlassCollection,
  GlassCollectionItem,
  GlassConfig,
  GlassList,
  GlassListRow,
  GlassSlider,
  GlassSwipeActions,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { GlassNavBar } from '../../packages/core/src/components/nav-bar/nav-bar';
import { GlassNavStack } from '../../packages/core/src/components/nav-stack/nav-stack';
import { GlassScrollView } from '../../packages/core/src/components/scroll-view/scroll-view';
import { getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  configure,
  resetConfig,
  getWebglSurfaceMode,
  /** Registers the WebGL renderer and declares a page backdrop. */
  useWebgl: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(220, 30, 30)';
    context.fillRect(0, 0, 64, 48);
    setGlassBackdrop(canvas);
  },
  defineAll: () => define(GlassCollection, GlassCollectionItem,GlassNavBar, GlassNavStack, GlassScrollView, GlassConfig, GlassList, GlassListRow, GlassSwipeActions, GlassSlider),
  /** For the test where the stack is defined after the bar. */
  defineBar: () => define(GlassNavBar),
  defineStack: () => define(GlassNavStack),
};

declare global {
  interface Window {
    glassNavigation: typeof api;
  }
}

window.glassNavigation = api;
