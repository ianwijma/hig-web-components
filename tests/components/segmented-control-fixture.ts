// Bundled and loaded in a real browser by segmented-control.test.ts.
import { configure, define, GlassSegmentedControl, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSegmentedControl),
};

declare global {
  interface Window {
    glassSegmentedControl: typeof api;
  }
}

window.glassSegmentedControl = api;
