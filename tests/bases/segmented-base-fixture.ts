// Bundled and loaded in a real browser by segmented-base.test.ts. A throwaway subclass gives the abstract base a tag.
import { configure, define, GlassSegmentedBase, resetConfig } from '../../packages/core/src/index';

class GlassTestSegmented extends GlassSegmentedBase {
  static tagName = 'glass-test-segmented';
}

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassTestSegmented),
};

declare global {
  interface Window {
    glassSegmentedBase: typeof api;
  }
}

window.glassSegmentedBase = api;
