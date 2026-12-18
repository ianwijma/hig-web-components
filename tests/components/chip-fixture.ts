// Bundled and loaded in a real browser by chip.test.ts.
import { configure, define, GlassChip, GlassSurface, GlassTablerIcon, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassChip, GlassSurface, GlassTablerIcon),
};

declare global {
  interface Window {
    glassChip: typeof api;
  }
}

window.glassChip = api;
