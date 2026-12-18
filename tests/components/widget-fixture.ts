// Bundled and loaded in a real browser by widget.test.ts.
import { configure, define, GlassWidget, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassWidget),
};

declare global {
  interface Window {
    glassWidget: typeof api;
  }
}

window.glassWidget = api;
