// Bundled and loaded in a real browser by link.test.ts.
import { configure, define, GlassLink, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassLink),
};

declare global {
  interface Window {
    glassLink: typeof api;
  }
}

window.glassLink = api;
