// Bundled and loaded in a real browser by scroll-browser.test.ts. Test only, never part of the library.
import { configure, define, GlassConfig, resetConfig } from '../../packages/core/src/index';
import { observeScrollEdges, observeScrollMinimise } from '../../packages/core/src/gestures/scroll-hooks';
import { GlassScrollTest } from '../../stories/gestures/scroll-test';

export type { GlassScrollTest };

const api = {
  define: () => define(GlassConfig, GlassScrollTest),
  configure,
  resetConfig,
  observeScrollEdges,
  observeScrollMinimise,
};

declare global {
  interface Window {
    glassScroll: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __rafCalls: number;
    __registerCalls: number;
  }
}

window.glassScroll = api;
