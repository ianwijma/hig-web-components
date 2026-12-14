// Bundled and loaded in a real browser by gestures-browser.test.ts. Test only, never part of the library.
import { define, GlassConfig } from '../../packages/core/src/index';
import { GlassDragTest } from '../../stories/gestures/drag-test';

export type { GlassDragTest };

const api = {
  define: () => define(GlassConfig, GlassDragTest),
};

declare global {
  interface Window {
    glassGestures: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __rafCalls: number;
    __registerCalls: number;
  }
}

window.glassGestures = api;
