// Bundled and loaded in a real browser by avatar.test.ts.
import { configure, define, GlassAvatar, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassAvatar),
};

declare global {
  interface Window {
    glassAvatar: typeof api;
  }
}

window.glassAvatar = api;
