// Bundled and loaded in a real browser by progress-bar.test.ts.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassProgressBar } from '../../packages/core/src/components/progress-bar/progress-bar';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassProgressBar),
};

declare global {
  interface Window {
    glassProgressBar: typeof api;
  }
}

export type { GlassProgressBar };
window.glassProgressBar = api;
