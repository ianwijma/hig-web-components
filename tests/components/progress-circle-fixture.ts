// Bundled and loaded in a real browser by progress-circle.test.ts.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassProgressCircle } from '../../packages/core/src/components/progress-circle/progress-circle';

const api = {
  configure,
  resetConfig,
  /** `define(GlassProgressCircle)` registers the inner `glass-spinner` first (G25-g, G26-e). */
  defineAll: () => define(GlassProgressCircle),
};

declare global {
  interface Window {
    glassProgressCircle: typeof api;
  }
}

export type { GlassProgressCircle };
window.glassProgressCircle = api;
